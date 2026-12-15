/*
 * Protection "Employment" page (details of the Australian business/organisation offering the main
 * applicant work or sponsoring them). The saved question list had every box labelled with the opening
 * Yes/No question. This restores the old page's wording, the five section headings, the phone and
 * address rows, the required answers after "Yes" and the email checks.
 */
export const PROTECTION_EMPLOYMENT_OFFER_ROUTE = "/intake/protection/employment";

const GATE = "is_sponsored";
const INTRO = "For the main applicant, provide the following details about any offer of employment by a business/organisation in Australia.";
const ADDRESS_NOTE = "This must be a physical address, not a PO Box number.";

const SECTIONS = {
  business_name: "Business/Organisation Details",
  contact_first_name: "Contact Person",
  after_hours_phone_country_code: "Business/Organisation Telephone and Email Contact",
  commercial_address_line1: "Business/Organisation Commercial Address",
  postal_address_line1: "Business/Organisation Postal Address (if different)",
};

// key -> [label, extra settings]
const FIELDS = {
  business_name: ["Business Name"],
  trading_name: ["Trading Name"],
  abn: ["Australian Business Number", { placeholder: "e.g. 12 345 678 901" }],
  industry_sector: ["Industry Sector", { placeholder: "Choose Industry Sector" }],
  business_description: ["Business/Organisation Description", { type: "textarea" }],
  contact_first_name: ["First Name", { rowGroup: "contact_name" }],
  contact_family_name: ["Family Name", { rowGroup: "contact_name" }],
  contact_position: ["Position"],
  contact_phone_country_code: ["Phone Number", { rowGroup: "contact_phone", code: true }],
  contact_phone_area_code: ["Phone Number", { rowGroup: "contact_phone", placeholder: "Area Code" }],
  contact_phone_number: ["Phone Number", { rowGroup: "contact_phone", placeholder: "Number" }],
  contact_mobile_country_code: ["Mobile Number", { rowGroup: "contact_mobile", code: true }],
  contact_mobile_number: ["Mobile Number", { rowGroup: "contact_mobile", placeholder: "Number" }],
  contact_email: ["Email Address"],
  after_hours_phone_country_code: ["After Hours Phone Number", { rowGroup: "after_hours", code: true }],
  after_hours_phone_area_code: ["After Hours Phone Number", { rowGroup: "after_hours", placeholder: "Area Code" }],
  after_hours_phone_number: ["After Hours Phone Number", { rowGroup: "after_hours", placeholder: "Number" }],
  office_hours_phone_country_code: ["Office Hours Phone Number", { rowGroup: "office_hours", code: true }],
  office_hours_phone_area_code: ["Office Hours Phone Number", { rowGroup: "office_hours", placeholder: "Area Code" }],
  office_hours_phone_number: ["Office Hours Phone Number", { rowGroup: "office_hours", placeholder: "Number" }],
  business_email: ["Email Address"],
  commercial_address_line1: ["Address Line 1 (including Street Number and Name)"],
  commercial_address_line2: ["Address Line 2"],
  commercial_suburb: ["Suburb / Town"],
  commercial_state: ["State / Territory", { rowGroup: "commercial_state_postcode" }],
  commercial_postcode: ["Postcode", { rowGroup: "commercial_state_postcode" }],
  commercial_country: ["Country", { rowGroup: "commercial_country_type", placeholder: "Choose Country" }],
  commercial_address_type: ["Choose Type of Address", { rowGroup: "commercial_country_type", placeholder: "Choose Type of Address" }],
  postal_address_line1: ["Address Line 1 (including Street Number and Name)"],
  postal_address_line2: ["Address Line 2"],
  postal_suburb: ["Suburb / Town"],
  postal_state: ["State / Territory", { rowGroup: "postal_state_postcode" }],
  postal_postcode: ["Postcode", { rowGroup: "postal_state_postcode" }],
  postal_country: ["Country", { placeholder: "Choose Country" }],
};

const REQUIRED_AFTER_YES = {
  business_name: "Business Name is required",
  contact_first_name: "Contact Person First Name is required",
  contact_family_name: "Contact Person Family Name is required",
};

const display = (id, type, label) => ({
  id, type, label, visibleIf: [{ field: GATE, op: "equals", value: "yes" }], metadata: { originalLabel: label },
});

export function enrichProtectionEmploymentOfferPage(page) {
  if (page.route !== PROTECTION_EMPLOYMENT_OFFER_ROUTE) return page;
  const questions = [];
  page.questions.forEach((question) => {
    const key = question.answerKey;
    if (key === GATE) {
      questions.push(question);
      return;
    }
    if (SECTIONS[key]) questions.push(display(`${page.id}-${key}-heading`, "heading", SECTIONS[key]));
    if (key === "commercial_address_line1") questions.push(display(`${page.id}-commercial-note`, "paragraph", ADDRESS_NOTE));
    const spec = FIELDS[key];
    if (!spec) {
      questions.push({ ...question, visibleIf: [{ field: GATE, op: "equals", value: "yes" }] });
      return;
    }
    const [label, extra = {}] = spec;
    const next = {
      ...question,
      label,
      visibleIf: [{ field: GATE, op: "equals", value: "yes" }],
      metadata: { ...question.metadata, originalLabel: label, ...(extra.rowGroup ? { rowGroup: extra.rowGroup } : {}) },
    };
    if (extra.placeholder) next.placeholder = extra.placeholder;
    if (extra.type) next.type = extra.type;
    if (extra.code) {
      next.type = "select";
      delete next.options;
      next.optionsSource = "countryCodes";
      next.placeholder = "Country Code";
    }
    const rules = [];
    if (REQUIRED_AFTER_YES[key]) rules.push({ id: "requiredWhenEquals", field: key, config: { field: GATE, value: "yes", message: REQUIRED_AFTER_YES[key] } });
    if (key === "contact_email" || key === "business_email") rules.push({ id: "emailFormat", field: key, config: { message: "Invalid email address" } });
    if (rules.length) next.validation = { rules };
    questions.push(next);
  });
  return {
    ...page,
    introBlocks: [{ type: "paragraph", text: INTRO }],
    metadata: { ...page.metadata, originalIntroBlocks: [{ type: "paragraph", text: INTRO }] },
    questions,
  };
}

export const protectionEmploymentOfferRules = {
  defaults: { [GATE]: "no" },
  // The Prefix/Title choice is switched off in the old page's code, so it is not asked.
  hidden: ["contact_prefix"],
};
