/*
 * Partner "Spouse / Partner - Identity" page. The old page is only the identity documents block
 * (Passports/Travel Documents, National ID card, Other Identity Documents) - the same block as the main
 * applicant's Identity page - so it gets the same wording, table columns and layout as that page.
 */
import { TEMPORARY_WORK_PARITY_RULES } from "./questionnaireBuiltInTemporaryWorkDynamic.js";

export const PARTNER_SPOUSE_IDENTITY_ROUTE = "/intake/partner/spouse-partner/identity";

const DOCUMENT_KEYS = ["has_passport", "passports", "has_national_id", "national_id_card", "other_identity_documents"];
const mainPatches = TEMPORARY_WORK_PARITY_RULES["/intake/temporary-work/main-applicant/identity"]?.patches || {};

export const partnerSpouseIdentityRules = {
  defaults: { has_passport: "no", has_national_id: "no" },
  fieldDefaults: { passports: { is_original_date: "yes" } },
  patches: Object.fromEntries(Object.entries(mainPatches).filter(([key]) => DOCUMENT_KEYS.includes(key.split(".")[0]))),
};
