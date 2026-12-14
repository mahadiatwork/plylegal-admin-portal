/*
 * "Visas" page of the Protection and Partner questionnaires (the person's Australian visa history).
 *
 * The visa list itself already exists in the built-in definition; this file adds what the old pages
 * had on top of it: wording, which questions appear for which outcome (Granted / Refused / Withdrawn /
 * cancelled), which of them are required, the table columns and, for Protection, the Linked Passport
 * choice list (the main applicant's passports from the Identity page, with a "None" choice).
 */

export const PROTECTION_VISAS_ROUTE = "/intake/protection/all-applicants/visas";
export const PARTNER_VISAS_ROUTE = "/intake/partner/all-applicants/visas";

const INTRO_PROTECTION = "In this section you are to provide the visa history of the following included Applicants:";
const VISA_LIST_DESCRIPTION = "Enter details of all Australian Visas applied for or held by this person";

const when = (field, op, value) => [{ field, op, value }];

function mapFields(page, repeaterKey, mapper) {
  return {
    ...page,
    questions: page.questions.map((question) => (
      question.answerKey === repeaterKey && Array.isArray(question.metadata?.fields)
        ? { ...question, ...mapper(question) }
        : question
    )),
  };
}

function relabel(fields, labels) {
  return fields.map((field) => (labels[field.answerKey]
    ? { ...field, label: labels[field.answerKey], metadata: { ...field.metadata, originalLabel: labels[field.answerKey] } }
    : field));
}

function withVisibility(fields, visibility) {
  return fields.map((field) => (visibility[field.answerKey] ? { ...field, visibleIf: visibility[field.answerKey] } : field));
}

function withYears(fields, years) {
  return fields.map((field) => (field.type === "dateParts" ? { ...field, yearRange: years } : field));
}

function setIntro(page, text) {
  const introBlocks = [{ type: "paragraph", text }];
  return { ...page, introBlocks, metadata: { ...page.metadata, originalIntroBlocks: introBlocks } };
}

function relabelQuestion(question, label) {
  return { ...question, label, metadata: { ...question.metadata, originalLabel: label, labelTemplate: label } };
}

