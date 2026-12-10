import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { questionnaireBuiltInTemplates } from "./questionnaireBuiltIns.js";
import {
  PREVIEW_MESSAGE,
  PREVIEW_PERSON_IDS,
  createDefinitionPreviewMessage,
  createNavigatePreviewMessage,
  createResetPreviewMessage,
  getDefinitionPreviewAudience,
  getPreviewPageGroupKey,
  isTrustedPreviewEvent,
  preparePreviewDefinition,
  resolvePreviewNavigation,
  resolvePreviewPageRoute,
  validatePreviewDefinition,
} from "./questionnairePreviewAdmin.js";

function definition(overrides = {}) {
  return {
    id: "tmp-482",
    visaType: "temporary-work",
    visaContexts: ["482"],
    pages: [
      { id: "details", route: "/intake/temporary-work/main-applicant/details", questions: [] },
    ],
    ...overrides,
  };
}

test("preview audience keeps 482 and 186 separate", () => {
  assert.deepEqual(getDefinitionPreviewAudience(definition()), { visaType: "temporary-work", visaContext: "482" });
  assert.deepEqual(
    getDefinitionPreviewAudience(definition({ visaContexts: ["186"] })),
    { visaType: "temporary-work", visaContext: "186" }
  );
  assert.deepEqual(
    getDefinitionPreviewAudience(definition({ visaType: "partner", visaContexts: [] })),
    { visaType: "partner", visaContext: null }
  );
});

test("preparePreviewDefinition bumps the revision without changing structure", () => {
  const prepared = preparePreviewDefinition(definition(), 7);
  assert.equal(prepared.ok, true);
  assert.equal(prepared.definition.revision, 7);
  assert.equal(prepared.definition.visaContext, "482");
  assert.deepEqual(prepared.definition.pages, definition().pages);
  assert.notEqual(prepared.definition, definition(), "must be a defensive clone");
});

test("preparePreviewDefinition rejects an invalid draft but leaves it untouched", () => {
  const invalid = definition({ pages: [{ id: "a", route: "https://evil.test", questions: [] }] });
  const result = preparePreviewDefinition(invalid, 2);
  assert.equal(result.ok, false);
  assert.ok(result.errors.length > 0);
  assert.equal(invalid.revision, undefined);
});

test("validation matches the client contract for duplicate routes and question types", () => {
  const invalid = definition({
    pages: [
      { id: "a", route: "/intake/temporary-work/main-applicant/details", questions: [] },
      { id: "b", route: "/intake/temporary-work/main-applicant/details", questions: [{ type: "exec" }] },
    ],
  });
  const result = validatePreviewDefinition(invalid);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((message) => message.includes("Duplicate route")));
  assert.ok(result.errors.some((message) => message.includes("unsupported type")));
});

test("template routes resolve to the selected applicant", () => {
  assert.equal(
    resolvePreviewPageRoute("/intake/temporary-work/children/child-profile/details", "preview-child-2"),
    "/intake/temporary-work/children/preview-child-2/details"
  );
  assert.equal(
    resolvePreviewPageRoute("/intake/temporary-work/non-migrating/member-profile/identity", "preview-other-family-1"),
    "/intake/temporary-work/non-migrating/preview-other-family-1/identity"
  );
});

test("navigation picks the appropriate applicant for each group", () => {
  const people = [
    { id: PREVIEW_PERSON_IDS["main-applicant"], groupKey: "main-applicant" },
    { id: PREVIEW_PERSON_IDS["spouse-partner"], groupKey: "spouse-partner" },
    { id: PREVIEW_PERSON_IDS.children[0], groupKey: "children" },
    { id: PREVIEW_PERSON_IDS.children[1], groupKey: "children" },
  ];

  assert.deepEqual(
    resolvePreviewNavigation({ pageRoute: "/intake/temporary-work/main-applicant/details", people }),
    { groupKey: "main-applicant", route: "/intake/temporary-work/main-applicant/details", profileId: PREVIEW_PERSON_IDS["main-applicant"] }
  );
  assert.equal(
    resolvePreviewNavigation({ pageRoute: "/intake/temporary-work/spouse-partner/details", people }).profileId,
    PREVIEW_PERSON_IDS["spouse-partner"]
  );
  assert.equal(
    resolvePreviewNavigation({
      pageRoute: "/intake/temporary-work/children/child-profile/details",
      people,
      preferredPersonId: PREVIEW_PERSON_IDS.children[1],
    }).route,
    `/intake/temporary-work/children/${PREVIEW_PERSON_IDS.children[1]}/details`
  );
  // Shared pages have no applicant query.
  assert.deepEqual(
    resolvePreviewNavigation({ pageRoute: "/intake/temporary-work/all-applicants/health", people }),
    { groupKey: "all-applicants", route: "/intake/temporary-work/all-applicants/health", profileId: null }
  );
});

test("page group detection covers every client group", () => {
  assert.equal(getPreviewPageGroupKey("/intake/x/main-applicant/details"), "main-applicant");
  assert.equal(getPreviewPageGroupKey("/intake/x/spouse-partner/details"), "spouse-partner");
  assert.equal(getPreviewPageGroupKey("/intake/x/children/c1/details"), "children");
  assert.equal(getPreviewPageGroupKey("/intake/x/non-migrating/m1/details"), "non-migrating");
  assert.equal(getPreviewPageGroupKey("/intake/x/all-applicants/health"), "all-applicants");
  assert.equal(getPreviewPageGroupKey("/intake/x/start"), "shared");
});

