/*
 * Partner "Family" page (main applicant).
 *
 * The old page asks whether the main applicant has children. Once Yes or No is chosen it explains
 * who to list and shows the family table. The "Children" bullet and the child-type relationship
 * choices only appear when the answer is not No. "Date relationship started" only appears for a
 * Spouse/Partner. The main applicant's name is placed with {mainApplicantName}.
 */

export const PARTNER_FAMILY_ROUTE = "/intake/partner/main-applicant/family";

const HAS_CHILDREN_LABEL = "Does the Main Applicant ({mainApplicantName}) have any Children, Step Children, or Adopted Children?";
const RELATIONSHIP_LABEL = "This person is the Main Applicant ({mainApplicantName})'s:";

const RELATIONSHIPS = [
  "Adopted Child", "Adopted Parent", "Child", "Child-in-Law", "Cousin", "Grand-Child", "Grand-Parent", "Guardian",
  "Half-Sibling", "Niece or Nephew", "Parent", "Parent-in-Law", "Sibling", "Sister/Brother-in-Law", "Spouse/Partner",
  "Step-Child", "Step-Grandchild", "Step-Grandparent", "Step-Niece or Step-Nephew", "Step-Parent", "Step-Sibling",
  "Step-Uncle or Step-Aunt", "Uncle or Aunt", "Ward",
];
// Hidden from the list when the main applicant has no children.
const CHILD_RELATIONSHIPS = ["Adopted Child", "Child", "Step-Child", "Grand-Child", "Step-Grandchild"];

const GUIDANCE_LEAD = "Enter details about all of the Main Applicant ({mainApplicantName})'s:";
const GUIDANCE_BULLETS = [
  "• Spouse/Partner (if applicable); and",
  "• Parents (including Step-Parents); and",
  "• Siblings (including Step-Sisters/Step-Brothers); and",
];
const CHILDREN_BULLET = "• Children (including children from a previous relationship, Step-Children and Adopted Children)";
const GUIDANCE_END = [
  "• Guardians (include any other person who has, or will have, custody or guardianship of this person)",
  "",
  "Please include details even if the family member is no longer alive.",
];

const GUIDANCE_WITH_CHILDREN = [GUIDANCE_LEAD, ...GUIDANCE_BULLETS, CHILDREN_BULLET, ...GUIDANCE_END].join("\n");
const GUIDANCE_WITHOUT_CHILDREN = [GUIDANCE_LEAD, ...GUIDANCE_BULLETS, ...GUIDANCE_END].join("\n");

const COLUMNS = [
  { key: "family_name", label: "Name", format: "fullName" },
  { key: "birth_day", label: "Date of Birth", format: "monthDayYear" },
  { key: "relationship", label: "Relationship" },
];

const equals = (field, value) => [{ field, op: "equals", value }];

function relabel(question, label, extra = {}) {
  return { ...question, label, ...extra, metadata: { ...question.metadata, originalLabel: label } };
}

export function enrichPartnerFamilyPage(page) {
  if (page.route !== PARTNER_FAMILY_ROUTE) return page;
  const hasChildren = page.questions.find((question) => question.answerKey === "has_children");
  const children = page.questions.find((question) => question.answerKey === "children");
  if (!hasChildren || !children) return page;
  const pageId = page.id || "partner-main-applicant-family";
  const byKey = Object.fromEntries((children.metadata?.fields || []).map((field) => [field.answerKey, field]));

  const gender = relabel(byKey.gender, "Gender", { required: true });
  const fields = [
    relabel(byKey.family_name, "Family Name", { required: true }),
    relabel(byKey.given_names, "Given Names", { required: true }),
    gender,
    relabel(byKey.birth, "Date of Birth", {
      required: false,
      metadata: { ...byKey.birth.metadata, originalLabel: "Date of Birth", fieldGroup: { ...byKey.birth.metadata?.fieldGroup, label: "Date of Birth" } },
    }),
    relabel(byKey.relationship, RELATIONSHIP_LABEL, {
      required: true,
      options: RELATIONSHIPS.map((value) => ({
        value,
        label: value,
        ...(CHILD_RELATIONSHIPS.includes(value) ? { visibleIf: [{ field: "has_children", op: "notEquals", value: "No" }] } : {}),
      })),
    }),
    {
      id: `${children.id}-date_relationship_started`,
      answerKey: "date_relationship_started",
      label: "Date relationship started",
      type: "dateParts",
      required: false,
      parts: { day: "date_relationship_started_day", month: "date_relationship_started_month", year: "date_relationship_started_year" },
      visibleIf: equals("relationship", "Spouse/Partner"),
      metadata: {
        originalLabel: "Date relationship started",
        fieldGroup: { id: "date_relationship_started", label: "Date relationship started", kind: "dateParts", order: ["day", "month", "year"] },
      },
    },
  ];
  const presentation = { ...(children.metadata?.presentation || {}), columns: COLUMNS.map((column) => ({ ...column })) };
  const familyMembers = {
    ...children,
    label: "Family Members",
    required: false,
    visibleIf: [{ field: "has_children", op: "in", value: ["Yes", "No"] }],
    metadata: {
      ...children.metadata,
      originalLabel: "Family Members",
      fields,
      presentation,
      originalPresentation: JSON.parse(JSON.stringify(presentation)),
      validation: {
        rules: [{ id: "minRowsWhenEquals", field: "children", config: { field: "has_children", value: "Yes", min: 1 } }],
      },
    },
  };
  const guidance = (suffix, text, value) => ({
    id: `${pageId}-guidance-${suffix}`,
    type: "paragraph",
    label: text,
    visibleIf: equals("has_children", value),
    metadata: { originalLabel: text },
  });
  return {
    ...page,
    // The explanation now sits under the first question and follows its answer, so the page-top copy is removed.
    introBlocks: [],
    metadata: { ...page.metadata, originalIntroBlocks: [] },
    questions: [
      relabel(hasChildren, HAS_CHILDREN_LABEL),
      guidance("with-children", GUIDANCE_WITH_CHILDREN, "Yes"),
      guidance("without-children", GUIDANCE_WITHOUT_CHILDREN, "No"),
      familyMembers,
    ],
  };
}

export const partnerFamilyRules = {
  // The old popup stored the day and month as plain numbers.
  dateFormats: { "*": { day: "number", month: "number" } },
  fieldGroups: { children: { family_name: "Personal Details" } },
};
