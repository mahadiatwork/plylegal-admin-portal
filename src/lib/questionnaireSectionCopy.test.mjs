import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import {
  copySectionToDependents,
  DEPENDENT_SECTION_GROUP_KEYS,
  describeSectionCopyResult,
  getCopiedSectionTitle,
  getSectionCopyTargets,
  isCopyableMainApplicantSection,
} from "./questionnaireSectionCopy.js";
import { getGroupPages, getPageGroupKey } from "./questionnaireNavigationModel.js";
import { normalizeQuestionnaireDefinition } from "./questionnaireDefinitions.js";
import { getRegisteredQuestionnaireRoutes } from "./routes.js";
import { getBuiltInQuestionnaireDefinition } from "./questionnaireBuiltIns.js";
import { migrateLegacyQuestionnaireDefinition } from "./questionnaireLegacyProtection.js";

const builtInRoutes = getRegisteredQuestionnaireRoutes("temporary-work", ["482"]);

function blank(overrides = {}) {
  return {
    id: "questionnaire-copy-test",
    title: "Copy test",
    version: "1.0.0",
    visaType: "temporary-work",
    visaContexts: ["482"],
    status: "draft",
    schemaVersion: 1,
    revision: 0,
    navigation: { mode: "definition", groups: ["main-applicant", "spouse-partner", "children"] },
    pages: [],
    ...overrides,
  };
}

function educationPage(overrides = {}) {
  return {
    id: "main-education",
    title: "Main Applicant's Education",
    route: "/intake/temporary-work/main-applicant/education",
    sectionKey: "main_education",
    completionKey: "temporary-work/main-applicant/education",
    scope: "profile",
    order: 10,
    introBlocks: [{ type: "paragraph", text: "Education for {mainApplicantName}." }],
    metadata: {
      renderer: "dynamic",
      profileRole: "main_applicant",
      builtInPageId: "temporary-work-main-applicant-education",
      storagePath: "temporary_work_education",
      profileSection: "education",
      dynamicParity: "certified",
      legacyCatalogVersion: 7,
      originalTitle: "Education",
      titleTemplate: "Education — {profileName}",
      titleIncludesPerson: true,
      hiddenAnswerKeys: ["legacy_hidden"],
      adminHiddenInProposed: true,
      prefill: [
        { answerKey: "institution", source: "profile", field: "family_name", mode: "always" },
        { answerKey: "has_education", value: "yes", mode: "whenEmpty" },
        { answerKey: "is_main_applicant", value: "yes", mode: "whenEmpty" },
        { answerKey: "removed_elsewhere", value: "x", mode: "whenEmpty" },
      ],
    },
    questions: [
      { id: "heading-1", type: "heading", label: "Education history for {mainApplicantName}" },
      {
        id: "q-has-education",
        answerKey: "has_education",
        label: "Do you have secondary education?",
        type: "radio",
        required: true,
        options: [{ value: "yes", label: "Yes" }, { value: "no", label: "No" }],
      },
      {
        id: "q-institution",
        answerKey: "institution",
        label: "Institution name",
        type: "text",
        required: true,
        visibleIf: [{ field: "has_education", op: "equals", value: "yes" }],
        metadata: { width: "half", crm: { mode: "field", target: "main_contact", module: "Contacts", fieldApiName: "Last_Name", transform: "text", clearPolicy: "preserve_when_empty" } },
      },
      {
        id: "q-history",
        answerKey: "education_history",
        label: "Education history",
        type: "repeater",
        required: false,
        visibleIf: [{ op: "anyOf", value: [{ field: "has_education", op: "equals", value: "yes" }] }],
        metadata: {
          collection: "array",
          validation: { rules: [{ id: "datePartsAllOrNone", field: "date_from_day" }] },
          presentation: {
            addLabel: "Add",
            columns: [
              { key: "institution", label: "Institution" },
              { key: "course_status", label: "Status" },
            ],
          },
          fields: [
            { id: "f-institution", answerKey: "institution", label: "Institution name", type: "text", required: true, metadata: { width: "half" } },
            { id: "f-qualification", answerKey: "qualification", label: "Qualification", type: "select", required: true, options: [{ value: "Secondary", label: "Secondary" }, { value: "Bachelor", label: "Bachelor" }] },
            { id: "f-status", answerKey: "course_status", label: "Status", type: "text", required: false, visibleIf: [{ field: "qualification", op: "equals", value: "Bachelor" }] },
            { id: "f-date-from", answerKey: "date_from", label: "Date from", type: "dateParts", required: false },
          ],
        },
      },
      {
        id: "q-notes",
        answerKey: "notes",
        label: "Notes",
        type: "text",
        required: false,
        followUps: [
          {
            id: "q-notes-extra",
            answerKey: "notes_extra",
            label: "More notes",
            type: "text",
            required: false,
            visibleIf: [{ field: "notes", op: "exists" }],
          },
        ],
      },
    ],
    ...overrides,
  };
}

