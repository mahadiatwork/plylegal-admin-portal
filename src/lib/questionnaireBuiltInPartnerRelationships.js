/*
 * Partner "Current Relationship" and "Relationship Details" pages.
 *
 * Both were already close to the old pages. What the saved copies got wrong:
 *  - the Yes/No questions were drop-down lists (the old pages used Yes / No radio buttons) and none
 *    started on "No",
 *  - Current Relationship: the "first met" date carried the location wording, and the two commitment
 *    dates both read "Give details" (they are "Date De Facto Relationship Began" and "What date did you
 *    commit to a shared life together to the exclusion of all others?"); Number of Children is a number box;
 *    the old checks asked for details, the first-met date and the location with their own messages,
 *  - Relationship Details: "Yes" needed at least one of the five detail boxes filled in, and the boxes are six lines tall.
 * The old date selector stored the day and the month as plain numbers (January is "1").
 */
export const PARTNER_CURRENT_RELATIONSHIP_ROUTE = "/intake/partner/relationships/current-relationship";
export const PARTNER_RELATIONSHIP_DETAILS_ROUTE = "/intake/partner/relationships/relationship-details";

const CURRENT_YES_NO = ["related_by_blood_marriage_adoption", "met_in_person", "relationship_registered", "living_together", "lived_apart"];
const DETAILS_KEYS = ["financial_aspects", "nature_of_household", "social_aspects", "commitment_details", "development_of_relationship"];

const asRadio = (question) => ({ ...question, type: "radio" });

function relabelDate(question, label) {
  return {
    ...question,
    label,
    placeholder: undefined,
    metadata: {
      ...question.metadata,
      originalLabel: label,
      originalPlaceholder: undefined,
      fieldGroup: question.metadata?.fieldGroup ? { ...question.metadata.fieldGroup, label } : question.metadata?.fieldGroup,
    },
  };
}

const requiredWhenYes = (field, whenField, message) => ({ id: "requiredWhenEquals", field, config: { field: whenField, value: "Yes", message } });

export function enrichPartnerCurrentRelationshipPage(page) {
  if (page.route !== PARTNER_CURRENT_RELATIONSHIP_ROUTE) return page;
  const questions = page.questions.map((question) => {
    if (CURRENT_YES_NO.includes(question.answerKey)) return asRadio(question);
    switch (question.answerKey) {
      case "related_details":
        return {
          ...question,
          rows: 4,
          metadata: {
            ...question.metadata,
            validation: { rules: [requiredWhenYes("related_details", "related_by_blood_marriage_adoption", "Please provide details")] },
          },
        };
      case "first_met":
        return relabelDate({ ...question, required: true, metadata: { ...question.metadata, validation: { rules: [requiredWhenYes("first_met_day", "met_in_person", "Date when you first met is required")] } } }, "When did you and your Spouse/Partner first meet in person?");
      case "first_met_location":
        return {
          ...question,
          metadata: {
            ...question.metadata,
            validation: { rules: [requiredWhenYes("first_met_location", "met_in_person", "Location where you first met is required")] },
          },
        };
      case "committed_de_facto_date":
        return relabelDate(question, "Date De Facto Relationship Began");
      case "committed_shared_life_date":
        return relabelDate(question, "What date did you commit to a shared life together to the exclusion of all others?");
      case "number_of_children":
        return { ...question, inputType: "number", placeholder: "Enter number" };
      default:
        return question;
    }
  });
  return { ...page, questions };
}

export function enrichPartnerRelationshipDetailsPage(page) {
  if (page.route !== PARTNER_RELATIONSHIP_DETAILS_ROUTE) return page;
  const questions = page.questions.map((question) => {
    if (question.answerKey === "genuine_ongoing_de_facto") {
      return { ...asRadio(question) };
    }
    if (!DETAILS_KEYS.includes(question.answerKey)) return question;
    const next = { ...question, rows: 6 };
    if (question.answerKey === "financial_aspects") {
      next.metadata = {
        ...question.metadata,
        validation: {
          rules: [{
            id: "atLeastOneWhenEquals",
            field: "financial_aspects",
            config: { field: "genuine_ongoing_de_facto", value: "Yes", fields: DETAILS_KEYS, message: "Please provide at least one detail about your relationship" },
          }],
        },
      };
    }
    return next;
  });
  return { ...page, questions };
}

export const partnerCurrentRelationshipRules = {
  // The old page started every Yes/No question on "No".
  defaults: Object.fromEntries(CURRENT_YES_NO.map((key) => [key, "No"])),
  // Day and month as plain numbers (the old date selector stores "1" for January).
  dateFormats: { "*": { day: "number", month: "number" } },
};

export const partnerRelationshipDetailsRules = {
  defaults: { genuine_ongoing_de_facto: "No" },
};
