/*
 * Partner "Family Sponsor" pages, rebuilt one page at a time for the dynamic renderer.
 * Each export below handles one page; all share the old date selector storage (day as a plain number,
 * month as a number: the old date selector only writes a month name when the saved value already was a name).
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
  dateFormats: { "*": { day: "number", month: "number" } },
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

/* ---------------- Circumstances ----------------
 * "Financial Details for <sponsor>": "Is your Sponsor currently Employed in a paid position?" (starts on
 * No) with the employment list after Yes, then "Is your Sponsor normally financially dependent on their
 * partner's income?" (starts on No). The pop-up asks for the dates, the status, then the job and business
 * address for working statuses, the country, and how they supported themselves for study/retired/unemployed.
 * The old pop-up stored the month as a number. */
export const PARTNER_FAMILY_SPONSOR_CIRCUMSTANCES_ROUTE = `${FS}/circumstances`;
const WORKING_STATUSES = ["Employed", "Self-Employed", "Work Experience/Internships", "Unpaid Employment/Volunteer"];
const NON_WORKING_STATUSES = ["Student", "Retired", "Unemployed"];
const statusIn = (values) => [{ field: "status", op: "in", value: values }];

export function enrichPartnerFamilySponsorCircumstancesPage(page) {
  if (page.route !== PARTNER_FAMILY_SPONSOR_CIRCUMSTANCES_ROUTE) return page;
  const sentence = "Enter details of your Family Sponsor's current employment status";
  const questions = [];
  page.questions.forEach((question) => {
    switch (question.answerKey) {
      case "is_in_paid_employment":
        questions.push(display(`${page.id}-financial-heading`, "heading", "Financial Details for {sponsorName}"));
        questions.push({ ...question, type: "radio" });
        break;
      case "is_financially_dependent":
        questions.push({ ...question, type: "radio" });
        break;
      case "employment_history": {
        const fields = [display(`${question.id}-intro`, "paragraph", sentence)];
        question.metadata.fields.forEach((field) => {
          switch (field.answerKey) {
            case "date_from":
              fields.push({ ...relabelDateGroup(field, "Date From"), required: true });
              break;
            case "date_to":
              fields.push(relabelDateGroup(field, "Date To (leave blank if ongoing)"));
              break;
            case "status":
              fields.push({ ...field, required: true, placeholder: "Choose Status" });
              break;
            case "position":
              fields.push({ ...relabel(field, "Position / Occupation"), visibleIf: statusIn(WORKING_STATUSES) });
              break;
            case "business_name":
              fields.push({ ...field, visibleIf: statusIn(WORKING_STATUSES) });
              break;
            case "business_address_street":
              fields.push({ ...relabel(stripPlaceholder(field), "Business Address"), placeholder: "Address (including Street Number and Name)", visibleIf: statusIn(WORKING_STATUSES) });
              break;
            case "business_address_street_line2":
              fields.push({ ...relabel(stripPlaceholder(field), "Street Line 2"), visibleIf: statusIn(WORKING_STATUSES) });
              break;
            case "business_address_suburb":
              fields.push({ ...relabel(stripPlaceholder(field), "Suburb / Town"), visibleIf: statusIn(WORKING_STATUSES) });
              break;
            case "business_address_state":
              fields.push({ ...relabel(stripPlaceholder(field), "State / Territory"), visibleIf: statusIn(WORKING_STATUSES) });
              break;
            case "business_address_postcode":
              fields.push({ ...relabel(stripPlaceholder(field), "Postcode"), visibleIf: statusIn(WORKING_STATUSES) });
              break;
            case "country":
              fields.push({ ...field, required: true });
              break;
            case "financial_support":
              fields.push({ ...field, rows: 4, visibleIf: statusIn(NON_WORKING_STATUSES) });
              break;
            default:
              fields.push(field);
          }
        });
        questions.push({
          ...question,
          description: sentence,
          visibleIf: yesWhen2("is_in_paid_employment", "Yes"),
          metadata: {
            ...question.metadata,
            originalDescription: sentence,
            fields,
            validation: {
              rules: [
                { id: "requiredWhenStatusIn", field: "position", config: { statuses: WORKING_STATUSES, message: "Position is required for this status" } },
                { id: "datePartsAllOrNone", field: "date_to_day", config: { message: "All date parts must be completed or left empty" } },
                { id: "dateToNotBeforeDateFrom", field: "date_to_day", config: { fromField: "date_from_day", message: "Date From must be before or equal to Date To" } },
                { id: "minRowsWhenEquals", field: "employment_history", config: { field: "is_in_paid_employment", value: "Yes", min: 1, message: "At least one employment history entry is required when sponsor is in paid employment" } },
              ],
            },
            presentation: {
              ...question.metadata.presentation,
              hideLabel: true,
              addLabel: "Add",
              emptyMessage: "No entries added",
              addDialogTitle: "Employment History",
              editDialogTitle: "Employment History",
              columns: [
                { key: "date_from", label: "Date From", format: "monthDayYear" },
                { key: "date_to", label: "Date To", format: "monthDayYearOrOngoing" },
                { key: "status", label: "Status" },
                { key: "position", label: "Position" },
                { key: "country", label: "Country" },
              ],
            },
          },
        });
        break;
      }
      default:
        questions.push(question);
    }
  });
  return { ...page, questions };
}

