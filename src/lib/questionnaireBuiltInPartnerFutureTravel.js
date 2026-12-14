/*
 * Partner "Future Travel Plans" page. The questions already exist; this restores the old page's
 * layout: the list heading and sentence under the Yes/No question, the Departure Details and
 * Arrival Details sections in the popup, the required answers, dates up to ten years ahead,
 * and the table's Route / Departure Date / Reason columns.
 */

export const PARTNER_FUTURE_TRAVEL_ROUTE = "/intake/partner/all-applicants/future-travel";

const LIST_NOTE = "Enter details of any proposed or booked travel to any Country";

const LABELS = {
  departure_date: "Travel Start Date",
  departure_country: "Country the Main Applicant ({mainApplicantName}) will Depart From",
  arrival_date: "Intended Arrival Date",
  arrival_country: "Country the Main Applicant ({mainApplicantName}) will Arrive In",
};
const REQUIRED = ["departure_date", "departure_country", "departure_city", "arrival_date", "arrival_country", "arrival_city", "reason"];

export function enrichPartnerFutureTravelPage(page) {
  if (page.route !== PARTNER_FUTURE_TRAVEL_ROUTE) return page;
  const maxYear = new Date().getFullYear() + 9;
  const introBlocks = [];
  return {
    ...page,
    introBlocks,
    metadata: { ...page.metadata, originalIntroBlocks: introBlocks },
    questions: page.questions.map((question) => {
      if (question.answerKey !== "future_travel") return question;
      const fields = question.metadata.fields.map((field) => {
        const key = field.answerKey;
        let next = field;
        if (LABELS[key]) next = { ...next, label: LABELS[key], metadata: { ...next.metadata, originalLabel: LABELS[key] } };
        if (REQUIRED.includes(key)) next = { ...next, required: true };
        if (key === "departure_date" || key === "arrival_date") next = { ...next, yearRange: 10, maxYear };
        return next;
      });
      return {
        ...question,
        label: "Proposed or Booked Travel",
        description: LIST_NOTE,
        metadata: {
          ...question.metadata,
          originalLabel: "Proposed or Booked Travel",
          fields,
          presentation: {
            ...question.metadata.presentation,
            emptyMessage: "No future travel added",
            addDialogTitle: "Future Travel",
            editDialogTitle: "Future Travel",
            columns: [
              { key: "departure_country", label: "Route", format: "travelRoute" },
              { key: "departure_date_day", label: "Departure Date", format: "slashDate" },
              { key: "reason", label: "Reason" },
            ],
          },
        },
      };
    }),
  };
}

export const partnerFutureTravelRules = {
  // Days and months were saved as plain numbers ("5", "3").
  dateFormats: { "*": { day: "number", month: "number" } },
  fieldGroups: { future_travel: { departure_date: "Departure Details", arrival_date: "Arrival Details", other_reason_details: "" } },
};
