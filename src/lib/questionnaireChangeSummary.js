/**
 * Read-only comparison of two questionnaire definitions.
 *
 * Used by the admin portal to show the owner "what is about to change" before a draft
 * replaces the live questionnaire. It NEVER modifies either definition.
 *
 * Both inputs are definitions as returned by /api/questionnaire-definitions:
 *   { title, visaType, version, pages: [{ id, title, route, order, scope, introBlocks,
 *     questions: [{ id, answerKey, label, type, required, options, visibleIf,
 *                   followUps: [ ...nested questions ] }] }] }
 */

const QUESTION_FIELDS = [
  ["label", "Question wording"],
  ["description", "Description"],
  ["placeholder", "Placeholder"],
  ["type", "Answer type"],
  ["required", "Required"],
  ["answerKey", "Answer key"],
  ["defaultValue", "Default value"],
  ["options", "Answer options"],
  ["optionsSource", "Options source"],
  ["visibleIf", "Show-when condition"],
  ["clearWhenHidden", "Clear when hidden"],
  ["rows", "Text box rows"],
  ["parts", "Date/field parts"],
  ["monthOptions", "Month options"],
];

// Changes to these can affect answers clients have already saved.
const RISKY_FIELDS = new Set(["type", "answerKey", "options", "optionsSource"]);

function stable(value) {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stable(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value === undefined ? null : value);
}

function isEmpty(value) {
  return value === undefined || value === null || value === "" ||
    (Array.isArray(value) && value.length === 0);
}

function same(left, right) {
  if (isEmpty(left) && isEmpty(right)) return true;
  return stable(left) === stable(right);
}