export const partnerFamilySponsorCircumstancesRules = {
  defaults: { is_in_paid_employment: "No", is_financially_dependent: "No" },
  dateFormats: { "*": { day: "number", month: "number" } },
};

/* ---------------- Addresses ----------------
 * "Addresses for <sponsor>" with its sentence above the list. The pop-up repeats the sentence, asks for the
 * address, then a "When" block (date from required, date to may be blank) and a "Legal Status" block. The
 * saved page had a "*" typed into each label and the wrong label on both dates. The old pop-up stored the
 * month as a number. */
export const PARTNER_FAMILY_SPONSOR_ADDRESSES_ROUTE = `${FS}/addresses`;
const noStar = (label) => label.replace(/\s*\*$/, "");

export function enrichPartnerFamilySponsorAddressesPage(page) {
  if (page.route !== PARTNER_FAMILY_SPONSOR_ADDRESSES_ROUTE) return page;
  const sentence = "Enter details of your Family Sponsor's current Residential Address and every Residential Address that they have resided in for the previous 10 years. Do NOT list a PO Box.";
  const questions = page.questions.map((question) => {
    if (question.answerKey !== "addresses") return question;
    const fields = [display(`${question.id}-intro`, "paragraph", sentence)];
    question.metadata.fields.forEach((field) => {
      switch (field.answerKey) {
        case "date_from":
          fields.push(display(`${question.id}-when-heading`, "heading", "When"));
          fields.push(display(`${question.id}-when-sentence`, "paragraph", "Enter when the Sponsor lived at this address"));
          fields.push({ ...relabelDateGroup(field, "Date from"), required: true });
          break;
        case "date_to":
          fields.push(relabelDateGroup(field, "Date to ('Date to' may be left blank if this address is current)"));
          break;
        case "legal_status":
          fields.push(display(`${question.id}-legal-heading`, "heading", "Legal Status"));
          fields.push(display(`${question.id}-legal-sentence`, "paragraph", "Enter the Sponsor's legal status in this country"));
          fields.push({ ...relabel(field, "Legal Status in this Country"), placeholder: "Choose Legal Status" });
          break;
        default:
          fields.push(relabel(field, noStar(field.label)));
      }
    });
    return {
      ...relabel(question, "Addresses for {sponsorName}"),
      description: sentence,
      metadata: {
        ...question.metadata,
        originalDescription: sentence,
        fields,
        validation: {
          rules: [
            { id: "datePartsAllOrNone", field: "date_to_day", config: { message: "All date parts must be completed or left empty" } },
            { id: "dateToNotBeforeDateFrom", field: "date_to_day", config: { fromField: "date_from_day", message: "Date To must not be earlier than Date From" } },
          ],
        },
        presentation: {
          ...question.metadata.presentation,
          hideLabel: false,
          addLabel: "Add",
          emptyMessage: "No entries added",
          addDialogTitle: "Residential Address",
          editDialogTitle: "Residential Address",
          columns: [
            { key: "date_from", label: "Date From", format: "monthDayYear" },
            { key: "date_to", label: "Date To", format: "monthDayYearOrOngoing" },
            { key: "address_line1", label: "Address", format: "addressLine" },
            { key: "legal_status", label: "Legal Status in this Country" },
          ],
        },
      },
    };
  });
  return { ...page, questions };
}

