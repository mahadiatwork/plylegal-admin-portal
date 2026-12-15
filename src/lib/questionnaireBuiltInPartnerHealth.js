/*
 * Partner "Health" page (all applicants).
 *
 * The questions and pop-ups were already complete in the saved definition (Partner Enrichment added the
 * tuberculosis exposure pair). What the saved page lacked compared with the old page:
 *  - the question ORDER (examinations, hospital, health care work, aged care, child care, classroom,
 *    tuberculosis, close contact, medical costs, ongoing care),
 *  - the "Enter details of any applicant..." sentence under each Yes answer and in each pop-up,
 *  - the list of health conditions under the medical costs question,
 *  - every question starting on "No" (the old page started all eleven on "No"),
 *  - dates stored as "01" and a month name ("January").
 * Private health insurance is commented out of the old page, so it is not asked; its saved value
 * defaults to "no" as before.
 */

export const PARTNER_HEALTH_ROUTE = "/intake/partner/all-applicants/health";

const ORDER = [
  "has_health_examinations", "health_examinations",
  "intends_hospital_entry", "hospital_details",
  "intends_healthcare_work", "healthcare_work_details",
  "intends_aged_care", "aged_care_work_details",
  "intends_childcare", "childcare_work_details",
  "intends_classroom", "classroom_work_details",
  "had_tuberculosis", "tuberculosis_details",
  "close_contact_tb", "tuberculosis_exposure_details",
  "medical_condition", "health_conditions_details",
  "requires_assistance", "medical_assistance_details",
];

const CONDITIONS = [
  "Blood disorder", "Cancer", "Heart disease", "Hepatitis B or C and/or liver disease", "HIV infection, including AIDS",
  "Kidney disease, including dialysis", "Mental illness", "Pregnancy",
  "Respiratory disease that has required hospital admission or oxygen therapy", "Diabetes", "Disability (physical or intellectual)",
  "Hospitalisation (any cause)", "Neurological condition", "Liver disease (including hepatitis or cirrhosis)",
  "Respiratory condition (including asthma)", "Cardiac (heart) condition", "Other",
];

const CONDITIONS_INTRO = "Enter details of any applicant included in this application who has any of the following Health Conditions that may incur medical costs, require treatment or medical follow up. Enter details of each condition including the expected medical costs, treatments or follow-up required.";

// What the old page said under each Yes answer (the pop-up repeated the same sentence).
const DESCRIPTIONS = {
  health_examinations: "Enter details of any applicant included in this application who has undertaken a health examination for an Australian visa in the past 12 months.",
  hospital_details: "Enter details of any applicant included in this application who intends to enter any Australian private or public Hospital or Health Care facilities including nursing homes as a patient, visitor, employee or a trainee. A Health Care environment does not include a private doctor or dentist surgery.",
  healthcare_work_details: "Enter details of any applicant included in this application who intends to work as, or study or train to be, a health care worker or work within a health care facility while in Australia",
  aged_care_work_details: "Enter details of any applicant included in this application who intends to work, study or train within aged care, or disability care while in Australia",
  childcare_work_details: "Enter details of any applicant included in this application who intends to work, or be a trainee, at a Childcare Centre (including pre-schools and creches) while in Australia.",
  classroom_work_details: "Enter details of any applicant included in this application who intends to be in a Classroom situation for more than 3 months (as a student, teacher, lecturer, or observer, etc) in Australia",
  tuberculosis_details: "Enter details of any applicant included in this application who has ever had or currently has Tuberculosis or had a chest X-ray which showed an abnormality",
  tuberculosis_exposure_details: "Enter details of any applicant included in this application who has ever been in close contact at home or at work with a person who has had Tuberculosis",
  health_conditions_details: `${CONDITIONS_INTRO} Conditions to report: ${CONDITIONS.join(", ")}.`,
  medical_assistance_details: "Enter details of any applicant included in this application who requires ongoing medical care or need special equipment, assistive technology or assistance from others for their daily living",
};
// The pop-up sentences that differ from the list sentence.
const DIALOG_SUBTITLES = {
  health_conditions_details: CONDITIONS_INTRO,
  medical_assistance_details: "Enter details of any applicant who requires health or community care",
};

export function enrichPartnerHealthPage(page) {
  if (page.route !== PARTNER_HEALTH_ROUTE) return page;
  const byKey = new Map(page.questions.map((question) => [question.answerKey, question]));
  const known = ORDER.filter((key) => byKey.has(key));
  const rest = page.questions.filter((question) => !ORDER.includes(question.answerKey));
  const questions = [...known.map((key) => byKey.get(key)), ...rest].map((question) => {
    if (question.answerKey === "medical_condition") {
      return { ...question, description: `Health conditions: ${CONDITIONS.map((c) => (c === "Other" ? "other?" : c.startsWith("HIV") ? c : c[0].toLowerCase() + c.slice(1))).join("; ")}` };
    }
    const description = DESCRIPTIONS[question.answerKey];
    if (!description || question.type !== "repeater") return question;
    const subtitle = DIALOG_SUBTITLES[question.answerKey] || DESCRIPTIONS[question.answerKey];
    const presentation = { ...(question.metadata?.presentation || {}), dialogSubtitle: subtitle };
    return {
      ...question,
      description,
      metadata: {
        ...question.metadata,
        originalDescription: description,
        presentation,
        originalPresentation: { ...(question.metadata?.originalPresentation || presentation), dialogSubtitle: subtitle },
      },
    };
  });
  return { ...page, questions };
}

export const partnerHealthRules = {
  // The old page started every question on "No", including the two it saved without asking.
  defaults: Object.fromEntries([
    "has_health_examinations", "intends_hospital_entry", "intends_healthcare_work", "intends_aged_care", "intends_childcare",
    "intends_classroom", "had_tuberculosis", "close_contact_tb", "medical_condition", "requires_assistance",
  ].map((answerKey) => [answerKey, "no"])),
  // Stored by the old form but not asked on the page (private health insurance is commented out).
  prefill: [{ answerKey: "health_insurance", value: "no", mode: "whenEmpty" }],
  // Day "01", month by name ("January").
  dateFormats: { "*": { day: "padded", month: "name" } },
};
