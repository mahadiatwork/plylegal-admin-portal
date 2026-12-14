/*
 * "Future Addresses" page for all applicants (Protection and Partner).
 *
 * Restores what the old pages did on top of the built-in questions: the Yes/No gate that hides the list,
 * choosing one of the addresses already entered on the Addresses page (or entering a new one), the new-address
 * fields that only show for a new address (with their "required" messages), phone numbers shown as one row,
 * dates that can be in the future, and the one-line address shown in the table.
 */

export const PROTECTION_FUTURE_ADDRESSES_ROUTE = "/intake/protection/all-applicants/future-addresses";
export const PARTNER_FUTURE_ADDRESSES_ROUTE = "/intake/partner/all-applicants/future-addresses";

const STAY_NOTE = "Enter details of all known addresses/places that {mainApplicantName} will stay during their time in Australia:";
const NEW_ADDRESS_FIELDS = ["address_line1", "address_line2", "city", "state", "postcode"];
const MESSAGES = {
  address_line1: "Address is required when entering a new address",
  city: "City is required when entering a new address",
  postcode: "Postcode is required when entering a new address",
};
const PHONE_ROWS = {
  office_hours: ["office_hours_phone_country_code", "office_hours_phone_area_code", "office_hours_phone_number"],
  mobile: ["mobile_phone_country_code", "mobile_phone_number"],
};

function enrichFutureAddressesPage(page, { listKey, gateKey, gateValue, intro, listLabel, listDescription, hideListLabel, gateLabel, columns }) {
  const phoneRow = new Map();
  Object.entries(PHONE_ROWS).forEach(([row, keys]) => keys.forEach((key, index) => phoneRow.set(key, { row, index, count: keys.length })));
  const maxYear = new Date().getFullYear() + 20;
  const whenKnown = [{ field: gateKey, op: "equals", value: gateValue }];
  const whenNew = [{ op: "anyOf", value: [
    { field: "selected_address", op: "equals", value: "none" },
    { field: "selected_address", op: "notExists" },
  ] }];

  const questions = [];
  page.questions.forEach((question) => {
    if (question.answerKey === gateKey) {
      questions.push({
        ...question,
        label: gateLabel || question.label,
        metadata: { ...question.metadata, ...(gateLabel ? { originalLabel: gateLabel } : {}) },
      });
      if (!hideListLabel) return;
      questions.push({
        id: `${page.id}-stay-note`,
        type: "paragraph",
        label: STAY_NOTE,
        visibleIf: whenKnown,
        metadata: { originalLabel: STAY_NOTE },
      });
      return;
    }
    if (question.answerKey !== listKey) {
      questions.push(question);
      return;
    }
    const fields = [{
      id: `${question.id}-stay-note`,
      type: "paragraph",
      label: STAY_NOTE,
      metadata: { originalLabel: STAY_NOTE },
    }];
    question.metadata.fields.forEach((field) => {
      let next = field;
      const key = field.answerKey;
      if (key === "date_from" || key === "date_to") {
        next = {
          ...next,
          label: key === "date_from" ? "Date From" : next.label,
          required: key === "date_from",
          yearRange: 120,
          maxYear,
          metadata: {
            ...Object.fromEntries(Object.entries(next.metadata || {}).filter(([name]) => !["storageOnly", "compatibility", "derived", "editorLocked", "lockReason"].includes(name))),
            ...(key === "date_from" ? { originalLabel: "Date From" } : {}),
          },
        };
      } else if (key === "address_display" || key === "address") {
        next = {
          ...next,
          required: false,
          metadata: {
            ...next.metadata,
            storageOnly: true,
            derived: true,
            editorLocked: true,
            lockReason: "Worked out from the chosen or typed address",
            ...(key === "address_display" ? { deriveFrom: "addressDisplay" } : {}),
          },
        };
      } else if (key === "selected_address") {
        next = { ...next, options: undefined, optionsSource: "savedAddresses", placeholder: "Choose Address" };
      } else if (NEW_ADDRESS_FIELDS.includes(key)) {
        next = { ...next, visibleIf: whenNew };
      } else if (phoneRow.has(key)) {
        const { row, index, count } = phoneRow.get(key);
        const isCode = index === 0;
        next = {
          ...next,
          placeholder: isCode ? "Country Code" : count === 3 && index === 1 ? "Area Code" : "Number",
          metadata: { ...next.metadata, rowGroup: row },
          ...(isCode ? { type: "select", options: undefined, optionsSource: "countryCodes" } : { type: "text" }),
        };
      }
      fields.push(next);
    });
    questions.push({
      ...question,
      label: listLabel,
      ...(listDescription ? { description: listDescription } : {}),
      visibleIf: whenKnown,
      metadata: {
        ...question.metadata,
        originalLabel: listLabel,
        fields,
        presentation: {
          ...question.metadata.presentation,
          ...(hideListLabel ? { hideLabel: true } : {}),
          addLabel: "Add",
          emptyMessage: "No future addresses added",
          addDialogTitle: "Future Address",
          editDialogTitle: "Future Address",
          columns,
        },
        validation: { rules: [
          ...Object.entries(MESSAGES).map(([field, message]) => ({
            id: "requiredWhenEquals",
            field,
            config: { field: "selected_address", value: "none", message },
          })),
          { id: "datePartsAllOrNone", field: "date_to_day", config: { message: "All date fields (Day, Month, Year) must be filled for Date To" } },
          { id: "dateToNotBeforeDateFrom", field: "date_to_day", config: { fromField: "date_from_day", message: "Date To must not be earlier than Date From" } },
        ] },
      },
    });
  });
  const introBlocks = intro ? [{ type: "paragraph", text: intro }] : [];
  return { ...page, questions, introBlocks, metadata: { ...page.metadata, originalIntroBlocks: introBlocks } };
}