function withSource(overrides = {}) {
  return blank({ pages: [educationPage(overrides)] });
}

function collectIds(definition) {
  const ids = [];
  const walk = (questions) => (questions || []).forEach((question) => {
    ids.push(question.id);
    walk(question.followUps);
    walk(question.metadata?.fields);
  });
  definition.pages.forEach((page) => walk(page.questions));
  return ids;
}

test("only dynamic Main Applicant content sections are copyable", () => {
  const source = educationPage();
  assert.equal(isCopyableMainApplicantSection(source), true);
  assert.equal(isCopyableMainApplicantSection({ ...source, metadata: { renderer: "legacy", profileRole: "main_applicant" } }), false);
  assert.equal(isCopyableMainApplicantSection({ ...source, metadata: { ...source.metadata, workflowPage: "start" } }), false);
  assert.equal(isCopyableMainApplicantSection({ ...source, route: "/intake/temporary-work/spouse-partner/education", metadata: { renderer: "dynamic", profileRole: "spouse" } }), false);
  assert.equal(getCopiedSectionTitle(source), "Education");
  assert.equal(getCopiedSectionTitle({ ...source, metadata: {}, title: "Main Applicant — Employment" }), "Employment");
});

test("copy targets are the included applicant groups that store answers per person", () => {
  const definition = withSource();
  const targets = getSectionCopyTargets(definition, definition.pages[0]);
  assert.deepEqual(targets.map((target) => target.groupKey), ["spouse-partner", "children"]);
  assert.deepEqual([...DEPENDENT_SECTION_GROUP_KEYS], ["spouse-partner", "children"]);

  // Other Family member pages only support their fixed member model, so they are never offered.
  const withOtherFamily = blank({
    navigation: { mode: "definition", groups: ["main-applicant", "spouse-partner", "children", "non-migrating"] },
    pages: [educationPage()],
  });
  assert.deepEqual(
    getSectionCopyTargets(withOtherFamily, withOtherFamily.pages[0]).map((target) => target.groupKey),
    ["spouse-partner", "children"],
  );
});

