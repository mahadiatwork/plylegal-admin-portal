/*
 * "Contact Details" page for all applicants (Protection and Partner).
 *
 * The questions already exist in the built-in definition. This file adds what the old pages had on
 * top of them: each phone number shown as one row (country code, area code, number) under a single
 * label, the country code choices, the "Yes/No" defaults of No, the heading text above the postal
 * address and, for Protection, the checks on the shared email and on having at least one phone number.
 */

export const PROTECTION_CONTACT_ROUTE = "/intake/protection/all-applicants/contact-details";
export const PARTNER_CONTACT_ROUTE = "/intake/partner/all-applicants/contact-details";

const PROTECTION_KEYS = {
  sharePhones: "share_same_contact_phones",
  shareEmail: "share_same_email",
  sharePostal: "share_same_postal_address",
  yes: "yes",
  rows: {
    after_hours: ["after_hours_phone_country_code", "after_hours_phone_area_code", "after_hours_phone_number"],
    office_hours: ["office_hours_phone_country_code", "office_hours_phone_area_code", "office_hours_phone_number"],
    mobile: ["mobile_phone_country_code", "mobile_phone_number"],
  },
};

const PARTNER_KEYS = {
  sharePhones: "share_contact_phone_numbers",
  shareEmail: "share_email_address",
  sharePostal: "share_postal_address",
  yes: "Yes",
  rows: {
    after_hours: ["after_hours_country_code", "after_hours_area_code", "after_hours_number"],
    office_hours: ["office_hours_country_code", "office_hours_area_code", "office_hours_number"],
    mobile: ["mobile_country_code", "mobile_number"],
  },
};

const POSTAL_NOTE = "Enter the current postal address for the main applicant.";

function enrichContactPage(page, keys, { checks }) {
  const rowOf = new Map();
  Object.entries(keys.rows).forEach(([row, fields]) => fields.forEach((field, index) => rowOf.set(field, { row, index, count: fields.length })));
  const allPhoneFields = Object.values(keys.rows).flat();
  const questions = [];
  page.questions.forEach((question) => {
    const key = question.answerKey;
    let next = question;
    if (rowOf.has(key)) {
      const { row, index, count } = rowOf.get(key);
      const isCode = index === 0;
      next = {
        ...next,
        placeholder: isCode ? "Country Code" : count === 3 && index === 1 ? "Area Code" : "Number",
        metadata: { ...next.metadata, rowGroup: row },
        ...(isCode ? { type: "select", options: undefined, optionsSource: "countryCodes" } : { type: "text" }),
      };
      if (checks && key === keys.rows.after_hours[0]) {
        next = { ...next, validation: { rules: [{
          id: "atLeastOneWhenEquals",
          field: key,
          config: { field: keys.sharePhones, value: keys.yes, fields: allPhoneFields, message: "At least one phone number must be provided when sharing contact phones" },
        }] } };
      }
    }
    if (checks && key === "shared_email") {
      next = { ...next, validation: { rules: [{ id: "emailFormat", field: key, config: { field: keys.shareEmail, value: keys.yes, message: "Invalid email address" } }] } };
    }
    if (key === keys.sharePhones || key === keys.shareEmail || key === keys.sharePostal) {
      next = { ...next, type: next.type === "select" ? "radio" : next.type };
    }
    if (key === "postal_address") {
      questions.push({
        id: `${page.id}-postal-note`,
        type: "paragraph",
        label: POSTAL_NOTE,
        visibleIf: [{ field: keys.sharePostal, op: "equals", value: keys.yes }],
        metadata: { originalLabel: POSTAL_NOTE },
      });
    }
    questions.push(next);
  });
  const introBlocks = [{ type: "paragraph", text: "Provide contact information for all applicants." }];
  return { ...page, questions, introBlocks, metadata: { ...page.metadata, originalIntroBlocks: introBlocks } };
}

export const enrichProtectionContactPage = (page) => (page.route === PROTECTION_CONTACT_ROUTE ? enrichContactPage(page, PROTECTION_KEYS, { checks: true }) : page);
export const enrichPartnerContactPage = (page) => (page.route === PARTNER_CONTACT_ROUTE ? enrichContactPage(page, PARTNER_KEYS, { checks: false }) : page);

export const protectionContactRules = {
  defaults: { share_same_contact_phones: "no", share_same_email: "no", share_same_postal_address: "no" },
};

export const partnerContactRules = {
  defaults: { share_contact_phone_numbers: "No", share_email_address: "No", share_postal_address: "No" },
};
