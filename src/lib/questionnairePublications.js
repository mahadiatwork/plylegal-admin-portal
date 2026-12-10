import { compareQuestionnaires } from "./questionnaireChangeSummary.js";

/**
 * Version history ("publications").
 *
 * One record is written each time a questionnaire becomes the live one for its audience.
 * Records are admin-only (never readable by clients) and are never edited or deleted by the app.
 */
export const QUESTIONNAIRE_PUBLICATIONS_COLLECTION = "questionnairePublications";

const MAX_RELEASE_NOTE_LENGTH = 1000;
const MAX_STORED_CHANGES = 400;
const MAX_TEXT = 300;

export function publicationDocId(definitionId, revision) {
  return `${definitionId}__${revision}`;
}

export function normalizeReleaseNote(raw) {
  if (typeof raw !== "string") return "";
  return raw.replace(/\r\n/g, "\n").trim().slice(0, MAX_RELEASE_NOTE_LENGTH);
}

/** Reads the release note the browser sends in the x-release-note header (URL-encoded). */
export function readReleaseNoteHeader(headers) {
  const raw = headers?.get?.("x-release-note");
  if (!raw) return "";
  try {
    return normalizeReleaseNote(decodeURIComponent(raw));
  } catch {
    return normalizeReleaseNote(raw);
  }
}

function clip(value, max = MAX_TEXT) {
  if (typeof value !== "string") return value ?? null;
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function slimChange(change) {
  return {
    scope: change.scope,
    kind: change.kind,
    risky: Boolean(change.risky),
    sectionTitle: clip(change.sectionTitle || null, 160),
    questionLabel: clip(change.questionLabel || null, 160),
    fieldLabel: change.fieldLabel || null,
    before: clip(change.before ?? null),
    after: clip(change.after ?? null),
    summary: clip(change.summary, 400),
    note: change.note || null,
  };
}

/**
 * Builds the history record for a publication.
 * `before` is the questionnaire that was live for the audience (or null), `after` the new live one.
 * Never throws: a problem building the change list must not block publishing.
 */
export function buildPublicationRecord({
  before,
  after,
  definitionId,
  revision,
  actor,
  now,
  releaseNote = "",
  reactivated = false,
}) {
  let comparison = null;
  try {
    comparison = before ? compareQuestionnaires(before, after) : null;
  } catch (error) {
    console.error("Could not build questionnaire change list:", error);
  }
  const changes = comparison ? comparison.changes.map(slimChange) : [];
  return {
    definitionId,
    revision,
    title: after?.title || definitionId,
    visaType: after?.visaType || null,
    visaContexts: Array.isArray(after?.visaContexts) ? after.visaContexts : [],
    version: after?.version || null,
    publishedAt: now,
    publishedBy: actor || null,
    releaseNote: normalizeReleaseNote(releaseNote),
    reactivated: Boolean(reactivated),
    firstPublication: !before,
    replacedDefinitionId: before?.id || null,
    replacedRevision: Number.isInteger(before?.revision) ? before.revision : null,
    replacedTitle: before?.title || null,
    summary: comparison?.summary || null,
    changes: changes.slice(0, MAX_STORED_CHANGES),
    changesTruncated: changes.length > MAX_STORED_CHANGES,
  };
}

/** Finds the live questionnaire a draft would replace (same visa type, overlapping contexts). */
export function findLiveDefinitionForAudience(definitions, target) {
  const contextsOf = (definition) => {
    const list = Array.isArray(definition?.visaContexts) && definition.visaContexts.length
      ? definition.visaContexts
      : definition?.visaContext ? [definition.visaContext] : [];
    return list.map((context) => String(context).toLowerCase());
  };
  const targetContexts = contextsOf(target);
  const matches = (definitions || []).filter((candidate) => {
    if (candidate?.status !== "active" || candidate.id === target?.id) return false;
    if (candidate.visaType !== target?.visaType) return false;
    const candidateContexts = contextsOf(candidate);
    if (!candidateContexts.length || !targetContexts.length) return true;
    return candidateContexts.some((context) => targetContexts.includes(context));
  });
  return matches[0] || null;
}