export const partnerFamilySponsorAddressesRules = {
  dateFormats: { "*": { day: "number", month: "number" } },
};

/* ---------------- Contact Details ----------------
 * Three phone rows (after hours and office hours: country code, area code, number; mobile: country code,
 * number) each on one line, then the email and a "Postal Address" block. On the old page the country code
 * was a typed box (not a country list) and nothing was required. */
export const PARTNER_FAMILY_SPONSOR_CONTACT_ROUTE = `${FS}/contact`;
const SPONSOR_PHONE_ROWS = {
  after_hours: ["after_hours_phone_country_code", "after_hours_phone_area_code", "after_hours_phone_number"],
  office_hours: ["office_hours_phone_country_code", "office_hours_phone_area_code", "office_hours_phone_number"],
  mobile: ["mobile_phone_country_code", "mobile_phone_number"],
};
const SPONSOR_PHONE_LABELS = { after_hours: "After Hours Phone Number", office_hours: "Office Hours Phone Number", mobile: "Mobile Number" };

export function enrichPartnerFamilySponsorContactPage(page) {
  if (page.route !== PARTNER_FAMILY_SPONSOR_CONTACT_ROUTE) return page;
  const questions = [];
  page.questions.forEach((question) => {
    const key = question.answerKey;
    for (const [row, keys] of Object.entries(SPONSOR_PHONE_ROWS)) {
      const index = keys.indexOf(key);
      if (index === -1) continue;
      const { optionsSource, options, ...rest } = question;
      const placeholder = index === 0 ? "Country Code" : keys.length === 3 && index === 1 ? "Area Code" : "Number";
      questions.push({
        ...relabel(rest, SPONSOR_PHONE_LABELS[row]),
        type: "text",
        placeholder,
        metadata: { ...rest.metadata, originalLabel: SPONSOR_PHONE_LABELS[row], originalPlaceholder: undefined, rowGroup: row },
      });
      return;
    }
    if (key === "email_address") {
      questions.push({
        ...question,
        inputType: "email",
        metadata: { ...question.metadata, validation: { rules: [{ id: "emailFormat", field: "email_address", config: { message: "Invalid email address" } }] } },
      });
      return;
    }
    if (key === "postal_address_line1") {
      questions.push(display(`${page.id}-postal-heading`, "heading", "Postal Address"));
      questions.push(stripPlaceholder(question));
      return;
    }
    questions.push(key === "postal_country" ? { ...question, placeholder: "Choose Country" } : stripPlaceholder(question));
  });
  return { ...page, questions };
}

export const partnerFamilySponsorContactRules = {};

/* ---------------- Previous Sponsorships ----------------
 * "Has your Family Sponsor previously sponsored or nominated anyone for an Australian Visa?" (starts on No)
 * with "Previous Sponsorships for <sponsor>" after Yes. The pop-up has a "Previous Sponsorship Details" block
 * (subclass, application date, office, outcome, decision date) and a "Who was previously Sponsored?" block:
 * pick a person already in the application, or leave the pick empty ("Add a new person instead") and type
 * the person's details. The old pop-up stored the month as a number. */
export const PARTNER_FAMILY_SPONSOR_PREVIOUS_SPONSORSHIP_ROUTE = `${FS}/previous-sponsorship`;
const NO_PERSON_PICKED = [{ field: "selected_person", op: "notExists" }];

