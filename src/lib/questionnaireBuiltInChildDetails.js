/*
 * Child "Details" page for Protection and Partner.
 *
 * The Client Portal page is the shared personal-details form (same fields, date storage and
 * citizenship popup as the Protection spouse Details page), followed by "This person is
 * {spouseName}'s:". That last question only appears, and is only required, when the application
 * has a spouse or partner (metadata.requiresSpouse / labelTemplate, already honoured by the
 * Client Portal).
 */

export const CHILD_DETAILS_ROUTES = ["protection", "partner"].map((visa) => `/intake/${visa}/children/child-profile/details`);

// The old page filled name, gender and date of birth from the applicant list only when empty.
const childProfilePrefill = [
  ...["family_name", "given_names", "gender"].map((field) => ({ answerKey: field, source: "profile", field, mode: "whenEmpty" })),
  { answerKey: "birth_day", source: "profile", field: "birth_day", mode: "whenEmpty", format: "dayNumber" },
  { answerKey: "birth_month", source: "profile", field: "birth_month", mode: "whenEmpty", format: "monthNumber" },
  { answerKey: "birth_year", source: "profile", field: "birth_year", mode: "whenEmpty" },
];

export function enrichChildDetailsPage(page) {
  if (!CHILD_DETAILS_ROUTES.includes(page.route)) return page;
  const questions = page.questions.map((question) => {
    if (question.answerKey === "citizenships") {
      return {
        ...question,
        validation: {
          rules: [
            { id: "requiredWhenEquals", field: "date_ceased_day", config: { field: "still_citizen", value: "no", message: "Date ceased is required" } },
            { id: "requiredWhenEquals", field: "reason_ceased", config: { field: "still_citizen", value: "no", message: "Reason is required" } },
          ],
        },
      };
    }
    // Required whenever it is shown (only shown when the application has a spouse or partner).
    if (question.answerKey === "relationship_to_spouse") return { ...question, required: true };
    return question;
  });
  return { ...page, questions };
}

export const childDetailsRules = {
  prefill: childProfilePrefill,
  // The old page showed a star on the marital date but never enforced it.
  patches: { marital_status_date: { required: false } },
  // Popup started on "Yes" (still a citizen).
  fieldDefaults: { citizenships: { still_citizen: "yes" } },
  dateFormats: {
    birth: { day: "number", month: "number" },
    marital_status_date: { day: "number", month: "number" },
    "citizenships.date_obtained": { day: "number", month: "name" },
    "citizenships.date_ceased": { day: "number", month: "name" },
  },
};
