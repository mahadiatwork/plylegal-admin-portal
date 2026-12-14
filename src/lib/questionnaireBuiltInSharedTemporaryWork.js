/* Pages that Protection and Partner share with Temporary Work (482).
 *
 * In the Client Portal these Protection/Partner pages are not separate pages: they re-export the
 * Temporary Work page ("export { default } from ../../../temporary-work/..."). They therefore
 * behave exactly like the already-confirmed 482 pages and the same parity rules apply.
 * Spouse/partner Other Details is included: same code apart from where answers are saved and one text box (see enrichSharedTemporaryWorkPage).
 * Main applicant Identity is included: it re-exports the 482 page, and its helper
 * (mainApplicantIdentity.js) treats temporary-work, partner and protection the same way
 * (same citizenship questions, same "no" defaults). Pages with their own code, such as the
 * Partner/Protection spouse Identity pages, are NOT listed and are checked one at a time.
 */
import { TEMPORARY_WORK_PARITY_RULES } from "./questionnaireBuiltInTemporaryWorkDynamic.js";

const TW = "/intake/temporary-work";

export const SHARED_WITH_TEMPORARY_WORK_SUFFIXES = [
  "main-applicant/details",
  "main-applicant/identity",
  "spouse-partner/other-details",
  "non-migrating/member-profile/details",
  "non-migrating/member-profile/passport",
  "non-migrating/member-profile/identity",
  "non-migrating/member-profile/other-names",
  "non-migrating/member-profile/citizenship",
  "non-migrating/member-profile/health",
];

/* Where the Protection/Partner copy of a page differs from the 482 page, the difference is applied here.
 * Other Names list: shown only after "Yes". Other Names popup: 482 picks the issuing country from a list, but the Protection and Partner
 * pages have always used a free-text box, so older answers may not match any country in the list. */
export function enrichSharedTemporaryWorkPage(page) {
  if (!/^\/intake\/(protection|partner)\/spouse-partner\/other-details$/.test(page.route)) return page;
  return {
    ...page,
    questions: page.questions.map((question) => {
      if (question.answerKey !== "other_names") return question;
      const fields = (question.metadata?.fields || []).map((field) => {
        if (field.answerKey !== "issuing_country") return field;
        const { optionsSource, ...rest } = field;
        return { ...rest, type: "text" };
      });
      // The list is only shown after "Yes", as on the 482 page.
      return {
        ...question,
        visibleIf: [{ field: "has_other_names", op: "equals", value: "yes" }],
        metadata: { ...question.metadata, fields },
      };
    }),
  };
}

/** Parity rules for `visaPath` ("protection" | "partner"), copied from the 482 rules. */
export function sharedTemporaryWorkRules(visaPath) {
  return Object.fromEntries(
    SHARED_WITH_TEMPORARY_WORK_SUFFIXES.map((suffix) => [`/intake/${visaPath}/${suffix}`, TEMPORARY_WORK_PARITY_RULES[`${TW}/${suffix}`] || {}]),
  );
}

export function sharedTemporaryWorkRoutes(visaPath) {
  return SHARED_WITH_TEMPORARY_WORK_SUFFIXES.map((suffix) => `/intake/${visaPath}/${suffix}`);
}
