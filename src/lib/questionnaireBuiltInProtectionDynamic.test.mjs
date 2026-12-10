import test from "node:test";
import assert from "node:assert/strict";
import { questionnaireBuiltInTemplates } from "./questionnaireBuiltIns.js";
import { hydrateLegacyQuestionnaireDefinition } from "./questionnaireLegacyProtection.js";
import { PROTECTION_TRAVEL_HISTORY_ROUTE } from "./questionnaireBuiltInProtectionDynamic.js";

const protection = questionnaireBuiltInTemplates.find((item) => item.visaType === "protection");
const travelPage = (definition) => definition.pages.find((page) => page.route === PROTECTION_TRAVEL_HISTORY_ROUTE);
const repeater = (page) => page.questions.find((question) => question.type === "repeater");

test("Protection Travel History is promoted and records can cover several applicants", () => {
  const page = travelPage(protection);
  assert.equal(page.metadata.renderer, undefined);
  assert.equal(page.metadata.dynamicParity, "certified");
  const fields = repeater(page).metadata.fields;
  assert.equal(fields[0].answerKey, "applicant_ids");
  assert.equal(fields[0].optionsSource, "applicantIds");
  assert.equal(fields[0].metadata.collection, "multi-select-array");
});

test("saved answer keys are unchanged so existing client answers keep loading", () => {
  const page = travelPage(protection);
  assert.equal(repeater(page).answerKey, "main_applicant_travel_history");
  assert.equal(page.metadata.storagePath, "protection_travel");
  const keys = repeater(page).metadata.fields.map((field) => field.answerKey);
  for (const key of ["country", "is_current_location", "reason_for_being", "other_reason_details", "legal_status", "arrival_date", "arrival_city", "intended_departure_date"]) {
    assert.ok(keys.includes(key), `${key} must still exist`);
  }
});

test("broken wording from the old page is fixed", () => {
  const fields = repeater(travelPage(protection)).metadata.fields;
  const byKey = Object.fromEntries(fields.map((field) => [field.answerKey, field]));
  assert.equal(byKey.is_current_location.label, "Is this applicant's current location?");
  assert.equal(byKey.intended_departure_date.label, "Departure Date");
  assert.equal(byKey.intended_departure_date.metadata.fieldGroup.label, "Departure Date");
  assert.ok(fields.every((field) => !/\*\s*$/.test(field.label)), "no stray asterisks in labels");
});

test("the old page's rules are kept as data", () => {
  const question = repeater(travelPage(protection));
  const ids = question.validation.rules.map((rule) => rule.id);
  assert.deepEqual(ids, ["datePartsAllOrNone", "requiredWhenEquals", "dateToNotBeforeDateFrom"]);
  const status = question.metadata.fields.find((field) => field.answerKey === "is_current_location");
  assert.equal(status.defaultValue, "no");
  const hasTravel = travelPage(protection).questions.find((item) => item.answerKey === "has_travel_history");
  assert.equal(hasTravel.defaultValue, "yes");
  assert.equal(hasTravel.metadata.storageOnly, true);
  const arrival = question.metadata.fields.find((field) => field.answerKey === "arrival_date");
  assert.deepEqual(arrival.metadata.dateFormat, { day: "number", month: "number" });
});

test("every other Protection page stays on the legacy renderer", () => {
  const others = protection.pages.filter((page) => page.route !== PROTECTION_TRAVEL_HISTORY_ROUTE && page.metadata?.renderer === "legacy");
  assert.ok(others.length >= 25);
  assert.equal(protection.pages.filter((page) => page.metadata?.dynamicParity === "certified").length, 1);
});

test("a saved legacy copy is promoted without losing the owner's wording", () => {
  const saved = structuredClone(protection);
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

test("482 and 186 are untouched", () => {
  const roundTrip = questionnaireBuiltInTemplates.filter((item) => item.visaType === "temporary-work");
  assert.equal(roundTrip.length, 2);
  assert.ok(roundTrip.every((item) => item.pages.every((page) => page.route.startsWith("/intake/temporary-work"))));
});
