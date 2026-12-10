import assert from "node:assert/strict";
import test from "node:test";
import { compareQuestionnaires, groupChangesBySection } from "./questionnaireChangeSummary.js";
import {
  buildPublicationRecord,
  findLiveDefinitionForAudience,
  normalizeReleaseNote,
  readReleaseNoteHeader,
} from "./questionnairePublications.js";

function base() {
  return {
    id: "live",
    title: "Partner Visa",
    visaType: "partner",
    version: "1.0.0",
    revision: 7,
    pages: [
      {
        id: "p1", title: "Applicant", route: "/a", order: 10, introBlocks: [{ type: "paragraph", text: "Hello" }],
        questions: [
          {
            id: "q1", answerKey: "has_name", label: "Other names?", type: "yesNo", required: true,
            options: [{ value: "yes", label: "Yes" }, { value: "no", label: "No" }],
            followUps: [
              { id: "q1a", answerKey: "name", label: "Which name?", type: "text", visibleIf: [{ field: "has_name", op: "equals", value: "yes" }] },
            ],
          },
          { id: "q2", answerKey: "dob", label: "Date of birth", type: "date", required: true },
        ],
      },
      { id: "p2", title: "Address", route: "/b", order: 20, introBlocks: [], questions: [{ id: "q3", answerKey: "addr", label: "Address", type: "text" }] },
    ],
  };
}

test("identical questionnaires have no changes (and ignore metadata)", () => {
  const a = base();
  const b = structuredClone(a);
  b.pages[0].questions[0].metadata = { originalLabel: "x" };
  assert.equal(compareQuestionnaires(a, b).hasChanges, false);
});

test("comparison never modifies its inputs", () => {
  const a = base();
  const b = base();
  b.pages[0].questions[1].label = "Birth date";
  const snapshotA = JSON.stringify(a);
  const snapshotB = JSON.stringify(b);
  compareQuestionnaires(a, b);
  assert.equal(JSON.stringify(a), snapshotA);
  assert.equal(JSON.stringify(b), snapshotB);
});

test("a draft's 'working copy' title suffix is not reported as a change", () => {
  const a = base();
  const b = base();
  b.title = "Partner Visa — working copy";
  assert.equal(compareQuestionnaires(a, b).hasChanges, false);
});

test("reports wording, required and option changes, flagging answer-affecting ones", () => {
  const a = base();
  const b = base();
  b.pages[0].questions[1].label = "Birth date";
  b.pages[0].questions[0].required = false;
  b.pages[0].questions[0].options = [{ value: "yes", label: "Yes" }, { value: "no", label: "No thanks" }];
  const result = compareQuestionnaires(a, b);
  assert.equal(result.summary.questionsChanged, 3);
  const options = result.changes.find((c) => c.field === "options");
  assert.match(options.summary, /renamed/);
  assert.equal(options.risky, true);
  const wording = result.changes.find((c) => c.field === "label");
  assert.equal(wording.risky, false);
});

test("adding an option is not flagged as risky, removing one is", () => {
  const a = base();
  const added = base();
  added.pages[0].questions[0].options.push({ value: "unsure", label: "Unsure" });
  assert.equal(compareQuestionnaires(a, added).changes[0].risky, false);
  const removed = base();
  removed.pages[0].questions[0].options.pop();
  assert.equal(compareQuestionnaires(a, removed).changes[0].risky, true);
});

test("detects added, removed and nested follow-up questions and sections", () => {
  const a = base();
  const b = base();
  b.pages[0].questions[0].followUps.push({ id: "q1b", answerKey: "why", label: "Why?", type: "text" });
  b.pages[0].questions.splice(1, 1);
  b.pages.push({ id: "p3", title: "Extra", route: "/c", order: 30, introBlocks: [], questions: [] });
  const result = compareQuestionnaires(a, b);
  assert.equal(result.summary.questionsAdded, 1);
  assert.equal(result.summary.questionsRemoved, 1);
  assert.equal(result.summary.sectionsAdded, 1);
  assert.ok(result.changes.find((c) => c.kind === "removed" && c.risky));
});

