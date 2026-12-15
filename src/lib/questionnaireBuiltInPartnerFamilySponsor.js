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

/* ---------------- Identity ----------------
 * "Is your sponsor currently a Citizen of any Country?" (starts on No) and "Does your sponsor currently
 * hold or have they ever held a Passport or Travel Document?" (starts on No) are Yes/No radios. The
 * citizenship list ("Citizenships for <sponsor>") shows after Yes and the passport list after Yes. In the
 * passport pop-up the name is picked from the sponsor's names (or typed as family and given names), and the
 * "Dates and Status" block sits under the name. The old pop-ups stored the month as a number. */
export const PARTNER_FAMILY_SPONSOR_IDENTITY_ROUTE = `${FS}/identity`;
const NAME_HELP = "Enter the name that is shown on the document. The name entered must be the same as it appears on the document. If the correct name is not shown as an option it will need to be added in the Other Names question located on this person's Other tab.";
const isEmpty = (field) => [{ field, op: "notExists" }];

export function enrichPartnerFamilySponsorIdentityPage(page) {
  if (page.route !== PARTNER_FAMILY_SPONSOR_IDENTITY_ROUTE) return page;
  const questions = page.questions.map((question) => {
    switch (question.answerKey) {
      case "citizen_of_country":
      case "has_passport":
        return { ...question, type: "radio" };
      case "stateless_explanation":
        return { ...question, rows: 4, required: true };
      case "citizenships": {
        const sentence = "Enter details of all Citizenships that your Sponsor holds or has previously held";
        const fields = [];
        question.metadata.fields.forEach((field) => {
          switch (field.answerKey) {
            case "country":
              fields.push({ ...field, placeholder: "Choose Country" });
              break;
            case "obtained_method":
              fields.push({ ...field, placeholder: "Choose Reason" });
              break;
            case "date_obtained":
              fields.push(relabelDateGroup(field, "Date Obtained (optional but recommended)"));
              break;
            case "date_ceased":
              fields.push(relabelDateGroup({ ...field, visibleIf: yesWhen2("still_citizen", "No") }, "Date ceased"));
              break;
            case "reason":
              fields.push({ ...field, visibleIf: yesWhen2("still_citizen", "No") });
              break;
            default:
              fields.push(field);
          }
        });
        return {
          ...relabel(question, "Citizenships for {sponsorName}"),
          description: sentence,
          visibleIf: yesWhen2("citizen_of_country", "Yes"),
          metadata: {
            ...question.metadata,
            originalDescription: sentence,
            fields,
            validation: { rules: [{ id: "minRowsWhenEquals", field: "citizenships", config: { field: "citizen_of_country", value: "Yes", min: 1, message: "At least one citizenship is required" } }] },
            presentation: {
              ...question.metadata.presentation,
              hideLabel: false,
              addLabel: "Add",
              emptyMessage: "No entries added",
              addDialogTitle: "Citizenship",
              editDialogTitle: "Citizenship",
              columns: [
                { key: "country", label: "Country" },
                { key: "obtained_method", label: "How was this Citizenship obtained?" },
                { key: "date_obtained", label: "Date Obtained", format: "monthDayYear" },
                { key: "still_citizen", label: "Is your sponsor still a citizen of this country?" },
              ],
            },
          },
        };
      }
      case "passports": {
        const sentence = "Enter details of all current passports and travel documents held by your sponsor.";
        const fields = [];
        question.metadata.fields.forEach((field) => {
          switch (field.answerKey) {
            case "document_type":
              fields.push({ ...field, placeholder: "Choose Type" });
              break;
            case "passport_country":
              fields.push({ ...field, placeholder: "Choose Country" });
              break;
            case "nationality":
              fields.push({ ...field, placeholder: "Choose Nationality" });
              break;
            case "gender":
              fields.push({ ...field, placeholder: "Choose Gender" });
              break;
            case "name":
              fields.push({
                ...relabel(field, "Name", { type: "select", optionsSource: "sponsorNames", options: undefined, placeholder: "Choose Sponsor Name", description: NAME_HELP }),
                metadata: { ...field.metadata, originalLabel: "Name", clearOption: "Enter the name manually instead" },
              });
              fields.push(display(`${question.id}-name-or`, "paragraph", "Or"));
              break;
            case "family_name":
              fields.push({ ...relabel(field, "Family Name"), visibleIf: isEmpty("name") });
              break;
            case "given_names":
              fields.push({ ...relabel(field, "Given Names"), visibleIf: isEmpty("name") });
              break;
            case "date_issued":
              fields.push(display(`${question.id}-dates-heading`, "heading", "Dates and Status"));
              fields.push(display(`${question.id}-dates-sentence`, "paragraph", "Enter the issue date, expiry date and status of the Document"));
              fields.push(relabelDateGroup(field, "Date of Issue"));
              break;
            case "is_original_date":
              fields.push(relabel(field, "Is this the Original Date of Issue?"));
              break;
            case "original_date":
              fields.push(relabelDateGroup({ ...field, visibleIf: yesWhen2("is_original_date", "No") }, "Original Date of Issue"));
              break;
            case "date_expiry":
              fields.push(relabelDateGroup(field, "Date of Expiry"));
              break;
            case "document_status":
              fields.push({ ...field, placeholder: "Choose Status" });
              break;
            default:
              fields.push(field);
          }
        });
        return {
          ...relabel(question, "Passports/Travel Documents for {sponsorName}"),
          description: sentence,
          visibleIf: yesWhen2("has_passport", "Yes"),
          metadata: {
            ...question.metadata,
            originalDescription: sentence,
            fields,
            validation: { rules: [{ id: "minRowsWhenEquals", field: "passports", config: { field: "has_passport", value: "Yes", min: 1, message: "At least one passport/travel document is required" } }] },
            presentation: {
              ...question.metadata.presentation,
              hideLabel: false,
              addLabel: "Add",
              emptyMessage: "No entries added",
              addDialogTitle: "Passport/Travel Document",
              editDialogTitle: "Passport/Travel Document",
              columns: [
                { key: "document_number", label: "Passport/Document Number" },
                { key: "name", label: "Name", format: "fullName" },
                { key: "nationality", label: "Nationality" },
                { key: "date_issued", label: "Date of Issue", format: "monthDayYear" },
                { key: "document_status", label: "Status" },
              ],
            },
          },
        };
      }
      default:
        return question;
    }
  });
  return { ...page, questions };
}