export function enrichProtectionVisasPage(page) {
  if (page.route !== PROTECTION_VISAS_ROUTE) return page;
  let next = setIntro(page, INTRO_PROTECTION);
  next = {
    ...next,
    questions: next.questions.map((question) => {
      if (question.answerKey === "has_previous_visa") {
        return relabelQuestion(question, "Has {mainApplicantName} ever previously applied for or held a Visa for Australia?");
      }
      if (question.answerKey === "main_applicant_visas") {
        return { ...relabelQuestion(question, "Visa for {mainApplicantName}"), description: VISA_LIST_DESCRIPTION, visibleIf: when("has_previous_visa", "equals", "yes") };
      }
      return question;
    }),
  };
  const granted = when("outcome", "equals", "Granted");
  const decided = when("outcome", "in", ["Refused", "Withdrawn"]);
  const cancelled = when("visa_cancelled", "equals", "yes");
  const required = (field, message, config) => ({ id: "requiredWhenEquals", field, config: { ...config, message } });
  return mapFields(next, "main_applicant_visas", (question) => {
    let fields = relabel(question.metadata.fields, {
      visa_country: "Visa Country",
      visa_type: "Visa Type",
      application_date: "Application Date",
      outcome: "Outcome",
      date_granted: "Date Granted",
      place_of_issue: "Place of Issue",
      visa_number: "Visa Number",
      cancellation_decision_date: "Decision Date",
      cancellation_details: "Enter details:",
      decision_date: "Decision Date",
      decision_details: "Enter details:",
    });
    fields = withVisibility(fields, {
      date_granted: granted,
      expiry_date: granted,
      place_of_issue: granted,
      visa_number: granted,
      visa_cancelled: granted,
      cancellation_decision_date: [...granted, ...cancelled],
      cancellation_details: [...granted, ...cancelled],
      decision_date: decided,
      decision_details: decided,
    });
    fields = withYears(fields, 100).map((field) => (field.answerKey === "linked_passport"
      ? {
        ...field,
        type: "select",
        options: undefined,
        optionsSource: "passports",
        placeholder: "Choose Passport",
        metadata: { ...field.metadata, clearOption: "None" },
      }
      : field));
    return {
      metadata: {
        ...question.metadata,
        fields,
        presentation: {
          ...question.metadata.presentation,
          addDialogTitle: "Visa Application",
          editDialogTitle: "Visa Application",
          columns: [
            { key: "visa_country", label: "Country" },
            { key: "visa_type", label: "Type" },
            { key: "linked_passport", label: "Linked Passport", format: "dashIfEmpty" },
            { key: "decision_date", label: "Decision Date", format: "visaDecisionDate" },
            { key: "outcome", label: "Outcome" },
            { key: "visa_cancelled", label: "Cancelled", format: "yesNoLabel" },
          ],
        },
        validation: { rules: [
          required("date_granted_day", "Date Granted is required when outcome is Granted", { field: "outcome", value: "Granted" }),
          required("place_of_issue", "Place of Issue is required when outcome is Granted", { field: "outcome", value: "Granted" }),
          required("visa_number", "Visa Number is required when outcome is Granted", { field: "outcome", value: "Granted" }),
          required("cancellation_decision_date_day", "Cancellation Decision Date is required when visa is cancelled", { field: "visa_cancelled", value: "yes" }),
          required("cancellation_details", "Cancellation details are required when visa is cancelled", { field: "visa_cancelled", value: "yes" }),
          required("decision_date_day", "Decision Date is required", { field: "outcome", value: "Refused" }),
          required("decision_date_day", "Decision Date is required", { field: "outcome", value: "Withdrawn" }),
          required("decision_details", "Decision details are required", { field: "outcome", value: "Refused" }),
          required("decision_details", "Decision details are required", { field: "outcome", value: "Withdrawn" }),
        ] },
      },
    };
  });
}

export const protectionVisasRules = {
  defaults: { has_previous_visa: "no" },
  fieldDefaults: { main_applicant_visas: { visa_cancelled: "no" } },
  // Days and months were saved as plain numbers ("5", "3").
  dateFormats: { "*": { day: "number", month: "number" } },
  fieldGroups: { main_applicant_visas: { visa_country: "Visa Application", outcome: "Application Outcome", linked_passport: "" } },
};

export function enrichPartnerVisasPage(page) {
  if (page.route !== PARTNER_VISAS_ROUTE) return page;
  const next = {
    ...page,
    questions: page.questions.map((question) => (question.answerKey === "visa_history"
      ? { ...relabelQuestion(question, "Visa for main applicant"), description: VISA_LIST_DESCRIPTION }
      : question)),
  };
  return mapFields(next, "visa_history", (question) => {
    let fields = withVisibility(question.metadata.fields, {
      decision_date: [{ op: "anyOf", value: [
        { field: "outcome", op: "in", value: ["Refused", "Withdrawn"] },
        { field: "cancelled", op: "equals", value: "yes" },
      ] }],
      decision_details: [{ op: "anyOf", value: [
        { field: "outcome", op: "in", value: ["Refused", "Withdrawn"] },
        { field: "cancelled", op: "equals", value: "yes" },
      ] }],
    });
    fields = withYears(fields, 50);
    return { metadata: { ...question.metadata, fields, presentation: { ...question.metadata.presentation, addDialogTitle: "Visa Application", editDialogTitle: "Visa Application" } } };
  });
}

export const partnerVisasRules = {
  dateFormats: { "*": { day: "padded", month: "name" } },
  fieldGroups: { visa_history: { visa_country: "Visa Application", outcome: "Application Outcome" } },
};