export function enrichPartnerFamilySponsorPreviousSponsorshipPage(page) {
  if (page.route !== PARTNER_FAMILY_SPONSOR_PREVIOUS_SPONSORSHIP_ROUTE) return page;
  const sentence = "Enter details of all Australian visas your Sponsor has sponsored or nominated a person for";
  const questions = page.questions.map((question) => {
    if (question.answerKey === "has_previous_sponsorship") return { ...question, type: "radio" };
    if (question.answerKey !== "previous_sponsorships") return question;
    const fields = [display(`${question.id}-intro`, "paragraph", "Enter details of the Visa your Sponsor has applied to sponsor"), display(`${question.id}-details-heading`, "heading", "Previous Sponsorship Details")];
    const rest = [];
    question.metadata.fields.forEach((field) => {
      switch (field.answerKey) {
        case "visa_subclass":
          fields.push({ ...relabel(field, "Subclass of Visa sponsored"), required: true, placeholder: "Choose Subclass" });
          break;
        case "application_date":
          fields.push({ ...relabelDateGroup(field, "Application Date"), required: true });
          break;
        case "office_applied_at":
          fields.push(field);
          break;
        case "outcome":
          fields.push({ ...relabel(field, "Outcome"), required: true, placeholder: "Choose Outcome" });
          break;
        case "decision_date":
          fields.push(relabelDateGroup(field, "Decision Date"));
          fields.push(display(`${question.id}-who-heading`, "heading", "Who was previously Sponsored?"));
          fields.push(display(`${question.id}-who-sentence`, "paragraph", "Provide details of the person who was sponsored by either selecting an existing person or add the details of a new Person"));
          fields.push({
            id: `${question.id}-selected-person`,
            answerKey: "selected_person",
            type: "select",
            label: "Select the person who was previously sponsored by your Sponsor",
            optionsSource: "sponsoredPeople",
            placeholder: "Choose Person",
            required: false,
            metadata: { originalLabel: "Select the person who was previously sponsored by your Sponsor", clearOption: "Add a new person instead" },
          });
          fields.push(display(`${question.id}-personal-heading`, "heading", "Personal Details"));
          break;
        case "selected_person":
          break;
        case "family_name":
          rest.push({ ...relabel(field, "Family Name"), required: true, visibleIf: NO_PERSON_PICKED });
          break;
        case "given_names":
          rest.push({ ...relabel(field, "Given Names"), required: true, visibleIf: NO_PERSON_PICKED });
          break;
        case "gender":
          rest.push({ ...relabel(field, "Gender"), required: true, visibleIf: NO_PERSON_PICKED });
          break;
        case "birth":
          rest.push({ ...relabelDateGroup(field, "Date of Birth"), visibleIf: NO_PERSON_PICKED });
          break;
        case "relationship":
          rest.push({ ...relabel(field, "This person is {sponsorName}'s:"), required: true, placeholder: "Choose Relationship", visibleIf: NO_PERSON_PICKED });
          break;
        default:
          rest.push(field);
      }
    });
    return {
      ...relabel(question, "Previous Sponsorships for {sponsorName}"),
      description: sentence,
      metadata: {
        ...question.metadata,
        originalDescription: sentence,
        fields: [...fields, ...rest],
        validation: {
          rules: [
            { id: "datePartsAllOrNone", field: "decision_date_day", config: { message: "All date parts must be completed or left empty" } },
            { id: "dateToNotBeforeDateFrom", field: "decision_date_day", config: { fromField: "application_date_day", message: "Decision Date must not be earlier than Application Date" } },
            { id: "minRowsWhenEquals", field: "previous_sponsorships", config: { field: "has_previous_sponsorship", value: "Yes", min: 1, message: "At least one previous sponsorship entry is required" } },
          ],
        },
        presentation: {
          ...question.metadata.presentation,
          hideLabel: false,
          addLabel: "Add",
          emptyMessage: "No entries added",
          addDialogTitle: "Previous Sponsorship",
          editDialogTitle: "Previous Sponsorship",
          columns: [
            { key: "selected_person", label: "Name", format: "sponsoredPersonName" },
            { key: "birth", label: "Date of Birth", format: "monthDayYear" },
            { key: "visa_subclass", label: "Visa Subclass" },
            { key: "decision_date", label: "Decision Date", format: "monthDayYear" },
            { key: "outcome", label: "Outcome" },
          ],
        },
      },
    };
  });
  return { ...page, questions };
}