test("a copy creates an independent, valid section per dependent group with adapted configuration", () => {
  const source = withSource();
  const before = JSON.parse(JSON.stringify(source));
  const { definition, copied } = copySectionToDependents(source, {
    sourcePageId: "main-education",
    targetGroupKeys: ["spouse-partner", "children"],
    builtInRoutes,
  });

  assert.deepEqual(source, before, "the source definition is not mutated");
  assert.deepEqual(copied.map((item) => item.groupKey), ["spouse-partner", "children"]);
  assert.deepEqual(copied.map((item) => item.replaced), [false, false]);
  assert.match(describeSectionCopyResult(copied), /Spouse \/ Partner › Education/);
  assert.match(describeSectionCopyResult(copied), /Children › Education/);

  assert.doesNotThrow(() => normalizeQuestionnaireDefinition(definition));
  assert.deepEqual(definition.pages.map((page) => page.id), ["main-education", copied[0].pageId, copied[1].pageId]);

  const spouse = getGroupPages(definition, "spouse-partner")[0];
  const child = getGroupPages(definition, "children")[0];
  assert.equal(getPageGroupKey(spouse), "spouse-partner");
  assert.equal(getPageGroupKey(child), "children");
  assert.equal(spouse.metadata.profileRole, "spouse");
  assert.equal(child.metadata.profileRole, "child");
  assert.equal(spouse.scope, "profile");
  assert.equal(child.route, `/intake/temporary-work/children/child-profile/${child.route.split("/").pop()}`);
  assert.equal(spouse.title, "Education");
  assert.equal(child.title, "Education");

  // Source identity metadata never leaks into a copy.
  assert.equal(spouse.metadata.builtInPageId, undefined);
  assert.equal(spouse.metadata.storagePath, undefined);
  assert.equal(spouse.metadata.profileSection, undefined);
  assert.equal(spouse.metadata.dynamicParity, undefined);
  assert.equal(spouse.metadata.adminHiddenInProposed, undefined);
  assert.equal(spouse.metadata.hiddenAnswerKeys, undefined);
  assert.equal(spouse.metadata.titleTemplate, undefined);
  assert.equal(spouse.metadata.renderer, "dynamic");
  assert.equal(spouse.metadata.customSection, true);
  assert.deepEqual(spouse.metadata.copiedFrom, { pageId: "main-education", title: "Main Applicant's Education", groupKey: "main-applicant" });

  // Questions keep labels/options/required and the presentation, but get new ids and page-level keys.
  const byLabel = (questions, label) => questions.find((question) => question.label === label);
  const sourceInstitution = byLabel(source.pages[0].questions, "Institution name");
  const spouseInstitution = byLabel(spouse.questions, "Institution name");
  assert.notEqual(spouseInstitution.id, sourceInstitution.id);
  assert.notEqual(spouseInstitution.answerKey, sourceInstitution.answerKey);
  assert.equal(spouseInstitution.required, true);
  assert.equal(spouseInstitution.metadata.width, "half");
  assert.deepEqual(spouseInstitution.metadata.crm, { mode: "portal_only", target: "portal_only" }, "main applicant Contact mappings are not copied");

  const spouseRadio = spouse.questions.find((question) => question.type === "radio");
  assert.deepEqual(spouseRadio.options, [{ value: "yes", label: "Yes" }, { value: "no", label: "No" }]);
  assert.deepEqual(spouseInstitution.visibleIf, [{ field: spouseRadio.answerKey, op: "equals", value: "yes" }], "conditions point at the copied answer key");

  const spouseRepeater = spouse.questions.find((question) => question.type === "repeater");
  assert.deepEqual(spouseRepeater.visibleIf, [{ op: "anyOf", value: [{ field: spouseRadio.answerKey, op: "equals", value: "yes" }] }]);
  assert.deepEqual(spouseRepeater.metadata.presentation.columns.map((column) => column.key), ["institution", "course_status"]);
  assert.deepEqual(spouseRepeater.metadata.fields.map((field) => field.answerKey), ["institution", "qualification", "course_status", "date_from"], "popup field answer keys stay scoped to the repeater");
  assert.notEqual(spouseRepeater.metadata.fields[0].id, source.pages[0].questions[3].metadata.fields[0].id);
  assert.deepEqual(spouseRepeater.metadata.fields[2].visibleIf, [{ field: "qualification", op: "equals", value: "Bachelor" }]);

  const spouseNotes = byLabel(spouse.questions, "Notes");
  const sourceNotes = byLabel(source.pages[0].questions, "Notes");
  assert.equal(spouseNotes.followUps[0].answerKey.startsWith(spouse.sectionKey), true);
  assert.deepEqual(spouseNotes.followUps[0].visibleIf, [{ field: spouseNotes.answerKey, op: "exists" }]);

  // Prefill adapts to the destination person and drops main-applicant identity defaults.
  assert.deepEqual(spouse.metadata.prefill, [
    { answerKey: spouseInstitution.answerKey, source: "profile", field: "family_name", mode: "always" },
    { answerKey: spouseRadio.answerKey, value: "yes", mode: "whenEmpty" },
  ]);
  assert.ok(!spouse.metadata.prefill.some((rule) => rule.answerKey.includes("is_main_applicant")), "main applicant identity defaults are dropped");
  assert.ok(!spouse.metadata.prefill.some((rule) => rule.answerKey.includes("removed_elsewhere")), "prefill rules for missing answers are dropped");

  // Wording tokens are adapted; ids stay unique across the whole definition.
  assert.equal(spouse.questions[0].label, "Education history for {profileName}");
  assert.equal(spouse.introBlocks[0].text, "Education for {profileName}.");
  const ids = collectIds(definition);
  assert.equal(new Set(ids).size, ids.length);
  assert.notEqual(byLabel(source.pages[0].questions, "Education history").answerKey, spouseRepeater.answerKey);

  // Copies are independent of each other and of the source.
  const edited = JSON.parse(JSON.stringify(definition));
  edited.pages.find((page) => page.id === spouse.id).questions[1].label = "Changed only in the spouse copy";
  assert.equal(
    definition.pages.find((page) => page.id === child.id).questions[1].label,
    "Do you have secondary education?",
    "editing one copy does not change another",
  );
  assert.equal(source.pages[0].questions[1].label, "Do you have secondary education?", "editing a copy does not change the source");
});

