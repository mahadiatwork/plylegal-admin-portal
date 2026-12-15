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