function short(value, max = 160) {
  let text;
  if (value === undefined || value === null || value === "") text = "(empty)";
  else if (typeof value === "string") text = value;
  else if (typeof value === "boolean") text = value ? "Yes" : "No";
  else text = stable(value);
  text = text.replace(/\s+/g, " ").trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function describeCondition(condition) {
  if (isEmpty(condition)) return "(always shown)";
  const list = Array.isArray(condition) ? condition : [condition];
  return list.map((rule) => {
    if (!rule || typeof rule !== "object") return short(rule);
    const value = Array.isArray(rule.value) ? rule.value.join(" / ") : rule.value;
    return `${rule.field ?? "?"} ${rule.op ?? "="} ${short(value, 60)}`;
  }).join(" AND ");
}

function describeOptions(options) {
  if (isEmpty(options)) return "(none)";
  return options.map((option) => short(option?.label ?? option?.value, 40)).join(", ");
}

function optionDiff(before, after) {
  const toMap = (list) => new Map((list || []).map((option) => [String(option?.value), option?.label ?? option?.value]));
  const left = toMap(before);
  const right = toMap(after);
  const added = [];
  const removed = [];
  const renamed = [];
  for (const [value, label] of right) {
    if (!left.has(value)) added.push(label);
    else if (String(left.get(value)) !== String(label)) renamed.push(`${short(left.get(value), 40)} → ${short(label, 40)}`);
  }
  for (const [value, label] of left) if (!right.has(value)) removed.push(label);
  const parts = [];
  if (added.length) parts.push(`added: ${added.map((x) => short(x, 40)).join(", ")}`);
  if (removed.length) parts.push(`removed: ${removed.map((x) => short(x, 40)).join(", ")}`);
  if (renamed.length) parts.push(`renamed: ${renamed.join("; ")}`);
  // Only the order of the same options changed.
  if (!parts.length) parts.push("order changed");
  return parts.join(" · ");
}

function introText(page) {
  return (page?.introBlocks || [])
    .map((block) => block?.text || block?.html || (Array.isArray(block?.items) ? block.items.join(" ") : ""))
    .filter(Boolean)
    .join("\n");
}

/** Flattens every question, including nested follow-ups, keyed by question id. */
function indexQuestions(definition) {
  const byId = new Map();
  const pageOrder = [];
  const pages = [...(definition?.pages || [])];
  pages.forEach((page, pageIndex) => {
    pageOrder.push(page.id);
    const walk = (questions, parentId) => {
      (questions || []).forEach((question, position) => {
        if (!question?.id) return;
        byId.set(question.id, {
          question,
          pageId: page.id,
          pageTitle: page.title || page.id,
          parentId: parentId || null,
          position,
          pageIndex,
        });
        if (Array.isArray(question.followUps)) walk(question.followUps, question.id);
      });
    };
    walk(page.questions, null);
  });
  return { byId, pageOrder, pages };
}

function questionName(entry) {
  return short(entry.question.label || entry.question.answerKey || entry.question.id, 110);
}

/**
 * @returns {{
 *   hasChanges: boolean,
 *   summary: object,
 *   changes: Array<object>
 * }}
 */
export function compareQuestionnaires(before, after) {
  const WORKING_COPY_SUFFIX = / [\u2014-] working copy$/i;
  const cleanTitle = (definition) => ({
    ...definition,
    title: typeof definition?.title === "string" ? definition.title.replace(WORKING_COPY_SUFFIX, "") : definition?.title,
  });
  // A draft's "— working copy" title suffix is not a real change to the questionnaire.
  const titleBefore = cleanTitle(before)?.title;
  const titleAfter = cleanTitle(after)?.title;
  const changes = [];
  let seq = 0;
  const push = (change) => changes.push({ id: `c${seq += 1}`, risky: false, ...change });

  // --- Questionnaire-level ---
  const topLevel = {
    title: [titleBefore, titleAfter],
    visaType: [before?.visaType, after?.visaType],
    version: [before?.version, after?.version],
  };
  for (const [key, label] of [["title", "Title"], ["visaType", "Visa type"], ["version", "Version label"]]) {
    const [a, b] = topLevel[key];
    if (!same(a, b)) {
      push({
        scope: "questionnaire", kind: "changed", field: key, fieldLabel: label,
        before: short(a), after: short(b), risky: key === "visaType",
        summary: `${label} changed: ${short(a)} → ${short(b)}`,
      });
    }
  }

  const left = indexQuestions(before);
  const right = indexQuestions(after);
  const leftPages = new Map(left.pages.map((page) => [page.id, page]));
  const rightPages = new Map(right.pages.map((page) => [page.id, page]));

  // --- Sections ---
  for (const page of right.pages) {
    if (!leftPages.has(page.id)) {
      push({
        scope: "section", kind: "added", sectionId: page.id, sectionTitle: page.title || page.id,
        summary: `New section "${page.title || page.id}" (${(page.questions || []).length} questions)`,
      });
    }
  }
  for (const page of left.pages) {
    if (!rightPages.has(page.id)) {
      push({
        scope: "section", kind: "removed", risky: true, sectionId: page.id, sectionTitle: page.title || page.id,
        summary: `Section removed: "${page.title || page.id}" (${(page.questions || []).length} questions)`,
      });
    }
  }
  for (const page of right.pages) {
    const old = leftPages.get(page.id);
    if (!old) continue;
    for (const [key, label] of [["title", "Section title"], ["route", "Section route"], ["scope", "Section scope"]]) {
      if (!same(old[key], page[key])) {
        push({
          scope: "section", kind: "changed", sectionId: page.id, sectionTitle: page.title || page.id,
          field: key, fieldLabel: label, before: short(old[key]), after: short(page[key]),
          risky: key === "route",
          summary: `${label} changed: ${short(old[key])} → ${short(page[key])}`,
        });
      }
    }
    if (!same(introText(old), introText(page))) {
      push({
        scope: "section", kind: "changed", sectionId: page.id, sectionTitle: page.title || page.id,
        field: "introBlocks", fieldLabel: "Section introduction text",
        before: short(introText(old), 300), after: short(introText(page), 300),
        summary: "Introduction text changed",
      });
    }
  }
  const commonPageIds = right.pageOrder.filter((id) => leftPages.has(id));
  const leftCommonOrder = left.pageOrder.filter((id) => rightPages.has(id));
  if (stable(commonPageIds) !== stable(leftCommonOrder)) {
    push({
      scope: "section", kind: "moved", summary: "The order of sections changed",
    });
  }

  // --- Questions ---
  for (const [id, entry] of right.byId) {
    if (!left.byId.has(id)) {
      push({
        scope: "question", kind: "added", sectionId: entry.pageId, sectionTitle: entry.pageTitle,
        questionId: id, questionLabel: questionName(entry),
        summary: `New question${entry.parentId ? " (follow-up)" : ""}: ${questionName(entry)}`,
      });
    }
  }
  for (const [id, entry] of left.byId) {
    const now = right.byId.get(id);
    if (!now) {
      // If the whole section was removed this is already reported at section level.
      if (!rightPages.has(entry.pageId)) continue;
      push({
        scope: "question", kind: "removed", risky: true, sectionId: entry.pageId, sectionTitle: entry.pageTitle,
        questionId: id, questionLabel: questionName(entry),
        summary: `Question removed: ${questionName(entry)}`,
        note: "Saved client answers to this question are no longer shown.",
      });
      continue;
    }
    if (now.pageId !== entry.pageId) {
      push({
        scope: "question", kind: "moved", sectionId: now.pageId, sectionTitle: now.pageTitle,
        questionId: id, questionLabel: questionName(now),
        before: entry.pageTitle, after: now.pageTitle,
        summary: `Question moved from "${entry.pageTitle}" to "${now.pageTitle}": ${questionName(now)}`,
      });
    }
    for (const [field, label] of QUESTION_FIELDS) {
      const a = entry.question[field];
      const b = now.question[field];
      if (same(a, b)) continue;
      let text;
      let beforeText = short(a);
      let afterText = short(b);
      if (field === "options") {
        text = `Answer options ${optionDiff(a, b)}`;
        beforeText = describeOptions(a);
        afterText = describeOptions(b);
      } else if (field === "visibleIf") {
        beforeText = describeCondition(a);
        afterText = describeCondition(b);
        text = `Show-when condition changed: ${beforeText} → ${afterText}`;
      } else if (field === "required") {
        text = `Now ${b ? "required" : "optional"} (was ${a ? "required" : "optional"})`;
      } else {
        text = `${label} changed: ${short(a, 90)} → ${short(b, 90)}`;
      }
      push({
        scope: "question", kind: "changed", sectionId: now.pageId, sectionTitle: now.pageTitle,
        questionId: id, questionLabel: questionName(now), field, fieldLabel: label,
        before: beforeText, after: afterText,
        risky: RISKY_FIELDS.has(field) && !(field === "options" && !optionRemovedOrRenamed(a, b)),
        summary: text,
      });
    }
  }

  // Order of questions inside a section (only questions present on both sides).
  for (const page of right.pages) {
    const old = leftPages.get(page.id);
    if (!old) continue;
    const orderOf = (list) => (list || []).map((q) => q?.id).filter(Boolean);
    const rightIds = orderOf(page.questions).filter((id) => left.byId.get(id)?.pageId === page.id && left.byId.get(id)?.parentId === null);
    const leftIds = orderOf(old.questions).filter((id) => right.byId.get(id)?.pageId === page.id && right.byId.get(id)?.parentId === null);
    if (stable(rightIds) !== stable(leftIds)) {
      push({
        scope: "question", kind: "moved", sectionId: page.id, sectionTitle: page.title || page.id,
        summary: `Question order changed in "${page.title || page.id}"`,
      });
    }
  }

  const count = (scope, kind) => changes.filter((c) => c.scope === scope && c.kind === kind).length;
  const summary = {
    sectionsAdded: count("section", "added"),
    sectionsRemoved: count("section", "removed"),
    sectionsChanged: count("section", "changed") + count("section", "moved"),
    questionsAdded: count("question", "added"),
    questionsRemoved: count("question", "removed"),
    questionsChanged: count("question", "changed"),
    questionsMoved: count("question", "moved"),
    needsReview: changes.filter((c) => c.risky).length,
    total: changes.length,
  };

  return { hasChanges: changes.length > 0, summary, changes };
}

function optionRemovedOrRenamed(before, after) {
  const left = new Map((before || []).map((o) => [String(o?.value), o?.label]));
  const right = new Map((after || []).map((o) => [String(o?.value), o?.label]));
  for (const [value, label] of left) {
    if (!right.has(value)) return true;
    if (String(right.get(value)) !== String(label)) return true;
  }
  return false;
}

/** Groups changes by section for display. */
export function groupChangesBySection(changes) {
  const groups = new Map();
  for (const change of changes) {
    const key = change.sectionId || "__questionnaire__";
    if (!groups.has(key)) {
      groups.set(key, {
        sectionId: change.sectionId || null,
        sectionTitle: change.sectionTitle || "Questionnaire",
        changes: [],
      });
    }
    groups.get(key).changes.push(change);
  }
  return [...groups.values()];
}
