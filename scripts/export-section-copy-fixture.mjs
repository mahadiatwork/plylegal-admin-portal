/* Build the "copy a Main Applicant section to dependents" fixture used by the Client Portal e2e proof.
 *
 * It drives the same admin-side functions the builder uses:
 *
 *   1. start from a blank definition-driven questionnaire (Main Applicant, Spouse/Partner, Children)
 *   2. configure a Main Applicant "Education" section with a heading, a required choice,
 *      a conditional text answer and a repeating list with popup fields and table settings
 *   3. copy that section to Spouse/Partner and Children with copySectionToDependents
 *   4. normalise the result exactly as the server does before saving
 *
 * Usage: node scripts/export-section-copy-fixture.mjs [outFile]
 * Default output: ../plylegal-client-portal/e2e/fixtures/section-copy-482.json
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { normalizeQuestionnaireDefinition } from "../src/lib/questionnaireDefinitions.js";
import { createCustomSection, getGroupPages } from "../src/lib/questionnaireNavigationModel.js";
import { copySectionToDependents } from "../src/lib/questionnaireSectionCopy.js";
import { getRegisteredQuestionnaireRoutes } from "../src/lib/routes.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const target = path.resolve(process.argv[2] || path.join(__dirname, "../../plylegal-client-portal/e2e/fixtures/section-copy-482.json"));
const builtInRoutes = getRegisteredQuestionnaireRoutes("temporary-work", ["482"]);

let definition = {
  id: "questionnaire-section-copy",
  title: "Section copy questionnaire",
  version: "1.0.0",
  visaType: "temporary-work",
  visaContexts: ["482"],
  status: "draft",
  schemaVersion: 1,
  revision: 0,
  navigation: { mode: "definition", groups: ["main-applicant", "spouse-partner", "children"] },
  pages: [],
};

const created = createCustomSection(definition, { title: "Education", groupKey: "main-applicant", builtInRoutes });
definition = created.definition;
const sourcePage = created.page;

const sourceQuestions = [
  { id: "education-heading", type: "heading", label: "Education history" },
  {
    id: "has_education",
    answerKey: "has_education",
    label: "Have you completed secondary education?",
    type: "radio",
    required: true,
    options: [{ value: "yes", label: "Yes" }, { value: "no", label: "No" }],
  },
  {
    id: "institution",
    answerKey: "institution",
    label: "Institution name",
    type: "text",
    required: true,
    visibleIf: [{ field: "has_education", op: "equals", value: "yes" }],
  },
  {
    id: "education_history",
    answerKey: "education_history",
    label: "Qualification history",
    type: "repeater",
    required: false,
    visibleIf: [{ field: "has_education", op: "equals", value: "yes" }],
    metadata: {
      collection: "array",
      fields: [
        { id: "history_institution", answerKey: "history_institution", label: "Institution", type: "text", required: true },
        {
          id: "history_qualification",
          answerKey: "history_qualification",
          label: "Qualification",
          type: "select",
          required: true,
          options: [{ value: "Diploma", label: "Diploma" }, { value: "Bachelor", label: "Bachelor" }],
        },
        { id: "history_year", answerKey: "history_year", label: "Year completed", type: "text", required: false },
      ],
      presentation: {
        addLabel: "Add qualification",
        emptyMessage: "No qualifications added",
        addDialogTitle: "Add qualification",
        editDialogTitle: "Edit qualification",
        columns: [
          { key: "history_institution", label: "Institution" },
          { key: "history_qualification", label: "Qualification" },
          { key: "history_year", label: "Year" },
        ],
      },
    },
  },
];

definition = {
  ...definition,
  pages: definition.pages.map((page) => (page.id === sourcePage.id ? { ...page, questions: sourceQuestions } : page)),
};

const { definition: copiedDefinition } = copySectionToDependents(definition, {
  sourcePageId: sourcePage.id,
  targetGroupKeys: ["spouse-partner", "children"],
  builtInRoutes,
});

const normalized = normalizeQuestionnaireDefinition({ ...copiedDefinition, status: "active", revision: 1 });
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.writeFileSync(target, `${JSON.stringify(normalized, null, 2)}\n`);

console.log(`Exported ${normalized.id} to ${target}`);
for (const groupKey of ["main-applicant", "spouse-partner", "children"]) {
  for (const page of getGroupPages(normalized, groupKey)) {
    console.log(`  ${groupKey}: ${page.title} (${page.sectionKey}) → ${page.route}`);
  }
}
