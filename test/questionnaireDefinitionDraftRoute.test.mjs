import assert from "node:assert/strict";
import path from "node:path";
import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";
import { test } from "node:test";
import { createQuestionnaireDraft } from "../src/lib/questionnaireDrafts.js";

const definitions = new Map();
const revisions = new Map();
let definitionAudienceQueries = 0;
let lastLegacyComparison = null;

function clone(value) {
  return structuredClone(value);
}

function snapshot(collectionName, id) {
  const collection = collectionName === "questionnaireDefinitions" ? definitions : revisions;
  const value = collection.get(id);
  return {
    id,
    ref: documentRef(collectionName, id),
    exists: value !== undefined,
    data: () => value === undefined ? undefined : clone(value),
  };
}

function documentRef(collectionName, id) {
  return { kind: "document", collectionName, id };
}

function queryRef(collectionName, filters = [], limitCount = null) {
  return {
    kind: "query",
    collectionName,
    filters,
    limitCount,
    where(field, operator, value) {
      if (collectionName === "questionnaireDefinitions") definitionAudienceQueries += 1;
      return queryRef(collectionName, [...filters, { field, operator, value }], limitCount);
    },
    limit(value) {
      return queryRef(collectionName, filters, value);
    },
    async get() {
      return querySnapshot(this);
    },
  };
}

function collectionRef(name) {
  const query = queryRef(name);
  return {
    ...query,
    doc(id) {
      return documentRef(name, id);
    },
  };
}

function querySnapshot(query) {
  const collection = query.collectionName === "questionnaireDefinitions" ? definitions : revisions;
  let docs = [...collection].map(([id]) => snapshot(query.collectionName, id));
  for (const { field, operator, value } of query.filters) {
    assert.equal(operator, "==");
    docs = docs.filter((doc) => doc.data()?.[field] === value);
  }
  if (query.limitCount !== null) docs = docs.slice(0, query.limitCount);
  return { docs, empty: docs.length === 0, size: docs.length };
}

const db = {
  collection: collectionRef,
  async runTransaction(callback) {
    return callback({
      async get(target) {
        return target.kind === "query"
          ? querySnapshot(target)
          : snapshot(target.collectionName, target.id);
      },
      set(ref, value, options = {}) {
        const collection = ref.collectionName === "questionnaireDefinitions" ? definitions : revisions;
        const current = collection.get(ref.id) || {};
        collection.set(ref.id, options.merge ? { ...current, ...clone(value) } : clone(value));
      },
      create(ref, value) {
        const collection = ref.collectionName === "questionnaireDefinitions" ? definitions : revisions;
        assert.equal(collection.has(ref.id), false, `${ref.collectionName}/${ref.id} already exists`);
        collection.set(ref.id, clone(value));
      },
    });
  },
};

globalThis.__questionnaireDraftRouteDependencies = {
  db,
  getLegacyQuestionnairePublishIssues(definition, previousDefinition) {
    lastLegacyComparison = { definition, previousDefinition };
    return [];
  },
  async getAdminSession() {
    return { role: "super_admin", email: "admin@example.com" };
  },
};

const mocks = {
  "next/server": "export const NextResponse = Response;",
  "@/lib/adminSession": "export const getAdminSession = globalThis.__questionnaireDraftRouteDependencies.getAdminSession;",
  "@/lib/adminLoginProtection": "export const isSameOriginRequest = () => true;",
  "@/lib/firebase-admin": "export const db = globalThis.__questionnaireDraftRouteDependencies.db; export const initResult = {};",
  "@/lib/routes": `
    export const getRegisteredQuestionnaireRoutes = () => [{
      href: "/intake/temporary-work/all-applicants/health",
      title: "Health details",
    }];
  `,
  "@/lib/questionnaireLegacyProtection": `
    export const hydrateLegacyQuestionnaireDefinition = (definition) => definition;
    export const getLegacyQuestionnairePublishIssues = globalThis.__questionnaireDraftRouteDependencies.getLegacyQuestionnairePublishIssues;
  `,
};

const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (mocks[specifier]) {
      return {
        url: `data:text/javascript,${encodeURIComponent(mocks[specifier])}`,
        shortCircuit: true,
      };
    }
    if (specifier.startsWith("@/")) {
      const relativePath = specifier.slice(2);
      const filePath = path.resolve("src", path.extname(relativePath) ? relativePath : `${relativePath}.js`);
      return { url: pathToFileURL(filePath).href, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});

const { GET, POST } = await import("../src/app/api/questionnaire-definitions/route.js");
const { PATCH } = await import("../src/app/api/questionnaire-definitions/[definitionId]/route.js");
hooks.deregister();
delete globalThis.__questionnaireDraftRouteDependencies;

function definition({ id, status, revision }) {
  return {
    id,
    visaType: "temporary-work",
    visaContexts: ["482"],
    title: status === "active" ? "Live questionnaire" : "Live questionnaire — Test",
    version: "1.0.0",
    status,
    schemaVersion: 1,
    revision,
    pages: [
      {
        id: "health",
        route: "/intake/temporary-work/all-applicants/health",
        title: "Health details",
        sectionKey: "health",
        completionKey: "temporary-work/all-applicants/health",
        scope: "shared",
        order: 10,
        questions: [
          {
            id: "health_notes",
            answerKey: "health_notes",
            label: "Health notes",
            type: "textarea",
            required: false,
          },
        ],
      },
    ],
  };
}

