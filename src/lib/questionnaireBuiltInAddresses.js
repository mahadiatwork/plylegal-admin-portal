/*
 * "Addresses" page for all applicants (Protection and Partner).
 *
 * Protection: the Client Portal already knows this page's special storage (the main applicant's list plus
 * one list for every other applicant, and the "no gaps in the last 20 years" check). Here the questions,
 * wording, table columns and date checks of the old page are put back.
 * Partner: one list of addresses where each address says which applicants it applies to.
 */

export const PROTECTION_ADDRESSES_ROUTE = "/intake/protection/all-applicants/addresses";
export const PARTNER_ADDRESSES_ROUTE = "/intake/partner/all-applicants/addresses";

const INTRO = "Provide the residential history of all applicants included in this application.";

function setIntro(page) {
  const introBlocks = [{ type: "paragraph", text: INTRO }];
  return { ...page, introBlocks, metadata: { ...page.metadata, originalIntroBlocks: introBlocks } };
}

function relabelFields(fields, labels) {
  return fields.map((field) => (labels[field.answerKey]
    ? { ...field, label: labels[field.answerKey], metadata: { ...field.metadata, originalLabel: labels[field.answerKey] } }
    : field));
}

export function enrichProtectionAddressesPage(page) {
  if (page.route !== PROTECTION_ADDRESSES_ROUTE) return page;
  const next = setIntro(page);
  return {
    ...next,
    questions: next.questions.map((question) => {
      if (question.answerKey === "addresses_by_applicant") {
        return {
          ...question,
          label: "Addresses for each additional applicant",
          description: "Enter every address lived at during the previous 20 years for each applicant, including the current address. There can be no gaps in dates.",
          metadata: { ...question.metadata, originalLabel: "Addresses for each additional applicant" },
        };
      }
      if (question.answerKey !== "main_applicant_addresses") return question;
      const fields = relabelFields(question.metadata.fields, {
        address_line1: "Address (including street number and name)",
        suburb: "Suburb / Town",
        postcode: "Postcode",
        country: "Country",
        date_from: "Date from",
        legal_status: "Legal Status in this Country",
      }).map((field) => {
        if (field.answerKey === "country") return { ...field, placeholder: "Choose Country" };
        if (field.answerKey === "legal_status") return { ...field, placeholder: "Choose Legal Status" };
        return field;
      });
      return {
        ...question,
        label: "Main applicant address history",
        description: "Enter every address lived at during the previous 20 years, including the current address. There can be no gaps in dates.",
        metadata: {
          ...question.metadata,
          originalLabel: "Main applicant address history",
          fields,
          presentation: {
            ...question.metadata.presentation,
            emptyMessage: "No addresses added",
            addDialogTitle: "Address",
            editDialogTitle: "Address",
            columns: [
              { key: "date_from_day", label: "Date From", format: "shortDate" },
              { key: "date_to_day", label: "Date To", format: "shortDateOrOngoing" },
              { key: "address_line1", label: "Address", format: "addressLine" },
              { key: "legal_status", label: "Legal Status in this Country" },
            ],
          },
          validation: { rules: [
            { id: "datePartsAllOrNone", field: "date_to_day", config: { message: "All date fields (Day, Month, Year) must be filled for Date To" } },
            { id: "dateToNotBeforeDateFrom", field: "date_to_day", config: { fromField: "date_from_day", message: "Date To must not be earlier than Date From" } },
          ] },
        },
      };
    }),
  };
}

export const protectionAddressesRules = {
  defaults: { all_same_address: "no" },
  // Days and months were saved as plain numbers ("5", "3").
  dateFormats: { "*": { day: "number", month: "number" } },
  fieldGroups: { main_applicant_addresses: { date_from: "When", legal_status: "Legal Status" } },
  pageMetadata: { answerLayout: "applicantAddresses" },
};

export function enrichPartnerAddressesPage(page) {
  if (page.route !== PARTNER_ADDRESSES_ROUTE) return page;
  return {
    ...page,
    questions: page.questions.map((question) => {
      if (question.answerKey !== "address_history") return question;
      const fields = relabelFields(question.metadata.fields, { date_from: "Date from" }).map((field) => {
        if (field.answerKey === "applicant_ids") {
          return {
            ...field,
            type: "select",
            required: false,
            options: undefined,
            optionsSource: "applicantIds",
            metadata: { ...field.metadata, itemType: "string", collection: "multi-select-array" },
          };
        }
        if (field.answerKey === "country") return { ...field, placeholder: "Choose Country" };
        if (field.answerKey === "legal_status") return { ...field, placeholder: "Choose Legal Status" };
        return field;
      });
      return {
        ...question,
        label: "Address History",
        metadata: {
          ...question.metadata,
          originalLabel: "Address History",
          fields,
          presentation: {
            ...question.metadata.presentation,
            addDialogTitle: "Address",
            editDialogTitle: "Address",
            columns: [
              { key: "applicant_ids", label: "Applicant(s)", format: "applicantNames" },
              { key: "address1", label: "Address" },
              { key: "suburb", label: "Suburb" },
              { key: "country", label: "Country" },
              { key: "date_from_day", label: "From", format: "yearFromDateParts" },
              { key: "date_to_day", label: "To", format: "yearFromDateParts" },
            ],
          },
        },
      };
    }),
  };
}

export const partnerAddressesRules = {
  defaults: { all_same_address: "no" },
  dateFormats: { "*": { day: "padded", month: "name" } },
  fieldGroups: { address_history: { applicant_ids: "Address", date_from: "When", legal_status: "Legal Status" } },
};
