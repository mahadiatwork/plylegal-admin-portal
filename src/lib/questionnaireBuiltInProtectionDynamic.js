/* Protection Visa (866): dynamic-renderer parity rules and certified routes.
 *
 * Data only - the mechanism lives in questionnaireDynamicParity.js.
 * See questionnaireBuiltInTemporaryWorkDynamic.js for the same pattern on 482/186.
 *
 * Travel History and Future Travel are the Protection pages rebuilt for the dynamic renderer. Unlike the old
 * hand-written page (main applicant only), each record can cover one or several applicants,
 * exactly like 482/186. The saved answer key (main_applicant_travel_history) is unchanged so
 * answers already saved by clients keep loading.
 *
 * The route is listed as certified here so the builder gives full control of the page. Before it
 * is merged to the live admin portal the Client Portal parity suite must pass for it:
 *   plylegal-client-portal/e2e/questionnaire-dynamic-parity.spec.js
 */

import { sharedTemporaryWorkRoutes, sharedTemporaryWorkRules } from "./questionnaireBuiltInSharedTemporaryWork.js";

const PR = "/intake/protection";
export const PROTECTION_TRAVEL_HISTORY_ROUTE = `${PR}/all-applicants/travel-history`;
export const PROTECTION_FUTURE_TRAVEL_ROUTE = `${PR}/all-applicants/future-travel`;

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

function cleanField(field, labels = FIELD_LABELS) {
  const label = labels[field.answerKey] || stripRequiredStar(field.label);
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
        fields: [picker, ...existing.map((field) => cleanField(field))],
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

const FUTURE_TRAVEL_COLUMNS = [
  { key: "applicant_ids", label: "Applicant(s)", format: "applicantNames" },
  { key: "departure_country", label: "From" },
  { key: "arrival_country", label: "To" },
  { key: "travel_start_date", label: "Travel Start Date", format: "groupedDate" },
  { key: "reason_for_travel", label: "Reason for Travel" },
];

// The old page put the applicant's name inside these labels in code; the name is not needed now
// that each record says which applicants it covers.
const FUTURE_TRAVEL_LABELS = {
  departure_country: "Country departing from",
  arrival_country: "Country arriving in",
};

/** Future Travel: applicant picker, wording fixed, and the old page's rules as data. */
export function enrichProtectionFutureTravelPage(page) {
  if (page.route !== PROTECTION_FUTURE_TRAVEL_ROUTE) return page;
  const next = clone(page);
  next.questions = next.questions.map((question) => {
    if (question.answerKey === "has_future_travel") {
      const label = "Does any applicant have any proposed or booked travel to any country?";
      return { ...question, label, metadata: { ...question.metadata, originalLabel: label } };
    }
    if (question.answerKey !== "main_applicant_future_travel") return question;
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
      emptyMessage: "No future travel added",
      addDialogTitle: "Add Future Travel",
      editDialogTitle: "Edit Future Travel",
      columns: clone(FUTURE_TRAVEL_COLUMNS),
      ...(actions ? { actions: clone(actions) } : {}),
    };
    return {
      ...question,
      label: "Future travel records",
      metadata: {
        ...question.metadata,
        originalLabel: "Future travel records",
        collection: "array",
        fields: [picker, ...existing.map((field) => cleanField(field, FUTURE_TRAVEL_LABELS))],
        originalPresentation: clone(presentation),
        presentation: clone(presentation),
      },
      validation: {
        rules: [
          {
            id: "dateToNotBeforeDateFrom",
            field: "intended_arrival_date_day",
            config: { fromField: "travel_start_date_day", message: "Intended Arrival Date must be on or after Travel Start Date" },
          },
        ],
      },
    };
  });
  return next;
}

/** Applies every Protection page enrichment in one step. */
export const enrichProtectionDynamicPage = (page) => enrichProtectionFutureTravelPage(enrichProtectionTravelHistoryPage(page));

const yes = (field) => [{ field, op: "equals", value: "yes" }];

export const PROTECTION_PARITY_RULES = {
  ...sharedTemporaryWorkRules("protection"),
  [PROTECTION_TRAVEL_HISTORY_ROUTE]: {
    // The old page always saved has_travel_history = "yes" and never asked the question.
    defaults: { has_travel_history: "yes" },
    hidden: ["has_travel_history"],
    fieldDefaults: { main_applicant_travel_history: { is_current_location: "no" } },
    // The old page stored plain numbers for day and month ("1" ... "12").
    dateFormats: { "*": { day: "number", month: "number" } },
  },
  [PROTECTION_FUTURE_TRAVEL_ROUTE]: {
    // The old page started on "No", only showed the records after "Yes", and cleared them on "No".
    defaults: { has_future_travel: "no" },
    patches: { main_applicant_future_travel: { clearWhenHidden: true } },
    visibleIf: {
      main_applicant_future_travel: yes("has_future_travel"),
      "main_applicant_future_travel.other_reason_details": [{ field: "reason_for_travel", op: "equals", value: "Other" }],
    },
    // The old page stored plain numbers for day and month ("1" ... "12").
    dateFormats: { "*": { day: "number", month: "number" } },
  },
};

/** Routes whose dynamic rendering passed the Client Portal parity suite. */
export const PROTECTION_CERTIFIED_ROUTES = [
  PROTECTION_TRAVEL_HISTORY_ROUTE,
  PROTECTION_FUTURE_TRAVEL_ROUTE,
  ...sharedTemporaryWorkRoutes("protection"),
];
