/**
 * Admin-side helpers for the Client Portal preview.
 *
 * Pure (no node:crypto, no React) so the builder and unit tests can share it. The signed session
 * token is minted server-side in `questionnairePreviewToken.server.js`; this module only turns the
 * builder's current in-memory definition and selection into the messages the iframe receives.
 */

import { validatePreviewQuestions } from "./questionnairePreviewQuestions.js";

export const PREVIEW_CHANNEL = "ply-questionnaire-preview";

export const PREVIEW_MESSAGE = Object.freeze({
  READY: "ply:preview:ready",
  REQUEST_DEFINITION: "ply:preview:request-definition",
  DEFINITION: "ply:preview:definition",
  PEOPLE: "ply:preview:people",
  NAVIGATE: "ply:preview:navigate",
  RESET: "ply:preview:reset",
  LOCATION: "ply:preview:location",
  INVALID: "ply:preview:invalid",
  CLOSE: "ply:preview:close",
});

/**
 * The Client Portal seeds these ids. Kept in step by
 * `questionnairePreviewAdmin.test.mjs` (compares against the client module when present).
 */
export const PREVIEW_PERSON_IDS = Object.freeze({
  "main-applicant": "preview-main-applicant",
  "spouse-partner": "preview-spouse-partner",
  children: ["preview-child-1", "preview-child-2"],
  "non-migrating": "preview-other-family-1",
});

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function clone(value) {
  return value === undefined ? value : JSON.parse(JSON.stringify(value));
}

/** Visa audience the preview should run under. 482/186 are separate contexts. */
export function getDefinitionPreviewAudience(definition) {
  const visaType = typeof definition?.visaType === "string" ? definition.visaType : "";
  const contexts = Array.isArray(definition?.visaContexts)
    ? definition.visaContexts.map(String).filter(Boolean)
    : [];
  const visaContext = visaType === "temporary-work"
    ? (contexts.includes("186") ? "186" : "482")
    : null;
  return { visaType, visaContext };
}

/** Structural checks matching the Client Portal's protocol validator. */
export function validatePreviewDefinition(definition) {
  const errors = [];
  if (!isPlainObject(definition)) return { ok: false, errors: ["Definition must be an object."] };
  if (typeof definition.visaType !== "string" || !definition.visaType) errors.push("Missing visaType.");
  if (!Array.isArray(definition.pages)) return { ok: false, errors: [...errors, "Missing pages array."] };

  const routes = new Set();
  const ids = new Set();
  definition.pages.forEach((page, pageIndex) => {
    if (!isPlainObject(page)) {
      errors.push(`Page ${pageIndex + 1} is not an object.`);
      return;
    }
    if (typeof page.id !== "string" || !page.id) errors.push(`Page ${pageIndex + 1} is missing an id.`);
    else if (ids.has(page.id)) errors.push(`Duplicate page id "${page.id}".`);
    else ids.add(page.id);
    if (typeof page.route !== "string" || !page.route.startsWith("/intake/")) {
      errors.push(`Page ${pageIndex + 1} needs an /intake route.`);
      return;
    }
    const route = page.route.split("?")[0];
    if (routes.has(route)) errors.push(`Duplicate route "${route}".`);
    else routes.add(route);
    if (page.questions !== undefined && !Array.isArray(page.questions)) {
      errors.push(`Page "${page.id}" questions must be an array.`);
      return;
    }
    validatePreviewQuestions(page.questions || [], `Page "${page.id}" questions`, errors);
  });

  return { ok: errors.length === 0, errors };
}

/**
 * Clone the definition for the wire with a monotonically increasing update revision.
 * The preview updates the existing form so in-progress sample answers survive wording edits.
 */
export function preparePreviewDefinition(definition, revision = 1) {
  const validation = validatePreviewDefinition(definition);
  if (!validation.ok) return { ok: false, definition: null, errors: validation.errors };
  const prepared = clone(definition);
  prepared.revision = Number.isInteger(revision) && revision > 0 ? revision : 1;
  const { visaContext } = getDefinitionPreviewAudience(prepared);
  if (visaContext) prepared.visaContext = visaContext;
  return { ok: true, definition: prepared, errors: [] };
}