test("copying again replaces the existing configuration while preserving its identity and answer keys", () => {
  const first = copySectionToDependents(withSource(), {
    sourcePageId: "main-education",
    targetGroupKeys: ["spouse-partner"],
    builtInRoutes,
  });
  const spouseBefore = getGroupPages(first.definition, "spouse-partner")[0];
  const keysBefore = spouseBefore.questions.map((question) => question.answerKey);
  const idsBefore = spouseBefore.questions.map((question) => question.id);

  // A later copy is confirmed as a replacement of that section.
  const second = copySectionToDependents(first.definition, {
    sourcePageId: "main-education",
    targetGroupKeys: ["spouse-partner"],
    replacePageIds: [spouseBefore.id],
    builtInRoutes,
  });
  const spouseAfter = getGroupPages(second.definition, "spouse-partner")[0];

  assert.equal(second.copied[0].replaced, true);
  assert.equal(second.definition.pages.filter((page) => getPageGroupKey(page) === "spouse-partner").length, 1);
  assert.equal(spouseAfter.id, spouseBefore.id);
  assert.equal(spouseAfter.route, spouseBefore.route);
  assert.equal(spouseAfter.sectionKey, spouseBefore.sectionKey);
  assert.equal(spouseAfter.completionKey, spouseBefore.completionKey);
  assert.equal(spouseAfter.order, spouseBefore.order);
  assert.deepEqual(spouseAfter.questions.map((question) => question.answerKey), keysBefore, "stored answers stay attached after replacement");
  assert.deepEqual(spouseAfter.questions.map((question) => question.id), idsBefore, "the target's question ids are preserved");
  assert.equal(spouseAfter.questions.length, spouseBefore.questions.length);

  // The count/route stay valid for the server.
  assert.doesNotThrow(() => normalizeQuestionnaireDefinition(second.definition));
  const targets = getSectionCopyTargets(second.definition, second.definition.pages[0]);
  assert.equal(targets.find((target) => target.groupKey === "spouse-partner").existing.replaceable, true);
});

test("replacement requires explicit confirmation and never rewrites a built-in legacy target", () => {
  const first = copySectionToDependents(withSource(), {
    sourcePageId: "main-education",
    targetGroupKeys: ["spouse-partner"],
    builtInRoutes,
  });
  const spouse = getGroupPages(first.definition, "spouse-partner")[0];
  assert.throws(
    () => copySectionToDependents(first.definition, { sourcePageId: "main-education", targetGroupKeys: ["spouse-partner"], builtInRoutes }),
    /Confirm replacing/,
  );

  const legacyTarget = {
    id: "builtin-spouse-education",
    title: "Education",
    route: "/intake/temporary-work/spouse-partner/education",
    sectionKey: "education",
    completionKey: "temporary-work/spouse-partner/education",
    scope: "profile",
    order: 20,
    introBlocks: [],
    metadata: { renderer: "legacy", builtInPageId: "temporary-work-spouse-partner-education", profileRole: "spouse" },
    questions: [{ id: "legacy-q", answerKey: "legacy_q", label: "Legacy", type: "text" }],
  };
  const withLegacy = blank({ pages: [educationPage(), legacyTarget] });
  assert.throws(
    () => copySectionToDependents(withLegacy, { sourcePageId: "main-education", targetGroupKeys: ["spouse-partner"], builtInRoutes }),
    /built-in section .* cannot be replaced/i,
  );
  assert.throws(
    () => copySectionToDependents(withLegacy, { sourcePageId: "main-education", targetGroupKeys: ["spouse-partner"], replacePageIds: [legacyTarget.id], builtInRoutes }),
    /cannot be replaced/i,
  );
  const targets = getSectionCopyTargets(withLegacy, withLegacy.pages[0]);
  assert.equal(targets.find((target) => target.groupKey === "spouse-partner").existing.replaceable, false);
});

