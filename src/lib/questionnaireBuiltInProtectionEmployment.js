/*
 * Protection "Employment" page (main applicant).
 *
 * The page's questions and rules are already complete in the built-in definition (current
 * employment block, history list, employer details required for working statuses, duties limited to
 * 300 characters, no gaps in the history counted from the main applicant's birth).
 * Only the date lists are adjusted here: the old popup offered up to 130 years back.
 */

export const PROTECTION_EMPLOYMENT_ROUTE = "/intake/protection/main-applicant/employment";

function widenYears(question) {
  if (question.type === "dateParts") return { ...question, yearRange: 130 };
  if (question.type === "repeater" && Array.isArray(question.metadata?.fields)) {
    return { ...question, metadata: { ...question.metadata, fields: question.metadata.fields.map(widenYears) } };
  }
  return question;
}

export function enrichProtectionEmploymentPage(page) {
  if (page.route !== PROTECTION_EMPLOYMENT_ROUTE) return page;
  return { ...page, questions: page.questions.map(widenYears) };
}

export const protectionEmploymentRules = {
  // The old page started on "No".
  defaults: { is_currently_employed: "no" },
  // The old page stored "01" ... "31" for the day and the month by name.
  dateFormats: { "*": { day: "padded", month: "name" } },
};

/*
 * Partner "Employment" page (main applicant). The old page only asked for the history "with no gaps"
 * in words and never checked it, so no gap rule is added here; position is still required for the
 * working statuses, as before.
 */
export const PARTNER_EMPLOYMENT_ROUTE = "/intake/partner/main-applicant/employment";

export function enrichPartnerEmploymentPage(page) {
  if (page.route !== PARTNER_EMPLOYMENT_ROUTE) return page;
  return { ...page, questions: page.questions.map(widenYears) };
}

export const partnerEmploymentRules = protectionEmploymentRules;
