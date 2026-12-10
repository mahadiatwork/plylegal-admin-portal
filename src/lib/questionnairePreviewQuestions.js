/**
 * Render-safety checks for questions in an unsaved preview. Keep the admin and client copies
 * identical (covered by the admin preview tests). Publishing still uses the full schema validator.
 */
const TYPES = new Set([
  "text", "textarea", "radio", "select", "checkbox", "dateParts", "yesNo",
  "repeater", "heading", "paragraph",
]);
const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const isString = (value) => typeof value === "string" && value.trim().length > 0;

export function validatePreviewQuestions(questions, path, errors, depth = 0) {
  if (!Array.isArray(questions)) {
    errors.push(`${path} must be an array.`);
    return;
  }
  if (depth > 10 || questions.length > 500) {
    errors.push(`${path} exceeds the preview question limits.`);
    return;
  }
  questions.forEach((question, index) => {
    const at = `${path}[${index}]`;
    if (!isObject(question)) {
      errors.push(`${at} must be an object.`);
      return;
    }
    if (!TYPES.has(question.type)) errors.push(`${at} has an unsupported type.`);
    if (!isString(question.id)) errors.push(`${at}.id is required.`);
    if (!["heading", "paragraph"].includes(question.type) && !isString(question.answerKey)) {
      errors.push(`${at}.answerKey is required.`);
    }
    for (const field of ["label", "description", "placeholder", "helpText", "optionsSource"]) {
      if (question[field] !== undefined && typeof question[field] !== "string") {
        errors.push(`${at}.${field} must be a string.`);
      }
    }
    if (question.options !== undefined) {
      if (!Array.isArray(question.options)) {
        errors.push(`${at}.options must be an array.`);
      } else {
        question.options.forEach((option, optionIndex) => {
          if (!isObject(option) || !isString(option.value) || typeof option.label !== "string") {
            errors.push(`${at}.options[${optionIndex}] must have a non-empty string value and string label.`);
          }
        });
      }
    }
    if (question.parts !== undefined && (
      !isObject(question.parts) || ["day", "month", "year"].some((part) => !isString(question.parts[part]))
    )) {
      errors.push(`${at}.parts must contain day, month and year field names.`);
    }
    if (question.followUps !== undefined) {
      validatePreviewQuestions(question.followUps, `${at}.followUps`, errors, depth + 1);
    }
    if (question.metadata !== undefined) {
      if (!isObject(question.metadata)) {
        errors.push(`${at}.metadata must be an object.`);
        return;
      }
      if (question.metadata.fields !== undefined) {
        validatePreviewQuestions(question.metadata.fields, `${at}.metadata.fields`, errors, depth + 1);
      }
      const columns = question.metadata.presentation?.columns;
      if (columns !== undefined && (!Array.isArray(columns) || columns.some((column) => (
        !isObject(column) || !isString(column.key) || typeof column.label !== "string"
      )))) {
        errors.push(`${at}.metadata.presentation.columns must be an array of labelled columns.`);
      }
    }
  });
}
