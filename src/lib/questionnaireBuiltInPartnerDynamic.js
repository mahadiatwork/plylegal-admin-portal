import { enrichPartnerFamilySponsorDetailsPage, enrichPartnerFamilySponsorOtherPage, enrichPartnerFamilySponsorIdentityPage, enrichPartnerFamilySponsorFamilyPage, enrichPartnerFamilySponsorCircumstancesPage, enrichPartnerFamilySponsorAddressesPage, enrichPartnerFamilySponsorContactPage, enrichPartnerFamilySponsorPreviousSponsorshipPage, enrichPartnerFamilySponsorTravelPage, enrichPartnerFamilySponsorCharacterPage, PARTNER_FAMILY_SPONSOR_DETAILS_ROUTE, PARTNER_FAMILY_SPONSOR_OTHER_ROUTE, PARTNER_FAMILY_SPONSOR_IDENTITY_ROUTE, PARTNER_FAMILY_SPONSOR_FAMILY_ROUTE, PARTNER_FAMILY_SPONSOR_CIRCUMSTANCES_ROUTE, PARTNER_FAMILY_SPONSOR_ADDRESSES_ROUTE, PARTNER_FAMILY_SPONSOR_CONTACT_ROUTE, PARTNER_FAMILY_SPONSOR_PREVIOUS_SPONSORSHIP_ROUTE, PARTNER_FAMILY_SPONSOR_TRAVEL_ROUTE, PARTNER_FAMILY_SPONSOR_CHARACTER_ROUTE, partnerFamilySponsorDetailsRules, partnerFamilySponsorOtherRules, partnerFamilySponsorIdentityRules, partnerFamilySponsorFamilyRules, partnerFamilySponsorCircumstancesRules, partnerFamilySponsorAddressesRules, partnerFamilySponsorContactRules, partnerFamilySponsorPreviousSponsorshipRules, partnerFamilySponsorTravelRules, partnerFamilySponsorCharacterRules } from "./questionnaireBuiltInPartnerFamilySponsor.js";
import { enrichPartnerPreviousRelationshipsPage, enrichPartnerSupportingWitnessesPage, PARTNER_PREVIOUS_RELATIONSHIPS_ROUTE, PARTNER_SUPPORTING_WITNESSES_ROUTE, partnerPreviousRelationshipsRules, partnerSupportingWitnessesRules } from "./questionnaireBuiltInPartnerPreviousRelationships.js";
import { enrichPartnerCurrentRelationshipPage, enrichPartnerRelationshipDetailsPage, PARTNER_CURRENT_RELATIONSHIP_ROUTE, PARTNER_RELATIONSHIP_DETAILS_ROUTE, partnerCurrentRelationshipRules, partnerRelationshipDetailsRules } from "./questionnaireBuiltInPartnerRelationships.js";
import { enrichPartnerContactsPage, PARTNER_CONTACTS_ROUTE, partnerContactsRules } from "./questionnaireBuiltInPartnerContacts.js";
import { enrichPartnerHealthPage, PARTNER_HEALTH_ROUTE, partnerHealthRules } from "./questionnaireBuiltInPartnerHealth.js";
import { enrichPartnerSpouseDetailsPage, PARTNER_SPOUSE_DETAILS_ROUTE, partnerSpouseDetailsRules } from "./questionnaireBuiltInPartnerSpouseDetails.js";
import { PARTNER_SPOUSE_IDENTITY_ROUTE, partnerSpouseIdentityRules } from "./questionnaireBuiltInPartnerSpouseIdentity.js";
import { enrichPartnerCharacterPage, PARTNER_CHARACTER_ROUTE, partnerCharacterRules } from "./questionnaireBuiltInPartnerCharacter.js";
import { enrichPartnerFutureTravelPage, PARTNER_FUTURE_TRAVEL_ROUTE, partnerFutureTravelRules } from "./questionnaireBuiltInPartnerFutureTravel.js";
import { enrichProtectionFutureAddressesPage, enrichPartnerFutureAddressesPage, PROTECTION_FUTURE_ADDRESSES_ROUTE, PARTNER_FUTURE_ADDRESSES_ROUTE, protectionFutureAddressesRules, partnerFutureAddressesRules } from "./questionnaireBuiltInFutureAddresses.js";
import { enrichProtectionAddressesPage, enrichPartnerAddressesPage, PROTECTION_ADDRESSES_ROUTE, PARTNER_ADDRESSES_ROUTE, protectionAddressesRules, partnerAddressesRules } from "./questionnaireBuiltInAddresses.js";
import { enrichProtectionContactPage, enrichPartnerContactPage, PROTECTION_CONTACT_ROUTE, PARTNER_CONTACT_ROUTE, protectionContactRules, partnerContactRules } from "./questionnaireBuiltInContactDetails.js";
import { enrichProtectionVisasPage, enrichPartnerVisasPage, PROTECTION_VISAS_ROUTE, PARTNER_VISAS_ROUTE, protectionVisasRules, partnerVisasRules } from "./questionnaireBuiltInVisas.js";
import { CHILD_IDENTITY_ROUTES, enrichChildIdentityPage, childIdentityRules } from "./questionnaireBuiltInChildIdentity.js";
/* Partner Visa (820/801/309/100): dynamic-renderer parity rules and certified routes.
 *
 * Data only - the mechanism lives in questionnaireDynamicParity.js.
 * Same pattern as questionnaireBuiltInTemporaryWorkDynamic.js and
 * questionnaireBuiltInProtectionDynamic.js.
 *
 * Travel History is the first Partner page rebuilt for the dynamic renderer. Each record can cover
 * one or several applicants (the old page was main applicant only), as on 482/186. The saved
 * answer keys (has_travel_history, travel_history) are unchanged so existing answers keep loading.
 *
 * Before this is merged to the live admin portal the Client Portal parity suite must pass for the
 * route: plylegal-client-portal/e2e/questionnaire-dynamic-parity.spec.js
 */

