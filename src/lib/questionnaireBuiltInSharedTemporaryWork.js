/* Pages that Protection and Partner share with Temporary Work (482).
 *
 * In the Client Portal these Protection/Partner pages are not separate pages: they re-export the
 * Temporary Work page ("export { default } from ../../../temporary-work/..."). They therefore
 * behave exactly like the already-confirmed 482 pages and the same parity rules apply.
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
  "non-migrating/member-profile/details",
  "non-migrating/member-profile/passport",
  "non-migrating/member-profile/identity",
  "non-migrating/member-profile/other-names",
  "non-migrating/member-profile/citizenship",
  "non-migrating/member-profile/health",
];

/** Parity rules for `visaPath` ("protection" | "partner"), copied from the 482 rules. */
export function sharedTemporaryWorkRules(visaPath) {
  return Object.fromEntries(
    SHARED_WITH_TEMPORARY_WORK_SUFFIXES.map((suffix) => [`/intake/${visaPath}/${suffix}`, TEMPORARY_WORK_PARITY_RULES[`${TW}/${suffix}`] || {}]),
  );
}

export function sharedTemporaryWorkRoutes(visaPath) {
  return SHARED_WITH_TEMPORARY_WORK_SUFFIXES.map((suffix) => `/intake/${visaPath}/${suffix}`);
}
