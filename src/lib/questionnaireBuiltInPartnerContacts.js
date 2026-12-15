/*
 * Partner "Additional Contact Information" page (all applicants). Puts back what the old page showed:
 * the Yes/No question with the main applicant's name (it starts on "Yes"), the contacts list only after
 * "Yes", the "Personal Contact" popup with its Personal Details / Contact Information / Residential
 * Address sections and phone rows, the required answers, the email check, and the Additional Notes box
 * LAST (the saved page had it first, as a one-line box).
 */
export const PARTNER_CONTACTS_ROUTE = "/intake/partner/all-applicants/contacts";

const GATE = "has_family_in_australia";
const LIST = "family_in_australia";
const NOTE = "contacts_note";

const PHONE_ROWS = {
  after_hours: ["phone_country_code_hours", "phone_area_code_hours", "phone_number_hours"],
  office_hours: ["phone_country_code_office", "phone_area_code_office", "phone_number_office"],
  mobile: ["phone_country_code_mobile", "phone_number_mobile"],
};
const PHONE_LABELS = { after_hours: "After Hours Phone Number", office_hours: "Office Hours Phone Number", mobile: "Mobile Number" };

const LABELS = {
  family_name: "Family Name",
  given_names: "Given Names",
  gender: "Gender",
  relationship: "Relationship to the main applicant",
  nationality: "Nationality",
  birth: "Date of Birth",
  country_of_birth: "Country of Birth",
  suburb_of_birth: "Suburb of Birth",
  city_of_birth: "City or Town of Birth",
  state_of_birth: "State or Province of Birth",
  email: "Email Address",
  residential_address: "Address (including street number and name)",
  residential_address_line2: "Address Line 2",
  residential_suburb: "Suburb / Town",
  residential_state: "State / Territory",
  residential_postcode: "Postcode",
  residential_country: "Country",
};
const PLACEHOLDERS = {
  relationship: "Choose Relationship",
  nationality: "Choose Nationality",
  country_of_birth: "Choose Country",
  residential_country: "Choose Country",
};
const REQUIRED = new Set([
  "family_name", "given_names", "relationship", "nationality", "birth", "country_of_birth",
  "residential_address", "residential_suburb", "residential_state", "residential_postcode", "residential_country",
]);

const display = (id, type, label) => ({ id, type, label, metadata: { originalLabel: label } });

function tidyField(field) {
  const key = field.answerKey;
  const next = { ...field, metadata: { ...field.metadata } };
  // The saved page had shifted placeholders ("Area Code" on country codes, "Choose Country" on nationality...).
  delete next.placeholder;
  if (LABELS[key]) next.label = LABELS[key];
  if (PLACEHOLDERS[key]) next.placeholder = PLACEHOLDERS[key];
  if (key === "residential_country") next.optionsSource = "countries";
  next.required = REQUIRED.has(key);
  next.metadata.originalLabel = next.label;
  for (const [row, keys] of Object.entries(PHONE_ROWS)) {
    const index = keys.indexOf(key);
    if (index === -1) continue;
    const isCode = index === 0;
    next.label = PHONE_LABELS[row];
    next.metadata = { ...next.metadata, originalLabel: PHONE_LABELS[row], rowGroup: row };
    next.placeholder = isCode ? "Country Code" : keys.length === 3 && index === 1 ? "Area Code" : "Number";
    if (isCode) {
      next.type = "select";
      delete next.options;
      next.optionsSource = "countryCodes";
    } else {
      next.type = "text";
    }
  }
  return next;
}

export function enrichPartnerContactsPage(page) {
  if (page.route !== PARTNER_CONTACTS_ROUTE) return page;
  const noteQuestion = page.questions.find((question) => question.answerKey === NOTE);
  const questions = [];
  page.questions.forEach((question) => {
    if (question.answerKey === NOTE) return;
    if (question.answerKey === GATE) {
      const label = "Does the Main Applicant ({mainApplicantName}) have any family (parents, siblings, children) in Australia who have not already been listed previously in this questionnaire?";
      questions.push({ ...question, label, metadata: { ...question.metadata, originalLabel: label } });
      return;
    }
    if (question.answerKey !== LIST) {
      questions.push(question);
      return;
    }
    const fields = [display(`${question.id}-note`, "paragraph", "Enter as much information about this Contact Person as possible")];
    question.metadata.fields.forEach((field) => {
      if (field.answerKey === "family_name") fields.push(display(`${question.id}-personal`, "heading", "Personal Details"));
      if (field.answerKey === "phone_country_code_hours") fields.push(display(`${question.id}-contact`, "heading", "Contact Information"));
      if (field.answerKey === "residential_address") {
        fields.push(display(`${question.id}-address`, "heading", "Residential Address"));
        fields.push(display(`${question.id}-address-note`, "paragraph", "This must be a physical address, not a PO Box Number"));
      }
      fields.push(tidyField(field));
    });
    questions.push({
      ...question,
      visibleIf: [{ field: GATE, op: "equals", value: "Yes" }],
      metadata: {
        ...question.metadata,
        fields,
        validation: { rules: [{ id: "emailFormat", field: "email", config: { message: "Invalid email" } }] },
        presentation: {
          ...question.metadata.presentation,
          hideLabel: true,
          addLabel: "Add",
          emptyMessage: "No contacts added yet",
          addDialogTitle: "Personal Contact",
          editDialogTitle: "Personal Contact",
          columns: [
            { key: "family_name", label: "Family Name" },
            { key: "given_names", label: "Given Names" },
            { key: "relationship", label: "Relationship" },
          ],
        },
      },
    });
  });
  if (noteQuestion) questions.push({ ...noteQuestion, type: "textarea" });
  return { ...page, questions };
}

export const partnerContactsRules = {
  // The old page started on "Yes" (and treated an empty saved value as "Yes").
  defaults: { [GATE]: "Yes" },
  // The old date selector stored plain numbers: day "5", month "3".
  dateFormats: { "*": { day: "number", month: "number" } },
};