export function enrichProtectionFutureAddressesPage(page) {
  if (page.route !== PROTECTION_FUTURE_ADDRESSES_ROUTE) return page;
  return enrichFutureAddressesPage(page, {
    listKey: "main_applicant_future_addresses",
    gateKey: "knows_future_address",
    gateValue: "yes",
    gateLabel: "Do you know any details of the places where {mainApplicantName} will stay during their time in Australia?",
    intro: "In this section you are to provide details of the addresses/places you intend to stay during your time in Australia:",
    listLabel: "Future Addresses",
    hideListLabel: true,
    columns: [
      { key: "date_from_day", label: "Date From", format: "shortDate" },
      { key: "date_to_day", label: "Date To (leave blank if ongoing)", format: "shortDateOrOngoing" },
      { key: "address_display", label: "Address" },
    ],
  });
}

export function enrichPartnerFutureAddressesPage(page) {
  if (page.route !== PARTNER_FUTURE_ADDRESSES_ROUTE) return page;
  return enrichFutureAddressesPage(page, {
    listKey: "future_addresses",
    gateKey: "knows_future_address",
    gateValue: "Yes",
    intro: "",
    listLabel: "Future Addresses",
    listDescription: "Please provide your intended addresses after arrival",
    columns: [
      { key: "date_from_day", label: "From", format: "yearFromDateParts" },
      { key: "date_to_day", label: "To", format: "yearFromDateParts" },
      { key: "address_display", label: "Address" },
    ],
  });
}

export const protectionFutureAddressesRules = {
  defaults: { knows_future_address: "no" },
  fieldDefaults: { main_applicant_future_addresses: { selected_address: "none" } },
  // Days were saved as plain numbers ("5") and months as numbers ("3").
  dateFormats: { "*": { day: "number", month: "number" } },
};

export const partnerFutureAddressesRules = {
  fieldDefaults: { future_addresses: { selected_address: "none" } },
  // Days were saved as "05" and months as numbers ("3").
  dateFormats: { "*": { day: "padded", month: "number" } },
};
