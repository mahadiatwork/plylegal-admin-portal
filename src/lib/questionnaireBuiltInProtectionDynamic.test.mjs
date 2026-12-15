import test from "node:test";
import assert from "node:assert/strict";
import { questionnaireBuiltInTemplates } from "./questionnaireBuiltIns.js";
import { hydrateLegacyQuestionnaireDefinition } from "./questionnaireLegacyProtection.js";
import { PROTECTION_TRAVEL_HISTORY_ROUTE, PROTECTION_FUTURE_TRAVEL_ROUTE, PROTECTION_SPOUSE_DETAILS_ROUTE } from "./questionnaireBuiltInProtectionDynamic.js";
import { sharedTemporaryWorkRoutes } from "./questionnaireBuiltInSharedTemporaryWork.js";
import { getQuestionnaireDefinitionIssues } from "./questionnaireDefinitions.js";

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
  const rebuilt = [PROTECTION_TRAVEL_HISTORY_ROUTE, PROTECTION_FUTURE_TRAVEL_ROUTE, PROTECTION_SPOUSE_DETAILS_ROUTE, ...sharedTemporaryWorkRoutes("protection")];
  const others = protection.pages.filter((page) => !rebuilt.includes(page.route) && page.metadata?.renderer === "legacy");
  assert.ok(others.length >= 3);
  assert.equal(protection.pages.filter((page) => page.metadata?.dynamicParity === "certified").length, 29);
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

const futurePage = (definition) => definition.pages.find((page) => page.route === PROTECTION_FUTURE_TRAVEL_ROUTE);

test("Protection Future Travel is promoted and records can cover several applicants", () => {
  const page = futurePage(protection);
  assert.equal(page.metadata.renderer, undefined);
  assert.equal(page.metadata.dynamicParity, "certified");
  const fields = repeater(page).metadata.fields;
  assert.equal(fields[0].answerKey, "applicant_ids");
  assert.equal(fields[0].optionsSource, "applicantIds");
  assert.equal(fields[0].metadata.collection, "multi-select-array");
});

test("Future Travel keeps its saved answer keys and storage path", () => {
  const page = futurePage(protection);
  assert.equal(page.metadata.storagePath, "protection_future_travel");
  assert.equal(page.questions[0].answerKey, "has_future_travel");
  assert.equal(repeater(page).answerKey, "main_applicant_future_travel");
  const keys = repeater(page).metadata.fields.map((field) => field.answerKey);
  for (const key of ["travel_start_date", "departure_country", "departure_city", "flight_vessel_number", "intended_arrival_date", "arrival_country", "arrival_city", "reason_for_travel", "other_reason_details"]) {
    assert.ok(keys.includes(key), `${key} must still exist`);
  }
});

test("Future Travel wording has no missing names or stray asterisks", () => {
  const page = futurePage(protection);
  assert.equal(page.questions[0].label, "Does any applicant have any proposed or booked travel to any country?");
  const fields = repeater(page).metadata.fields;
  assert.ok(fields.every((field) => !/\*\s*$/.test(field.label)));
  const byKey = Object.fromEntries(fields.map((field) => [field.answerKey, field]));
  assert.equal(byKey.departure_country.label, "Country departing from");
  assert.equal(byKey.arrival_country.label, "Country arriving in");
  assert.equal(byKey.travel_start_date.metadata.fieldGroup.label, "Travel Start Date");
});

test("Future Travel keeps the old page's rules as data", () => {
  const page = futurePage(protection);
  assert.equal(page.questions[0].defaultValue, "no");
  const records = repeater(page);
  assert.deepEqual(records.visibleIf, [{ field: "has_future_travel", op: "equals", value: "yes" }]);
  assert.equal(records.clearWhenHidden, true);
  const other = records.metadata.fields.find((field) => field.answerKey === "other_reason_details");
  assert.deepEqual(other.visibleIf, [{ field: "reason_for_travel", op: "equals", value: "Other" }]);
  assert.deepEqual(records.validation.rules.map((rule) => rule.id), ["dateToNotBeforeDateFrom"]);
  assert.equal(records.validation.rules[0].config.fromField, "travel_start_date_day");
  const start = records.metadata.fields.find((field) => field.answerKey === "travel_start_date");
  assert.deepEqual(start.metadata.dateFormat, { day: "number", month: "number" });
});