test("creating a draft definition preserves draft status and does not replace the live audience", async () => {
  definitions.clear();
  revisions.clear();
  definitionAudienceQueries = 0;

  const live = definition({ id: "live-482", status: "active", revision: 7 });
  live.publishedAt = new Date("2026-09-01T00:00:00.000Z");
  live.publishedBy = "existing-admin";
  definitions.set(live.id, clone(live));
  const liveBefore = clone(definitions.get(live.id));

  const draft = definition({ id: "test-482", status: "draft", revision: 0 });
  const response = await POST(new Request("https://portal.test/api/questionnaire-definitions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(draft),
  }));

  assert.equal(response.status, 201);
  const payload = await response.json();
  assert.equal(payload.definition.id, draft.id);
  assert.equal(payload.definition.status, "draft");
  assert.equal(payload.definition.revision, 1);
  assert.equal(payload.definition.publishedAt, undefined);
  assert.deepEqual(definitions.get(live.id), liveBefore);
  assert.equal(definitions.get(live.id).status, "active");
  assert.equal(definitions.get(draft.id).status, "draft");
  assert.equal(definitionAudienceQueries, 0, "draft creation should not search for or archive a live conflict");
  assert.ok(revisions.has(`${draft.id}__1`), "the immutable first draft revision should be captured");
});

test("creating a live copy checks the current live structure before archiving it", async () => {
  definitions.clear();
  revisions.clear();
  definitionAudienceQueries = 0;
  lastLegacyComparison = null;

  const live = definition({ id: "live-482", status: "active", revision: 7 });
  definitions.set(live.id, clone(live));
  const replacement = definition({ id: "replacement-482", status: "active", revision: 0 });
  replacement.title = "Replacement live questionnaire";
  const response = await POST(new Request("https://portal.test/api/questionnaire-definitions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(replacement),
  }));

  assert.equal(response.status, 201);
  assert.equal(lastLegacyComparison?.definition.id, replacement.id);
  assert.equal(lastLegacyComparison?.previousDefinition.id, live.id);
  assert.equal(lastLegacyComparison?.previousDefinition.status, "active");
  assert.equal(definitions.get(live.id).status, "archived");
  assert.equal(definitions.get(replacement.id).status, "active");
  assert.equal(definitionAudienceQueries, 1);
});

test("copying a copy persists both drafts and activation replaces only the current questionnaire for that audience", async () => {
  definitions.clear();
  revisions.clear();
  const live = definition({ id: "live-482", status: "active", revision: 7 });
  const otherAudience = {
    ...definition({ id: "live-186", status: "active", revision: 5 }),
    visaContexts: ["186"],
  };
  definitions.set(live.id, clone(live));
  definitions.set(otherAudience.id, clone(otherAudience));

  async function createCopy(source, id) {
    const response = await POST(new Request("https://portal.test/api/questionnaire-definitions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(createQuestionnaireDraft(source, id)),
    }));
    assert.equal(response.status, 201);
    return (await response.json()).definition;
  }

  const first = await createCopy(live, "first-copy");
  const second = await createCopy(first, "second-copy");
  assert.equal(first.status, "draft");
  assert.equal(second.status, "draft");
  assert.equal(second.revision, 1);
  assert.deepEqual(second.pages, first.pages);
  assert.deepEqual(definitions.get(live.id), live);
  const createdList = await (await GET()).json();
  assert.deepEqual(new Set(createdList.definitions.map((item) => item.id)),
    new Set([live.id, otherAudience.id, first.id, second.id]));

  const response = await PATCH(new Request(`https://portal.test/api/questionnaire-definitions/${second.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status: "active", revision: second.revision }),
  }), { params: Promise.resolve({ definitionId: second.id }) });
  assert.equal(response.status, 200);
  const published = (await response.json()).definition;
  assert.equal(published.status, "active");
  assert.equal(published.revision, 2);
  assert.deepEqual(published.pages, second.pages);
  assert.equal(definitions.get(live.id).status, "archived");
  assert.equal(definitions.get(live.id).revision, 8);
  assert.equal(definitions.get(first.id).status, "draft");
  assert.deepEqual(definitions.get(otherAudience.id), otherAudience);
  assert.equal(revisions.get(`${live.id}__7`).status, "active");
  assert.equal(revisions.get(`${live.id}__8`).status, "archived");
  assert.equal(revisions.get(`${second.id}__1`).status, "draft");
  assert.equal(revisions.get(`${second.id}__2`).status, "active");
  const savedList = await (await GET()).json();
  assert.deepEqual(savedList.definitions.filter((item) => item.status === "active").map((item) => item.id).sort(),
    [otherAudience.id, second.id].sort());
});

test("an empty definition-driven questionnaire can be saved as a draft on creation", async () => {
  definitions.clear();
  revisions.clear();
  const response = await POST(new Request("https://portal.test/api/questionnaire-definitions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...definition({ id: "blank-draft", status: "draft", revision: 0 }),
      navigation: { mode: "definition", groups: ["main-applicant"] },
      pages: [],
    }),
  }));
  assert.equal(response.status, 201);
  const saved = (await response.json()).definition;
  assert.equal(saved.status, "draft");
  assert.equal(saved.revision, 1);
  assert.deepEqual(saved.pages, []);
  assert.deepEqual(saved.navigation, { mode: "definition", groups: ["main-applicant"] });
});