export const partnerFamilySponsorPreviousSponsorshipRules = {
  defaults: { has_previous_sponsorship: "No" },
  dateFormats: { "*": { day: "number", month: "number" } },
};

/* ---------------- Travel ----------------
 * "What is your Sponsor's current Citizenship/Visa Status in Australia?" opens the arrival date (for every
 * status except citizen by birth) and the Australian visa list (citizen by grant, permanent resident,
 * temporary resident). Then "Has <sponsor> visited any countries in the past 10 years?" (starts on No)
 * with the travel list after Yes. The old pop-ups stored the month as a number. */
export const PARTNER_FAMILY_SPONSOR_TRAVEL_ROUTE = `${FS}/travel`;
const ARRIVAL_STATUSES = ["Australian Citizen By Grant", "Permanent Resident of Australia", "Eligible New Zealand Citizen", "Temporary Resident", "No Visa"];
const VISA_LIST_STATUSES = ["Australian Citizen By Grant", "Permanent Resident of Australia", "Temporary Resident"];
const visaStatusIn = (values) => [{ field: "current_visa_status", op: "in", value: values }];

export function enrichPartnerFamilySponsorTravelPage(page) {
  if (page.route !== PARTNER_FAMILY_SPONSOR_TRAVEL_ROUTE) return page;
  const questions = [];
  page.questions.forEach((question) => {
    switch (question.answerKey) {
      case "current_visa_status":
        questions.push({ ...question, placeholder: "Choose Visa Status" });
        break;
      case "arrival_date":
        questions.push({ ...relabelDateGroup(question, "Date of Arrival in Australia"), required: true, visibleIf: visaStatusIn(ARRIVAL_STATUSES) });
        break;
      case "australian_visas": {
        const when = visaStatusIn(VISA_LIST_STATUSES);
        questions.push({ ...display(`${question.id}-heading`, "heading", "Visas for {sponsorName}"), visibleIf: when });
        questions.push({ ...display(`${question.id}-sentence`, "paragraph", "Enter details of ALL Australian Visas held by {sponsorName} (including all Temporary and Permanent Visas)"), visibleIf: when });
        const fields = [display(`${question.id}-intro`, "paragraph", "Enter details of the Australian Visa held by your Sponsor")];
        question.metadata.fields.forEach((field) => {
          switch (field.answerKey) {
            case "visa_subclass":
              fields.push({ ...relabel(field, "Visa Subclass held by this Sponsor"), required: true, placeholder: "Choose Subclass" });
              break;
            case "date_applied":
              fields.push({ ...relabelDateGroup(field, "Date Applied"), required: true });
              break;
            case "date_issued":
              fields.push({ ...relabelDateGroup(field, "Date of Issue"), required: true });
              break;
            case "date_expired":
              fields.push(relabelDateGroup(field, "Date of Expiry"));
              break;
            default:
              fields.push(field);
          }
        });
        questions.push({
          ...question,
          visibleIf: when,
          metadata: {
            ...question.metadata,
            fields,
            validation: { rules: [{ id: "dateToNotBeforeDateFrom", field: "date_issued_day", config: { fromField: "date_applied_day", message: "Date of Issue must not be earlier than Date Applied" } }] },
            presentation: {
              ...question.metadata.presentation,
              hideLabel: true,
              addLabel: "Add",
              emptyMessage: "No entries added",
              addDialogTitle: "Australian Visa",
              editDialogTitle: "Australian Visa",
              columns: [
                { key: "visa_number", label: "Visa Number" },
                { key: "date_issued", label: "Date of Issue", format: "monthDayYear" },
                { key: "date_expired", label: "Date of Expiry", format: "monthDayYear" },
              ],
            },
          },
        });
        break;
      }
      case "has_travel_history":
        questions.push({ ...relabel(question, "Has {sponsorName} visited any countries in the past 10 years?"), type: "radio" });
        break;
      case "travel_history": {
        const when = yesWhen2("has_travel_history", "Yes");
        questions.push({ ...display(`${question.id}-heading`, "heading", "Travel History for {sponsorName}"), visibleIf: when });
        questions.push({ ...display(`${question.id}-sentence`, "paragraph", "Enter details of your Sponsor's travel during the last 10 years"), visibleIf: when });
        const fields = [display(`${question.id}-intro`, "paragraph", "Enter details of your Sponsor's travel")];
        question.metadata.fields.forEach((field) => {
          switch (field.answerKey) {
            case "country":
              fields.push({ ...relabel(field, "Country"), required: true, placeholder: "Choose Country" });
              break;
            case "is_current_location":
              fields.push({ ...relabel(field, "Is this your Sponsor's current location?"), required: true });
              break;
            case "reason_for_being":
              fields.push({ ...relabel(field, "Reason for being in this Country"), required: true, placeholder: "Choose Reason" });
              break;
            case "legal_status":
              fields.push({ ...relabel(field, "Legal Status in this Country"), required: true, placeholder: "Choose Status" });
              break;
            case "arrival_date":
              fields.push(relabelDateGroup(field, "Date Arrived"));
              break;
            case "departure_date":
              fields.push({
                ...relabelDateGroup(field, "Departure Date (if this is your Sponsor's current location, enter the Intended Departure Date)"),
              });
              break;
            default:
              fields.push(field);
          }
        });
        questions.push({
          ...question,
          visibleIf: when,
          metadata: {
            ...question.metadata,
            fields,
            validation: {
              rules: [
                { id: "datePartsAllOrNone", field: "arrival_date_day", config: { message: "All date parts must be completed or left empty" } },
                { id: "datePartsAllOrNone", field: "departure_date_day", config: { message: "All date parts must be completed or left empty" } },
                { id: "requiredWhenEquals", field: "departure_date_day", config: { field: "is_current_location", value: "No", message: "Departure Date is required when this is not the current location" } },
                { id: "dateToNotBeforeDateFrom", field: "departure_date_day", config: { fromField: "arrival_date_day", message: "Departure Date must not be earlier than Arrival Date" } },
                { id: "minRowsWhenEquals", field: "travel_history", config: { field: "has_travel_history", value: "Yes", min: 1, message: "At least one travel history entry is required" } },
              ],
            },
            presentation: {
              ...question.metadata.presentation,
              hideLabel: true,
              addLabel: "Add",
              emptyMessage: "No entries added",
              addDialogTitle: "Travel History",
              editDialogTitle: "Travel History",
              columns: [
                { key: "country", label: "Country" },
                { key: "arrival_date", label: "Arrival Date", format: "monthDayYear" },
                { key: "departure_date", label: "Departure Date", format: "monthDayYearOrOngoing" },
                { key: "reason_for_being", label: "Reason for Travel" },
              ],
            },
          },
        });
        break;
      }
      default:
        questions.push(question);
    }
  });
  return { ...page, questions };
}