test("a copy cannot be sent to an excluded group and legacy sources are rejected", () => {
  const excluded = blank({ navigation: { mode: "definition", groups: ["main-applicant"] }, pages: [educationPage()] });
  assert.throws(
    () => copySectionToDependents(excluded, { sourcePageId: "main-education", targetGroupKeys: ["children"], builtInRoutes }),
    /not included/,
  );

  const legacy = blank({ pages: [{ ...educationPage(), metadata: { renderer: "legacy", builtInPageId: "x", profileRole: "main_applicant" } }] });
  assert.throws(
    () => copySectionToDependents(legacy, { sourcePageId: "main-education", targetGroupKeys: ["spouse-partner"], builtInRoutes }),
    /Only dynamic Main Applicant/,
  );
  assert.throws(() => copySectionToDependents(blank(), { sourcePageId: "missing", targetGroupKeys: ["spouse-partner"] }), /Choose a Main Applicant section/);
  assert.throws(() => copySectionToDependents(withSource(), { sourcePageId: "main-education", targetGroupKeys: [] }), /at least one dependent group/);
});

test("profile_record CRM mappings survive when the destination is free", () => {
  const source = withSource();
  source.pages[0].questions[2].metadata.crm = {
    mode: "field",
    target: "profile_record",
    module: "Partner_Dependents",
    fieldApiName: "Email",
    transform: "text",
    clearPolicy: "preserve_when_empty",
  };
  const { definition } = copySectionToDependents(source, { sourcePageId: "main-education", targetGroupKeys: ["spouse-partner"], builtInRoutes });
  const spouse = getGroupPages(definition, "spouse-partner")[0];
  assert.equal(spouse.questions[2].metadata.crm.target, "profile_record");
  assert.doesNotThrow(() => normalizeQuestionnaireDefinition(definition));
});

function saveAndReload(definition) {
  return migrateLegacyQuestionnaireDefinition(
    normalizeQuestionnaireDefinition(JSON.parse(JSON.stringify(definition))),
  ).definition;
}

function assertRetainedQuestionIdentity(before, after) {
  for (const question of after) {
    if (!question.answerKey) continue;
    const previous = before.find((candidate) => candidate.answerKey === question.answerKey);
    if (!previous) continue;
    assert.equal(question.id, previous.id, `${question.answerKey}: existing question id`);
    if (previous.parts) assert.deepEqual(question.parts, previous.parts, `${question.answerKey}: stored date fields`);
    assertRetainedQuestionIdentity(previous.followUps || [], question.followUps || []);
    assertRetainedQuestionIdentity(previous.metadata?.fields || [], question.metadata?.fields || []);
  }
}

