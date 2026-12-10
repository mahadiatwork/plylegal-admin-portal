/* Turns the builder's technical save/validation errors into plain English.
 *
 * The server reports problems as a path into the questionnaire, for example
 *   pages[2].questions[1].metadata.fields must contain row questions
 * Staff cannot act on that, so this names the section and question and says what to do.
 * Pure and read-only: it never changes the questionnaire, and the original text is always kept
 * at the end for developers.
 */

const PREFIX = "Invalid questionnaire definition: ";

function titleOf(item, fallback) {
  const text = typeof item?.label === "string" && item.label.trim() ? item.label : item?.title;
  return typeof text === "string" && text.trim() ? text.trim() : fallback;
}

/** Works out "Section X, question Y" from a path like pages[2].questions[1].followUps[0]. */
export function describeLocation(path, definition) {
  const pageMatch = /pages\[(\d+)\]/.exec(path);
  if (!pageMatch) return "";
  const page = definition?.pages?.[Number(pageMatch[1])];
  const parts = [`the "${titleOf(page, `section ${Number(pageMatch[1]) + 1}`)}" section`];
  const questionMatch = /\.questions\[(\d+)\]/.exec(path);
  let question = questionMatch ? page?.questions?.[Number(questionMatch[1])] : null;
  if (question) {
    const rest = path.slice(questionMatch.index + questionMatch[0].length);
    const follow = /^\.followUps\[(\d+)\]/.exec(rest);
    if (follow && question.followUps?.[Number(follow[1])]) question = question.followUps[Number(follow[1])];
    const field = /^\.metadata\.fields\[(\d+)\]/.exec(rest);
    if (field && question.metadata?.fields?.[Number(field[1])]) question = question.metadata.fields[Number(field[1])];
    parts.push(`the question "${titleOf(question, "untitled")}"`);
  } else if (questionMatch) {
    parts.push(`question ${Number(questionMatch[1]) + 1}`);
  }
  return parts.join(", ");
}

const RULES = [
  [/ is required$/, () => "is missing a required value."],
  [/ must be a string$/, () => "has a value that isn't text."],
  [/ must be (\d+) characters or fewer$/, (m) => `is too long (the limit is ${m[1]} characters).`],
  [/ contains unsupported characters$/, () => "contains characters that aren't allowed."],
  [/ requires options or optionsSource$/, () => "needs at least one choice."],
  [/\.type "[^"]*" is unsupported$/, () => "uses an answer type that isn't supported."],
  [/\.type repeater requires a developer component/, () => "is a table where clients add rows. These can't be created here; ask your developer."],
  [/ is duplicated$/, () => "is used more than once. Each one must be unique."],
  [/value "[^"]*" is duplicated$/, () => "has the same choice twice. Each choice must be different."],
  [/conditional dependency cycle/, () => "has a show/hide rule that loops back on itself."],
  [/must match an answerKey on the same page$/, () => "has a show/hide rule that points to a question that isn't in this section."],
  [/cannot reference its own question/, () => "has a show/hide rule that points to itself."],
  [/must match an option value from/, () => "has a show/hide rule that uses a choice that no longer exists."],
  [/exceeds the maximum follow-up depth/, () => "has too many follow-up questions nested inside each other."],
  [/cannot contain more than (\d+) (options|questions|conditions|pages)/, (m) => `has too many ${m[2]} (the limit is ${m[1]}).`],
  [/options for yesNo must contain exactly/, () => "is a Yes/No question, so its choices must be exactly Yes and No."],
  [/must contain row questions$/, () => "is a table with no fields. Add at least one field."],
  [/does not match a row field$/, () => "has a table column that doesn't match any field."],
  [/route must belong to|route must start|completionKey must match|reserved submit workflow|unsafe path|double slash|query, hash/, () => "has an internal page setting that only a developer can fix."],
  [/is unsupported$/, () => "uses a setting that isn't supported."],
];

/** One technical issue -> one plain sentence. */
export function describeIssue(issue, definition) {
  const text = String(issue || "").trim();
  if (!text) return "";
  // Messages already written for people (they have no "[" path) are kept as they are.
  if (!/\w\[\d+\]|^definition\./.test(text)) return text;
  const where = describeLocation(text, definition);
  for (const [pattern, build] of RULES) {
    const match = pattern.exec(text);
    if (match) {
      const sentence = build(match);
      return where ? `In ${where}: this ${sentence}`.replace(": this is ", ": this is ") : `The questionnaire ${sentence}`;
    }
  }
  return where ? `In ${where}: something isn't valid. Ask your developer to check it.` : "Something in the questionnaire isn't valid. Ask your developer to check it.";
}

/** The text shown in the red error box. */
export function describeBuilderError(message, definition) {
  const raw = typeof message === "string" ? message : "";
  if (!raw.startsWith(PREFIX)) return raw;
  const issues = raw.slice(PREFIX.length).split("; ").map((item) => item.trim()).filter(Boolean);
  if (!issues.length) return raw;
  const friendly = [...new Set(issues.map((issue) => describeIssue(issue, definition)))].filter(Boolean);
  const shown = friendly.slice(0, 8).map((line) => `• ${line}`);
  if (friendly.length > shown.length) shown.push(`• …and ${friendly.length - shown.length} more.`);
  return [
    "This couldn't be saved yet. Please fix the following:",
    ...shown,
    "",
    `Technical details for your developer: ${issues.join("; ")}`,
  ].join("\n");
}
