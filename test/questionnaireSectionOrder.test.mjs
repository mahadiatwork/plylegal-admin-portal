import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { getBuiltInQuestionnaireDefinition } from "../src/lib/questionnaireBuiltIns.js";
import { assertQuestionnaireDefinitionStructureEditable, normalizeQuestionnaireDefinition, serializeQuestionnaireDefinitionDoc } from "../src/lib/questionnaireDefinitions.js";
import { buildQuestionnaireSidebar, getReorderableSidebarPages, moveSidebarSection, reorderSidebarSection } from "../src/lib/questionnaireNavigation.js";
import { completeAdminQuestionnairePages } from "../src/lib/questionnaireAdminCoverage.js";
import { migrateLegacyQuestionnaireDefinition, getLegacyQuestionnairePublishIssues } from "../src/lib/questionnaireLegacyProtection.js";
import { getIncludedGroupKeys, isDefinitionNavigation } from "../src/lib/questionnaireNavigationModel.js";

const audiences = [
  { visaType: "temporary-work", visaContext: "482" },
  { visaType: "temporary-work", visaContext: "186" },
  { visaType: "partner" },
  { visaType: "protection" },
];
const visible = { isVisible: (page) => !page.metadata?.adminHiddenInProposed };

for (const audience of audiences) {
  test(`standard ${audience.visaContext || audience.visaType} section order survives save, reload and catalog migration`, async (t) => {
    const original = normalizeQuestionnaireDefinition(getBuiltInQuestionnaireDefinition(audience));
    let next = original;
    const before = buildQuestionnaireSidebar(original, visible);
    for (const group of before.entries.filter((entry) => entry.kind === "group")) {
      const pages = getReorderableSidebarPages(next, group.items[0]?.page.id, visible);
      if (pages.length < 2) continue;
      next = reorderSidebarSection(next, pages.at(-1).id, pages[0].id, visible);
      const expected = [pages.at(-1).id, ...pages.slice(0, -1).map((page) => page.id)];
      assert.deepEqual(getReorderableSidebarPages(next, pages[0].id, visible).map((page) => page.id), expected);
    }
    assert.equal(next.navigation.mode, "ordered");
    assert.equal(isDefinitionNavigation(next), false, "reordering does not opt into different coverage or completion rules");
    assert.deepEqual(getIncludedGroupKeys(next), getIncludedGroupKeys(original));
    assert.doesNotThrow(() => assertQuestionnaireDefinitionStructureEditable(original, next));
    assert.deepEqual(getLegacyQuestionnairePublishIssues(next), []);
    const canonical = normalizeQuestionnaireDefinition(next);
    const restored = completeAdminQuestionnairePages(migrateLegacyQuestionnaireDefinition(
      serializeQuestionnaireDefinitionDoc({ id: next.id, data: () => canonical }),
    ).definition);
    assert.deepEqual(restored.navigation, next.navigation);
    assert.deepEqual(buildQuestionnaireSidebar(restored, visible).items.map((item) => item.page.id), buildQuestionnaireSidebar(next, visible).items.map((item) => item.page.id));
    const originalById = new Map(original.pages.map((page) => [page.id, page]));
    for (const { order, ...page } of next.pages) {
      const { order: oldOrder, ...oldPage } = originalById.get(page.id);
      assert.deepEqual(page, oldPage, "only page order changes; answer keys and renderers are preserved");
    }
    const after = buildQuestionnaireSidebar(next, visible);
    for (const workflow of before.items.filter((item) => /\/(start|profile|submit|non-migrating)$/.test(item.page.route))) {
      assert.equal(after.items.findIndex((item) => item.page.id === workflow.page.id), before.items.indexOf(workflow), "workflow steps stay pinned");
    }

    const clientFile = new URL("../../plylegal-client-portal/src/lib/questionnaires/sectionOrder.js", import.meta.url);
    if (!fs.existsSync(clientFile)) return t.skip("client repo not present");
    const client = await import(clientFile.href);
    assert.deepEqual(client.getSectionOrderIssues(next), []);
    assert.deepEqual(client.orderQuestionnaireSections(before.items, restored, (item) => item.page.route).map((item) => item.page.id), after.items.map((item) => item.page.id));
  });
}

test("section moves reject workflow targets and other groups; boundary moves do not opt in", () => {
  const original = getBuiltInQuestionnaireDefinition(audiences[1]);
  const pageAt = (suffix) => original.pages.find((page) => page.route.endsWith(suffix));
  const details = pageAt("/main-applicant/details");
  assert.equal(moveSidebarSection(original, details.id, -1, visible), original);
  for (const target of [pageAt("/profile"), pageAt("/non-migrating"), pageAt("/spouse-partner/details")]) {
    assert.equal(reorderSidebarSection(original, details.id, target.id, visible), original);
  }
  const changed = moveSidebarSection(original, details.id, 1, visible);
  assert.equal(getReorderableSidebarPages(changed, details.id, visible)[1].id, details.id);
  const invalidAnswer = structuredClone(changed);
  invalidAnswer.pages.find((page) => page.id === details.id).questions[0].required = !details.questions[0].required;
  assert.throws(() => assertQuestionnaireDefinitionStructureEditable(original, invalidAnswer), /answer structure is locked/);
});

test("ordered navigation rejects malformed, duplicated and cross-visa routes", () => {
  const source = getBuiltInQuestionnaireDefinition(audiences[0]);
  const route = "/intake/temporary-work/main-applicant/details";
  for (const navigation of [
    { mode: "ordered", sectionOrder: "details" },
    { mode: "ordered", sectionOrder: [route, route] },
    { mode: "ordered", sectionOrder: ["/intake/partner/main-applicant/details"] },
    { mode: "ordered", sectionOrder: ["/intake/temporary-work/submit"] },
    { mode: "ordered", sectionOrder: [route + "?profileId=one"] },
    { mode: "ordered", sectionOrder: [], groups: [] },
  ]) assert.throws(() => normalizeQuestionnaireDefinition({ ...source, navigation }), /navigation/);
});