test("replacing built-in Details retains the destination storage and existing field identities after reload", () => {
  const original = getBuiltInQuestionnaireDefinition({ visaType: "temporary-work", visaContext: "482" });
  const source = original.pages.find((page) => page.id === "temporary-work-main-applicant-details");
  const destinations = ["temporary-work-spouse-partner-details", "temporary-work-children-child-profile-details"];
  const result = copySectionToDependents(original, {
    sourcePageId: source.id,
    targetGroupKeys: ["spouse-partner", "children"],
    replacePageIds: destinations,
    builtInRoutes,
  });
  const reloaded = saveAndReload(result.definition);
  assert.equal(reloaded.pages.length, original.pages.length);
  for (const id of destinations) {
    const before = original.pages.find((page) => page.id === id);
    const after = reloaded.pages.find((page) => page.id === id);
    for (const key of ["id", "route", "sectionKey", "completionKey", "order"]) assert.equal(after[key], before[key]);
    for (const key of ["builtInPageId", "storagePath", "profileSection", "dynamicParity", "customSection"]) {
      assert.equal(after.metadata[key], before.metadata[key], `${id}: ${key}`);
    }
    assert.equal(after.questions.find((question) => question.answerKey === "family_name")?.id,
      before.questions.find((question) => question.answerKey === "family_name").id);
    assertRetainedQuestionIdentity(before.questions, after.questions);
  }
  assert.deepEqual(reloaded.pages.find((page) => page.id === source.id), source, "the source stays unchanged");
});

test("first replacement of a custom section reuses matching fields and reserves unrelated saved keys", () => {
  const source = educationPage();
  const target = {
    id: "spouse-education", title: "Education", route: "/intake/temporary-work/spouse-partner/education-custom",
    sectionKey: "spouse_education", completionKey: "temporary-work/spouse-partner/education-custom", scope: "profile", order: 20,
    metadata: { customSection: true, profileRole: "spouse" },
    questions: [
      { id: "existing-institution", answerKey: "institution", label: "School", type: "text" },
      { id: "existing-notes", answerKey: "spouse_education_notes", label: "Unrelated saved answer", type: "text" },
      {
        id: "existing-history", answerKey: "education_history", label: "Studies", type: "repeater",
        metadata: { collection: "array", fields: [
          { id: "existing-row-institution", answerKey: "institution", label: "School", type: "text" },
          { id: "existing-row-date", answerKey: "date_from", label: "Started", type: "dateParts",
            parts: { day: "started_day", month: "started_month", year: "started_year" } },
        ] },
      },
    ],
  };
  const result = copySectionToDependents(blank({ pages: [source, target] }), {
    sourcePageId: source.id, targetGroupKeys: ["spouse-partner"], replacePageIds: [target.id], builtInRoutes,
  });
  const after = saveAndReload(result.definition).pages.find((page) => page.id === target.id);
  assert.equal(after.questions.find((question) => question.label === "Institution name").answerKey, "institution");
  assert.equal(after.questions.find((question) => question.label === "Notes").answerKey, "spouse_education_notes_2",
    "a new question must not claim another question's stored answer");
  const history = after.questions.find((question) => question.answerKey === "education_history");
  assert.equal(history.metadata.validation.rules[0].field, "started_day", "row validators follow the destination's date fields");
  assertRetainedQuestionIdentity(target.questions, after.questions);
});

test("built-in dependent sections are matched by stable identity even when their titles differ", () => {
  const original = getBuiltInQuestionnaireDefinition({ visaType: "temporary-work", visaContext: "482" });
  const source = original.pages.find((page) => page.id === "temporary-work-main-applicant-identity");
  const spouse = original.pages.find((page) => page.id === "temporary-work-spouse-partner-identity");
  assert.notEqual(source.title, spouse.title);
  for (const renamed of [false, true]) {
    const definition = structuredClone(original);
    const destination = definition.pages.find((page) => page.id === spouse.id);
    if (renamed) {
      destination.title = "Travel documents";
      destination.metadata.originalTitle = "Previously renamed documents";
      // Older definitions can still be matched using their stable built-in routes.
      delete destination.metadata.profileSection;
    }
    const targets = getSectionCopyTargets(definition, source);
    assert.equal(targets.find((target) => target.groupKey === "spouse-partner").existing?.id, spouse.id);
    assert.throws(() => copySectionToDependents(definition, {
      sourcePageId: source.id, targetGroupKeys: ["spouse-partner"], builtInRoutes,
    }), /Confirm replacing/);
    const result = copySectionToDependents(definition, {
      sourcePageId: source.id, targetGroupKeys: ["spouse-partner"], replacePageIds: [spouse.id], builtInRoutes,
    });
    assert.equal(result.copied[0].replaced, true);
    assert.equal(saveAndReload(result.definition).pages.length, original.pages.length, "no duplicate Identity section");
    destination.metadata.renderer = "legacy";
    assert.equal(getSectionCopyTargets(definition, source).find((target) => target.groupKey === "spouse-partner").existing.replaceable, false);
    assert.throws(() => copySectionToDependents(definition, {
      sourcePageId: source.id, targetGroupKeys: ["spouse-partner"], replacePageIds: [spouse.id], builtInRoutes,
    }), /cannot be replaced/);
  }
});