import { enrichPartnerEmploymentPage, PARTNER_EMPLOYMENT_ROUTE, partnerEmploymentRules } from "./questionnaireBuiltInProtectionEmployment.js";
import { enrichPartnerFamilyPage, PARTNER_FAMILY_ROUTE, partnerFamilyRules } from "./questionnaireBuiltInPartnerFamily.js";
import { childDetailsRules, enrichChildDetailsPage } from "./questionnaireBuiltInChildDetails.js";
import { enrichMainApplicantOtherPage, mainApplicantOtherRules } from "./questionnaireBuiltInMainApplicantOther.js";
import { enrichSharedTemporaryWorkPage, sharedTemporaryWorkRoutes, sharedTemporaryWorkRules } from "./questionnaireBuiltInSharedTemporaryWork.js";

const PA = "/intake/partner";
export const PARTNER_TRAVEL_HISTORY_ROUTE = `${PA}/all-applicants/travel-history`;

const clone = (value) => JSON.parse(JSON.stringify(value));

export const PARTNER_LANGUAGE_ROUTE = `${PA}/main-applicant/language`;

/** Partner Main Applicant Language: the saved definition used the question text as the heading of both lists. */
export function enrichPartnerLanguagePage(page) {
  if (page.route !== PARTNER_LANGUAGE_ROUTE) return page;
  const lists = {
    languages: {
      label: "Languages Used",
      columns: [
        { key: "language", label: "Language" },
        { key: "proficiency", label: "Proficiency" },
        { key: "is_main_language", label: "Main Language?", format: "yesNoLabel" },
      ],
    },
    english_tests: {
      label: "English Test Results",
      columns: [
        { key: "date", label: "Date", format: "groupedDate" },
        { key: "test_type", label: "Test Type" },
        { key: "location", label: "Location" },
        { key: "reference_number", label: "Reference Number" },
        { key: "overall_score", label: "Overall Score" },
      ],
    },
  };
  const questions = page.questions.map((question) => {
    const list = lists[question.answerKey];
    if (question.answerKey === "studied_in_english_details") {
      const placeholder = "e.g. University of Melbourne \u2013 Bachelor of Commerce, 2018\u20132021";
      return { ...question, placeholder, metadata: { ...question.metadata, originalPlaceholder: placeholder } };
    }
    if (!list) return question;
    const presentation = { ...(question.metadata?.presentation || {}), columns: list.columns };
    return {
      ...question,
      label: list.label,
      metadata: { ...question.metadata, originalLabel: list.label, presentation, originalPresentation: clone(presentation) },
    };
  });
  return { ...page, questions };
}

