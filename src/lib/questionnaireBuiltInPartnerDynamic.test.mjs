import test from "node:test";
import assert from "node:assert/strict";
import { questionnaireBuiltInTemplates } from "./questionnaireBuiltIns.js";
import { hydrateLegacyQuestionnaireDefinition } from "./questionnaireLegacyProtection.js";
import { PARTNER_TRAVEL_HISTORY_ROUTE } from "./questionnaireBuiltInPartnerDynamic.js";
import { sharedTemporaryWorkRoutes } from "./questionnaireBuiltInSharedTemporaryWork.js";

const partner = questionnaireBuiltInTemplates.find((item) => item.visaType === "partner");
const travelPage = (definition) => definition.pages.find((page) => page.route === PARTNER_TRAVEL_HISTORY_ROUTE);
const repeater = (page) => page.questions.find((question) => question.type === "repeater");

test("Partner Travel History is promoted and records can cover several applicants", () => {
  const page = travelPage(partner);
  assert.equal(page.metadata.renderer, undefined);
  assert.equal(page.metadata.dynamicParity, "certified");
  const fields = repeater(page).metadata.fields;
  assert.equal(fields[0].answerKey, "applicant_ids");
  assert.equal(fields[0].optionsSource, "applicantIds");
  assert.equal(fields[0].metadata.collection, "multi-select-array");
});

test("saved answer keys are unchanged so existing client answers keep loading", () => {
  const page = travelPage(partner);
  assert.equal(repeater(page).answerKey, "travel_history");
  assert.ok(page.questions.some((question) => question.answerKey === "has_travel_history"));
  assert.equal(page.metadata.storagePath, "partner_travel");
  assert.deepEqual(repeater(page).visibleIf, [{ field: "has_travel_history", op: "equals", value: "yes" }]);
  const keys = repeater(page).metadata.fields.map((field) => field.answerKey);
  for (const key of ["country", "is_current_location", "reason_for_visit", "other_reason_details", "legal_status", "date_arrived", "departure"]) {
    assert.ok(keys.includes(key), `${key} must still exist`);
  }
});

test("broken wording from the old page is fixed", () => {
  const fields = repeater(travelPage(partner)).metadata.fields;
  const byKey = Object.fromEntries(fields.map((field) => [field.answerKey, field]));
  assert.equal(byKey.is_current_location.label, "Is this applicant's current location?");
  assert.equal(byKey.departure.label, "Departure Date");
  assert.equal(byKey.departure.metadata.fieldGroup.label, "Departure Date");
});

test("dates keep the old page's storage format", () => {
  const arrival = repeater(travelPage(partner)).metadata.fields.find((field) => field.answerKey === "date_arrived");
  assert.deepEqual(arrival.metadata.dateFormat, { day: "padded", month: "name" });
});

test("every other Partner page stays on the legacy renderer", () => {
  assert.equal(partner.pages.filter((page) => page.metadata?.dynamicParity === "certified").length, 15);
  const rebuilt = [PARTNER_TRAVEL_HISTORY_ROUTE, ...sharedTemporaryWorkRoutes("partner")];
  assert.ok(partner.pages.filter((page) => !rebuilt.includes(page.route) && page.metadata?.renderer === "legacy").length >= 31);
});

test("a saved legacy copy is promoted without losing the owner's wording", () => {
  const saved = structuredClone(partner);
  const page = travelPage(saved);
  page.metadata = { ...page.metadata, renderer: "legacy" };
  delete page.metadata.dynamicParity;
  page.title = "Travel history (owner wording)";
  repeater(page).metadata.fields = repeater(page).metadata.fields.filter((field) => field.answerKey !== "applicant_ids");
  const hydrated = travelPage(hydrateLegacyQuestionnaireDefinition(saved));
  assert.equal(hydrated.metadata.renderer, undefined);
  assert.equal(hydrated.title, "Travel history (owner wording)");
  assert.equal(repeater(hydrated).metadata.fields[0].answerKey, "applicant_ids");
});

test("Partner Main Applicant Other Names requires the Chinese code and Russian names once Yes is chosen", () => {
  const partner = questionnaireBuiltInTemplates.find((item) => item.id === "built-in-partner");
  const page = partner.pages.find((item) => item.route === "/intake/partner/main-applicant/other");
  assert.equal(page.metadata.dynamicParity, "certified");
  const byKey = Object.fromEntries(page.questions.filter((question) => question.answerKey).map((question) => [question.answerKey, question]));
  for (const key of ["chinese_code", "patronymic_family_name", "patronymic_given_names"]) assert.equal(byKey[key].required, true, key);
  assert.equal(byKey.prev_dobs.metadata.fields[0].type, "dateParts");
  assert.equal(byKey.has_prev_dob.defaultValue, "no");
});

test("Partner Main Applicant Education has correct date labels, institution section and start-on-No default", () => {
  const partner = questionnaireBuiltInTemplates.find((item) => item.id === "built-in-partner");
  const page = partner.pages.find((item) => item.route === "/intake/partner/main-applicant/education");
  assert.equal(page.metadata.dynamicParity, "certified");
  const byKey = Object.fromEntries(page.questions.filter((question) => question.answerKey).map((question) => [question.answerKey, question]));
  assert.equal(byKey.has_secondary_education.defaultValue, "no");
  assert.deepEqual(byKey.education_history.visibleIf, [{ field: "has_secondary_education", op: "equals", value: "yes" }]);
  const fields = Object.fromEntries(byKey.education_history.metadata.fields.map((field) => [field.answerKey, field]));
  assert.equal(fields.date_from.label, "Date From");
  assert.equal(fields.date_to.label, "Date To (leave blank if ongoing)");
  assert.equal(fields.date_from.required, true);
  assert.equal(fields.date_to.required, false);
  assert.equal(fields.institution_name.metadata.group, "Institution Details");
  assert.equal(byKey.education_history.metadata.presentation.columns[3].format, "yearFromDateParts");
});

test("Partner Main Applicant Language starts on No, with the old list headings and test date formats", () => {
  const partner = questionnaireBuiltInTemplates.find((item) => item.id === "built-in-partner");
  const page = partner.pages.find((item) => item.route === "/intake/partner/main-applicant/language");
  assert.equal(page.metadata.dynamicParity, "certified");
  const byKey = Object.fromEntries(page.questions.filter((question) => question.answerKey).map((question) => [question.answerKey, question]));
  for (const key of ["is_english_main_language", "has_english_test", "studied_in_english"]) assert.equal(byKey[key].defaultValue, "no", key);
  assert.equal(byKey.languages.label, "Languages Used");
  assert.equal(byKey.english_tests.label, "English Test Results");
  assert.deepEqual(byKey.languages.visibleIf, [{ field: "is_english_main_language", op: "equals", value: "no" }]);
  const date = byKey.english_tests.metadata.fields.find((field) => field.answerKey === "date");
  assert.deepEqual(date.metadata.dateFormat, { day: "padded", month: "name" });
  const proficiency = byKey.languages.metadata.fields.find((field) => field.answerKey === "proficiency");
  assert.deepEqual(proficiency.options.map((option) => option.value), ["Basic", "Intermediate", "Proficient", "Fluent/Native"]);
});
