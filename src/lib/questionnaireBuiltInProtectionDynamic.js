/* Protection Visa (866): dynamic-renderer parity rules and certified routes.
 *
 * Data only - the mechanism lives in questionnaireDynamicParity.js.
 * See questionnaireBuiltInTemporaryWorkDynamic.js for the same pattern on 482/186.
 *
 * Travel History is the first Protection page rebuilt for the dynamic renderer. Unlike the old
 * hand-written page (main applicant only), each record can cover one or several applicants,
 * exactly like 482/186. The saved answer key (main_applicant_travel_history) is unchanged so
 * answers already saved by clients keep loading.
 *
 * The route is listed as certified here so the builder gives full control of the page. Before it
 * is merged to the live admin portal the Client Portal parity suite must pass for it:
 *   plylegal-client-portal/e2e/questionnaire-dynamic-parity.spec.js
 */

const PR = "/intake/protection";
export const PROTECTION_TRAVEL_HISTORY_ROUTE = `${PR}/all-applicants/travel-history`;

const clone = (value) => JSON.parse(JSON.stringify(value));
const stripRequiredStar = (text) => (typeof text === "string" ? text.replace(/\s*\*\s*$/, "") : text);

const TRAVEL_COLUMNS = [
  { key: "applicant_ids", label: "Applicant(s)", format: "applicantNames" },
  { key: "country", label: "Country" },
  { key: "arrival_date", label: "Arrival Date", format: "groupedDate" },
  { key: "intended_departure_date", label: "Departure Date", format: "groupedDate" },
  { key: "reason_for_being", label: "Reason for Travel" },
  { key: "legal_status", label: "Legal Status" },
];

// Wording the old page built in code, which the extractor could not capture.
const FIELD_LABELS = {
  is_current_location: "Is this applicant's current location?",
  intended_departure_date: "Departure Date",
};

function cleanField(field) {
  const label = FIELD_LABELS[field.answerKey] || stripRequiredStar(field.label);
  const metadata = { ...(field.metadata || {}), originalLabel: label };
  if (metadata.fieldGroup) metadata.fieldGroup = { ...metadata.fieldGroup, label };
  // The departure field kept a copied placeholder from the reason box; it is not shown.
  if (field.answerKey === "intended_departure_date") delete metadata.originalPlaceholder;
  return { ...field, label, metadata };
}

/** Adds the applicant picker, corrects wording and encodes the old page's rules as data. */
export function enrichProtectionTravelHistoryPage(page) {
  if (page.route !== PROTECTION_TRAVEL_HISTORY_ROUTE) return page;
  const next = clone(page);
  next.questions = next.questions.map((question) => {
    if (question.answerKey !== "main_applicant_travel_history") return question;
    const existing = (question.metadata?.fields || []).filter((field) => field.answerKey !== "applicant_ids");
    const picker = {
      id: `${question.id}-applicant_ids`,
      answerKey: "applicant_ids",
      label: "Which applicants",
      type: "select",
      required: true,
      optionsSource: "applicantIds",
      metadata: { itemType: "string", originalLabel: "Which applicants", collection: "multi-select-array" },
    };
    const actions = question.metadata?.presentation?.actions || question.metadata?.originalPresentation?.actions;
    const presentation = {
      addLabel: "Add",
      emptyMessage: "No travel records added yet",
      addDialogTitle: "Add Travel Record",
      editDialogTitle: "Edit Travel Record",
      columns: clone(TRAVEL_COLUMNS),
      ...(actions ? { actions: clone(actions) } : {}),
    };
    return {
      ...question,
      label: "Travel records",
      metadata: {
        ...question.metadata,
        originalLabel: "Travel records",
        collection: "array",
        fields: [picker, ...existing.map(cleanField)],
        originalPresentation: clone(presentation),
        presentation: clone(presentation),
      },
      validation: {
        rules: [
          { id: "datePartsAllOrNone", field: "intended_departure_date_day" },
          {
            id: "requiredWhenEquals",
            field: "intended_departure_date_day",
            config: { field: "is_current_location", value: "no", message: "Departure Date is required when this is not the current location" },
          },
          {
            id: "dateToNotBeforeDateFrom",
            field: "intended_departure_date_day",
            config: { fromField: "arrival_date_day", message: "Departure Date must not be earlier than Arrival Date" },
          },
        ],
      },
    };
  });
  return next;
}

export const PROTECTION_PARITY_RULES = {
  [PROTECTION_TRAVEL_HISTORY_ROUTE]: {
    // The old page always saved has_travel_history = "yes" and never asked the question.
    defaults: { has_travel_history: "yes" },
    hidden: ["has_travel_history"],
    fieldDefaults: { main_applicant_travel_history: { is_current_location: "no" } },
    // The old page stored plain numbers for day and month ("1" ... "12").
    dateFormats: { "*": { day: "number", month: "number" } },
  },
};

/** Routes whose dynamic rendering passed the Client Portal parity suite. */
export const PROTECTION_CERTIFIED_ROUTES = [PROTECTION_TRAVEL_HISTORY_ROUTE];