export const PARTNER_EDUCATION_ROUTE = `${PA}/main-applicant/education`;

/** Partner Main Applicant Education: the saved definition had the wrong label on both date fields. */
export function enrichPartnerEducationPage(page) {
  if (page.route !== PARTNER_EDUCATION_ROUTE) return page;
  const dateLabels = { date_from: "Date From", date_to: "Date To (leave blank if ongoing)" };
  const questions = page.questions.map((question) => {
    if (question.answerKey !== "education_history") return question;
    const fields = (question.metadata?.fields || []).map((field) => {
      const label = dateLabels[field.answerKey];
      if (!label) return field;
      return {
        ...field,
        label,
        metadata: { ...field.metadata, originalLabel: label, fieldGroup: { ...field.metadata?.fieldGroup, label } },
      };
    });
    const presentation = {
      ...(question.metadata?.presentation || {}),
      columns: [
        { key: "institution_name", label: "Institution" },
        { key: "qualification_type", label: "Qualification" },
        { key: "course_name", label: "Course Name" },
        { key: "date_from", label: "Year Started", format: "yearFromDateParts" },
        { key: "country", label: "Country" },
      ],
    };
    return { ...question, metadata: { ...question.metadata, fields, presentation, originalPresentation: clone(presentation) } };
  });
  return { ...page, questions };
}

const HAS_TRAVEL_LABEL = "Has the main applicant travelled to any country in the last 10 years (since turning 16), or spent more than 3 consecutive months outside of their usual country of passport in the last 5 years?";

const TRAVEL_COLUMNS = [
  { key: "applicant_ids", label: "Applicant(s)", format: "applicantNames" },
  { key: "country", label: "Country" },
  { key: "date_arrived", label: "Arrival Date", format: "groupedDate" },
  { key: "departure", label: "Departure Date", format: "groupedDate" },
  { key: "reason_for_visit", label: "Reason for Travel" },
  { key: "legal_status", label: "Legal Status" },
];

// Wording the old page built in code, which the extractor could not capture.
const FIELD_LABELS = {
  is_current_location: "Is this applicant's current location?",
  departure: "Departure Date",
};

function cleanField(field) {
  const label = FIELD_LABELS[field.answerKey] || field.label;
  const metadata = { ...(field.metadata || {}), originalLabel: label };
  if (metadata.fieldGroup) metadata.fieldGroup = { ...metadata.fieldGroup, label };
  return { ...field, label, metadata };
}

/** Adds the applicant picker and corrects wording the old page built in code. */
export function enrichPartnerTravelHistoryPage(page) {
  if (page.route !== PARTNER_TRAVEL_HISTORY_ROUTE) return page;
  const next = clone(page);
  next.questions = next.questions.map((question) => {
    if (question.answerKey === "has_travel_history") {
      return { ...question, label: HAS_TRAVEL_LABEL, metadata: { ...question.metadata, originalLabel: HAS_TRAVEL_LABEL } };
    }
    if (question.answerKey !== "travel_history") return question;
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
    };
  });
  return next;
}