test("a saved legacy Future Travel copy is promoted without losing the owner's wording", () => {
  const saved = structuredClone(protection);
  const page = futurePage(saved);
  page.metadata = { ...page.metadata, renderer: "legacy" };
  delete page.metadata.dynamicParity;
  page.title = "Future travel (owner wording)";
  repeater(page).metadata.fields = repeater(page).metadata.fields.filter((field) => field.answerKey !== "applicant_ids");
  const hydrated = futurePage(hydrateLegacyQuestionnaireDefinition(saved));
  assert.equal(hydrated.metadata.renderer, undefined);
  assert.equal(hydrated.title, "Future travel (owner wording)");
  assert.equal(repeater(hydrated).metadata.fields[0].answerKey, "applicant_ids");
});

const spousePage = (definition) => definition.pages.find((page) => page.route === PROTECTION_SPOUSE_DETAILS_ROUTE);

test("Protection spouse Details keeps the two migration questions the old page asked", () => {
  const page = spousePage(protection);
  assert.equal(page.metadata.renderer, undefined);
  assert.equal(page.metadata.dynamicParity, "certified");
  const migrate = page.questions.find((question) => question.answerKey === "intending_to_migrate");
  assert.deepEqual(migrate.options.map((option) => option.value), ["Yes", "No"]);
  const residence = page.questions.find((question) => question.answerKey === "country_of_residence");
  assert.equal(residence.optionsSource, "countries");
  const headings = page.questions.filter((question) => question.type === "heading").map((question) => question.label);
  assert.ok(headings.includes("Migration and Additional Details"));
});

test("Protection spouse Details matches the old page's saved formats and rules", () => {
  const page = spousePage(protection);
  const byKey = (key) => page.questions.find((question) => question.answerKey === key);
  assert.deepEqual(byKey("birth").metadata.dateFormat, { day: "number", month: "number" });
  const citizenships = byKey("citizenships");
  const field = (key) => citizenships.metadata.fields.find((item) => item.answerKey === key);
  assert.deepEqual(field("date_obtained").metadata.dateFormat, { day: "number", month: "name" });
  assert.equal(field("still_citizen").defaultValue, "yes");
  assert.deepEqual(citizenships.validation.rules.map((rule) => rule.field), ["date_ceased_day", "reason_ceased"]);
  assert.equal(byKey("marital_status_date").required, false);
  assert.ok(page.metadata.prefill.every((rule) => rule.mode === "whenEmpty"));
});

test("Protection and Partner spouse Other Details keep the free-text issuing country box", () => {
  for (const template of questionnaireBuiltInTemplates.filter((item) => ["protection", "partner"].includes(item.visaType))) {
    const page = template.pages.find((item) => item.route.endsWith("/spouse-partner/other-details"));
    assert.equal(page.metadata.dynamicParity, "certified");
    const country = repeater({ questions: page.questions.filter((question) => question.answerKey === "other_names") }).metadata.fields.find((field) => field.answerKey === "issuing_country");
    assert.equal(country.type, "text");
    assert.equal(country.optionsSource, undefined);
    assert.equal(page.questions.find((question) => question.answerKey === "has_other_names").defaultValue, "no");
  }
});

test("Protection and Partner child Other Names and Custody are the same pages as 482, saved under their own sections", () => {
  const temporaryWork = questionnaireBuiltInTemplates.find((item) => item.id === "built-in-temporary-work-482");
  for (const template of questionnaireBuiltInTemplates.filter((item) => ["protection", "partner"].includes(item.visaType))) {
    for (const suffix of ["other", "custody"]) {
      const page = template.pages.find((item) => item.route.endsWith(`/children/child-profile/${suffix}`));
      const same = temporaryWork.pages.find((item) => item.route.endsWith(`/children/child-profile/${suffix}`));
      assert.equal(page.metadata.dynamicParity, "certified");
      assert.equal(page.metadata.renderer, undefined);
      assert.ok(page.metadata.storagePath.startsWith(template.visaType), `${template.visaType} ${suffix} keeps its own storage section`);
      assert.deepEqual(page.questions.map((question) => question.answerKey), same.questions.map((question) => question.answerKey));
      assert.equal(page.metadata.answerLayout, same.metadata.answerLayout);
    }
  }
});