test("detects changed show-when conditions inside follow-ups", () => {
  const a = base();
  const b = base();
  b.pages[0].questions[0].followUps[0].visibleIf = [{ field: "has_name", op: "equals", value: "no" }];
  const change = compareQuestionnaires(a, b).changes[0];
  assert.equal(change.questionId, "q1a");
  assert.equal(change.field, "visibleIf");
});

test("detects removed sections without double-reporting their questions", () => {
  const a = base();
  const b = base();
  b.pages.pop();
  const result = compareQuestionnaires(a, b);
  assert.equal(result.summary.sectionsRemoved, 1);
  assert.equal(result.summary.questionsRemoved, 0);
});

test("detects reordered questions and moved questions", () => {
  const a = base();
  const reordered = base();
  reordered.pages[0].questions.reverse();
  assert.match(compareQuestionnaires(a, reordered).changes[0].summary, /order changed/);

  const moved = base();
  const [question] = moved.pages[1].questions.splice(0, 1);
  moved.pages[0].questions.push(question);
  const change = compareQuestionnaires(a, moved).changes.find((c) => c.kind === "moved");
  assert.equal(change.questionId, "q3");
});

test("groups changes by section", () => {
  const a = base();
  const b = base();
  b.pages[0].questions[1].label = "x";
  b.pages[1].questions[0].label = "y";
  const groups = groupChangesBySection(compareQuestionnaires(a, b).changes);
  assert.equal(groups.length, 2);
});

test("publication record keeps the change list, note and what it replaced", () => {
  const live = base();
  const draft = base();
  draft.id = "draft";
  draft.pages[0].questions[1].label = "Birth date";
  const now = new Date("2026-12-11T00:00:00Z");
  const record = buildPublicationRecord({
    before: live, after: draft, definitionId: "draft", revision: 3, actor: "Owner", now,
    releaseNote: "  Reworded DOB  ",
  });
  assert.equal(record.releaseNote, "Reworded DOB");
  assert.equal(record.replacedDefinitionId, "live");
  assert.equal(record.replacedRevision, 7);
  assert.equal(record.summary.questionsChanged, 1);
  assert.equal(record.firstPublication, false);
});

test("first publication has no change list", () => {
  const record = buildPublicationRecord({ before: null, after: base(), definitionId: "x", revision: 1, actor: "a", now: new Date() });
  assert.equal(record.firstPublication, true);
  assert.deepEqual(record.changes, []);
});

test("publication record building never throws on odd input", () => {
  assert.doesNotThrow(() => buildPublicationRecord({ before: { pages: null }, after: null, definitionId: "x", revision: 1, actor: "a", now: new Date() }));
});

test("release note helpers trim, cap and decode", () => {
  assert.equal(normalizeReleaseNote("  hi  "), "hi");
  assert.equal(normalizeReleaseNote("x".repeat(5000)).length, 1000);
  const headers = new Headers({ "x-release-note": encodeURIComponent("Reworded — DOB") });
  assert.equal(readReleaseNoteHeader(headers), "Reworded — DOB");
  assert.equal(readReleaseNoteHeader(new Headers()), "");
});

test("finds the live questionnaire for the same audience only", () => {
  const live = { ...base(), status: "active", id: "live" };
  const other = { ...base(), status: "active", id: "other", visaType: "protection" };
  const draft = { ...base(), status: "draft", id: "draft" };
  assert.equal(findLiveDefinitionForAudience([other, live, draft], draft).id, "live");
  assert.equal(findLiveDefinitionForAudience([other, draft], draft), null);
  const ctxLive = { ...live, visaContexts: ["onshore"] };
  const ctxDraft = { ...draft, visaContexts: ["offshore"] };
  assert.equal(findLiveDefinitionForAudience([ctxLive, ctxDraft], ctxDraft), null);
});