export const PARTNER_PARITY_RULES = {
  ...sharedTemporaryWorkRules("partner"),
  [`${PA}/main-applicant/other`]: mainApplicantOtherRules,
  [`${PA}/children/child-profile/details`]: childDetailsRules,
  [PARTNER_FAMILY_ROUTE]: partnerFamilyRules,
  [PARTNER_EMPLOYMENT_ROUTE]: partnerEmploymentRules,
  [CHILD_IDENTITY_ROUTES[1]]: childIdentityRules,
  [PARTNER_VISAS_ROUTE]: partnerVisasRules,
  [PARTNER_CONTACT_ROUTE]: partnerContactRules,
  [PARTNER_ADDRESSES_ROUTE]: partnerAddressesRules,
  [PARTNER_FUTURE_ADDRESSES_ROUTE]: partnerFutureAddressesRules,
  [PARTNER_FUTURE_TRAVEL_ROUTE]: partnerFutureTravelRules,
  [PARTNER_CHARACTER_ROUTE]: partnerCharacterRules,
  [PARTNER_SPOUSE_IDENTITY_ROUTE]: partnerSpouseIdentityRules,
  [PARTNER_SPOUSE_DETAILS_ROUTE]: partnerSpouseDetailsRules,
  [PARTNER_HEALTH_ROUTE]: partnerHealthRules,
  [PARTNER_CONTACTS_ROUTE]: partnerContactsRules,
  [PARTNER_CURRENT_RELATIONSHIP_ROUTE]: partnerCurrentRelationshipRules,
  [PARTNER_RELATIONSHIP_DETAILS_ROUTE]: partnerRelationshipDetailsRules,
  [PARTNER_PREVIOUS_RELATIONSHIPS_ROUTE]: partnerPreviousRelationshipsRules,
  [PARTNER_SUPPORTING_WITNESSES_ROUTE]: partnerSupportingWitnessesRules,
  [PARTNER_FAMILY_SPONSOR_DETAILS_ROUTE]: partnerFamilySponsorDetailsRules,
  [PARTNER_FAMILY_SPONSOR_OTHER_ROUTE]: partnerFamilySponsorOtherRules,
  [PARTNER_FAMILY_SPONSOR_IDENTITY_ROUTE]: partnerFamilySponsorIdentityRules,
  [PARTNER_FAMILY_SPONSOR_FAMILY_ROUTE]: partnerFamilySponsorFamilyRules,
  [PARTNER_FAMILY_SPONSOR_CIRCUMSTANCES_ROUTE]: partnerFamilySponsorCircumstancesRules,
  [PARTNER_FAMILY_SPONSOR_ADDRESSES_ROUTE]: partnerFamilySponsorAddressesRules,
  [PARTNER_FAMILY_SPONSOR_CONTACT_ROUTE]: partnerFamilySponsorContactRules,
  [PARTNER_FAMILY_SPONSOR_PREVIOUS_SPONSORSHIP_ROUTE]: partnerFamilySponsorPreviousSponsorshipRules,
  [PARTNER_FAMILY_SPONSOR_TRAVEL_ROUTE]: partnerFamilySponsorTravelRules,
  [PARTNER_FAMILY_SPONSOR_CHARACTER_ROUTE]: partnerFamilySponsorCharacterRules,
  [PARTNER_LANGUAGE_ROUTE]: {
    // The old page started every question on "No", including "main language" in the popup.
    defaults: { is_english_main_language: "no", has_english_test: "no", studied_in_english: "no" },
    fieldDefaults: { languages: { is_main_language: "no" } },
    // English test dates were stored as "01" and a month name ("January").
    dateFormats: { "*": { day: "padded", month: "name" } },
  },
  [PARTNER_EDUCATION_ROUTE]: {
    // The old page started on "No" until the client answered.
    defaults: { has_secondary_education: "no" },
    fieldGroups: { education_history: { institution_name: "Institution Details" } },
    // New entries store plain numbers for day and month.
    dateFormats: { "*": { day: "number", month: "number" } },
  },
  [PARTNER_TRAVEL_HISTORY_ROUTE]: {
    // The old page stored day as "01" and the month by name ("January").
    dateFormats: { "*": { day: "padded", month: "name" } },
  },
};