test("Protection and Partner spouse Other Names list is only shown after the client answers Yes", () => {
  for (const template of questionnaireBuiltInTemplates.filter((item) => ["protection", "partner"].includes(item.visaType))) {
    const page = template.pages.find((item) => item.route.endsWith("/spouse-partner/other-details"));
    const list = page.questions.find((question) => question.answerKey === "other_names");
    assert.deepEqual(list.visibleIf, [{ field: "has_other_names", op: "equals", value: "yes" }]);
  }
});

test("Protection Main Applicant Other Names keeps the old page's four questions, defaults and saved answer names", () => {
  const protection = questionnaireBuiltInTemplates.find((item) => item.id === "built-in-protection");
  const page = protection.pages.find((item) => item.route === "/intake/protection/main-applicant/other");
  assert.equal(page.metadata.dynamicParity, "certified");
  assert.equal(page.metadata.renderer, undefined);
  const byKey = Object.fromEntries(page.questions.filter((question) => question.answerKey).map((question) => [question.answerKey, question]));
  for (const key of ["has_other_names", "use_chinese_code", "russian_descent", "has_prev_dob"]) assert.equal(byKey[key].defaultValue, "no", key);
  assert.deepEqual(byKey.other_names.visibleIf, [{ field: "has_other_names", op: "equals", value: "yes" }]);
  assert.deepEqual(byKey.prev_dobs.visibleIf, [{ field: "has_prev_dob", op: "equals", value: "yes" }]);
  const fields = byKey.other_names.metadata.fields.map((field) => field.answerKey);
  assert.deepEqual(fields.slice(0, 5), ["family_name", "given_names", "reason_for_change", "use_in_application", "has_evidence"]);
  const issuing = byKey.other_names.metadata.fields.find((field) => field.answerKey === "issuing_country");
  assert.equal(issuing.type, "text");
  const dob = byKey.prev_dobs.metadata.fields[0];
  assert.equal(dob.type, "dateParts");
  assert.deepEqual(dob.parts, { day: "date_of_birth_day", month: "date_of_birth_month", year: "date_of_birth_year" });
});

test("Protection and Partner child Details ask the spouse relationship only when there is a spouse, and keep the old date formats", () => {
  for (const template of questionnaireBuiltInTemplates.filter((item) => ["protection", "partner"].includes(item.visaType))) {
    const page = template.pages.find((item) => item.route.endsWith("/children/child-profile/details"));
    assert.equal(page.metadata.dynamicParity, "certified");
    assert.equal(page.metadata.renderer, undefined);
    const byKey = Object.fromEntries(page.questions.filter((question) => question.answerKey).map((question) => [question.answerKey, question]));
    const relation = byKey.relationship_to_spouse;
    assert.equal(relation.required, true);
    assert.equal(relation.metadata.requiresSpouse, true);
    assert.equal(relation.metadata.labelTemplate, "This person is {spouseName}'s:");
    assert.equal(byKey.marital_status_date.required, false);
    assert.deepEqual(byKey.birth.metadata.dateFormat, { day: "number", month: "number" });
    const popup = Object.fromEntries(byKey.citizenships.metadata.fields.map((field) => [field.answerKey, field]));
    assert.equal(popup.still_citizen.defaultValue, "yes");
    assert.deepEqual(popup.date_obtained.metadata.dateFormat, { day: "number", month: "name" });
    assert.equal(byKey.citizenships.validation.rules.length, 2);
  }
});

