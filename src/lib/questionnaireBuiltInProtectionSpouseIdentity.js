/*
 * Protection "Spouse / Partner - Identity" page. The old page has two parts:
 *  1. Passports, National ID card and Other Identity Documents - the same blocks as the main applicant's
 *     Identity page (the saved question list for the spouse had none of them), and
 *  2. "Additional Citizenship and Residence Information" - citizenships, past citizenships and residence rights.
 * Part 1 is copied from the main applicant's page; part 2 gets the old page's wording, lists and table columns.
 */
import { questionnaireBuiltInPages } from "./questionnaireBuiltInPages.js";
import { TEMPORARY_WORK_PARITY_RULES } from "./questionnaireBuiltInTemporaryWorkDynamic.js";

export const PROTECTION_SPOUSE_IDENTITY_ROUTE = "/intake/protection/spouse-partner/identity";

const MAIN_ID = "protection-main-applicant-identity";
const SPOUSE_ID = "protection-spouse-partner-identity";
const DOCUMENT_KEYS = ["has_passport", "passports", "has_national_id", "national_id_card", "other_identity_documents"];
const CITIZENSHIP_GROUP = "Additional Citizenship and Residence Information";
const REASONS = ["Birth", "Descent", "Naturalisation", "Grant", "Adoption", "Other"].map((value) => ({ value, label: value }));

/** Before the shared identity steps run: give the spouse page the same document questions as the main applicant's page. */
export function addProtectionSpouseIdentityDocuments(pages) {
  const main = questionnaireBuiltInPages.find((page) => page.id === MAIN_ID);
  if (!main) return pages;
  return pages.map((page) => {
    if (page.route !== PROTECTION_SPOUSE_IDENTITY_ROUTE) return page;
    if (page.questions.some((question) => question.answerKey === "has_passport")) return page;
    const documents = main.questions
      .filter((question) => DOCUMENT_KEYS.includes(question.answerKey))
      .map((question) => JSON.parse(JSON.stringify(question).split(MAIN_ID).join(SPOUSE_ID)));
    return { ...page, questions: [...documents, ...page.questions] };
  });
}

const display = (id, type, label, visibleIf) => ({ id, type, label, ...(visibleIf ? { visibleIf } : {}), metadata: { originalLabel: label } });

const ceasedRules = [
  { id: "requiredWhenEquals", field: "date_ceased_day", config: { field: "still_citizen", value: "no", message: "Date ceased is required" } },
  { id: "requiredWhenEquals", field: "reason_ceased", config: { field: "still_citizen", value: "no", message: "Reason is required" } },
];

const citizenshipColumns = [
  { key: "country", label: "Country" },
  { key: "how_obtained", label: "How was this Citizenship obtained?" },
  { key: "date_obtained_day", label: "Date Obtained", format: "groupedDate" },
  { key: "still_citizen", label: "Are you still a citizen of this country?", format: "yesNoLabel" },
];

function listPresentation(question, columns) {
  return { ...question.metadata?.presentation, hideLabel: true, addLabel: "Add", columns };
}

export function enrichProtectionSpouseIdentityPage(page) {
  if (page.route !== PROTECTION_SPOUSE_IDENTITY_ROUTE) return page;
  const when = (field, value) => [{ field, op: "equals", value }];
  const questions = [];
  page.questions.forEach((question) => {
    const key = question.answerKey;
    if (key === "is_current_citizen") questions.push(display(`${page.id}-citizenship-heading`, "heading", CITIZENSHIP_GROUP));
    if (key === "citizenships") {
      questions.push(display(`${page.id}-citizenships-heading`, "heading", "Citizenships for {spouseName}", when("is_current_citizen", "yes")));
      questions.push(display(`${page.id}-citizenships-note`, "paragraph", "Enter details of all citizenships you hold or have previously held.", when("is_current_citizen", "yes")));
      questions.push({ ...question, validation: { rules: ceasedRules.map((rule) => ({ ...rule, config: { ...rule.config } })) }, metadata: { ...question.metadata, presentation: listPresentation(question, citizenshipColumns) } });
      return;
    }
    if (key === "previous_citizenships") {
      questions.push(display(`${page.id}-previous-note`, "paragraph", "Enter details of all citizenships you previously held.", when("has_ever_been_citizen", "yes")));
      questions.push({ ...question, validation: { rules: ceasedRules.map((rule) => ({ ...rule, config: { ...rule.config } })) }, metadata: { ...question.metadata, presentation: listPresentation(question, citizenshipColumns) } });
      return;
    }
    if (key === "permanent_residencies") {
      questions.push(display(`${page.id}-residence-note`, "paragraph", "Enter details of all countries where you hold permanent residency.", when("has_permanent_residency_rights", "yes")));
      questions.push({ ...question, metadata: { ...question.metadata, presentation: listPresentation(question, [{ key: "country", label: "Country" }]) } });
      return;
    }
    questions.push(question);
  });
  return { ...page, questions };
}

// The document blocks behave exactly like the main applicant's page (same wording, table columns and layout).
const mainPatches = TEMPORARY_WORK_PARITY_RULES["/intake/temporary-work/main-applicant/identity"]?.patches || {};
const documentPatches = Object.fromEntries(
  Object.entries(mainPatches).filter(([key]) => DOCUMENT_KEYS.includes(key.split(".")[0])),
);

const reasonPatch = { type: "select", options: REASONS, placeholder: "Choose Reason" };
const dateFormat = { day: "number", month: "name" };

export const protectionSpouseIdentityRules = {
  defaults: { has_passport: "no", has_national_id: "no", is_current_citizen: "yes", has_ever_been_citizen: "no", has_permanent_residency_rights: "no" },
  fieldDefaults: { passports: { is_original_date: "yes" }, citizenships: { still_citizen: "yes" }, previous_citizenships: { still_citizen: "yes" } },
  patches: {
    ...documentPatches,
    "citizenships.how_obtained": reasonPatch,
    "previous_citizenships.how_obtained": reasonPatch,
  },
  // The citizenship popup stored plain day numbers and month names.
  dateFormats: {
    "citizenships.date_obtained": dateFormat,
    "citizenships.date_ceased": dateFormat,
    "previous_citizenships.date_obtained": dateFormat,
    "previous_citizenships.date_ceased": dateFormat,
  },
};