/** Applies every Partner page enrichment in one step. */
export const enrichPartnerDynamicPage = (page) => enrichPartnerFamilySponsorCharacterPage(enrichPartnerFamilySponsorTravelPage(enrichPartnerFamilySponsorPreviousSponsorshipPage(enrichPartnerFamilySponsorContactPage(enrichPartnerFamilySponsorAddressesPage(enrichPartnerFamilySponsorCircumstancesPage(enrichPartnerFamilySponsorFamilyPage(enrichPartnerFamilySponsorIdentityPage(enrichPartnerFamilySponsorOtherPage(enrichPartnerFamilySponsorDetailsPage(enrichPartnerSupportingWitnessesPage(enrichPartnerPreviousRelationshipsPage(enrichPartnerRelationshipDetailsPage(enrichPartnerCurrentRelationshipPage(enrichPartnerContactsPage(enrichPartnerHealthPage(enrichPartnerSpouseDetailsPage(enrichPartnerCharacterPage(enrichPartnerFutureTravelPage(enrichPartnerFutureAddressesPage(enrichPartnerAddressesPage(enrichPartnerContactPage(enrichPartnerVisasPage(enrichChildIdentityPage(enrichPartnerEmploymentPage(enrichPartnerFamilyPage(enrichChildDetailsPage(enrichPartnerLanguagePage(enrichPartnerEducationPage(enrichMainApplicantOtherPage(enrichSharedTemporaryWorkPage(enrichPartnerTravelHistoryPage(page))))))))))))))))))))))))))))))));

/** Routes whose dynamic rendering passed the Client Portal parity suite. */
export const PARTNER_CERTIFIED_ROUTES = [PARTNER_TRAVEL_HISTORY_ROUTE, `${PA}/main-applicant/other`, PARTNER_EDUCATION_ROUTE, PARTNER_LANGUAGE_ROUTE, `${PA}/children/child-profile/details`, PARTNER_FAMILY_ROUTE, PARTNER_EMPLOYMENT_ROUTE, CHILD_IDENTITY_ROUTES[1], PARTNER_VISAS_ROUTE, PARTNER_CONTACT_ROUTE, PARTNER_ADDRESSES_ROUTE, PARTNER_FUTURE_ADDRESSES_ROUTE, PARTNER_FUTURE_TRAVEL_ROUTE, PARTNER_CHARACTER_ROUTE, PARTNER_SPOUSE_IDENTITY_ROUTE, PARTNER_SPOUSE_DETAILS_ROUTE, PARTNER_HEALTH_ROUTE, PARTNER_CONTACTS_ROUTE, PARTNER_CURRENT_RELATIONSHIP_ROUTE, PARTNER_RELATIONSHIP_DETAILS_ROUTE, PARTNER_PREVIOUS_RELATIONSHIPS_ROUTE, PARTNER_SUPPORTING_WITNESSES_ROUTE, PARTNER_FAMILY_SPONSOR_DETAILS_ROUTE, PARTNER_FAMILY_SPONSOR_OTHER_ROUTE, PARTNER_FAMILY_SPONSOR_IDENTITY_ROUTE, PARTNER_FAMILY_SPONSOR_FAMILY_ROUTE, PARTNER_FAMILY_SPONSOR_CIRCUMSTANCES_ROUTE, PARTNER_FAMILY_SPONSOR_ADDRESSES_ROUTE, PARTNER_FAMILY_SPONSOR_CONTACT_ROUTE, PARTNER_FAMILY_SPONSOR_PREVIOUS_SPONSORSHIP_ROUTE, PARTNER_FAMILY_SPONSOR_TRAVEL_ROUTE, PARTNER_FAMILY_SPONSOR_CHARACTER_ROUTE, ...sharedTemporaryWorkRoutes("partner")];
