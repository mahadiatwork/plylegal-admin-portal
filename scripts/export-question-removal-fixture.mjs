// Exercise the real builder deletion and persistence functions without Firebase.
import fs from "node:fs";
import { getBuiltInQuestionnaireDefinition } from "../src/lib/questionnaireBuiltIns.js";
import { assertQuestionnaireDefinitionStructureEditable, normalizeQuestionnaireDefinition } from "../src/lib/questionnaireDefinitions.js";
import { hydrateLegacyQuestionnaireDefinition } from "../src/lib/questionnaireLegacyProtection.js";
import { planQuestionDeletion, removeQuestionsFromPage, removeFieldsFromRepeater } from "../src/lib/questionnaireQuestionDeletion.js";

const original = structuredClone(getBuiltInQuestionnaireDefinition({ visaType: "temporary-work", visaContext: "482" }));
const routes = ["/main-applicant/details", "/main-applicant/skills", "/children/child-profile/custody"];
original.navigation = { mode: "definition", groups: ["main-applicant", "children"] };
original.pages = original.pages.filter((page) => routes.some((suffix) => page.route.endsWith(suffix)));
const edited = { ...original, revision: 2, pages: original.pages.map((page) => {
  const removed = page.questions.filter((question) => !page.route.endsWith("/main-applicant/details") || !["family_name", "city_of_birth"].includes(question.answerKey));
  const request = planQuestionDeletion({ items: page.questions, node: { entry: { questions: removed }, branches: [] } });
  if (request.blockers.length) throw new Error(request.blockers.join("; "));
  return removeQuestionsFromPage(page, request);
}) };
const saved = assertQuestionnaireDefinitionStructureEditable(original, normalizeQuestionnaireDefinition(edited));
const reloaded = hydrateLegacyQuestionnaireDefinition(saved);
const output = new URL("../../plylegal-client-portal/e2e/fixtures/question-removal-482.json", import.meta.url);
fs.mkdirSync(new URL(".", output), { recursive: true });
fs.writeFileSync(output, `${JSON.stringify(reloaded, null, 2)}\n`);
console.log(`Exported ${reloaded.pages.length} pages after deleting their default questions.`);

for (const [visaType, visaContext, slug] of [["temporary-work", "186", "186"], ["partner", null, "820"], ["protection", null, "866"]]) {
  const source = structuredClone(getBuiltInQuestionnaireDefinition({ visaType, visaContext }));
  source.navigation = { mode: "definition", groups: ["main-applicant"] };
  source.pages = source.pages.filter((page) => page.route.endsWith("/main-applicant/details"));
  const page = source.pages[0];
  const removed = page.questions.filter((question) => !["family_name", "city_of_birth"].includes(question.answerKey));
  const request = planQuestionDeletion({ items: page.questions, node: { entry: { questions: removed }, branches: [] } });
  if (request.blockers.length) throw new Error(request.blockers.join("; "));
  const edited = { ...source, revision: 2, pages: [removeQuestionsFromPage(page, request)] };
  const saved = assertQuestionnaireDefinitionStructureEditable(source, normalizeQuestionnaireDefinition(edited));
  const result = hydrateLegacyQuestionnaireDefinition(saved);
  const { getLegacyQuestionnairePublishIssues } = await import("../src/lib/questionnaireLegacyProtection.js");
  const issues = getLegacyQuestionnairePublishIssues(result);
  if (issues.length) throw new Error(issues.join("; "));
  fs.writeFileSync(new URL(`../../plylegal-client-portal/e2e/fixtures/question-removal-${slug}.json`, import.meta.url), `${JSON.stringify(result, null, 2)}\n`);
  console.log(`Exported legacy removal fixture for ${slug}.`);
}

const workflowSource = structuredClone(getBuiltInQuestionnaireDefinition({ visaType: "temporary-work", visaContext: "186" }));
workflowSource.navigation = { mode: "definition", groups: ["main-applicant", "non-migrating"] };
workflowSource.pages = workflowSource.pages.filter((page) => ["/start", "/profile", "/non-migrating", "/main-applicant/skills"].some((suffix) => page.route.endsWith(suffix)));
const removeItems = (items, keep) => planQuestionDeletion({ items, node: { entry: { questions: items.filter((item) => !keep.includes(item.answerKey)) }, branches: [] } });
const workflowEdited = { ...workflowSource, revision: 2, pages: workflowSource.pages.map((page) => {
  if (!page.route.endsWith("/skills")) return removeQuestionsFromPage(page, removeItems(page.questions, []));
  const edited = removeQuestionsFromPage(page, removeItems(page.questions, ["has_occupational_registration", "registrations"]));
  edited.questions = edited.questions.map((question) => question.answerKey !== "registrations" ? question : removeFieldsFromRepeater(question, removeItems(question.metadata.fields, ["authority", "title"])));
  return edited;
}) };
const workflowSaved = hydrateLegacyQuestionnaireDefinition(assertQuestionnaireDefinitionStructureEditable(workflowSource, normalizeQuestionnaireDefinition(workflowEdited)));
fs.writeFileSync(new URL("../../plylegal-client-portal/e2e/fixtures/question-removal-workflows-186.json", import.meta.url), `${JSON.stringify(workflowSaved, null, 2)}\n`);
console.log("Exported workflow and nested popup removal fixture.");

const protectionSource = structuredClone(getBuiltInQuestionnaireDefinition({ visaType: "protection" }));
protectionSource.navigation = { mode: "definition", groups: ["main-applicant", "all-applicants"] };
protectionSource.pages = protectionSource.pages.filter((page) => ["/main-applicant/employment", "/all-applicants/languages", "/all-applicants/addresses"].some((suffix) => page.route.endsWith(suffix)));
const protectionEdited = { ...protectionSource, revision: 2, pages: protectionSource.pages.map((page) => removeQuestionsFromPage(page, removeItems(page.questions, []))) };
const protectionSaved = hydrateLegacyQuestionnaireDefinition(assertQuestionnaireDefinitionStructureEditable(protectionSource, protectionEdited));
fs.writeFileSync(new URL("../../plylegal-client-portal/e2e/fixtures/question-removal-protection-special.json", import.meta.url), `${JSON.stringify(protectionSaved, null, 2)}\n`);
console.log("Exported protection history and language removal fixture.");
