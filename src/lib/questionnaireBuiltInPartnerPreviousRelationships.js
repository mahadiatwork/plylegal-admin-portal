/*
 * Partner "Previous Relationships" and "Supporting Witnesses for Current Relationship" pages.
 *
 * Previous Relationships: the two Yes/No questions are radio buttons that start on "No"; each list is
 * introduced by "Enter details of all Previous Relationships" and shows Name / Date of Birth /
 * Type of Relationship / Date Ceased ("Ongoing" when blank); the popup is "Previous Relationship" with
 * "Enter details of previous relationship", a Personal Details heading, the old date labels and the
 * old date checks (all parts or none, ceased not before started).
 *
 * Supporting Witnesses: popup sections "Personal Details", "How does this Supporting Witness know the
 * Main Applicant (name) and (spouse name)?", "Telephone and Email Contact" and "Residential Address",
 * the name-based relationship wording, side-by-side phone rows, email check, and a table showing
 * Name / Date of Birth / Relationship ("Friend / Cousin"). At least two witnesses are needed.
 */
export const PARTNER_PREVIOUS_RELATIONSHIPS_ROUTE = "/intake/partner/relationships/previous-relationships";
export const PARTNER_SUPPORTING_WITNESSES_ROUTE = "/intake/partner/relationships/supporting-witnesses";

const display = (id, type, label) => ({ id, type, label, metadata: { originalLabel: label } });
const relabel = (field, label, extra = {}) => ({ ...field, label, ...extra, metadata: { ...field.metadata, originalLabel: label } });
const withoutPlaceholder = (field) => {
  const { placeholder, ...rest } = field;
  return rest;
};

const PREVIOUS_LISTS = [
  { list: "applicant_previous_relationships_list", gate: "applicant_previous_relationships" },
  { list: "spouse_previous_relationships_list", gate: "spouse_previous_relationships" },
];

function previousField(field) {
  switch (field.answerKey) {
    case "birth": {
      const next = relabel(field, "Date of Birth");
      if (next.metadata.fieldGroup) next.metadata.fieldGroup = { ...next.metadata.fieldGroup, label: "Date of Birth" };
      return next;
    }
    case "relationship_started": {
      const next = relabel(field, "Date Relationship Started");
      if (next.metadata.fieldGroup) next.metadata.fieldGroup = { ...next.metadata.fieldGroup, label: "Date Relationship Started" };
      return next;
    }
    case "relationship_ceased": {
      const label = "Date Relationship Ceased (leave blank if ongoing)";
      const next = relabel(field, label);
      if (next.metadata.fieldGroup) next.metadata.fieldGroup = { ...next.metadata.fieldGroup, label };
      return next;
    }
    case "number_of_children":
      return { ...field, inputType: "number" };
    default:
      return field;
  }
}

export function enrichPartnerPreviousRelationshipsPage(page) {
  if (page.route !== PARTNER_PREVIOUS_RELATIONSHIPS_ROUTE) return page;
  const questions = page.questions.map((question) => {
    const gate = PREVIOUS_LISTS.find((item) => item.gate === question.answerKey);
    if (gate) return { ...question, type: "radio" };
    const entry = PREVIOUS_LISTS.find((item) => item.list === question.answerKey);
    if (!entry) return question;
    const description = "Enter details of all Previous Relationships";
    const fields = [display(`${question.id}-personal`, "heading", "Personal Details")];
    question.metadata.fields.forEach((field) => fields.push(previousField(field)));
    const presentation = {
      ...question.metadata.presentation,
      hideLabel: true,
      addLabel: "Add",
      emptyMessage: "No entries added",
      addDialogTitle: "Previous Relationship",
      editDialogTitle: "Previous Relationship",
      dialogSubtitle: "Enter details of previous relationship",
      columns: [
        { key: "family_name", label: "Name", format: "fullName" },
        { key: "birth_day", label: "Date of Birth", format: "monthDayYear" },
        { key: "type_of_relationship", label: "Type of Relationship" },
        { key: "relationship_ceased_day", label: "Date Ceased", format: "monthDayYearOrOngoing" },
      ],
    };
    delete presentation.sections;
    return {
      ...question,
      description,
      metadata: {
        ...question.metadata,
        originalDescription: description,
        fields,
        presentation,
        validation: {
          rules: [
            { id: "minRowsWhenEquals", field: question.answerKey, config: { field: entry.gate, value: "Yes", min: 1, message: "At least one previous relationship entry is required" } },
            { id: "datePartsAllOrNone", field: "relationship_started_day", config: { message: "All date parts must be completed or left empty" } },
            { id: "datePartsAllOrNone", field: "relationship_ceased_day", config: { message: "All date parts must be completed or left empty" } },
            { id: "dateToNotBeforeDateFrom", field: "relationship_ceased_day", config: { fromField: "relationship_started_day", message: "Date Relationship Ceased must not be earlier than Date Relationship Started" } },
          ],
        },
      },
    };
  });
  return { ...page, questions };
}