function dateSectionDefinition() {
  return blank({ pages: [{
    id: "main-dates", title: "Dates", route: "/intake/temporary-work/main-applicant/custom-dates",
    sectionKey: "main_dates", completionKey: "temporary-work/main-applicant/custom-dates", scope: "profile", order: 1,
    metadata: { prefill: [{ answerKey: "date_from_day", source: "profile", field: "birth_day", mode: "whenEmpty" }] },
    questions: [
      { id: "start-date", answerKey: "date_from", type: "dateParts", label: "Start date", required: false,
        parts: { day: "date_from_day", month: "date_from_month", year: "date_from_year" },
        metadata: { validation: { rules: [{ id: "datePartsAllOrNone", field: "date_from_day" }] } } },
      { id: "end-date", answerKey: "date_to", type: "dateParts", label: "End date", required: false,
        visibleIf: [{ field: "has_dates", op: "equals", value: "yes" }],
        metadata: { validation: { rules: [{ id: "datePartsAllOrNone", field: "date_to_day" }] } } },
      { id: "dates-heading", type: "heading", label: "Dates supplied", visibleIf: [{ field: "has_dates", op: "equals", value: "yes" }] },
      { id: "date-history", answerKey: "history", type: "repeater", label: "Previous dates", metadata: {
        collection: "array", validation: { rules: [{ id: "datePartsAllOrNone", field: "date_from_day" }] },
        fields: [{ id: "row-date", answerKey: "date_from", type: "dateParts", label: "Previous start" }],
      } },
      { id: "has-dates", answerKey: "has_dates", type: "yesNo", label: "Include an end date?" },
    ],
  }] });
}

test("date-part storage, conditions, validation and prefill use the same mapped fields", () => {
  const source = dateSectionDefinition();
  const result = copySectionToDependents(source, { sourcePageId: "main-dates", targetGroupKeys: ["spouse-partner"], builtInRoutes });
  const spouse = saveAndReload(result.definition).pages.at(-1);
  const [start, end, heading, history] = spouse.questions;
  assert.equal(start.parts.day, `${start.answerKey}_day`);
  assert.equal(start.metadata.validation.rules[0].field, start.parts.day);
  assert.equal(end.metadata.validation.rules[0].field, `${end.answerKey}_day`);
  assert.equal(end.visibleIf[0].field, spouse.questions[4].answerKey);
  assert.equal(heading.visibleIf[0].field, spouse.questions[4].answerKey);
  assert.equal(spouse.metadata.prefill[0].answerKey, start.parts.day);
  assert.equal(history.metadata.validation.rules[0].field, "date_from_day", "row fields do not use the page's namespace");
  const repeated = saveAndReload(copySectionToDependents(result.definition, {
    sourcePageId: "main-dates", targetGroupKeys: ["spouse-partner"], replacePageIds: [spouse.id], builtInRoutes,
  }).definition).pages.at(-1);
  assert.deepEqual(repeated.questions.map((question) => question.parts), spouse.questions.map((question) => question.parts));
});