export function getPreviewPageGroupKey(route) {
  const path = String(route || "").split("?")[0];
  if (path.includes("/main-applicant/")) return "main-applicant";
  if (path.includes("/spouse-partner/")) return "spouse-partner";
  if (/\/children\/[^/]+\/[^/]+$/.test(path)) return "children";
  if (/\/non-migrating\/[^/]+\/[^/]+$/.test(path)) return "non-migrating";
  if (path.includes("/family-sponsor/")) return "family-sponsor";
  if (path.includes("/relationships/")) return "relationships";
  if (path.includes("/all-applicants/")) return "all-applicants";
  return "shared";
}

/** Concrete route for a template page (`child-profile` / `member-profile`) and person. */
export function resolvePreviewPageRoute(route, profileId = null) {
  const path = String(route || "").split("?")[0];
  if (!profileId) return path;
  if (path.includes("/children/child-profile/")) {
    return path.replace("/children/child-profile/", `/children/${encodeURIComponent(profileId)}/`);
  }
  if (path.includes("/non-migrating/member-profile/")) {
    return path.replace("/non-migrating/member-profile/", `/non-migrating/${encodeURIComponent(profileId)}/`);
  }
  return path;
}

/**
 * Which sample person a page belongs to. Shared/all-applicant pages have no profile query.
 */
export function resolvePreviewNavigation({ pageRoute, people = [], preferredPersonId = null } = {}) {
  const groupKey = getPreviewPageGroupKey(pageRoute);
  const ids = (key) => (people || [])
    .filter((person) => person.groupKey === key)
    .map((person) => person.id);
  const preferredIsGroup = (key) => preferredPersonId && ids(key).includes(preferredPersonId);

  if (groupKey === "main-applicant") {
    return { groupKey, route: resolvePreviewPageRoute(pageRoute, PREVIEW_PERSON_IDS["main-applicant"]), profileId: PREVIEW_PERSON_IDS["main-applicant"] };
  }
  if (groupKey === "spouse-partner") {
    const profileId = preferredIsGroup("spouse-partner") ? preferredPersonId : (ids("spouse-partner")[0] || PREVIEW_PERSON_IDS["spouse-partner"]);
    return { groupKey, route: resolvePreviewPageRoute(pageRoute, profileId), profileId };
  }
  if (groupKey === "children") {
    const childIds = ids("children");
    const profileId = preferredIsGroup("children")
      ? preferredPersonId
      : (childIds[0] || PREVIEW_PERSON_IDS.children[0]);
    return { groupKey, route: resolvePreviewPageRoute(pageRoute, profileId), profileId };
  }
  if (groupKey === "non-migrating") {
    const profileId = ids("non-migrating")[0] || PREVIEW_PERSON_IDS["non-migrating"];
    return { groupKey, route: resolvePreviewPageRoute(pageRoute, profileId), profileId };
  }
  return { groupKey, route: resolvePreviewPageRoute(pageRoute), profileId: null };
}

export function createDefinitionPreviewMessage(definition, revision) {
  return { channel: PREVIEW_CHANNEL, type: PREVIEW_MESSAGE.DEFINITION, definition: { ...definition, revision } };
}

export function createNavigatePreviewMessage(route, profileId = null) {
  return {
    channel: PREVIEW_CHANNEL,
    type: PREVIEW_MESSAGE.NAVIGATE,
    route: String(route || "").split("?")[0],
    ...(profileId ? { profileId } : {}),
  };
}

export function createResetPreviewMessage(route) {
  return {
    channel: PREVIEW_CHANNEL,
    type: PREVIEW_MESSAGE.RESET,
    ...(route ? { route: String(route).split("?")[0] } : {}),
  };
}

/** Validate an inbound iframe message before trusting it. */
export function isTrustedPreviewEvent(event, { expectedOrigin, expectedSource } = {}) {
  if (!event || typeof event.origin !== "string") return false;
  if (!expectedOrigin || event.origin !== expectedOrigin) return false;
  if (!expectedSource || event.source !== expectedSource) return false;
  const data = event.data;
  return Boolean(data) && typeof data === "object" && data.channel === PREVIEW_CHANNEL && typeof data.type === "string";
}