const PHONE_ROWS = {
  after_hours: ["after_hours_phone_country_code", "after_hours_phone_area_code", "after_hours_phone_number"],
  office_hours: ["office_hours_phone_country_code", "office_hours_phone_area_code", "office_hours_phone_number"],
  mobile: ["mobile_phone_country_code", "mobile_phone_number"],
};

const WITNESS_LABELS = {
  birth: "Date of Birth",
  years_known_main_applicant: "Number of Years this person has known the Main Applicant ({mainApplicantName})",
  years_known_spouse: "Number of Years this person has known {spouseName}",
  address_line1: "Address (including Street Number and Name)",
};

function witnessField(field) {
  const key = field.answerKey;
  let next = field;
  if (key === "relationship_to_main_applicant") next = relabel(withoutPlaceholder(field), "This person is the Main Applicant ({mainApplicantName})'s:", { placeholder: "Choose Relationship" });
  else if (key === "relationship_to_spouse") next = relabel(withoutPlaceholder(field), "This person is {spouseName}'s:", { placeholder: "Choose Relationship" });
  else if (WITNESS_LABELS[key]) {
    next = relabel(field, WITNESS_LABELS[key]);
    if (key === "birth" && next.metadata.fieldGroup) next.metadata = { ...next.metadata, fieldGroup: { ...next.metadata.fieldGroup, label: WITNESS_LABELS[key] } };
  }
  for (const [row, keys] of Object.entries(PHONE_ROWS)) {
    const index = keys.indexOf(key);
    if (index === -1) continue;
    const isCode = index === 0;
    next = {
      ...withoutPlaceholder(next),
      placeholder: isCode ? "Country Code" : keys.length === 3 && index === 1 ? "Area Code" : "Number",
      metadata: { ...next.metadata, rowGroup: row },
    };
    if (isCode) {
      const { options, ...rest } = next;
      next = { ...rest, type: "select", optionsSource: "countryCodes" };
    } else {
      next = { ...next, type: "text" };
    }
  }
  return next;
}

export function enrichPartnerSupportingWitnessesPage(page) {
  if (page.route !== PARTNER_SUPPORTING_WITNESSES_ROUTE) return page;
  const questions = page.questions.map((question) => {
    if (question.answerKey !== "supporting_witnesses") return question;
    const fields = [];
    question.metadata.fields.forEach((field) => {
      const key = field.answerKey;
      if (key === "family_name") fields.push(display(`${question.id}-personal`, "heading", "Personal Details"));
      if (key === "relationship_to_main_applicant") fields.push(display(`${question.id}-knows`, "heading", "How does this Supporting Witness know the Main Applicant ({mainApplicantName}) and {spouseName}?"));
      if (key === "after_hours_phone_country_code") fields.push(display(`${question.id}-contact`, "heading", "Telephone and Email Contact"));
      if (key === "address_line1") {
        fields.push(display(`${question.id}-address`, "heading", "Residential Address"));
        fields.push(display(`${question.id}-address-note`, "paragraph", "This must be a physical address, not a PO Box Number"));
      }
      fields.push(witnessField(field));
    });
    const presentation = {
      ...question.metadata.presentation,
      hideLabel: true,
      addLabel: "Add",
      emptyMessage: "No entries added",
      addDialogTitle: "Supporting Witness",
      editDialogTitle: "Supporting Witness",
      dialogSubtitle: "Enter details of supporting witness of the relationship between you and your Spouse/Partner.",
      columns: [
        { key: "family_name", label: "Name", format: "fullName" },
        { key: "birth_day", label: "Date of Birth", format: "monthDayYear" },
        { key: "relationship_to_main_applicant", label: "Relationship", format: "relationshipPair" },
      ],
    };
    delete presentation.sections;
    return {
      ...question,
      metadata: {
        ...question.metadata,
        fields,
        presentation,
        validation: {
          rules: [
            { id: "minimumRows", field: "supporting_witnesses", config: { min: 2, message: "At least two supporting witnesses are required" } },
            { id: "emailFormat", field: "email_address", config: { message: "Invalid email address" } },
          ],
        },
      },
    };
  });
  return { ...page, questions };
}

export const partnerPreviousRelationshipsRules = {
  defaults: { applicant_previous_relationships: "No", spouse_previous_relationships: "No" },
  // Day and month as plain numbers (the old date selector stores "1" for January).
  dateFormats: { "*": { day: "number", month: "number" } },
};

export const partnerSupportingWitnessesRules = {
  dateFormats: { "*": { day: "number", month: "number" } },
};