test("Protection Family asks with the main applicant's name, starts on No, and lists the family in a table", () => {
  const page = protection.pages.find((item) => item.route === "/intake/protection/main-applicant/family");
  assert.equal(page.metadata.dynamicParity, "certified");
  assert.equal(page.metadata.renderer, undefined);
  const [hasChildren, guidance, members] = page.questions;
  assert.equal(hasChildren.answerKey, "has_children");
  assert.equal(hasChildren.defaultValue, "no");
  assert.match(hasChildren.label, /\{mainApplicantName\}/);
  assert.equal(guidance.type, "paragraph");
  assert.match(guidance.label, /Guardians/);
  assert.equal(members.answerKey, "family_members");
  assert.equal(members.visibleIf, undefined);
  const fields = Object.fromEntries(members.metadata.fields.map((field) => [field.answerKey, field]));
  assert.equal(fields.gender.type, "radio");
  assert.equal(fields.birth.yearRange, 110);
  assert.deepEqual(fields.birth.metadata.dateFormat, { day: "padded", month: "name" });
  assert.equal(fields.relationship.options.length, 10);
  assert.equal(fields.relationship.label, "This person is the Main Applicant ({mainApplicantName})'s:");
  assert.deepEqual(members.metadata.presentation.columns.map((column) => column.format), ["fullName", "groupedDate", undefined]);
});

test("Protection Education lists the education history, requires Primary and Secondary records, and keeps the old formats", () => {
  const page = protection.pages.find((item) => item.route === "/intake/protection/main-applicant/education");
  assert.equal(page.metadata.dynamicParity, "certified");
  assert.equal(page.metadata.renderer, undefined);
  const [stored, history] = page.questions;
  assert.equal(stored.answerKey, "has_secondary_education");
  assert.equal(stored.metadata.storageOnly, true);
  assert.equal(stored.defaultValue, "yes");
  assert.equal(history.answerKey, "education_history");
  const fields = Object.fromEntries(history.metadata.fields.map((field) => [field.answerKey, field]));
  assert.deepEqual(fields.qualification.options.map((option) => option.value), ["Primary", "Secondary", "Diploma/Certificate", "Bachelor's", "Master's", "Doctorate/PhD", "Other"]);
  assert.equal(fields.graduated.defaultValue, "no");
  assert.equal(fields.date_from.yearRange, 130);
  assert.deepEqual(fields.date_from.metadata.dateFormat, { day: "padded", month: "name" });
  assert.deepEqual(history.metadata.presentation.columns.map((column) => column.format), [undefined, undefined, undefined, "groupedDate", "groupedDateOrOngoing", undefined]);
  const ruleIds = history.metadata.validation.rules.map((rule) => rule.id);
  assert.deepEqual(ruleIds, ["datePartsAllOrNone", "dateToNotBeforeDateFrom", "rowsMustInclude"]);
  assert.deepEqual(history.metadata.validation.rules[2].config.values, ["Primary", "Secondary"]);
  assert.equal(getQuestionnaireDefinitionIssues(protection).filter((issue) => /rowsMustInclude/.test(issue)).length, 0);
});

test("Protection Employment keeps its employment rules, starts on No and uses the old date formats", () => {
  const page = protection.pages.find((item) => item.route === "/intake/protection/main-applicant/employment");
  assert.equal(page.metadata.dynamicParity, "certified");
  assert.equal(page.metadata.renderer, undefined);
  const byKey = Object.fromEntries(page.questions.filter((question) => question.answerKey).map((question) => [question.answerKey, question]));
  assert.equal(byKey.is_currently_employed.defaultValue, "no");
  assert.equal(byKey.current_start_date.yearRange, 130);
  assert.deepEqual(byKey.current_start_date.metadata.dateFormat, { day: "padded", month: "name" });
  const history = byKey.employment_history;
  const dates = history.metadata.fields.filter((field) => field.type === "dateParts");
  assert.ok(dates.length === 2 && dates.every((field) => field.yearRange === 130));
  assert.ok(history.metadata.validation.rules.some((rule) => rule.id === "continuousHistoryCoverage"));
  assert.equal(history.metadata.validation.rules.filter((rule) => rule.id === "requiredWhenStatusIn").length, 3);
  assert.match(history.label, /\{mainApplicantName\}/);
});

