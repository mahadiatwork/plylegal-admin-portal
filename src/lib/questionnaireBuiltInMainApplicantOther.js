import { otherNameEvidenceRules } from "./questionnaireBuiltInTemporaryWorkDynamic.js";

/*
 * Main Applicant "Other Names" page for Protection and Partner.
 * It is not the 482 page: the Protection and Partner pages also ask about a Chinese Commercial Code,
 * Russian descent and previous dates of birth, and each other name has a "Use this name" choice.
 */
export const MAIN_APPLICANT_OTHER_ROUTES = ["protection", "partner"].map((visa) => `/intake/${visa}/main-applicant/other`);
const GROUP = "Other Personal Details";
const yes = (field) => [{ field, op: "equals", value: "yes" }];

const clone = (value) => JSON.parse(JSON.stringify(value));

export function enrichMainApplicantOtherPage(page) {
  if (!MAIN_APPLICANT_OTHER_ROUTES.includes(page.route)) return page;
  const partner = page.route.startsWith("/intake/partner/");
  // The Partner page needs the Chinese code and both Russian patronymic names once "Yes" is chosen.
  const partnerRequired = { chinese_code: "", patronymic_family_name: "Enter Family Name", patronymic_given_names: "Enter Given Names" };
  const questions = page.questions.map((question) => {
    const base = { ...question, metadata: { ...question.metadata, group: GROUP } };
    if (partner && question.answerKey in partnerRequired) {
      const placeholder = partnerRequired[question.answerKey];
      return {
        ...base,
        required: true,
        ...(placeholder ? { placeholder, metadata: { ...base.metadata, originalPlaceholder: placeholder } } : {}),
      };
    }
    if (question.answerKey === "other_names") {
      // The popup asks for the name, the reason and "use this name", then the evidence section.
      const fields = (question.metadata?.fields || []).map((field) => {
        if (field.answerKey !== "issuing_country") return field;
        // The old page used a free-text box for the issuing country.
        const { optionsSource, ...rest } = field;
        return { ...rest, type: "text" };
      });
      const use = fields.find((field) => field.answerKey === "use_in_application");
      const rest = fields.filter((field) => field.answerKey !== "use_in_application");
      const at = rest.findIndex((field) => field.answerKey === "reason_for_change") + 1;
      const ordered = use && at > 0 ? [...rest.slice(0, at), use, ...rest.slice(at)] : fields;
      const columns = [
        { key: "family_name", label: "Family Name" },
        { key: "given_names", label: "Given Names" },
        { key: "reason_for_change", label: "Reason for Change" },
      ];
      const presentation = { ...(question.metadata?.presentation || {}), columns };
      return {
        ...base,
        metadata: { ...base.metadata, fields: ordered, presentation, originalPresentation: clone(presentation) },
      };
    }
    if (question.answerKey === "prev_dobs") {
      const field = {
        id: `${question.id}-date_of_birth`,
        answerKey: "date_of_birth",
        label: "Date of Birth",
        type: "dateParts",
        required: true,
        parts: { day: "date_of_birth_day", month: "date_of_birth_month", year: "date_of_birth_year" },
        metadata: {
          originalLabel: "Date of Birth",
          fieldGroup: { id: "date_of_birth", label: "Date of Birth", kind: "dateParts", order: ["day", "month", "year"] },
        },
      };
      const presentation = {
        ...(question.metadata?.presentation || {}),
        emptyMessage: partner ? "No previous dates of birth added" : "No previous birth dates added",
        columns: [{ key: "date_of_birth", label: "Date of Birth", format: "groupedDate" }],
      };
      return {
        ...base,
        label: "Previous Dates of Birth",
        metadata: {
          ...base.metadata,
          originalLabel: "Previous Dates of Birth",
          fields: [field],
          presentation,
          originalPresentation: clone(presentation),
        },
      };
    }
    return base;
  });
  return { ...page, questions };
}

/** Parity rules shared by the Protection and Partner Main Applicant Other Names pages. */
export const mainApplicantOtherRules = {
  defaults: { has_other_names: "no", use_chinese_code: "no", russian_descent: "no", has_prev_dob: "no" },
  fieldDefaults: { other_names: { has_evidence: "no", use_in_application: "no" } },
  fieldGroups: otherNameEvidenceRules.fieldGroups,
  // The old page stored plain numbers for day and month ("1" ... "12").
  dateFormats: { "*": { day: "number", month: "number" } },
  visibleIf: {
    ...otherNameEvidenceRules.visibleIf,
    other_names: yes("has_other_names"),
    prev_dobs: yes("has_prev_dob"),
  },
};
