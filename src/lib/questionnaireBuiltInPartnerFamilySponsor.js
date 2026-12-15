/*
 * Partner "Family Sponsor" pages, rebuilt one page at a time for the dynamic renderer.
 * Each export below handles one page; all share the old date selector storage (day as a plain number,
 * month by name).
 */
const FS = "/intake/partner/family-sponsor";
export const PARTNER_FAMILY_SPONSOR_DETAILS_ROUTE = `${FS}/details`;

const display = (id, type, label) => ({ id, type, label, metadata: { originalLabel: label } });
const relabel = (question, label, extra = {}) => ({ ...question, label, ...extra, metadata: { ...question.metadata, originalLabel: label } });
const stripPlaceholder = (question) => {
  const { placeholder, ...rest } = question;
  return { ...rest, metadata: { ...rest.metadata, originalPlaceholder: undefined } };
};
const relabelDateGroup = (question, label) => {
  const next = relabel(stripPlaceholder(question), label);
  if (next.metadata.fieldGroup) next.metadata = { ...next.metadata, fieldGroup: { ...next.metadata.fieldGroup, label } };
  return next;
};

/* ---------------- Details ----------------
 * "In a previous question you have indicated that the application is to be sponsored by <name>. Is this
 * correct?" is a Yes/No radio, followed by a "Personal Details" block. The saved page had a drop-down,
 * the label "Is Sponsor Correct", a misplaced "Choose Relationship" on the date of birth and a
 * "Personal Details" label on the date. Nothing on the old page was required and nothing was pre-answered. */
export function enrichPartnerFamilySponsorDetailsPage(page) {
  if (page.route !== PARTNER_FAMILY_SPONSOR_DETAILS_ROUTE) return page;
  const questions = [];
  page.questions.forEach((question) => {
    switch (question.answerKey) {
      case "is_sponsor_correct":
        questions.push({
          ...relabel(question, "In a previous question you have indicated that the application is to be sponsored by {sponsorName}. Is this correct?"),
          type: "radio",
        });
        questions.push(display(`${page.id}-personal-heading`, "heading", "Personal Details"));
        break;
      case "gender":
        questions.push({ ...question, type: "radio" });
        break;
      case "relationship":
        questions.push(relabel(question, "This person is the Main Applicant ({mainApplicantName})'s:", { placeholder: "Choose Relationship" }));
        break;
      case "birth":
        questions.push(relabelDateGroup(question, "Date of Birth"));
        break;
      default:
        questions.push(question);
    }
  });
  return { ...page, questions };
}

export const partnerFamilySponsorDetailsRules = {
  dateFormats: { "*": { day: "number", month: "name" } },
};

/* ---------------- Other Personal Details ----------------
 * "Has your sponsor ever had or been known by any other Name or Alias..." (starts on No); the list
 * shows only after Yes with its sentence above it. The popup asks for the name and the reason, then an
 * "Other Name Evidence" section: "Does your sponsor have identity documents for this name?" and, after
 * Yes, the evidence type, issue date, reference number, issuing country/state and place of issue.
 * The old pop-up stored the issue month as a number. */
export const PARTNER_FAMILY_SPONSOR_OTHER_ROUTE = `${FS}/other`;
const EVIDENCE_KEYS = ["evidence_type", "document_issue", "document_reference_number", "issuing_country", "issuing_state", "place_of_issue"];
const yesWhen = (field) => [{ field, op: "equals", value: "yes" }];

export function enrichPartnerFamilySponsorOtherPage(page) {
  if (page.route !== PARTNER_FAMILY_SPONSOR_OTHER_ROUTE) return page;
  const sentence = "Enter details of the other names your Sponsor has been known by, including names before marriage";
  const questions = page.questions.map((question) => {
    if (question.answerKey !== "other_names") return question;
    const fields = [];
    question.metadata.fields.forEach((field) => {
      if (field.answerKey === "has_evidence") fields.push(display(`${question.id}-evidence-heading`, "heading", "Other Name Evidence"));
      let next = field;
      if (field.answerKey === "reason_for_change") next = { ...field, placeholder: "Choose Reason for Change" };
      if (EVIDENCE_KEYS.includes(field.answerKey)) next = { ...field, visibleIf: yesWhen("has_evidence") };
      if (field.answerKey === "evidence_type") next = { ...next, placeholder: "Choose Evidence Type" };
      if (field.answerKey === "issuing_country") next = { ...next, placeholder: "Choose country" };
      fields.push(next);
    });
    const presentation = {
      ...question.metadata.presentation,
      hideLabel: true,
      addLabel: "Add",
      emptyMessage: "No other names added",
      addDialogTitle: "Other Name",
      editDialogTitle: "Other Name",
      columns: [
        { key: "family_name", label: "Family Name" },
        { key: "given_names", label: "Given Names" },
        { key: "reason_for_change", label: "Reason for Change" },
      ],
    };
    return {
      ...question,
      description: sentence,
      visibleIf: yesWhen("has_other_names"),
      metadata: { ...question.metadata, originalDescription: sentence, fields, presentation },
    };
  });
  // The sentence about other names sits under the list on the old page, not in the page introduction.
  const introBlocks = (page.introBlocks || []).filter((block) => block.text !== sentence);
  return {
    ...page,
    introBlocks,
    metadata: { ...page.metadata, originalIntroBlocks: introBlocks },
    questions,
  };
}

export const partnerFamilySponsorOtherRules = {
  defaults: { has_other_names: "no" },
  fieldDefaults: { other_names: { has_evidence: "no" } },
  dateFormats: { "*": { day: "number", month: "number" } },
};