test("Protection Child Identity keeps the old columns, defaults and shows custody only for children under 18", () => {
  const page = protection.pages.find((item) => item.route === "/intake/protection/children/child-profile/identity");
  assert.equal(page.metadata.dynamicParity, "certified");
  assert.equal(page.metadata.renderer, undefined);
  const byKey = Object.fromEntries(page.questions.filter((question) => question.answerKey).map((question) => [question.answerKey, question]));
  assert.equal(byKey.has_passport.defaultValue, "no");
  assert.equal(byKey.has_national_id.defaultValue, "no");
  assert.equal(byKey.has_sole_custody.defaultValue, "yes");
  assert.deepEqual(byKey.passports.metadata.presentation.columns.map((column) => column.key), ["document_number", "name", "nationality", "date_issued", "document_status"]);
  assert.equal(byKey.passports.label, "Passports/Travel Documents");
  assert.equal(byKey.other_identity_documents.metadata.presentation.addLabel, "Add document");
  assert.equal(byKey.has_sole_custody.metadata.requiresUnder18, true);
  assert.equal(byKey.custody_order_details.metadata.requiresUnder18, true);
  assert.ok(page.questions.some((question) => question.type === "heading" && question.label === "Child custody details"));
});

test("Protection Visas keeps the old outcome rules, columns and Linked Passport choices", () => {
  const page = protection.pages.find((item) => item.route === "/intake/protection/all-applicants/visas");
  assert.equal(page.metadata.dynamicParity, "certified");
  const byKey = Object.fromEntries(page.questions.filter((question) => question.answerKey).map((question) => [question.answerKey, question]));
  assert.equal(byKey.has_previous_visa.defaultValue, "no");
  assert.match(byKey.has_previous_visa.label, /\{mainApplicantName\}/);
  assert.deepEqual(byKey.main_applicant_visas.visibleIf, [{ field: "has_previous_visa", op: "equals", value: "yes" }]);
  const fields = Object.fromEntries(byKey.main_applicant_visas.metadata.fields.map((field) => [field.answerKey, field]));
  assert.equal(fields.linked_passport.optionsSource, "passports");
  assert.equal(fields.linked_passport.metadata.clearOption, "None");
  assert.deepEqual(fields.place_of_issue.visibleIf, [{ field: "outcome", op: "equals", value: "Granted" }]);
  assert.deepEqual(fields.decision_date.visibleIf, [{ field: "outcome", op: "in", value: ["Refused", "Withdrawn"] }]);
  assert.ok(byKey.main_applicant_visas.metadata.fields.every((field) => !String(field.label).includes("*")));
  const rules = byKey.main_applicant_visas.metadata.validation.rules;
  assert.ok(rules.some((rule) => rule.field === "visa_number" && rule.config.value === "Granted"));
  assert.ok(rules.some((rule) => rule.field === "cancellation_details" && rule.config.value === "yes"));
  assert.deepEqual(byKey.main_applicant_visas.metadata.presentation.columns.map((column) => column.label), ["Country", "Type", "Linked Passport", "Decision Date", "Outcome", "Cancelled"]);
});

test("Protection Contact Details shows each phone number as one row and keeps the old defaults", () => {
  const page = protection.pages.find((item) => item.route === "/intake/protection/all-applicants/contact-details");
  assert.equal(page.metadata.dynamicParity, "certified");
  const byKey = Object.fromEntries(page.questions.filter((question) => question.answerKey).map((question) => [question.answerKey, question]));
  assert.equal(byKey.share_same_contact_phones.defaultValue, "no");
  const rows = page.questions.filter((question) => question.metadata?.rowGroup);
  assert.deepEqual([...new Set(rows.map((question) => question.metadata.rowGroup))], ["after_hours", "office_hours", "mobile"]);
  assert.equal(rows.filter((question) => question.optionsSource === "countryCodes").length, 3);
  assert.ok(page.questions.some((question) => question.type === "paragraph" && /postal address for the main applicant/.test(question.label)));
});

test("Protection Contact Details checks the shared email and that at least one phone number is given", () => {
  const page = protection.pages.find((item) => item.route === "/intake/protection/all-applicants/contact-details");
  const rulesOf = (key) => page.questions.find((question) => question.answerKey === key).validation.rules;
  assert.equal(rulesOf("shared_email")[0].id, "emailFormat");
  const phone = rulesOf("after_hours_phone_country_code")[0];
  assert.equal(phone.id, "atLeastOneWhenEquals");
  assert.equal(phone.config.fields.length, 8);
});

