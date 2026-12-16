/*
 * Partner "Character" page (all applicants). Puts back what the old page showed in each pop-up and
 * table: the pop-up title and sentence, the old field wording, country/date on the generic pop-ups,
 * and the old table columns (including each applicant's date of birth).
 */
export const PARTNER_CHARACTER_ROUTE = "/intake/partner/all-applicants/character";

const DETAILS_PLACEHOLDER = "Please provide full details as requested in the instructions above...";
const DETAILS_COLUMN = { key: "details", label: "Details" };
const NAME = { key: "applicant_name", label: "Name" };
const DOB = { key: "applicant_name", label: "Date of Birth", format: "applicantDob" };
const COUNTRY = { key: "country", label: "Country" };
const from = (key = "date_from_day") => ({ key, label: "Date From", format: "groupedDate" });
const to = (key = "date_to_day") => ({ key, label: "Date To", format: "groupedDate" });

const conduct = (title, description) => ({ title, description, columns: [NAME, COUNTRY, DETAILS_COLUMN] });
const generic = (title, description) => ({
  title,
  description,
  addCountryAndDate: true,
  columns: [NAME, COUNTRY, { key: "date_year", label: "Year" }, DETAILS_COLUMN],
});
const conviction = (title, description) => ({
  title,
  description,
  columns: [NAME, COUNTRY, { key: "offence_type", label: "Offence" }, DETAILS_COLUMN],
});
const simple = (title, description) => ({ title, description, columns: [NAME, DETAILS_COLUMN] });

export const PARTNER_CHARACTER_SPECS = {
  police_check_details: {
    title: "Police Clearance Certificate",
    description: "Enter details of any applicant who is included in this application who has applied for a Police Clearance Certificate in the last 12 months",
    columns: [NAME, DOB, { key: "application_date_day", label: "Date of Application", format: "groupedDate" }, { key: "issuing_country", label: "Country" }],
  },
  immigration_detention_details: {
    title: "Immigration Detention / Refugee Camp History",
    description: "Enter details of any applicant who is included in this application who has previously been in Immigration Detention, a Refugee Camp or Centre for Refugees",
    columns: [NAME, { key: "centre_name", label: "Name of Centre / Camp" }, COUNTRY, from(), to()],
  },
  psychiatric_institution_details: {
    title: "Prison / Institution History",
    description: "Enter details of any applicant who is included in this application who has been confined in a prison or psychiatric institution by order of a court in relation to criminal proceedings",
    columns: [NAME, from(), to(), COUNTRY],
  },
  military_training_details: {
    title: "Military Training History",
    description: "Enter details of any applicant who is included in this application who has undergone any military/paramilitary training, been trained in weapons/explosives or in the manufacture of chemical/biological products",
    columns: [NAME, DOB, from(), to(), { key: "country_of_training", label: "Country" }],
  },
  military_service_details: {
    title: "Military Service History",
    description: "Enter details of any applicant who is included in this application who has ever served in a military force, police force, state sponsored militia, private militia, secret police or intelligence agency",
    columns: [NAME, DOB, from(), to(), { key: "country_of_service", label: "Country of Service" }, { key: "country_of_deployment", label: "Country of Deployment" }, { key: "position_rank", label: "Position" }],
  },
  criminal_conduct_details: conduct("Involvement with Criminal Conduct", "Enter details of any applicant who is included in this application who has been associated with a person, group or organisation that has been/is involved in criminal conduct"),
  violent_org_details: conduct("Association with Violent Organisation", "Enter details of association with an organisation engaged in violence"),
  national_security_details: conduct("National Security Risk", "Enter details of involvement in activities representing a risk to national security"),
  outstanding_debts_details: conduct("Outstanding Debts", "Enter details of outstanding debts to the Australian Government"),
  convicted_offence_details: conviction("Convictions for Crimes/Offences", "Enter details of any applicant who is included in this application who has ever been convicted of an offence in any country (including any conviction which is now removed from official records). Please list each offence separately:"),
  awaiting_legal_action_details: conviction("Awaiting Legal Action", "Enter details of any applicant who has ever been charged with any offence in any country that is currently awaiting legal action:"),
  false_misleading_info_details: simple("Invalid Australian Immigration", "Enter details of any applicant who is included in this application who has ever provided any information or a document to the Australian Immigration or Customs Authorities which was wrong, incorrect, false or misleading"),
  sponsorship_payment_details: simple("Benefit for Sponsorship/Nomination", "Enter details of any person included in this application who made or offered to make a payment or provide another benefit of any kind to another person or entity in return for the sponsorship, nomination or support for an Australian visa"),
  domestic_violence_details: generic("Domestic Violence Order", "Enter details of any applicant who is included in this application who has ever been the subject of an order for the personal protection of another person:"),
  arrest_warrant_details: generic("Arrest Warrant", "Enter details of any applicant who is included in this application who has been the subject of an arrest warrant or Interpol Notice:"),
  child_sex_offence_details: generic("Child Sex Offence", "Enter details of any applicant who has been found guilty of a sexually based offence involving a child:"),
  sex_offender_register_details: generic("Sex Offender Register", "Enter details of any applicant who is included in this application who has ever been named on a sex offender register:"),
  insanity_acquittal_details: generic("Acquitted due to Insanity", "Enter details of any applicant who has ever been acquitted of any offence on the grounds of unsoundness of mind or insanity:"),
  unfit_to_plead_details: generic("Unfit to Plead", "Enter details of any applicant who is included in this application who has ever been found by a court not fit to plead:"),
  visa_refused_details: generic("Visa Refusal", "Enter details of any applicant who has ever had a visa or entry permit for any country (including Australia) refused:"),
  overstayed_visa_details: generic("Overstayed Visa", "Enter details of any applicant who has overstayed a visa or entry permit in any country (including Australia):"),
  deported_removed_details: generic("Deported or Removed", "Enter details of any applicant who has been removed or deported from any country (including Australia):"),
  avoid_removal_details: generic("Left to Avoid Removal", "Enter details of any applicant who has left any country to avoid being removed or deported from that Country (including Australia):"),
  excluded_from_country_details: generic("Excluded from Country", "Enter details of any applicant who has been excluded from or asked to leave any country (including Australia):"),
  citizenship_refusal_details: generic("Citizenship Refusal", "Enter details of any applicant who has ever been refused, renounced or rescinded citizenship of any country:"),
  war_crimes_details: generic("War Crimes", "Enter details of any applicant who has been charged with, or indicted for: genocide, war crimes, crimes against humanity, torture, slavery, or any other crime that is otherwise of a serious international concern:"),
  people_smuggling_details: generic("People Smuggling", "Enter details of any applicant who has ever been involved in people smuggling or people trafficking offences:"),
};

