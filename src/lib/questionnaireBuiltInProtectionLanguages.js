/*
 * Protection "Languages" page for all applicants. The Client Portal already shows one section per applicant
 * aged 16 or over (stored per applicant, in preference order); this restores the old page's wording, table
 * columns and the rule that each language needs at least one ability ticked.
 */

export const PROTECTION_LANGUAGES_ROUTE = "/intake/protection/all-applicants/languages";

export function enrichProtectionLanguagesPage(page) {
  if (page.route !== PROTECTION_LANGUAGES_ROUTE) return page;
  return {
    ...page,
    questions: page.questions.map((question) => {
      if (question.answerKey !== "applicants") return question;
      return {
        ...question,
        metadata: {
          ...question.metadata,
          fields: question.metadata.fields.map((field) => {
            if (field.answerKey !== "languages") return field;
            const fields = field.metadata.fields.map((inner) => {
              if (inner.answerKey === "language") return { ...inner, placeholder: "Choose Language" };
              if (inner.answerKey === "speak") {
                return {
                  ...inner,
                  metadata: {
                    ...inner.metadata,
                    group: "What can the applicant do in this language?",
                    validation: { rules: [{
                      id: "atLeastOneWhenEquals",
                      field: "speak",
                      config: { fields: ["speak", "read", "write"], message: "Select at least one ability" },
                    }] },
                  },
                };
              }
              return inner;
            });
            return {
              ...field,
              metadata: {
                ...field.metadata,
                fields,
                presentation: {
                  ...field.metadata.presentation,
                  addLabel: "Add language",
                  emptyMessage: "No languages added",
                  addDialogTitle: "Language",
                  editDialogTitle: "Language",
                  columns: [
                    { key: "language", label: "Preference", format: "rowNumber" },
                    { key: "language", label: "Language" },
                    { key: "speak", label: "Speak", format: "yesNoBoolean" },
                    { key: "read", label: "Read", format: "yesNoBoolean" },
                    { key: "write", label: "Write", format: "yesNoBoolean" },
                  ],
                },
              },
            };
          }),
        },
      };
    }),
  };
}

export const protectionLanguagesRules = {
  pageMetadata: { answerLayout: "applicantLanguages" },
};