test("protection addresses page keeps the old wording, columns and date checks", () => {
  const page = protection.pages.find((item) => item.route === "/intake/protection/all-applicants/addresses");
  assert.equal(page.metadata.dynamicParity, "certified");
  assert.equal(page.questions[0].answerKey, "all_same_address");
  assert.equal(page.questions[0].defaultValue, "no");
  const list = page.questions.find((q) => q.type === "repeater");
  assert.ok(list.metadata.presentation.columns.length >= 4);
  assert.equal(list.metadata.fields.find((f) => f.answerKey === "country").placeholder, "Choose Country");
  assert.equal(list.metadata.fields.some((f) => /\*/.test(f.label)), false);
  assert.equal(page.metadata.answerLayout, "applicantAddresses");
});

test("protection languages page keeps the old table, wording and ability check", () => {
  const page = protection.pages.find((item) => item.route === "/intake/protection/all-applicants/languages");
  assert.equal(page.metadata.dynamicParity, "certified");
  assert.equal(page.metadata.answerLayout, "applicantLanguages");
  const list = page.questions[0].metadata.fields.find((f) => f.answerKey === "languages");
  assert.deepEqual(list.metadata.presentation.columns.map((c) => c.label), ["Preference", "Language", "Speak", "Read", "Write"]);
  assert.equal(list.metadata.presentation.addLabel, "Add language");
  assert.equal(list.metadata.fields.find((f) => f.answerKey === "speak").metadata.validation.rules[0].id, "atLeastOneWhenEquals");
});

test("protection future addresses keep the gate, saved-address choice, new-address checks and one-line address", () => {
  const page = protection.pages.find((item) => item.route === "/intake/protection/all-applicants/future-addresses");
  assert.equal(page.metadata.dynamicParity, "certified");
  const list = page.questions.find((q) => q.answerKey === "main_applicant_future_addresses");
  assert.equal(list.visibleIf[0].value, "yes");
  const fieldOf = (name) => list.metadata.fields.find((f) => f.answerKey === name);
  assert.equal(fieldOf("selected_address").optionsSource, "savedAddresses");
  assert.ok(fieldOf("address_line1").visibleIf);
  assert.equal(fieldOf("address_display").metadata.deriveFrom, "addressDisplay");
  assert.equal(fieldOf("date_from").metadata.storageOnly, undefined);
  assert.equal(fieldOf("date_from").maxYear, new Date().getFullYear() + 20);
  assert.equal(list.metadata.validation.rules.filter((rule) => rule.id === "requiredWhenEquals").length, 3);
});

test("protection character keeps what each Yes asks for: applicant, country, dates, types and table columns", () => {
  const page = protection.pages.find((item) => item.route === "/intake/protection/all-applicants/character");
  assert.equal(page.metadata.dynamicParity, "certified");
  assert.ok(page.introBlocks.length >= 2);
  const list = (key) => page.questions.find((q) => q.answerKey === key);
  const police = list("police_check_details");
  assert.deepEqual(police.metadata.fields.filter((f) => f.answerKey).map((f) => f.answerKey), ["applicant_name", "date_of_birth", "date_of_application", "issuing_country"]);
  assert.equal(police.metadata.fields.find((f) => f.answerKey === "applicant_name").optionsSource, "applicants");
  const service = list("military_service_details");
  assert.ok(service.metadata.fields.some((f) => f.answerKey === "country_of_deployment"));
  assert.ok(service.metadata.fields.some((f) => f.answerKey === "date_to"));
  assert.equal(service.metadata.validation.rules.length, 2);
  assert.equal(list("war_crimes_details").metadata.presentation.addDialogTitle, "War Crimes");
  assert.deepEqual(list("war_crimes_details").metadata.presentation.columns.map((c) => c.label), ["Name", "Country", "Year"]);
  assert.equal(list("war_crimes_details").metadata.fields[0].label, page.questions.find((q) => q.answerKey === "war_crimes").label);
});