const cleanLabel = (label) => String(label || "").replace(/\s*\*\s*$/, "");

function tidyField(field) {
  const label = cleanLabel(field.label);
  const next = { ...field, label, metadata: { ...field.metadata, originalLabel: label } };
  if (field.answerKey === "details" || field.answerKey === "duties_description") {
    next.placeholder = field.placeholder || DETAILS_PLACEHOLDER;
  }
  if (field.answerKey === "details" && label === "Details") {
    next.label = "Give details";
    next.metadata.originalLabel = "Give details";
  }
  return next;
}

function genericExtras(listId) {
  return [
    { id: `${listId}-country`, answerKey: "country", label: "Country", type: "select", required: false, optionsSource: "countries", placeholder: "Choose Country", metadata: { originalLabel: "Country" } },
    { id: `${listId}-date`, answerKey: "date", label: "Date", type: "dateParts", required: false, parts: { day: "date_day", month: "date_month", year: "date_year" }, metadata: { originalLabel: "Date" } },
  ];
}

export function enrichPartnerCharacterPage(page) {
  if (page.route !== PARTNER_CHARACTER_ROUTE) return page;
  const questions = page.questions.map((question) => {
    const spec = PARTNER_CHARACTER_SPECS[question.answerKey];
    if (question.type !== "repeater" || !spec) return question;
    let fields = question.metadata.fields.map(tidyField);
    if (spec.addCountryAndDate && !fields.some((field) => field.answerKey === "country")) {
      const [applicant, ...rest] = fields;
      fields = [applicant, ...genericExtras(question.id), ...rest];
    }
    fields = [{ id: `${question.id}-note`, type: "paragraph", label: spec.description, metadata: { originalLabel: spec.description } }, ...fields];
    return {
      ...question,
      metadata: {
        ...question.metadata,
        fields,
        presentation: {
          ...question.metadata.presentation,
          hideLabel: true,
          addLabel: "Add",
          addDialogTitle: spec.title,
          editDialogTitle: spec.title,
          columns: spec.columns.map((column) => ({ ...column })),
        },
      },
    };
  });
  return { ...page, questions };
}

export const partnerCharacterRules = {
  // The old Partner pop-ups saved the day with a leading zero ("05") and the month by name ("March").
  dateFormats: { "*": { day: "padded", month: "name" } },
};