test("outbound messages carry routing data, never the token or definition in a URL", () => {
  const definitionMessage = createDefinitionPreviewMessage({ id: "d", pages: [] }, 3);
  assert.equal(definitionMessage.channel, "ply-questionnaire-preview");
  assert.equal(definitionMessage.type, PREVIEW_MESSAGE.DEFINITION);
  assert.equal(definitionMessage.definition.revision, 3);

  assert.deepEqual(createNavigatePreviewMessage("/intake/x/main-applicant/details?secret=1", "p1"), {
    channel: "ply-questionnaire-preview",
    type: PREVIEW_MESSAGE.NAVIGATE,
    route: "/intake/x/main-applicant/details",
    profileId: "p1",
  });

  assert.deepEqual(createResetPreviewMessage("/intake/x/start?secret=1"), {
    channel: "ply-questionnaire-preview",
    type: PREVIEW_MESSAGE.RESET,
    route: "/intake/x/start",
  });
});

test("inbound iframe events must match origin and window", () => {
  const frameWindow = { name: "frame" };
  const data = { channel: "ply-questionnaire-preview", type: PREVIEW_MESSAGE.READY };
  assert.equal(isTrustedPreviewEvent(
    { origin: "http://localhost:5000", source: frameWindow, data },
    { expectedOrigin: "http://localhost:5000", expectedSource: frameWindow }
  ), true);
  assert.equal(isTrustedPreviewEvent(
    { origin: "http://evil.test", source: frameWindow, data },
    { expectedOrigin: "http://localhost:5000", expectedSource: frameWindow }
  ), false);
  assert.equal(isTrustedPreviewEvent(
    { origin: "http://localhost:5000", source: { name: "other" }, data },
    { expectedOrigin: "http://localhost:5000", expectedSource: frameWindow }
  ), false);
  assert.equal(isTrustedPreviewEvent(
    { origin: "http://localhost:5000", source: frameWindow, data: { channel: "other" } },
    { expectedOrigin: "http://localhost:5000", expectedSource: frameWindow }
  ), false);
});

test("preview messages and person ids match the Client Portal contract", async (t) => {
  const clientModule = path.resolve("..", "plylegal-client-portal", "src", "lib", "questionnairePreview", "sampleApplicants.js");
  if (!existsSync(clientModule)) {
    t.skip("sibling client repository is not present");
    return;
  }
  const { PREVIEW_PROFILE_IDS } = await import(`file://${clientModule.replace(/\\/g, "/")}`);
  const clientProtocol = new URL("./protocol.js", `file://${clientModule.replace(/\\/g, "/")}`);
  const { PREVIEW_MESSAGE: clientMessages } = await import(clientProtocol.href);
  assert.deepEqual(PREVIEW_MESSAGE, clientMessages);
  assert.equal(PREVIEW_PERSON_IDS["main-applicant"], PREVIEW_PROFILE_IDS.main);
  assert.equal(PREVIEW_PERSON_IDS["spouse-partner"], PREVIEW_PROFILE_IDS.spouse);
  assert.deepEqual([...PREVIEW_PERSON_IDS.children], [PREVIEW_PROFILE_IDS.child1, PREVIEW_PROFILE_IDS.child2]);
  assert.equal(PREVIEW_PERSON_IDS["non-migrating"], PREVIEW_PROFILE_IDS.other);
});

test("preview accepts every built-in visa including nested popup fields", () => {
  for (const builtIn of questionnaireBuiltInTemplates) {
    const result = preparePreviewDefinition(builtIn, 2);
    assert.equal(result.ok, true, `${builtIn.id}: ${result.errors.join("; ")}`);
  }
});

test("invalid options and nested fields are not sent to the client preview", () => {
  const base = { id: "q", answerKey: "answer", type: "select", label: "Choose" };
  const invalidQuestions = [
    { ...base, options: "not an array" },
    { ...base, options: [null] },
    { ...base, options: [{ value: "", label: "Invalid choice" }] },
    { ...base, options: [{ value: "ok", label: { text: "Invalid label" } }] },
    { ...base, type: "repeater", metadata: { fields: "not an array" } },
    { ...base, type: "repeater", metadata: { fields: [null] } },
    { ...base, type: "repeater", metadata: { fields: [{ ...base, options: {} }] } },
    { ...base, followUps: [{ ...base, metadata: { fields: [{ ...base, options: "invalid" }] } }] },
    { ...base, followUps: { question: base } },
  ];
  for (const question of invalidQuestions) {
    const input = definition();
    input.pages[0].questions = [question];
    const original = structuredClone(input);
    const result = preparePreviewDefinition(input, 2);
    assert.equal(result.ok, false, JSON.stringify(question));
    assert.equal(result.definition, null);
    assert.deepEqual(input, original, "validation must not change the builder's draft");
  }
});

test("admin and client preview question validators stay identical", (t) => {
  const clientPath = path.resolve("..", "plylegal-client-portal", "src/lib/questionnairePreview/questions.js");
  if (!existsSync(clientPath)) return t.skip("sibling client repository is not present");
  const normalize = (source) => source.replace(/\r\n/g, "\n").trim();
  assert.equal(
    normalize(readFileSync(new URL("./questionnairePreviewQuestions.js", import.meta.url), "utf8")),
    normalize(readFileSync(clientPath, "utf8")),
  );
});
