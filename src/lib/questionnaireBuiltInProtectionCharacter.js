/*
 * Protection "Character" page (all applicants). The saved question list had lost most of what each
 * "Yes" answer asks for (no country, no dates, no type...). This puts back what the old page asked in
 * each pop-up: the applicant picker, country, dates, types, details, the pop-up titles and sentences,
 * and the table columns, plus the instruction text at the top of the page.
 */
import { temporaryWork482Definition } from "./questionnaireStarterTemplates.js";

export const PROTECTION_CHARACTER_ROUTE = "/intake/protection/all-applicants/character";

const DETAILS_PLACEHOLDER = "Please provide full details as requested in the instructions above...";

const TRAINING_TYPES = ["Military Training", "Paramilitary Training", "Weapons Training", "Explosives Training", "Chemical Product Manufacturing", "Biological Product Manufacturing", "Other"];
const SERVICE_TYPES = ["Intelligence", "Military - Voluntary Service", "Military - Compulsory National Service", "Military - Conscription", "Military - Reserve", "National Guard", "Militia", "Paramilitary", "Police", "Secret Police"];
const LOCATION_TYPES = ["Immigration Detention", "Refugee Camp", "Centre for Refugees"];

const options = (values) => values.map((value) => ({ value, label: value }));

// Field makers. "id" is filled in later from the list's id.
const applicant = () => ({ key: "applicant_name", label: "Which applicant does this declaration apply to?", type: "select", required: true, optionsSource: "applicants", placeholder: "Choose Applicant" });
const country = (key = "country", label = "Country", required = true) => ({ key, label, type: "select", required, optionsSource: "countries", placeholder: "Choose Country" });
const text = (key, label, required = false) => ({ key, label, type: "text", required });
const choice = (key, label, values, placeholder = "Select Type", required = false) => ({ key, label, type: "select", required, options: options(values), placeholder });
const date = (key, label, required) => ({ key, label, type: "dateParts", required });
const details = () => ({ key: "details", label: "Give details", type: "textarea", required: false, placeholder: DETAILS_PLACEHOLDER });
const dateRange = (fromRequired, toLabel) => [date("date_from", "Date From", fromRequired), date("date_to", toLabel, false)];

const NAME_COUNTRY = [{ key: "applicant_name", label: "Name" }, { key: "country", label: "Country" }];
const NAME_COUNTRY_YEAR = [...NAME_COUNTRY, { key: "date_year", label: "Year" }];

const RANGE_RULES = [
  { id: "datePartsAllOrNone", field: "date_to_day", config: { message: "All date fields (Day, Month, Year) must be filled for Date To" } },
  { id: "dateToNotBeforeDateFrom", field: "date_to_day", config: { fromField: "date_from_day", message: "Date To must not be earlier than Date From" } },
];

function generic(title) {
  return {
    title,
    describeWithQuestion: true,
    fields: [applicant(), country(undefined, undefined, false), { key: "date_year", label: "Year", type: "text", required: false, placeholder: "Choose Year" }, details()],
    columns: NAME_COUNTRY_YEAR,
  };
}

function conviction(title, description) {
  return {
    title,
    description,
    fields: [applicant(), country(undefined, undefined, false), text("offence_type", "Offence"), details()],
    columns: [...NAME_COUNTRY, { key: "offence_type", label: "Offence" }],
  };
}

function simple(title, description) {
  return { title, description, fields: [applicant(), details()], columns: [{ key: "applicant_name", label: "Name" }, { key: "details", label: "Details" }] };
}

function conduct(title) {
  return { title, fields: [applicant(), country(undefined, undefined, false), details()], columns: NAME_COUNTRY };
}

