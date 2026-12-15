import { enrichProtectionEmploymentOfferPage, PROTECTION_EMPLOYMENT_OFFER_ROUTE, protectionEmploymentOfferRules } from "./questionnaireBuiltInProtectionEmploymentOffer.js";
import { enrichProtectionSpouseIdentityPage, PROTECTION_SPOUSE_IDENTITY_ROUTE, protectionSpouseIdentityRules } from "./questionnaireBuiltInProtectionSpouseIdentity.js";
import { enrichProtectionContactsPage, PROTECTION_CONTACTS_ROUTE, protectionContactsRules } from "./questionnaireBuiltInProtectionContacts.js";
import { enrichProtectionCharacterPage, PROTECTION_CHARACTER_ROUTE, protectionCharacterRules } from "./questionnaireBuiltInProtectionCharacter.js";
import { enrichProtectionFutureAddressesPage, enrichPartnerFutureAddressesPage, PROTECTION_FUTURE_ADDRESSES_ROUTE, PARTNER_FUTURE_ADDRESSES_ROUTE, protectionFutureAddressesRules, partnerFutureAddressesRules } from "./questionnaireBuiltInFutureAddresses.js";
import { enrichProtectionLanguagesPage, PROTECTION_LANGUAGES_ROUTE, protectionLanguagesRules } from "./questionnaireBuiltInProtectionLanguages.js";
import { enrichProtectionAddressesPage, enrichPartnerAddressesPage, PROTECTION_ADDRESSES_ROUTE, PARTNER_ADDRESSES_ROUTE, protectionAddressesRules, partnerAddressesRules } from "./questionnaireBuiltInAddresses.js";
import { enrichProtectionContactPage, enrichPartnerContactPage, PROTECTION_CONTACT_ROUTE, PARTNER_CONTACT_ROUTE, protectionContactRules, partnerContactRules } from "./questionnaireBuiltInContactDetails.js";
import { enrichProtectionVisasPage, enrichPartnerVisasPage, PROTECTION_VISAS_ROUTE, PARTNER_VISAS_ROUTE, protectionVisasRules, partnerVisasRules } from "./questionnaireBuiltInVisas.js";
import { CHILD_IDENTITY_ROUTES, enrichChildIdentityPage, childIdentityRules } from "./questionnaireBuiltInChildIdentity.js";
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

import { enrichProtectionEmploymentPage, PROTECTION_EMPLOYMENT_ROUTE, protectionEmploymentRules } from "./questionnaireBuiltInProtectionEmployment.js";
import { enrichProtectionEducationPage, PROTECTION_EDUCATION_ROUTE, protectionEducationRules } from "./questionnaireBuiltInProtectionEducation.js";
import { enrichProtectionFamilyPage, PROTECTION_FAMILY_ROUTE, protectionFamilyRules } from "./questionnaireBuiltInFamily.js";
import { childDetailsRules, enrichChildDetailsPage } from "./questionnaireBuiltInChildDetails.js";
import { enrichMainApplicantOtherPage, mainApplicantOtherRules } from "./questionnaireBuiltInMainApplicantOther.js";
import { enrichSharedTemporaryWorkPage, sharedTemporaryWorkRoutes, sharedTemporaryWorkRules } from "./questionnaireBuiltInSharedTemporaryWork.js";

const PR = "/intake/protection";
export const PROTECTION_TRAVEL_HISTORY_ROUTE = `${PR}/all-applicants/travel-history`;
export const PROTECTION_FUTURE_TRAVEL_ROUTE = `${PR}/all-applicants/future-travel`;
export const PROTECTION_SPOUSE_DETAILS_ROUTE = `${PR}/spouse-partner/details`;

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

/* Spouse/Partner Details. The old Protection page has its own code (not the 482 page). Besides the
 * shared personal-details questions it asks two more at the end ("Migration and Additional
 * Details"), which the saved question list did not have, and its citizenship popup requires the
 * date ceased and the reason when "still a citizen" is No. */
const SPOUSE_MIGRATION_GROUP = "Migration and Additional Details";
const SPOUSE_DETAILS_ID = "protection-spouse-partner-details";

export function enrichProtectionSpouseDetailsPage(page) {
  if (page.route !== PROTECTION_SPOUSE_DETAILS_ROUTE) return page;
  let questions = page.questions.map((question) => {
    if (question.answerKey !== "citizenships") return question;
    return {
      ...question,
      validation: {
        rules: [
          { id: "requiredWhenEquals", field: "date_ceased_day", config: { field: "still_citizen", value: "no", message: "Date ceased is required" } },
          { id: "requiredWhenEquals", field: "reason_ceased", config: { field: "still_citizen", value: "no", message: "Reason is required" } },
        ],
      },
    };
  });
  if (!questions.some((question) => question.answerKey === "intending_to_migrate")) {
    const yesNoOptions = [{ value: "Yes", label: "Yes" }, { value: "No", label: "No" }];
    const migrateLabel = "Is your Spouse/Partner intending to migrate/travel to Australia as part of this application?";
    questions = [
      ...questions,
      {
        id: `${SPOUSE_DETAILS_ID}-intending_to_migrate`,
        answerKey: "intending_to_migrate",
        label: migrateLabel,
        type: "radio",
        required: false,
        options: yesNoOptions,
        metadata: { group: SPOUSE_MIGRATION_GROUP, originalLabel: migrateLabel, originalOptions: clone(yesNoOptions) },
      },
      {
        id: `${SPOUSE_DETAILS_ID}-country_of_residence`,
        answerKey: "country_of_residence",
        label: "Country of Current Residence",
        type: "select",
        required: false,
        placeholder: "Choose Country",
        optionsSource: "countries",
        metadata: { group: SPOUSE_MIGRATION_GROUP, originalLabel: "Country of Current Residence", originalPlaceholder: "Choose Country", clientControl: "select" },
      },
    ];
  }
  return { ...page, questions };
}

