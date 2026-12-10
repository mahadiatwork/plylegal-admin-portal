// Local cross-portal proof. Uses the builder's reorder, server save and reload code, without Firebase.
// node scripts/export-section-order-fixtures.mjs [output-directory]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getBuiltInQuestionnaireDefinition } from "../src/lib/questionnaireBuiltIns.js";
import { assertQuestionnaireDefinitionStructureEditable, normalizeQuestionnaireDefinition, serializeQuestionnaireDefinitionDoc } from "../src/lib/questionnaireDefinitions.js";
import { reorderSidebarSection } from "../src/lib/questionnaireNavigation.js";
import { migrateLegacyQuestionnaireDefinition } from "../src/lib/questionnaireLegacyProtection.js";

const output = path.resolve(process.argv[2] || fileURLToPath(new URL("../../plylegal-client-portal/test-results/section-order-fixtures", import.meta.url)));
fs.mkdirSync(output, { recursive: true });
for (const [slug, visaType, visaContext] of [["482", "temporary-work", "482"], ["186", "temporary-work", "186"], ["820", "partner", undefined], ["866", "protection", undefined]]) {
  const original = normalizeQuestionnaireDefinition(getBuiltInQuestionnaireDefinition({ visaType, visaContext }));
  let definition = original;
  const move = (source, target) => {
    const sourcePage = definition.pages.find((page) => page.route.endsWith(source));
    const targetPage = definition.pages.find((page) => page.route.endsWith(target));
    if (!sourcePage || !targetPage) throw new Error(`Missing fixture sections: ${source}, ${target}`);
    definition = reorderSidebarSection(definition, sourcePage.id, targetPage.id);
  };
  move("/main-applicant/other", "/main-applicant/details");
  move("/children/child-profile/custody", "/children/child-profile/details");
  move("/non-migrating/member-profile/health", "/non-migrating/member-profile/details");
  move("/all-applicants/character", "/all-applicants/visas");
  definition = assertQuestionnaireDefinitionStructureEditable(original, definition);
  definition = migrateLegacyQuestionnaireDefinition(serializeQuestionnaireDefinitionDoc({ id: definition.id, data: () => definition })).definition;
  fs.writeFileSync(path.join(output, `${slug}.json`), JSON.stringify(definition, null, 2) + "\n");
}
console.log(`Exported four reordered questionnaires to ${output}`);