function yesWhen2(field, value) {
  return [{ field, op: "equals", value }];
}

export const partnerFamilySponsorIdentityRules = {
  defaults: { citizen_of_country: "No", has_passport: "No" },
  fieldDefaults: { citizenships: { still_citizen: "Yes" }, passports: { is_original_date: "Yes" } },
  dateFormats: { "*": { day: "number", month: "number" } },
};

/* ---------------- Family ----------------
 * One list, "Family Members for <sponsor>", with its sentence directly above it (the old page had no
 * introduction). The pop-up opens with a "Personal Details" heading, asks for the name, gender (nothing
 * pre-selected), date of birth and "This person is <sponsor>'s:". The old pop-up stored the month as a number. */
export const PARTNER_FAMILY_SPONSOR_FAMILY_ROUTE = `${FS}/family`;

export function enrichPartnerFamilySponsorFamilyPage(page) {
  if (page.route !== PARTNER_FAMILY_SPONSOR_FAMILY_ROUTE) return page;
  const sentence = "Enter details of all your Family Sponsor's Parents, Siblings and Children (including if they are deceased)";
  const questions = page.questions.map((question) => {
    if (question.answerKey !== "family_members") return question;
    const fields = [display(`${question.id}-personal-heading`, "heading", "Personal Details")];
    question.metadata.fields.forEach((field) => {
      switch (field.answerKey) {
        case "gender":
          fields.push(relabel(field, "Gender"));
          break;
        case "birth":
          fields.push(relabelDateGroup(field, "Date of Birth"));
          break;
        case "relationship":
          fields.push(relabel(field, "This person is {sponsorName}'s:", { placeholder: "Choose Relationship Type" }));
          break;
        default:
          fields.push(field);
      }
    });
    return {
      ...relabel(question, "Family Members for {sponsorName}"),
      description: sentence,
      metadata: {
        ...question.metadata,
        originalDescription: sentence,
        fields,
        presentation: {
          ...question.metadata.presentation,
          hideLabel: false,
          addLabel: "Add",
          emptyMessage: "No entries added",
          addDialogTitle: "Family Member",
          editDialogTitle: "Family Member",
          columns: [
            { key: "family_name", label: "Name", format: "fullName" },
            { key: "birth", label: "Date of Birth", format: "monthDayYear" },
            { key: "relationship", label: "Relationship" },
          ],
        },
      },
    };
  });
  return { ...page, introBlocks: [], metadata: { ...page.metadata, originalIntroBlocks: [] }, questions };
}

export const partnerFamilySponsorFamilyRules = {
  dateFormats: { "*": { day: "number", month: "number" } },
};