test("protection contacts keeps the old wording, sections, phone rows and table", () => {
  const page = protection.pages.find((item) => item.route === "/intake/protection/all-applicants/contacts");
  assert.equal(page.metadata.dynamicParity, "certified");
  assert.equal(page.introBlocks.length, 1);
  assert.equal(page.questions[0].label, "Personal Contacts for {mainApplicantName}");
  const gate = page.questions.find((q) => q.answerKey === "has_family_in_australia");
  assert.ok(gate.label.startsWith("Does {mainApplicantName} have any family"));
  const list = page.questions.find((q) => q.answerKey === "main_applicant_contacts");
  assert.deepEqual(list.visibleIf, [{ field: "has_family_in_australia", op: "equals", value: "yes" }]);
  assert.equal(list.metadata.presentation.addDialogTitle, "Personal Contact");
  assert.deepEqual(list.metadata.presentation.columns.map((c) => c.label), ["Name", "Date of Birth", "Relationship"]);
  const headings = list.metadata.fields.filter((f) => f.type === "heading").map((f) => f.label);
  assert.deepEqual(headings, ["Personal Details", "Contact Information", "Residential Address"]);
  const relationship = list.metadata.fields.find((f) => f.answerKey === "relationship");
  assert.equal(relationship.label, "Relationship to {mainApplicantName}");
  assert.equal(list.metadata.fields.find((f) => f.answerKey === "mobile_phone_number").metadata.rowGroup, "mobile");
  assert.equal(list.metadata.fields.find((f) => f.answerKey === "after_hours_phone_country_code").optionsSource, "countryCodes");
  assert.equal(list.metadata.fields.find((f) => f.answerKey === "family_name").label, "Family Name");
});

test("protection spouse identity has the identity documents and the old citizenship layout", () => {
  const page = protection.pages.find((item) => item.route === "/intake/protection/spouse-partner/identity");
  assert.equal(page.metadata.dynamicParity, "certified");
  const keys = page.questions.map((q) => q.answerKey).filter(Boolean);
  assert.deepEqual(keys.slice(0, 5), ["has_passport", "passports", "has_national_id", "national_id_card", "other_identity_documents"]);
  assert.equal(page.questions.find((q) => q.answerKey === "passports").metadata.fields.length, 12);
  assert.ok(page.questions.some((q) => q.type === "heading" && q.label === "Additional Citizenship and Residence Information"));
  const citizenships = page.questions.find((q) => q.answerKey === "citizenships");
  assert.deepEqual(citizenships.metadata.presentation.columns.map((c) => c.label), ["Country", "How was this Citizenship obtained?", "Date Obtained", "Are you still a citizen of this country?"]);
  const how = citizenships.metadata.fields.find((f) => f.answerKey === "how_obtained");
  assert.deepEqual(how.options.map((o) => o.value), ["Birth", "Descent", "Naturalisation", "Grant", "Adoption", "Other"]);
  assert.equal(citizenships.validation.rules.length, 2);
  assert.ok(page.questions.some((q) => q.type === "paragraph" && q.label === "Enter details of all countries where you hold permanent residency."));
});

test("protection employment offer page keeps its wording, sections, required answers and email checks", () => {
  const page = protection.pages.find((item) => item.route === "/intake/protection/employment");
  assert.equal(page.metadata.dynamicParity, "certified");
  assert.equal(page.introBlocks.length, 1);
  const byKey = (key) => page.questions.find((q) => q.answerKey === key);
  assert.equal(byKey("business_name").label, "Business Name");
  assert.deepEqual(byKey("business_name").visibleIf, [{ field: "is_sponsored", op: "equals", value: "yes" }]);
  assert.equal(byKey("business_name").validation.rules[0].id, "requiredWhenEquals");
  assert.equal(byKey("business_description").type, "textarea");
  assert.equal(byKey("contact_mobile_country_code").optionsSource, "countryCodes");
  assert.equal(byKey("contact_first_name").metadata.rowGroup, "contact_name");
  assert.equal(byKey("business_email").validation.rules[0].id, "emailFormat");
  const headings = page.questions.filter((q) => q.type === "heading").map((q) => q.label);
  assert.deepEqual(headings, ["Business/Organisation Details", "Contact Person", "Business/Organisation Telephone and Email Contact", "Business/Organisation Commercial Address", "Business/Organisation Postal Address (if different)"]);
});
