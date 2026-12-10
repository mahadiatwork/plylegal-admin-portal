// Real built-in replacements and a date section, saved and reloaded through the admin model.
// The client regression suite writes this fixture into its ignored test-results directory.
import fs from "node:fs";
import path from "node:path";
import { getBuiltInQuestionnaireDefinition } from "../src/lib/questionnaireBuiltIns.js";
import { normalizeQuestionnaireDefinition } from "../src/lib/questionnaireDefinitions.js";
import { migrateLegacyQuestionnaireDefinition } from "../src/lib/questionnaireLegacyProtection.js";
import { createCustomSection } from "../src/lib/questionnaireNavigationModel.js";
import { copySectionToDependents, getSectionCopyTargets } from "../src/lib/questionnaireSectionCopy.js";
import { getRegisteredQuestionnaireRoutes } from "../src/lib/routes.js";

const output = process.argv[2];
if (!output) throw new Error("Usage: node scripts/export-section-copy-regression-fixture.mjs <output.json>");
const builtInRoutes = getRegisteredQuestionnaireRoutes("temporary-work", ["482"]);
let definition = getBuiltInQuestionnaireDefinition({ visaType: "temporary-work", visaContext: "482" });
definition = {
  ...definition,
  id: "section-copy-regressions-482",
  title: "Section copy regression questionnaire",
  navigation: { mode: "definition", groups: ["main-applicant", "spouse-partner", "children"] },
  pages: definition.pages.filter((page) => ["main_applicant", "spouse", "child"].includes(page.metadata?.profileRole)
    && ["details", "identity"].includes(page.metadata?.profileSection)),
};

for (const section of ["details", "identity"]) {
  const source = definition.pages.find((page) => page.id === `temporary-work-main-applicant-${section}`);
  const targets = getSectionCopyTargets(definition, source);
  ({ definition } = copySectionToDependents(definition, {
    sourcePageId: source.id,
    targetGroupKeys: ["spouse-partner", "children"],
    replacePageIds: targets.map((target) => target.existing?.id).filter(Boolean),
    builtInRoutes,
  }));
}

const created = createCustomSection(definition, { title: "Dates", groupKey: "main-applicant", builtInRoutes });
const datePage = {
  ...created.page,
  metadata: { ...created.page.metadata, prefill: [
    { answerKey: "date_from_day", source: "profile", field: "birth_day", mode: "whenEmpty" },
  ] },
  questions: [{
    id: "main-date-from", answerKey: "date_from", type: "dateParts", label: "Qualification start date", required: false,
    parts: { day: "date_from_day", month: "date_from_month", year: "date_from_year" },
    metadata: { validation: { rules: [{ id: "datePartsAllOrNone", field: "date_from_day" }] } },
  }],
};
definition = { ...created.definition, pages: created.definition.pages.map((page) => page.id === datePage.id ? datePage : page) };
({ definition } = copySectionToDependents(definition, {
  sourcePageId: datePage.id, targetGroupKeys: ["spouse-partner", "children"], builtInRoutes,
}));
const saved = normalizeQuestionnaireDefinition(JSON.parse(JSON.stringify({ ...definition, status: "active", revision: 1 })));
const reloaded = migrateLegacyQuestionnaireDefinition(saved).definition;
fs.mkdirSync(path.dirname(path.resolve(output)), { recursive: true });
fs.writeFileSync(output, `${JSON.stringify(reloaded, null, 2)}\n`);
