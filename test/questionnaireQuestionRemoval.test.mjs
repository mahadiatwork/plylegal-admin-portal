import assert from "node:assert/strict";
import { test } from "node:test";
import { getBuiltInQuestionnaireDefinition } from "../src/lib/questionnaireBuiltIns.js";
import { assertQuestionnaireDefinitionStructureEditable } from "../src/lib/questionnaireDefinitions.js";
import { hydrateLegacyQuestionnaireDefinition, getLegacyQuestionnairePublishIssues } from "../src/lib/questionnaireLegacyProtection.js";
import { planQuestionDeletion, removeQuestionsFromPage, removeFieldsFromRepeater } from "../src/lib/questionnaireQuestionDeletion.js";

for (const [visaType, visaContext] of [["temporary-work", "186"], ["partner", null], ["protection", null]]) {
  test(`${visaType} ${visaContext || ""}: deleting every default survives persistence, catalog migration and publication checks`, () => {
    const source = structuredClone(getBuiltInQuestionnaireDefinition({ visaType, visaContext }));
    source.navigation = { mode: "definition", groups: ["main-applicant"] };
    source.pages = source.pages.filter((page) => page.route.endsWith("/main-applicant/details"));
    const page = source.pages[0];
    const request = planQuestionDeletion({ items: page.questions, node: { entry: { questions: page.questions }, branches: [] } });
    const next = { ...source, status: "active", pages: [removeQuestionsFromPage(page, request)] };
    const saved = assertQuestionnaireDefinitionStructureEditable(source, next);
    delete saved.pages[0].metadata.legacyCatalogVersion;
    delete saved.pages[0].metadata.legacyCatalogBaseline;
    const reloaded = hydrateLegacyQuestionnaireDefinition(saved);
    assert.deepEqual(reloaded.pages[0].questions, []);
    assert.equal(reloaded.pages[0].metadata.renderer, "legacy");
    assert.deepEqual(getLegacyQuestionnairePublishIssues(reloaded), []);
    assert.deepEqual(hydrateLegacyQuestionnaireDefinition(reloaded), reloaded);
  });
}

test("nested default removal preserves sibling wording, columns and the legacy renderer", () => {
  const source = structuredClone(getBuiltInQuestionnaireDefinition({ visaType: "temporary-work", visaContext: "186" }));
  source.pages = source.pages.filter((page) => page.route.endsWith("/main-applicant/skills"));
  const next = structuredClone(source);
  const page = next.pages[0];
  page.questions = page.questions.map((question) => {
    if (question.answerKey !== "registrations") return question;
    const field = question.metadata.fields.find((field) => field.answerKey === "licence_number");
    const edited = removeFieldsFromRepeater(question, { removedIds: [field.id], removedKeys: [field.answerKey] });
    edited.metadata.fields[0].label = "Edited authority label";
    return edited;
  });
  const saved = assertQuestionnaireDefinitionStructureEditable(source, next);
  delete saved.pages[0].metadata.legacyCatalogVersion;
  const reloaded = hydrateLegacyQuestionnaireDefinition(saved);
  const record = reloaded.pages[0].questions.find((question) => question.answerKey === "registrations");
  assert.equal(record.metadata.fields.some((field) => field.answerKey === "licence_number"), false);
  assert.equal(record.metadata.fields[0].label, "Edited authority label");
  assert.equal(record.metadata.removedQuestions[0].answerKey, "licence_number");
});

test("Advanced JSON deletions also receive server-derived removal records", () => {
  const source = structuredClone(getBuiltInQuestionnaireDefinition({ visaType: "temporary-work", visaContext: "186" }));
  source.pages = source.pages.filter((page) => page.route.endsWith("/start"));
  const next = structuredClone(source);
  next.pages[0].questions = [];
  const saved = assertQuestionnaireDefinitionStructureEditable(source, next);
  assert.equal(saved.pages[0].metadata.removedQuestions[0].answerKey, "started");
  assert.equal(saved.pages[0].metadata.renderer, "legacy");
});
