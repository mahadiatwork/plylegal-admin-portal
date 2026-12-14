/*
 * Protection "Contacts" page. Puts back the old page's wording and layout: the page sentence, the
 * "Personal Contacts for ..." heading, the Yes/No question with the applicant's name, the list showing
 * only after "Yes", and the "Personal Contact" popup with its Personal Details / Contact Information /
 * Residential Address sections, phone rows, dropdown wording and Name / Date of Birth / Relationship table.
 */
export const PROTECTION_CONTACTS_ROUTE = "/intake/protection/all-applicants/contacts";

const GATE = "has_family_in_australia";
const LIST = "main_applicant_contacts";

const INTRO = "For everyone who is to be included in this application, provide the following details about their Australian contacts:";

const PHONE_ROWS = {
  after_hours: ["after_hours_phone_country_code", "after_hours_phone_area_code", "after_hours_phone_number"],
  office_hours: ["office_hours_phone_country_code", "office_hours_phone_area_code", "office_hours_phone_number"],
  mobile: ["mobile_phone_country_code", "mobile_phone_number"],
};

const cleanLabel = (label) => String(label || "").replace(/\s*\*\s*$/, "").trim();

const display = (id, type, label) => ({ id, type, label, metadata: { originalLabel: label } });

function tidyField(field) {
  let label = cleanLabel(field.label);
  if (field.answerKey === "relationship") label = "Relationship to {mainApplicantName}";
  const next = { ...field, label, metadata: { ...field.metadata, originalLabel: label } };
  if (field.answerKey === "relationship") next.placeholder = "Choose Relationship";
  if (field.answerKey === "nationality") next.placeholder = "Choose Nationality";
  if (field.answerKey === "birth") next.label = "Date of Birth";
  for (const [row, keys] of Object.entries(PHONE_ROWS)) {
    const index = keys.indexOf(field.answerKey);
    if (index === -1) continue;
    const isCode = index === 0;
    next.metadata = { ...next.metadata, rowGroup: row };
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

export function enrichProtectionContactsPage(page) {
  if (page.route !== PROTECTION_CONTACTS_ROUTE) return page;
  const heading = display(`${page.id}-personal-heading`, "heading", "Personal Contacts for {mainApplicantName}");
  const questions = [heading];
  page.questions.forEach((question) => {
    if (question.answerKey === GATE) {
      const label = "Does {mainApplicantName} have any family (parents, siblings, children) in Australia who have not already been listed previously in this questionnaire?";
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
      if (field.answerKey === "after_hours_phone_country_code") fields.push(display(`${question.id}-contact`, "heading", "Contact Information"));
      if (field.answerKey === "address_line1") {
        fields.push(display(`${question.id}-address`, "heading", "Residential Address"));
        fields.push(display(`${question.id}-address-note`, "paragraph", "This must be a physical address, not a PO Box Number"));
      }
      fields.push(tidyField(field));
    });
    questions.push({
      ...question,
      visibleIf: [{ field: GATE, op: "equals", value: "yes" }],
      metadata: {
        ...question.metadata,
        fields,
        validation: { rules: [{ id: "emailFormat", field: "email_address", config: { message: "Invalid email address" } }] },
        presentation: {
          ...question.metadata.presentation,
          hideLabel: true,
          addLabel: "Add",
          emptyMessage: "No contacts added",
          addDialogTitle: "Personal Contact",
          editDialogTitle: "Personal Contact",
          columns: [
            { key: "family_name", label: "Name", format: "fullName" },
            { key: "birth_day", label: "Date of Birth", format: "shortDate" },
            { key: "relationship", label: "Relationship" },
          ],
        },
      },
    });
  });
  return {
    ...page,
    introBlocks: [{ type: "paragraph", text: INTRO }],
    metadata: { ...page.metadata, originalIntroBlocks: [{ type: "paragraph", text: INTRO }] },
    questions,
  };
}

export const protectionContactsRules = {
  defaults: { [GATE]: "no" },
  // The old popup saved plain day numbers ("5") and month numbers ("3").
  dateFormats: { "*": { day: "number", month: "number" } },
};