test("copies preserve old explicit date fields and remap conditional labels", () => {
  const source = dateSectionDefinition();
  source.pages[0].questions[0].metadata.labelByValue = { field: "date_from_year", labels: { 2020: "Started in 2020" } };
  const first = copySectionToDependents(source, { sourcePageId: "main-dates", targetGroupKeys: ["spouse-partner"], builtInRoutes });
  const target = first.definition.pages.at(-1);
  // Copies made before date parts were namespaced already store these explicit names.
  target.questions[0].parts = { day: "old_day", month: "old_month", year: "old_year" };
  const result = saveAndReload(copySectionToDependents(first.definition, {
    sourcePageId: "main-dates", targetGroupKeys: ["spouse-partner"], replacePageIds: [target.id], builtInRoutes,
  }).definition).pages.at(-1);
  assert.deepEqual(result.questions[0].parts, target.questions[0].parts);
  assert.equal(result.questions[0].metadata.validation.rules[0].field, "old_day");
  assert.equal(result.questions[0].metadata.labelByValue.field, "old_year");
  assert.equal(result.metadata.prefill[0].answerKey, "old_day");
});

test("the client can read existing dependent answers and validate copied dates after save/reload", async (t) => {
  const clientFile = new URL("../../../plylegal-client-portal/src/lib/questionnaires/answers.js", import.meta.url);
  if (!fs.existsSync(clientFile)) return t.skip("client repo not present");
  const client = await import(clientFile.href);
  const original = getBuiltInQuestionnaireDefinition({ visaType: "temporary-work", visaContext: "482" });
  const result = saveAndReload(copySectionToDependents(original, {
    sourcePageId: "temporary-work-main-applicant-details", targetGroupKeys: ["spouse-partner", "children"],
    replacePageIds: ["temporary-work-spouse-partner-details", "temporary-work-children-child-profile-details"], builtInRoutes,
  }).definition);
  const draft = {
    profiles: [
      { id: "main", relationship: "main_applicant", family_name: "Main", birth_day: "1", birth_month: "2", birth_year: "1980" },
      { id: "spouse", relationship: "spouse", family_name: "Spouse", birth_day: "12", birth_month: "3", birth_year: "1985" },
      { id: "child", relationship: "child", family_name: "Child", birth_day: "15", birth_month: "4", birth_year: "2015" },
    ],
    profiles_data: {
      spouse: { details: { family_name: "Spouse", marital_status: "Married", preferred_names: "Retained unused answer" } },
      child: { details: { family_name: "Child", city_of_birth: "Sydney" } },
    },
  };
  for (const [id, pageId] of [["spouse", "temporary-work-spouse-partner-details"], ["child", "temporary-work-children-child-profile-details"]]) {
    const page = result.pages.find((page) => page.id === pageId);
    assert.deepEqual(client.getQuestionnairePageStorageTarget(page, id), { type: "profile", profileId: id, sectionKey: "details" });
    const saved = client.getQuestionnairePageSavedValues(draft, page, id);
    assert.deepEqual(saved, draft.profiles_data[id].details);
    const prefilled = client.applyQuestionnairePagePrefill(page, saved, { draft, profileId: id });
    assert.equal(prefilled.birth_year, draft.profiles.find((profile) => profile.id === id).birth_year);
    assert.equal(prefilled.family_name, draft.profiles.find((profile) => profile.id === id).family_name);
    const storage = client.preserveUnmanagedAnswers(saved, client.getQuestionnairePageStorageValues(page, prefilled, draft));
    assert.deepEqual(Object.fromEntries(Object.keys(saved).map((key) => [key, storage[key]])), saved);
  }
  const dates = saveAndReload(copySectionToDependents(dateSectionDefinition(), {
    sourcePageId: "main-dates", targetGroupKeys: ["spouse-partner"], builtInRoutes,
  }).definition).pages.at(-1);
  const [start, , , history] = dates.questions;
  const partial = { [start.parts.day]: "15", [history.answerKey]: [{ date_from_day: "10" }] };
  assert.deepEqual(client.getQuestionnairePageValidationIssues(dates, partial).map((issue) => issue.fieldName),
    [start.parts.day, `${history.answerKey}.0.date_from_day`]);
  assert.deepEqual(client.getQuestionnairePageValidationIssues(dates, {
    [start.parts.day]: "15", [start.parts.month]: "2", [start.parts.year]: "2020",
    [history.answerKey]: [{ date_from_day: "10", date_from_month: "3", date_from_year: "2018" }],
  }), []);
});
