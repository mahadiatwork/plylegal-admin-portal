/*
 * Partner "Spouse / Partner - Details" page.
 *
 * Same personal-details questions as the Protection spouse page, plus what the old Partner page had
 * on top of them:
 *  - an "Import details" card that fills the page from the spouse/partner record in the CRM
 *    (page.metadata.crmImport, handled by the Client Portal),
 *  - a "Migration and Additional Details" section: the "intending to migrate" question (three choices,
 *    the last one "Other - they are my Sponsor"), Suburb of Birth, and Country of Current Residence
 *    (shown only when it already has an answer),
 *  - the citizenship popup requires the date ceased and the reason when "still a citizen" is No.
 */

export const PARTNER_SPOUSE_DETAILS_ROUTE = "/intake/partner/spouse-partner/details";

const GROUP = "Migration and Additional Details";
const PAGE_ID = "partner-spouse-partner-details";
const clone = (value) => JSON.parse(JSON.stringify(value));

export function enrichPartnerSpouseDetailsPage(page) {
  if (page.route !== PARTNER_SPOUSE_DETAILS_ROUTE) return page;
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
    const migrateLabel = "Is your Spouse/Partner intending to migrate/travel to Australia as part of any application made by you?";
    const options = ["Yes", "No", "Other - they are my Sponsor"].map((value) => ({ value, label: value }));
    questions = [
      ...questions,
      {
        id: `${PAGE_ID}-intending_to_migrate`,
        answerKey: "intending_to_migrate",
        label: migrateLabel,
        type: "radio",
        required: false,
        options,
        metadata: { group: GROUP, originalLabel: migrateLabel, originalOptions: clone(options) },
      },
      {
        id: `${PAGE_ID}-suburb_of_birth`,
        answerKey: "suburb_of_birth",
        label: "Suburb of Birth",
        type: "text",
        required: false,
        metadata: { group: GROUP, originalLabel: "Suburb of Birth" },
      },
      {
        id: `${PAGE_ID}-country_of_residence`,
        answerKey: "country_of_residence",
        label: "Country of Current Residence",
        type: "select",
        required: false,
        placeholder: "Choose Country",
        optionsSource: "countries",
        metadata: { group: GROUP, originalLabel: "Country of Current Residence", originalPlaceholder: "Choose Country", clientControl: "select" },
      },
    ];
  }
  return { ...page, questions };
}

export const partnerSpouseDetailsRules = {
  // Filled from the applicant list only while empty, as on the old page.
  prefill: [
    ...["family_name", "given_names", "gender"].map((field) => ({ answerKey: field, source: "profile", field, mode: "whenEmpty" })),
    { answerKey: "birth_day", source: "profile", field: "birth_day", mode: "whenEmpty", format: "dayNumber" },
    { answerKey: "birth_month", source: "profile", field: "birth_month", mode: "whenEmpty", format: "monthNumber" },
    { answerKey: "birth_year", source: "profile", field: "birth_year", mode: "whenEmpty" },
  ],
  // The old page showed a star on the marital date but never enforced it.
  patches: { marital_status_date: { required: false } },
  // Popup started on "Yes" (still a citizen).
  fieldDefaults: { citizenships: { still_citizen: "yes" } },
  // Plain numbers for day and month; the citizenship popup stored the month by name.
  dateFormats: {
    birth: { day: "number", month: "number" },
    marital_status_date: { day: "number", month: "number" },
    "citizenships.date_obtained": { day: "number", month: "name" },
    "citizenships.date_ceased": { day: "number", month: "name" },
  },
  pageMetadata: {
    crmImport: {
      source: "spouseDependent",
      title: "Import existing details",
      description: "Prefill this page from the connected spouse/partner record.",
      buttonLabel: "Import details",
    },
  },
};