export const partnerFamilySponsorTravelRules = {
  defaults: { has_travel_history: "No" },
  fieldDefaults: { travel_history: { is_current_location: "No" } },
  dateFormats: { "*": { day: "number", month: "number" } },
};

/* ---------------- Character ----------------
 * Fourteen Yes/No declarations (all start on No). Each Yes opens its own list: offences ask for the country,
 * "Date of Offence", the offence type and details; the military ones ask for the country, from/to dates and
 * the type; the rest ask for the country, a date and details (national security and debts have no date).
 * Every pop-up opens with "Sponsor: <name>" and the declaration. The old pop-ups stored the month as a number. */
export const PARTNER_FAMILY_SPONSOR_CHARACTER_ROUTE = `${FS}/character`;
const CHARACTER_INTRO = [
  { type: "paragraph", text: "Provide character information for your Sponsor." },
  { type: "paragraph", text: "If your Sponsor answers 'Yes' to any of the character declarations they must give all relevant details." },
  { type: "list", lead: "If the matter relates to a criminal conviction, provide:", items: ["the date and nature of the offence", "full details of the sentence", "dates of any period of imprisonment or other detention."] },
];
const CHARACTER_DETAILS_PLACEHOLDER = "Please provide full details as requested in the instructions above...";
const CHARACTER_OFFENCES = ["convicted_child_offence_details", "charged_child_offence_details", "convicted_general_offence_details", "charged_general_offence_details"];
const CHARACTER_NO_DATE = ["national_security_risk_details", "outstanding_debts_details"];
const DETAILS_COLUMN = { key: "details", label: "Give details" };