/** Applies every Protection page enrichment in one step. */
export const enrichProtectionDynamicPage = (page) =>
  enrichProtectionEmploymentOfferPage(enrichProtectionSpouseIdentityPage(enrichProtectionContactsPage(enrichProtectionCharacterPage(enrichProtectionFutureAddressesPage(enrichProtectionLanguagesPage(enrichProtectionAddressesPage(enrichProtectionContactPage(enrichProtectionVisasPage(enrichChildIdentityPage(enrichProtectionEmploymentPage(enrichProtectionEducationPage(enrichProtectionFamilyPage(enrichChildDetailsPage(enrichMainApplicantOtherPage(enrichSharedTemporaryWorkPage(enrichProtectionSpouseDetailsPage(enrichProtectionFutureTravelPage(enrichProtectionTravelHistoryPage(page)))))))))))))))))));

const yes = (field) => [{ field, op: "equals", value: "yes" }];

// The old spouse page filled name, gender and date of birth from the applicant list only when empty.
const spouseProfilePrefill = [
  ...["family_name", "given_names", "gender"].map((field) => ({ answerKey: field, source: "profile", field, mode: "whenEmpty" })),
  { answerKey: "birth_day", source: "profile", field: "birth_day", mode: "whenEmpty", format: "dayNumber" },
  { answerKey: "birth_month", source: "profile", field: "birth_month", mode: "whenEmpty", format: "monthNumber" },
  { answerKey: "birth_year", source: "profile", field: "birth_year", mode: "whenEmpty" },
];

export const PROTECTION_PARITY_RULES = {
  ...sharedTemporaryWorkRules("protection"),
  "/intake/protection/main-applicant/other": mainApplicantOtherRules,
  "/intake/protection/children/child-profile/details": childDetailsRules,
  [PROTECTION_FAMILY_ROUTE]: protectionFamilyRules,
  [PROTECTION_EDUCATION_ROUTE]: protectionEducationRules,
  [PROTECTION_EMPLOYMENT_ROUTE]: protectionEmploymentRules,
  [CHILD_IDENTITY_ROUTES[0]]: childIdentityRules,
  [PROTECTION_VISAS_ROUTE]: protectionVisasRules,
  [PROTECTION_CONTACT_ROUTE]: protectionContactRules,
  [PROTECTION_ADDRESSES_ROUTE]: protectionAddressesRules,
  [PROTECTION_LANGUAGES_ROUTE]: protectionLanguagesRules,
  [PROTECTION_FUTURE_ADDRESSES_ROUTE]: protectionFutureAddressesRules,
  [PROTECTION_CHARACTER_ROUTE]: protectionCharacterRules,
  [PROTECTION_CONTACTS_ROUTE]: protectionContactsRules,
  [PROTECTION_SPOUSE_IDENTITY_ROUTE]: protectionSpouseIdentityRules,
  [PROTECTION_EMPLOYMENT_OFFER_ROUTE]: protectionEmploymentOfferRules,
  [PROTECTION_TRAVEL_HISTORY_ROUTE]: {
    // The old page always saved has_travel_history = "yes" and never asked the question.
    defaults: { has_travel_history: "yes" },
    hidden: ["has_travel_history"],
    fieldDefaults: { main_applicant_travel_history: { is_current_location: "no" } },
    // The old page stored plain numbers for day and month ("1" ... "12").
    dateFormats: { "*": { day: "number", month: "number" } },
  },
  [PROTECTION_SPOUSE_DETAILS_ROUTE]: {
    prefill: spouseProfilePrefill,
    // The old page showed a star on the marital date but never enforced it.
    patches: { marital_status_date: { required: false } },
    // Popup started on "Yes" (still a citizen).
    fieldDefaults: { citizenships: { still_citizen: "yes" } },
    // The old page stored day and month of birth / marital date as plain numbers, and the
    // citizenship popup stored the month by name.
    dateFormats: {
      birth: { day: "number", month: "number" },
      marital_status_date: { day: "number", month: "number" },
      "citizenships.date_obtained": { day: "number", month: "name" },
      "citizenships.date_ceased": { day: "number", month: "name" },
    },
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
  "/intake/protection/main-applicant/other",
  "/intake/protection/children/child-profile/details",
  PROTECTION_FAMILY_ROUTE,
  PROTECTION_EDUCATION_ROUTE,
  PROTECTION_EMPLOYMENT_ROUTE,
  CHILD_IDENTITY_ROUTES[0],
  PROTECTION_VISAS_ROUTE,
  PROTECTION_CONTACT_ROUTE,
  PROTECTION_ADDRESSES_ROUTE,
  PROTECTION_LANGUAGES_ROUTE,
  PROTECTION_FUTURE_ADDRESSES_ROUTE,
  PROTECTION_CHARACTER_ROUTE,
  PROTECTION_CONTACTS_ROUTE,
  PROTECTION_SPOUSE_IDENTITY_ROUTE,
  PROTECTION_EMPLOYMENT_OFFER_ROUTE,
  PROTECTION_TRAVEL_HISTORY_ROUTE,
  PROTECTION_FUTURE_TRAVEL_ROUTE,
  PROTECTION_SPOUSE_DETAILS_ROUTE,
  ...sharedTemporaryWorkRoutes("protection"),
];
