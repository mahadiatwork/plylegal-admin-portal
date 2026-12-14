/*
 * Protection "Education" page (main applicant).
 *
 * The old page shows only the education list (the "has secondary education" answer is always
 * stored as "yes"). A Primary and a Secondary school record are both required before continuing.
 */

export const PROTECTION_EDUCATION_ROUTE = "/intake/protection/main-applicant/education";

const QUALIFICATIONS = ["Primary", "Secondary", "Diploma/Certificate", "Bachelor's", "Master's", "Doctorate/PhD", "Other"];

const COLUMNS = [
  { key: "institution", label: "Institution" },
  { key: "qualification", label: "Qualification" },
  { key: "field", label: "Field" },
  { key: "date_from_day", label: "From", format: "groupedDate" },
  { key: "date_to_day", label: "To", format: "groupedDateOrOngoing" },
  { key: "country", label: "Country" },
];

const DESCRIPTION = "Add primary and secondary school education details, followed by any further study or training.";

export function enrichProtectionEducationPage(page) {
  if (page.route !== PROTECTION_EDUCATION_ROUTE) return page;
  const questions = page.questions.map((question) => {
    if (question.answerKey === "has_secondary_education") {
      // Not asked on the old page; always stored as "yes".
      return { ...question, metadata: { ...question.metadata, storageOnly: true } };
    }
    if (question.answerKey !== "education_history") return question;
    const fields = (question.metadata?.fields || []).map((field) => {
      if (field.answerKey === "qualification") {
        return { ...field, options: QUALIFICATIONS.map((value) => ({ value, label: value })) };
      }
      if (field.answerKey === "graduated") {
        const label = "Graduated/Completed?";
        return { ...field, label, metadata: { ...field.metadata, originalLabel: label } };
      }
      if (field.answerKey === "date_from" || field.answerKey === "date_to") return { ...field, yearRange: 130 };
      return field;
    });
    const presentation = { ...(question.metadata?.presentation || {}), columns: COLUMNS.map((column) => ({ ...column })) };
    return {
      ...question,
      description: DESCRIPTION,
      metadata: {
        ...question.metadata,
        fields,
        presentation,
        originalPresentation: JSON.parse(JSON.stringify(presentation)),
        validation: {
          rules: [
            { id: "datePartsAllOrNone", field: "date_to_day", config: { message: "Complete all Date To fields or leave them blank if ongoing." } },
            { id: "dateToNotBeforeDateFrom", field: "date_to_day", config: { fromField: "date_from_day", message: "Date To cannot be before Date From." } },
            {
              id: "rowsMustInclude",
              field: "education_history",
              config: { field: "qualification", values: ["Primary", "Secondary"], message: "Add {missing} school education details before continuing." },
            },
          ],
        },
      },
    };
  });
  return { ...page, questions };
}

export const protectionEducationRules = {
  defaults: { has_secondary_education: "yes" },
  // The popup started "Graduated/Completed?" on No.
  fieldDefaults: { education_history: { graduated: "no" } },
  // The old popup stored "01" ... "31" for the day and the month by name.
  dateFormats: { "*": { day: "padded", month: "name" } },
};