function characterColumns(key) {
  if (key === "military_training_details") {
    return [{ key: "country_of_training", label: "Country of Training" }, { key: "date_from", label: "Date From", format: "groupedDate" }, { key: "date_to", label: "Date To", format: "groupedDateOrOngoing" }, DETAILS_COLUMN];
  }
  if (key === "military_service_details") {
    return [{ key: "country_of_service", label: "Country of Service" }, { key: "date_from", label: "Date From", format: "groupedDate" }, { key: "date_to", label: "Date To", format: "groupedDateOrOngoing" }, DETAILS_COLUMN];
  }
  return [
    { key: "country", label: "Country" },
    ...(CHARACTER_NO_DATE.includes(key) ? [] : [{ key: "date", label: "Date", format: "groupedDate" }]),
    ...(CHARACTER_OFFENCES.includes(key) ? [{ key: "offence_type", label: "Offence" }] : []),
    DETAILS_COLUMN,
  ];
}

export function enrichPartnerFamilySponsorCharacterPage(page) {
  if (page.route !== PARTNER_FAMILY_SPONSOR_CHARACTER_ROUTE) return page;
  const gateLabel = new Map(page.questions.map((question) => [question.answerKey, question.label]));
  const questions = page.questions.map((question) => {
    if (question.type !== "repeater" || !question.answerKey.endsWith("_details")) return question;
    const gate = question.visibleIf?.[0]?.field;
    const key = question.answerKey;
    const fields = [
      display(`${question.id}-sponsor`, "paragraph", "Sponsor: {sponsorName}"),
      display(`${question.id}-note`, "paragraph", gateLabel.get(gate) || ""),
    ];
    question.metadata.fields.forEach((field) => {
      switch (field.answerKey) {
        case "country":
        case "country_of_deployment":
        case "country_of_service":
        case "country_of_training":
          fields.push({ ...field, placeholder: "Choose Country" });
          break;
        case "date":
          fields.push(relabelDateGroup(field, CHARACTER_OFFENCES.includes(key) ? "Date of Offence" : "Date"));
          break;
        case "date_from":
          fields.push(relabelDateGroup(field, "Date From"));
          break;
        case "date_to":
          fields.push(relabelDateGroup(field, "Date To (leave blank if ongoing)"));
          break;
        case "training_type":
        case "service_type":
          fields.push({ ...field, placeholder: "Choose Type" });
          break;
        case "duties_description":
          fields.push({ ...field, rows: 3 });
          break;
        case "details":
          fields.push({ ...field, rows: 4, placeholder: CHARACTER_DETAILS_PLACEHOLDER });
          break;
        default:
          fields.push(field);
      }
    });
    return {
      ...question,
      metadata: {
        ...question.metadata,
        fields,
        presentation: {
          ...question.metadata.presentation,
          hideLabel: true,
          addLabel: "Add Details",
          emptyMessage: "No entries added",
          addDialogTitle: "Character details",
          editDialogTitle: "Character details",
          columns: characterColumns(key),
        },
      },
    };
  });
  return { ...page, introBlocks: CHARACTER_INTRO, metadata: { ...page.metadata, originalIntroBlocks: CHARACTER_INTRO }, questions };
}

export const partnerFamilySponsorCharacterRules = {
  defaults: Object.fromEntries([
    "convicted_child_offence", "charged_child_offence", "convicted_general_offence", "charged_general_offence",
    "acquitted_mental_illness", "removed_deported", "left_to_avoid_removal", "excluded_from_country", "war_crimes",
    "national_security_risk", "outstanding_debts", "people_smuggling", "military_training", "military_service",
  ].map((key) => [key, "no"])),
  dateFormats: { "*": { day: "number", month: "number" } },
};
