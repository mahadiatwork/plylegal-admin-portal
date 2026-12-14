/*
 * Protection "Family" page (main applicant).
 *
 * The old page asks whether the main applicant has children, explains who to list, and then shows
 * a table of family members. The main applicant's name is placed inside the wording using
 * {mainApplicantName}, which the Client Portal replaces when the client opens the page.
 * The table is shown whether the answer is Yes or No, as on the old page.
 */

export const PROTECTION_FAMILY_ROUTE = "/intake/protection/main-applicant/family";

const HAS_CHILDREN_LABEL = "Does the Main Applicant ({mainApplicantName}) have any Children, Step Children, or Adopted Children?";
const RELATIONSHIP_LABEL = "This person is the Main Applicant ({mainApplicantName})'s:";

const GUIDANCE_TEXT = [
  "Enter details about all of the Main Applicant ({mainApplicantName})'s:",
  "• Spouse/Partner (if applicable); and",
  "• Parents (including Step-Parents); and",
  "• Siblings (including Step-Sisters/Step-Brothers); and",
  "• Children (including children from a previous relationship, Step-Children and Adopted Children)",
  "• Guardians (include any other person who has, or will have, custody or guardianship of this person)",
  "",
  "Please include details even if the family member is no longer alive.",
].join("\n");

const COLUMNS = [
  { key: "family_name", label: "Name", format: "fullName" },
  { key: "birth_day", label: "Date of Birth", format: "groupedDate" },
  { key: "relationship", label: "Relationship" },
];

function relabel(question, label, extra = {}) {
  return { ...question, label, ...extra, metadata: { ...question.metadata, originalLabel: label } };
}

export function enrichProtectionFamilyPage(page) {
  if (page.route !== PROTECTION_FAMILY_ROUTE) return page;
  const hasChildren = page.questions.find((question) => question.answerKey === "has_children");
  const members = page.questions.find((question) => question.answerKey === "family_members");
  if (!hasChildren || !members) return page;

  const fields = (members.metadata?.fields || []).map((field) => {
    if (field.answerKey === "gender") {
      return { ...field, type: "radio" };
    }
    if (field.answerKey === "birth") return { ...field, yearRange: 110 };
    if (field.answerKey === "relationship") return relabel(field, RELATIONSHIP_LABEL);
    return field;
  });
  const presentation = {
    ...(members.metadata?.presentation || {}),
    columns: COLUMNS.map((column) => ({ ...column })),
  };
  const nextMembers = relabel(members, "Family Members", {
    required: false,
    metadata: undefined,
  });
  const familyMembers = {
    ...nextMembers,
    metadata: {
      ...members.metadata,
      originalLabel: "Family Members",
      fields,
      presentation,
      originalPresentation: JSON.parse(JSON.stringify(presentation)),
    },
  };
  const guidance = {
    id: `${page.id || "protection-main-applicant-family"}-guidance`,
    type: "paragraph",
    label: GUIDANCE_TEXT,
    metadata: { originalLabel: GUIDANCE_TEXT },
  };
  return { ...page, questions: [relabel(hasChildren, HAS_CHILDREN_LABEL), guidance, familyMembers] };
}

export const protectionFamilyRules = {
  // The old page started on "No" and always showed the table.
  defaults: { has_children: "no" },
  // The old page stored "01" ... "31" for the day and the month by name, with up to 110 years back.
  dateFormats: { "*": { day: "padded", month: "name" } },
  fieldGroups: { family_members: { family_name: "Personal Details" } },
};
