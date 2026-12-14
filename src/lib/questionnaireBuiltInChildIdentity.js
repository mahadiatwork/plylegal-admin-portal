/*
 * Child "Identity" page (Protection and Partner).
 *
 * Same page as the 482 one: passports, national ID card, other identity documents, and a custody
 * section. The old child pages only showed the custody section when the child is known to be under
 * 18, so those two questions carry `requiresUnder18` and the Client Portal hides them otherwise.
 * Table columns, headings and wording are copied from the old pages.
 */

export const CHILD_IDENTITY_ROUTES = [
  "/intake/protection/children/child-profile/identity",
  "/intake/partner/children/child-profile/identity",
];

export function enrichChildIdentityPage(page) {
  if (!CHILD_IDENTITY_ROUTES.includes(page.route)) return page;
  const questions = [];
  page.questions.forEach((question) => {
    if (question.answerKey === "has_sole_custody") {
      // The heading is its own item, so it carries the same "under 18 only" mark and disappears with the questions.
      questions.push({
        id: `${page.id || "child-identity"}-custody-heading`,
        type: "heading",
        label: "Child custody details",
        metadata: { originalLabel: "Child custody details", requiresUnder18: true },
      });
    }
    questions.push(["has_sole_custody", "custody_order_details"].includes(question.answerKey)
      ? { ...question, metadata: { ...question.metadata, requiresUnder18: true } }
      : question);
  });
  return { ...page, questions };
}

export const childIdentityRules = {
  defaults: { has_passport: "no", has_national_id: "no", has_sole_custody: "yes" },
  fieldDefaults: { passports: { is_original_date: "yes" } },
  patches: {
    has_passport: { metadata: { group: "" } },
    passports: {
      label: "Passports/Travel Documents",
      description: "Enter details of all current passports.",
      metadata: { group: "", presentation: { columns: [
        { key: "document_number", label: "Passport/Document Number" },
        { key: "name", label: "Name" },
        { key: "nationality", label: "Nationality" },
        { key: "date_issued", label: "Date of Issue", format: "groupedDate" },
        { key: "document_status", label: "Status" },
      ] } },
    },
    national_id_card: {
      description: "Enter details exactly as shown on the national identity card. Note: If the National identity card does not have a Date of issue or a Date of expiry, do not enter a date. Leave the field/s blank.",
    },
    ...Object.fromEntries(["family_name", "given_names", "identification_number", "country_of_issue"]
      .map((field) => [`national_id_card.${field}`, { metadata: { width: "half" } }])),
    other_identity_documents: {
      description: "Enter details of other identity documents you hold.",
      metadata: { group: "", presentation: { addLabel: "Add document", columns: [
        { key: "document_type", label: "Type" },
        { key: "family_name", label: "Family name" },
        { key: "given_names", label: "Given names" },
        { key: "identification_number", label: "ID number" },
        { key: "country_of_issue", label: "Country" },
      ] } },
    },
  },
};