// What each "Yes" opens, keyed by the answer key of its list.
export const PROTECTION_CHARACTER_SPECS = {
  police_check_details: {
    title: "Police Certificate Application",
    description: "Enter details of the Police Certificate application",
    fields: [applicant(), date("date_of_birth", "Date of Birth", true), date("date_of_application", "Date of Application", true), country("issuing_country", "Issuing Country")],
    columns: [{ key: "applicant_name", label: "Name" }, { key: "date_of_birth_day", label: "DOB", format: "shortDate" }, { key: "issuing_country", label: "Country" }],
  },
  immigration_detention_details: {
    title: "Immigration Detention Details",
    fields: [applicant(), text("centre_camp_name", "Name of Centre/Camp", true), choice("location_type", "Location Type", LOCATION_TYPES, "Select Type", true), country(), ...dateRange(true, "Date To")],
    columns: [{ key: "applicant_name", label: "Name" }, { key: "centre_camp_name", label: "Centre" }, { key: "country", label: "Country" }],
    rules: RANGE_RULES,
  },
  psychiatric_institution_details: {
    title: "Prison / Psychiatric Institution",
    fields: [applicant(), country(), ...dateRange(true, "Date To"), details()],
    columns: [...NAME_COUNTRY, { key: "date_from_day", label: "Year From", format: "yearFromDateParts" }],
    rules: RANGE_RULES,
  },
  military_training_details: {
    title: "Military Training",
    fields: [applicant(), country(), ...dateRange(false, "Date To (leave blank if ongoing)"), choice("training_type", "Training Type", TRAINING_TYPES), details()],
    columns: [...NAME_COUNTRY, { key: "training_type", label: "Type" }],
    rules: RANGE_RULES,
  },
  military_service_details: {
    title: "Military Service",
    fields: [applicant(), country("country_of_service", "Country of Service", false), choice("service_type", "Service Type", SERVICE_TYPES), country("country_of_deployment", "Country of Deployment", false), ...dateRange(false, "Date To (leave blank if ongoing)"), text("position", "Position/Rank"), details()],
    columns: [{ key: "applicant_name", label: "Name" }, { key: "country_of_service", label: "Country" }, { key: "position", label: "Rank/Position" }],
    rules: RANGE_RULES,
  },
  criminal_conduct_details: conduct("Criminal Conduct"),
  violent_org_details: conduct("Violent Org"),
  national_security_details: conduct("National Security"),
  outstanding_debts_details: conduct("Outstanding Debts"),
  convicted_offence_details: conviction("Convictions", "Provide the date and nature of the offence, full details of the sentence, and dates of any imprisonment or other detention."),
  awaiting_legal_action_details: conviction("Awaiting Legal Action", "Give details of the offence and the legal action awaiting a decision."),
  false_misleading_info_details: simple("False Information", "Details of false information"),
  sponsorship_payment_details: simple("Sponsorship Payment", "Details of payment"),
  domestic_violence_details: generic("Domestic Violence Order"),
  arrest_warrant_details: generic("Arrest Warrant"),
  child_sex_offence_details: generic("Child Sex Offence"),
  sex_offender_register_details: generic("Sex Offender Register"),
  insanity_acquittal_details: generic("Acquitted due to Insanity"),
  unfit_to_plead_details: generic("Unfit to Plead"),
  visa_refused_details: generic("Visa Refusal"),
  overstayed_visa_details: generic("Overstayed Visa"),
  deported_removed_details: generic("Deported or Removed"),
  avoid_removal_details: generic("Left to Avoid Removal"),
  excluded_from_country_details: generic("Excluded from Country"),
  citizenship_refusal_details: generic("Citizenship Refusal"),
  war_crimes_details: generic("War Crimes"),
  people_smuggling_details: generic("People Smuggling"),
};

function buildField(listId, spec) {
  const id = `${listId}-${spec.key}`;
  const base = { id, answerKey: spec.key, label: spec.label, type: spec.type, required: spec.required };
  const metadata = { originalLabel: spec.label };
  if (spec.type === "dateParts") {
    base.parts = { day: `${spec.key}_day`, month: `${spec.key}_month`, year: `${spec.key}_year` };
    return { ...base, metadata };
  }
  if (spec.options) {
    base.options = spec.options.map((option) => ({ ...option }));
    metadata.originalOptions = spec.options.map((option) => ({ ...option }));
  }
  if (spec.optionsSource) base.optionsSource = spec.optionsSource;
  if (spec.placeholder) base.placeholder = spec.placeholder;
  return { ...base, metadata };
}

export function enrichProtectionCharacterPage(page) {
  if (page.route !== PROTECTION_CHARACTER_ROUTE) return page;
  const intro = temporaryWork482Definition.pages.find((item) => item.id === "all-applicants-character")?.introBlocks || [];
  const labelOf = new Map(page.questions.map((question) => [question.answerKey, question.label]));
  const gateOf = new Map(page.questions.filter((q) => q.type === "repeater").map((q) => [q.answerKey, q.visibleIf?.[0]?.field]));
  const questions = page.questions.map((question) => {
    const spec = PROTECTION_CHARACTER_SPECS[question.answerKey];
    if (question.type !== "repeater" || !spec) return question;
    const note = spec.describeWithQuestion ? labelOf.get(gateOf.get(question.answerKey)) : spec.description;
    const fields = [];
    if (note) fields.push({ id: `${question.id}-note`, type: "paragraph", label: note, metadata: { originalLabel: note } });
    spec.fields.forEach((field) => fields.push(buildField(question.id, field)));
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
        ...(spec.rules ? { validation: { rules: spec.rules.map((rule) => ({ ...rule, config: { ...rule.config } })) } } : {}),
      },
    };
  });
  return { ...page, questions, introBlocks: intro, metadata: { ...page.metadata, originalIntroBlocks: intro } };
}

export const protectionCharacterRules = {
  // The old pop-ups saved plain day numbers ("5") and month names ("March").
  dateFormats: { "*": { day: "number", month: "name" } },
};
