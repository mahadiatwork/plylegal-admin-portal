import test from "node:test";
import assert from "node:assert/strict";
import { questionnaireBuiltInTemplates } from "./questionnaireBuiltIns.js";
import { hydrateLegacyQuestionnaireDefinition } from "./questionnaireLegacyProtection.js";
import { PARTNER_TRAVEL_HISTORY_ROUTE } from "./questionnaireBuiltInPartnerDynamic.js";
import { getQuestionnaireDefinitionIssues, normalizeQuestionnaireDefinition } from "./questionnaireDefinitions.js";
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
  assert.equal(partner.pages.filter((page) => page.metadata?.dynamicParity === "certified").length, 43);
  const rebuilt = [PARTNER_TRAVEL_HISTORY_ROUTE, ...sharedTemporaryWorkRoutes("partner")];
  assert.ok(partner.pages.filter((page) => !rebuilt.includes(page.route) && page.metadata?.renderer === "legacy").length >= 3);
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

test("Partner Family shows the guidance and table after an answer, hides child choices on No, and keeps them through saving", () => {
  const page = partner.pages.find((item) => item.route === "/intake/partner/main-applicant/family");
  assert.equal(page.metadata.dynamicParity, "certified");
  assert.equal(page.metadata.renderer, undefined);
  assert.deepEqual(page.introBlocks, []);
  const [hasChildren, withChildren, withoutChildren, members] = page.questions;
  assert.equal(hasChildren.answerKey, "has_children");
  assert.equal(hasChildren.defaultValue, undefined);
  assert.match(hasChildren.label, /\{mainApplicantName\}/);
  assert.match(withChildren.label, /Children \(including/);
  assert.doesNotMatch(withoutChildren.label, /Children \(including/);
  assert.deepEqual(withChildren.visibleIf, [{ field: "has_children", op: "equals", value: "Yes" }]);
  assert.deepEqual(withoutChildren.visibleIf, [{ field: "has_children", op: "equals", value: "No" }]);
  assert.deepEqual(members.visibleIf, [{ field: "has_children", op: "in", value: ["Yes", "No"] }]);
  assert.deepEqual(members.metadata.validation.rules, [{ id: "minRowsWhenEquals", field: "children", config: { field: "has_children", value: "Yes", min: 1 } }]);
  const fields = Object.fromEntries(members.metadata.fields.map((field) => [field.answerKey, field]));
  assert.equal(fields.relationship.options.length, 24);
  const conditional = fields.relationship.options.filter((option) => option.visibleIf).map((option) => option.value);
  assert.deepEqual(conditional, ["Adopted Child", "Child", "Grand-Child", "Step-Child", "Step-Grandchild"]);
  assert.deepEqual(fields.date_relationship_started.visibleIf, [{ field: "relationship", op: "equals", value: "Spouse/Partner" }]);
  assert.deepEqual(members.metadata.presentation.columns.map((column) => column.format), ["fullName", "monthDayYear", undefined]);
  assert.deepEqual(fields.birth.metadata.dateFormat, { day: "number", month: "number" });

  // The definition checker accepts a condition on a choice, and saving keeps it.
  const definition = { ...partner };
  assert.ok(!getQuestionnaireDefinitionIssues(definition).some((issue) => /visibleIf|unknown/i.test(issue) && /options/.test(issue)));
  const saved = normalizeQuestionnaireDefinition(definition);
  const savedPage = saved.pages.find((item) => item.route === "/intake/partner/main-applicant/family");
  const savedOptions = savedPage.questions.find((question) => question.answerKey === "children").metadata.fields.find((field) => field.answerKey === "relationship").options;
  assert.deepEqual(savedOptions.find((option) => option.value === "Child").visibleIf, [{ field: "has_children", op: "notEquals", value: "No" }]);
});

test("Partner Employment keeps the old rules, starts on No and uses the old date formats", () => {
  const page = partner.pages.find((item) => item.route === "/intake/partner/main-applicant/employment");
  assert.equal(page.metadata.dynamicParity, "certified");
  assert.equal(page.metadata.renderer, undefined);
  const byKey = Object.fromEntries(page.questions.filter((question) => question.answerKey).map((question) => [question.answerKey, question]));
  assert.equal(byKey.is_currently_employed.defaultValue, "no");
  assert.equal(byKey.current_start_date.yearRange, 130);
  const history = byKey.employment_history;
  assert.ok(history.metadata.fields.filter((field) => field.type === "dateParts").every((field) => field.yearRange === 130));
  assert.ok(history.metadata.validation.rules.some((rule) => rule.id === "requiredWhenStatusIn" && rule.field === "position"));
});

test("Partner Child Identity keeps the old columns, defaults and shows custody only for children under 18", () => {
  const page = partner.pages.find((item) => item.route === "/intake/partner/children/child-profile/identity");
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

test("Partner Visas shows the decision questions for refused, withdrawn or cancelled visas", () => {
  const page = partner.pages.find((item) => item.route === "/intake/partner/all-applicants/visas");
  assert.equal(page.metadata.dynamicParity, "certified");
  const history = page.questions.find((question) => question.answerKey === "visa_history");
  assert.equal(history.label, "Visa for main applicant");
  const fields = Object.fromEntries(history.metadata.fields.map((field) => [field.answerKey, field]));
  assert.equal(fields.decision_date.visibleIf[0].op, "anyOf");
  assert.equal(fields.application_date.yearRange, 50);
  assert.equal(fields.linked_passport.type, "text");
});

test("Partner Contact Details shows each phone number as one row and keeps the old defaults", () => {
  const page = partner.pages.find((item) => item.route === "/intake/partner/all-applicants/contact-details");
  assert.equal(page.metadata.dynamicParity, "certified");
  const byKey = Object.fromEntries(page.questions.filter((question) => question.answerKey).map((question) => [question.answerKey, question]));
  assert.equal(byKey.share_contact_phone_numbers.defaultValue, "No");
  const rows = page.questions.filter((question) => question.metadata?.rowGroup);
  assert.deepEqual([...new Set(rows.map((question) => question.metadata.rowGroup))], ["after_hours", "office_hours", "mobile"]);
  assert.equal(rows.filter((question) => question.optionsSource === "countryCodes").length, 3);
  assert.ok(page.questions.some((question) => question.type === "paragraph" && /postal address for the main applicant/.test(question.label)));
});

test("partner addresses page keeps the old wording, columns and date checks", () => {
  const page = partner.pages.find((item) => item.route === "/intake/partner/all-applicants/addresses");
  assert.equal(page.metadata.dynamicParity, "certified");
  assert.equal(page.questions[0].answerKey, "all_same_address");
  assert.equal(page.questions[0].defaultValue, "no");
  const list = page.questions.find((q) => q.type === "repeater");
  assert.ok(list.metadata.presentation.columns.length >= 4);
  assert.equal(list.metadata.fields.find((f) => f.answerKey === "country").placeholder, "Choose Country");
  assert.equal(list.metadata.fields.some((f) => /\*/.test(f.label)), false);
  assert.equal(list.metadata.fields.find((f) => f.answerKey === "applicant_ids").metadata.collection, "multi-select-array");
});

test("partner future addresses keep the gate, saved-address choice, new-address checks and one-line address", () => {
  const page = partner.pages.find((item) => item.route === "/intake/partner/all-applicants/future-addresses");
  assert.equal(page.metadata.dynamicParity, "certified");
  const list = page.questions.find((q) => q.answerKey === "future_addresses");
  assert.equal(list.visibleIf[0].value, "Yes");
  const fieldOf = (name) => list.metadata.fields.find((f) => f.answerKey === name);
  assert.equal(fieldOf("selected_address").optionsSource, "savedAddresses");
  assert.ok(fieldOf("address_line1").visibleIf);
  assert.equal(fieldOf("address_display").metadata.deriveFrom, "addressDisplay");
  assert.equal(fieldOf("date_from").metadata.storageOnly, undefined);
  assert.equal(fieldOf("date_from").maxYear, new Date().getFullYear() + 20);
  assert.equal(list.metadata.validation.rules.filter((rule) => rule.id === "requiredWhenEquals").length, 3);
});

test("partner future travel keeps the old sections, required answers and table", () => {
  const page = partner.pages.find((item) => item.route === "/intake/partner/all-applicants/future-travel");
  assert.equal(page.metadata.dynamicParity, "certified");
  const list = page.questions.find((q) => q.answerKey === "future_travel");
  assert.equal(list.label, "Proposed or Booked Travel");
  assert.deepEqual(list.metadata.presentation.columns.map((c) => c.label), ["Route", "Departure Date", "Reason"]);
  const fieldOf = (name) => list.metadata.fields.find((f) => f.answerKey === name);
  assert.equal(fieldOf("departure_date").required, true);
  assert.equal(fieldOf("flight_number").required, false);
  assert.equal(fieldOf("departure_date").metadata.group, "Departure Details");
  assert.equal(fieldOf("arrival_date").metadata.group, "Arrival Details");
});

test("partner character pop-ups keep their old titles, sentences, fields and table columns", () => {
  const page = partner.pages.find((item) => item.route === "/intake/partner/all-applicants/character");
  assert.equal(page.metadata.dynamicParity, "certified");
  const list = (key) => page.questions.find((q) => q.answerKey === key);
  const war = list("war_crimes_details");
  assert.equal(war.metadata.presentation.addDialogTitle, "War Crimes");
  assert.deepEqual(war.metadata.fields.filter((f) => f.answerKey).map((f) => f.answerKey), ["applicant_name", "country", "date", "details"]);
  assert.deepEqual(war.metadata.presentation.columns.map((c) => c.label), ["Name", "Country", "Year", "Details"]);
  assert.equal(war.metadata.fields[0].type, "paragraph");
  const service = list("military_service_details");
  assert.ok(service.metadata.presentation.columns.some((c) => c.format === "applicantDob"));
  assert.equal(service.metadata.fields.find((f) => f.answerKey === "applicant_name").label, "Which applicant does this declaration apply to?");
  assert.equal(list("convicted_offence_details").metadata.presentation.addDialogTitle, "Convictions for Crimes/Offences");
  assert.ok(list("police_check_details").metadata.validation.rules.length >= 1);
});

test("partner spouse identity uses the same identity document layout as the main applicant page", () => {
  const page = partner.pages.find((item) => item.route === "/intake/partner/spouse-partner/identity");
  assert.equal(page.metadata.dynamicParity, "certified");
  const passports = page.questions.find((q) => q.answerKey === "passports");
  assert.deepEqual(passports.metadata.presentation.columns.map((c) => c.label), ["Passport/Document Number", "Name", "Nationality", "Date of Issue", "Status"]);
  assert.equal(passports.label, "Passports/Travel Documents");
  assert.deepEqual(page.questions.find((q) => q.answerKey === "other_identity_documents").metadata.presentation.columns.map((c) => c.label), ["Type", "Family name", "Given names", "ID number", "Country"]);
  assert.ok(page.questions.some((q) => q.type === "heading" && q.label === "National Identity Document"));
});

test("partner spouse details keeps the migration section, the import card and the citizenship rules", () => {
  const page = partner.pages.find((item) => item.route === "/intake/partner/spouse-partner/details");
  assert.equal(page.metadata.dynamicParity, "certified");
  assert.equal(page.metadata.crmImport.source, "spouseDependent");
  const byKey = (key) => page.questions.find((q) => q.answerKey === key);
  assert.deepEqual(byKey("intending_to_migrate").options.map((o) => o.value), ["Yes", "No", "Other - they are my Sponsor"]);
  assert.equal(byKey("suburb_of_birth").label, "Suburb of Birth");
  assert.equal(byKey("country_of_residence").placeholder, "Choose Country");
  assert.equal(byKey("citizenships").validation.rules.length, 2);
});

test("partner health keeps the old question order, sentences and No defaults", () => {
  const page = partner.pages.find((item) => item.route === "/intake/partner/all-applicants/health");
  assert.equal(page.metadata.dynamicParity, "certified");
  const keys = page.questions.map((q) => q.answerKey);
  assert.deepEqual(keys.filter((k) => ["has_health_examinations", "intends_hospital_entry", "had_tuberculosis", "close_contact_tb", "medical_condition", "requires_assistance"].includes(k)),
    ["has_health_examinations", "intends_hospital_entry", "had_tuberculosis", "close_contact_tb", "medical_condition", "requires_assistance"]);
  assert.equal(keys[0], "has_health_examinations");
  assert.equal(keys.at(-1), "medical_assistance_details");
  const exams = page.questions.find((q) => q.answerKey === "health_examinations");
  assert.match(exams.description, /past 12 months/);
  assert.equal(exams.metadata.presentation.dialogSubtitle, exams.description);
  assert.match(page.questions.find((q) => q.answerKey === "health_conditions_details").description, /Conditions to report: Blood disorder/);
  assert.match(page.questions.find((q) => q.answerKey === "medical_condition").description, /^Health conditions: blood disorder; cancer/);
});

test("partner additional contacts keeps the old order, required answers, phone rows and notes box", () => {
  const page = partner.pages.find((item) => item.route === "/intake/partner/all-applicants/contacts");
  assert.equal(page.metadata.dynamicParity, "certified");
  assert.deepEqual(page.questions.map((q) => q.answerKey), ["has_family_in_australia", "family_in_australia", "contacts_note"]);
  assert.equal(page.questions[2].type, "textarea");
  const list = page.questions[1];
  assert.deepEqual(list.visibleIf, [{ field: "has_family_in_australia", op: "equals", value: "Yes" }]);
  const field = (key) => list.metadata.fields.find((f) => f.answerKey === key);
  assert.equal(field("family_name").required, true);
  assert.equal(field("gender").required, false);
  assert.equal(field("residential_country").required, true);
  assert.equal(field("phone_country_code_hours").optionsSource, "countryCodes");
  assert.equal(field("phone_country_code_hours").metadata.rowGroup, "after_hours");
  assert.equal(field("phone_number_mobile").placeholder, "Number");
  assert.deepEqual(list.metadata.fields.filter((f) => f.type === "heading").map((f) => f.label), ["Personal Details", "Contact Information", "Residential Address"]);
  assert.equal(list.metadata.validation.rules[0].id, "emailFormat");
});

test("partner current relationship and relationship details use Yes/No radios, old dates and the at-least-one rule", () => {
  const current = partner.pages.find((item) => item.route === "/intake/partner/relationships/current-relationship");
  const details = partner.pages.find((item) => item.route === "/intake/partner/relationships/relationship-details");
  assert.equal(current.metadata.dynamicParity, "certified");
  assert.equal(details.metadata.dynamicParity, "certified");
  const q = (page, key) => page.questions.find((item) => item.answerKey === key);
  for (const key of ["related_by_blood_marriage_adoption", "met_in_person", "relationship_registered", "living_together", "lived_apart"]) assert.equal(q(current, key).type, "radio");
  assert.equal(q(current, "first_met").label, "When did you and your Spouse/Partner first meet in person?");
  assert.equal(q(current, "committed_de_facto_date").label, "Date De Facto Relationship Began");
  assert.equal(q(current, "committed_shared_life_date").label, "What date did you commit to a shared life together to the exclusion of all others?");
  assert.equal(q(current, "number_of_children").inputType, "number");
  assert.equal(q(details, "genuine_ongoing_de_facto").type, "radio");
  assert.equal(q(details, "financial_aspects").rows, 6);
  assert.equal(q(details, "financial_aspects").metadata.validation.rules[0].id, "atLeastOneWhenEquals");
});

test("partner previous relationships and supporting witnesses keep the old pop-ups, tables and checks", () => {
  const prev = partner.pages.find((item) => item.route === "/intake/partner/relationships/previous-relationships");
  const wit = partner.pages.find((item) => item.route === "/intake/partner/relationships/supporting-witnesses");
  assert.equal(prev.metadata.dynamicParity, "certified");
  assert.equal(wit.metadata.dynamicParity, "certified");
  assert.equal(prev.questions[0].type, "radio");
  const list = prev.questions[1];
  assert.deepEqual(list.metadata.presentation.columns.map((c) => c.label), ["Name", "Date of Birth", "Type of Relationship", "Date Ceased"]);
  assert.equal(list.metadata.presentation.columns[3].format, "monthDayYearOrOngoing");
  assert.equal(list.metadata.presentation.addDialogTitle, "Previous Relationship");
  assert.ok(list.metadata.fields.some((f) => f.label === "Date Relationship Ceased (leave blank if ongoing)"));
  assert.equal(list.metadata.fields.find((f) => f.answerKey === "number_of_children").inputType, "number");
  const witnesses = wit.questions[0];
  assert.deepEqual(witnesses.metadata.fields.filter((f) => f.type === "heading").map((f) => f.label), [
    "Personal Details",
    "How does this Supporting Witness know the Main Applicant ({mainApplicantName}) and {spouseName}?",
    "Telephone and Email Contact",
    "Residential Address",
  ]);
  assert.equal(witnesses.metadata.presentation.columns[2].format, "relationshipPair");
  const code = witnesses.metadata.fields.find((f) => f.answerKey === "mobile_phone_country_code");
  assert.equal(code.optionsSource, "countryCodes");
  assert.equal(code.metadata.rowGroup, "mobile");
  assert.deepEqual(witnesses.metadata.validation.rules.map((r) => r.id), ["minimumRows", "emailFormat"]);
});

test("partner family sponsor details keeps the sponsor question, personal details block and wording", () => {
  const page = partner.pages.find((item) => item.route === "/intake/partner/family-sponsor/details");
  assert.equal(page.metadata.dynamicParity, "certified");
  const byKey = (key) => page.questions.find((q) => q.answerKey === key);
  assert.equal(byKey("is_sponsor_correct").type, "radio");
  assert.match(byKey("is_sponsor_correct").label, /sponsored by \{sponsorName\}\. Is this correct\?$/);
  assert.equal(byKey("gender").type, "radio");
  assert.equal(byKey("relationship").label, "This person is the Main Applicant ({mainApplicantName})'s:");
  assert.equal(byKey("relationship").placeholder, "Choose Relationship");
  assert.equal(byKey("birth").label, "Date of Birth");
  assert.equal(byKey("birth").placeholder, undefined);
  assert.ok(page.questions.some((q) => q.type === "heading" && q.label === "Personal Details"));
});

test("partner family sponsor other names shows the list after Yes and the evidence only after Yes", () => {
  const page = partner.pages.find((item) => item.route === "/intake/partner/family-sponsor/other");
  assert.equal(page.metadata.dynamicParity, "certified");
  assert.equal(page.introBlocks.length, 1);
  const list = page.questions.find((q) => q.answerKey === "other_names");
  assert.deepEqual(list.visibleIf, [{ field: "has_other_names", op: "equals", value: "yes" }]);
  assert.match(list.description, /including names before marriage$/);
  assert.equal(list.metadata.presentation.columns.length, 3);
  assert.equal(list.metadata.presentation.addDialogTitle, "Other Name");
  const field = (key) => list.metadata.fields.find((f) => f.answerKey === key);
  assert.deepEqual(field("evidence_type").visibleIf, [{ field: "has_evidence", op: "equals", value: "yes" }]);
  assert.equal(field("issuing_country").placeholder, "Choose country");
  assert.ok(list.metadata.fields.some((f) => f.type === "heading" && f.label === "Other Name Evidence"));
});

test("partner family sponsor identity shows each list after Yes and keeps name choices", () => {
  const page = partner.pages.find((item) => item.route === "/intake/partner/family-sponsor/identity");
  assert.equal(page.metadata.dynamicParity, "certified");
  const q = (key) => page.questions.find((item) => item.answerKey === key);
  assert.equal(q("citizen_of_country").type, "radio");
  assert.deepEqual(q("citizenships").visibleIf, [{ field: "citizen_of_country", op: "equals", value: "Yes" }]);
  assert.deepEqual(q("passports").visibleIf, [{ field: "has_passport", op: "equals", value: "Yes" }]);
  const fields = q("passports").metadata.fields;
  const name = fields.find((f) => f.answerKey === "name");
  assert.equal(name.optionsSource, "sponsorNames");
  assert.deepEqual(fields.find((f) => f.answerKey === "family_name").visibleIf, [{ field: "name", op: "notExists" }]);
  assert.deepEqual(fields.find((f) => f.answerKey === "original_date").visibleIf, [{ field: "is_original_date", op: "equals", value: "No" }]);
  assert.equal(q("citizenships").metadata.presentation.columns.length, 4);
});

test("partner family sponsor family lists the sponsor's relatives with the sentence above the list", () => {
  const page = partner.pages.find((item) => item.route === "/intake/partner/family-sponsor/family");
  assert.equal(page.metadata.dynamicParity, "certified");
  assert.equal(page.introBlocks.length, 0);
  const list = page.questions.find((q) => q.answerKey === "family_members");
  assert.equal(list.label, "Family Members for {sponsorName}");
  assert.match(list.description, /including if they are deceased\)$/);
  assert.equal(list.metadata.presentation.columns.length, 3);
  assert.ok(list.metadata.fields.some((f) => f.type === "heading" && f.label === "Personal Details"));
  assert.equal(list.metadata.fields.find((f) => f.answerKey === "relationship").label, "This person is {sponsorName}'s:");
});

test("partner family sponsor circumstances shows the employment list after Yes and job details only for working statuses", () => {
  const page = partner.pages.find((item) => item.route === "/intake/partner/family-sponsor/circumstances");
  assert.equal(page.metadata.dynamicParity, "certified");
  const list = page.questions.find((q) => q.answerKey === "employment_history");
  assert.deepEqual(list.visibleIf, [{ field: "is_in_paid_employment", op: "equals", value: "Yes" }]);
  const field = (key) => list.metadata.fields.find((f) => f.answerKey === key);
  assert.equal(field("status").required, true);
  assert.equal(field("position").visibleIf[0].op, "in");
  assert.ok(field("financial_support").visibleIf[0].value.includes("Retired"));
  assert.equal(list.metadata.presentation.columns.length, 5);
  assert.ok(page.questions.some((q) => q.type === "heading" && q.label === "Financial Details for {sponsorName}"));
});

test("partner family sponsor addresses has the When and Legal Status blocks and no typed stars in labels", () => {
  const page = partner.pages.find((item) => item.route === "/intake/partner/family-sponsor/addresses");
  assert.equal(page.metadata.dynamicParity, "certified");
  const list = page.questions.find((q) => q.answerKey === "addresses");
  assert.equal(list.label, "Addresses for {sponsorName}");
  const labels = list.metadata.fields.filter((f) => f.answerKey).map((f) => f.label);
  assert.ok(labels.every((label) => !label.endsWith("*")));
  assert.ok(list.metadata.fields.some((f) => f.type === "heading" && f.label === "When"));
  assert.ok(list.metadata.fields.some((f) => f.type === "heading" && f.label === "Legal Status"));
  assert.equal(list.metadata.fields.find((f) => f.answerKey === "date_from").required, true);
  assert.equal(list.metadata.presentation.columns.length, 4);
});

test("partner family sponsor contact details keeps phone rows together and typed country codes", () => {
  const page = partner.pages.find((item) => item.route === "/intake/partner/family-sponsor/contact");
  assert.equal(page.metadata.dynamicParity, "certified");
  const q = (key) => page.questions.find((item) => item.answerKey === key);
  assert.equal(q("after_hours_phone_country_code").type, "text");
  assert.equal(q("after_hours_phone_country_code").metadata.rowGroup, "after_hours");
  assert.equal(q("after_hours_phone_area_code").placeholder, "Area Code");
  assert.equal(q("mobile_phone_number").placeholder, "Number");
  assert.equal(q("email_address").inputType, "email");
  assert.ok(page.questions.some((item) => item.type === "heading" && item.label === "Postal Address"));
  assert.equal(q("postal_country").placeholder, "Choose Country");
});

test("partner family sponsor previous sponsorships lets the person be picked or typed in", () => {
  const page = partner.pages.find((item) => item.route === "/intake/partner/family-sponsor/previous-sponsorship");
  assert.equal(page.metadata.dynamicParity, "certified");
  const list = page.questions.find((q) => q.answerKey === "previous_sponsorships");
  const field = (key) => list.metadata.fields.find((f) => f.answerKey === key);
  assert.equal(field("selected_person").optionsSource, "sponsoredPeople");
  assert.deepEqual(field("family_name").visibleIf, [{ field: "selected_person", op: "notExists" }]);
  assert.equal(field("visa_subclass").required, true);
  assert.equal(field("application_date").required, true);
  assert.equal(list.metadata.presentation.columns[0].format, "sponsoredPersonName");
  assert.ok(list.metadata.fields.some((f) => f.type === "heading" && f.label === "Who was previously Sponsored?"));
});

test("partner family sponsor travel opens the arrival date and visa list by visa status", () => {
  const page = partner.pages.find((item) => item.route === "/intake/partner/family-sponsor/travel");
  assert.equal(page.metadata.dynamicParity, "certified");
  const q = (key) => page.questions.find((item) => item.answerKey === key);
  assert.equal(q("arrival_date").label, "Date of Arrival in Australia");
  assert.equal(q("arrival_date").visibleIf[0].value.length, 5);
  assert.equal(q("australian_visas").visibleIf[0].value.length, 3);
  assert.equal(q("has_travel_history").type, "radio");
  assert.deepEqual(q("travel_history").visibleIf, [{ field: "has_travel_history", op: "equals", value: "Yes" }]);
  const fields = q("travel_history").metadata.fields;
  assert.equal(fields.find((f) => f.answerKey === "country").required, true);
  assert.equal(q("travel_history").metadata.presentation.columns.length, 4);
  assert.ok(page.questions.some((item) => item.type === "heading" && item.label === "Travel History for {sponsorName}"));
});

test("partner family sponsor character starts every declaration on No and rebuilds each pop-up", () => {
  const page = partner.pages.find((item) => item.route === "/intake/partner/family-sponsor/character");
  assert.equal(page.metadata.dynamicParity, "certified");
  assert.equal(page.introBlocks.length, 3);
  assert.equal(page.introBlocks[2].items.length, 3);
  const lists = page.questions.filter((q) => q.type === "repeater");
  assert.equal(lists.length, 14);
  const service = lists.find((q) => q.answerKey === "military_service_details");
  assert.equal(service.metadata.fields[0].label, "Sponsor: {sponsorName}");
  assert.equal(service.metadata.presentation.columns[0].label, "Country of Service");
  assert.equal(service.metadata.fields.find((f) => f.answerKey === "date_to").label, "Date To (leave blank if ongoing)");
  const offence = lists.find((q) => q.answerKey === "convicted_general_offence_details");
  assert.equal(offence.metadata.fields.find((f) => f.answerKey === "date").label, "Date of Offence");
  const debts = lists.find((q) => q.answerKey === "outstanding_debts_details");
  assert.ok(!debts.metadata.presentation.columns.some((column) => column.key === "date"));
});
