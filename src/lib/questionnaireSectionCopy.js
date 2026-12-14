/**
 * "Copy section to dependents": copy one Main Applicant section's configuration into
 * Spouse / Partner and Children as independent sections.
 *
 * Everything here works on questionnaire definitions only, so the Client Portal sidebar,
 * forms, navigation, progress and review follow automatically:
 *   - a new target section is created with `createCustomSection` (the existing navigation model);
 *   - an existing target section is replaced in place, keeping its id, route, section keys,
 *     completion key, storage metadata and matching fields' answer keys, so saved answers survive.
 *
 * Adaptations made for the destination:
 *   - `metadata.profileRole`, `scope` and the route are the destination group's;
 *   - existing fields keep their answer keys; new page-level keys are namespaced to the target
 *     section, including date parts, with conditions, prefill and validators rewritten together;
 *   - repeater popup fields have their own row scope; matching destination keys are retained and
 *     presentation columns and row validators follow those keys;
 *   - profile-sourced prefill rules now read the destination person's profile; static
 *     `is_main_applicant` style defaults are dropped;
 *   - CRM mappings that would write the main applicant's Contact, or would duplicate a shared
 *     matter field, become portal-only; `profile_record` mappings are kept when free.
 *
 * Copies are independent deep clones: editing the source later never changes a copy.
 */

import {
  NAVIGATION_GROUPS,
  createCustomSection,
  getGroupPages,
  getIncludedGroupKeys,
  getPageGroupKey,
  isDefinitionNavigation,
} from "./questionnaireNavigationModel.js";
import { isQuestionnaireDisplayItem } from "./questionnaireContentItems.js";

/**
 * Groups a Main Applicant section may be copied to. These are the applicant groups whose pages
 * are stored per person in the profile model. Other Family member pages use a fixed legacy
 * member model (details/passport/identity/…) and cannot hold an arbitrary copied section.
 */
export const DEPENDENT_SECTION_GROUP_KEYS = Object.freeze(["spouse-partner", "children"]);

const MAX_NODE_ID_LENGTH = 128;
const MAX_DATA_KEY_LENGTH = 256;

/** Page metadata that belongs to the source's built-in/legacy identity, never to a copy. */
const SOURCE_PAGE_METADATA_KEYS = new Set([
  "builtInPageId",
  "storagePath",
  "profileSection",
  "dynamicParity",
  "legacyCatalogVersion",
  "legacyCatalogBaseline",
  "answerLayout",
  "originalTitle",
  "originalDisplayTitle",
  "originalIntroBlocks",
  "titleTemplate",
  "titleIncludesPerson",
  "adminCompositePage",
  "adminNestedUnder",
  "adminHiddenInProposed",
  "navigationTitle",
  "hiddenAnswerKeys",
  "workflowPage",
  "removedQuestions",
  "removedAnswerKeys",
  "removedFollowUps",
  "renderer",
  "customSection",
  "profileRole",
]);

// These describe the destination's persisted answer contract, not the source configuration.
const DESTINATION_PAGE_METADATA_KEYS = [
  "builtInPageId", "storagePath", "profileSection", "answerLayout", "dynamicParity",
  "legacyCatalogVersion", "legacyCatalogBaseline", "customSection",
];
const COLLECTION_VALIDATION_RULES = new Set([
  "minimumRows", "minRowsWhenEquals", "rowsMustInclude", "residenceHistoryCoverage", "continuousHistoryCoverage",
]);

const MAIN_APPLICANT_TITLE_PREFIX = /^main applicant(?:['’]s)?\s*(?:[-–—:]\s*)?/i;

function cloneJson(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function normalizeTitle(value) {
  return String(value || "").trim().replace(/\s+/g, " ").toLowerCase();
}

function text(value) {
  return typeof value === "string" ? value : "";
}

/** Replace main-applicant wording tokens so a copy never shows the wrong person's name. */
function adaptTokens(value) {
  if (typeof value !== "string") return value;
  return value
    .replaceAll("{mainApplicantName}", "{profileName}")
    .replaceAll("{spouseName}", "{profileName}");
}

/** Title a copied section shows in the destination sidebar. */
export function getCopiedSectionTitle(page) {
  const original = text(page?.metadata?.originalTitle).trim();
  const raw = text(page?.title).trim() || original;
  const withoutPrefix = raw.replace(MAIN_APPLICANT_TITLE_PREFIX, "").trim();
  return withoutPrefix || raw || "Untitled section";
}

/** Only Main Applicant content sections running the dynamic renderer have editable, copyable structure. */
export function isCopyableMainApplicantSection(page) {
  if (!page) return false;
  if (getPageGroupKey(page) !== "main-applicant") return false;
  if (page.metadata?.workflowPage) return false;
  if (page.metadata?.renderer === "legacy") return false;
  return true;
}

function findCorrespondingSection(definition, groupKey, sourcePage, copyTitle) {
  const pages = getGroupPages(definition, groupKey);
  const copiedFromSource = pages.find((page) => page.metadata?.copiedFrom?.pageId === sourcePage.id);
  if (copiedFromSource) return copiedFromSource;
  // Labels are editable and differ between applicant roles. Built-in storage sections and
  // route suffixes are stable (including older definitions without profileSection metadata).
  if (sourcePage.metadata?.builtInPageId) {
    const corresponding = pages.find((page) => page.metadata?.builtInPageId && (
      (sourcePage.metadata.profileSection && page.metadata.profileSection === sourcePage.metadata.profileSection)
      || page.route?.split("/").at(-1) === sourcePage.route?.split("/").at(-1)
    ));
    if (corresponding) return corresponding;
  }
  const normalized = normalizeTitle(copyTitle);
  return pages.find((page) => normalizeTitle(page.title) === normalized
    || normalizeTitle(page.metadata?.originalTitle) === normalized) || null;
}

function isReplaceableSection(page) {
  return Boolean(page) && page.metadata?.renderer !== "legacy";
}

/**
 * Destination groups offered for a source section: only groups the questionnaire includes.
 * `existing` describes a section already in that group (`replaceable` is false for legacy pages).
 */
export function getSectionCopyTargets(definition, sourcePage) {
  if (!isCopyableMainApplicantSection(sourcePage)) return [];
  const included = new Set(getIncludedGroupKeys(definition));
  const copyTitle = getCopiedSectionTitle(sourcePage);
  return DEPENDENT_SECTION_GROUP_KEYS
    .filter((groupKey) => included.has(groupKey))
    .map((groupKey) => {
      const existing = findCorrespondingSection(definition, groupKey, sourcePage, copyTitle);
      return {
        groupKey,
        label: NAVIGATION_GROUPS[groupKey]?.label || groupKey,
        people: NAVIGATION_GROUPS[groupKey]?.people || "each dependent",
        existing: existing
          ? { id: existing.id, title: existing.title, replaceable: isReplaceableSection(existing) }
          : null,
      };
    });
}

function uniqueNodeId(takenIds, base, preferred) {
  if (preferred && !takenIds.has(preferred)) {
    takenIds.add(preferred);
    return preferred;
  }
  const slug = String(base || "question")
    .replace(/[^A-Za-z0-9_.:-]+/g, "-")
    .replace(/^[-_.:]+|[-_.:]+$/g, "")
    .slice(0, MAX_NODE_ID_LENGTH) || "question";
  let candidate = slug;
  let suffix = 2;
  while (takenIds.has(candidate)) {
    const tail = `-${suffix}`;
    candidate = `${slug.slice(0, MAX_NODE_ID_LENGTH - tail.length)}${tail}`;
    suffix += 1;
  }
  takenIds.add(candidate);
  return candidate;
}

function composeAnswerKey(sectionKey, sourceKey) {
  const prefix = String(sectionKey || "question").replace(/[^A-Za-z0-9_-]+/g, "_");
  let key = `${prefix}_${String(sourceKey || "answer").replace(/[^A-Za-z0-9_-]+/g, "_")}`;
  if (key.length > MAX_DATA_KEY_LENGTH) {
    key = `${prefix.slice(0, 80)}_${String(sourceKey).replace(/[^A-Za-z0-9_-]+/g, "_").slice(-(MAX_DATA_KEY_LENGTH - 82))}`;
  }
  key = key.replace(/^[-_]+|[-_]+$/g, "");
  if (!/^[A-Za-z0-9]/.test(key)) key = `q_${key}`;
  return key.slice(0, MAX_DATA_KEY_LENGTH).replace(/[-_]+$/g, "") || "answer";
}

function adaptCondition(condition, answerKeyMap) {
  if (!condition || typeof condition !== "object") return cloneJson(condition);
  if (condition.op === "anyOf" && Array.isArray(condition.value)) {
    return { ...cloneJson(condition), value: condition.value.map((nested) => adaptCondition(nested, answerKeyMap)) };
  }
  const next = cloneJson(condition);
  if (typeof next.field === "string" && answerKeyMap.has(next.field)) {
    next.field = answerKeyMap.get(next.field);
  }
  return next;
}

function adaptConditions(conditions, answerKeyMap) {
  return Array.isArray(conditions) ? conditions.map((condition) => adaptCondition(condition, answerKeyMap)) : conditions;
}

function mapNamedKey(value, answerKeyMap) {
  if (typeof value !== "string") return value;
  return answerKeyMap.get(value) || value;
}

function adaptValidation(validation, answerKeyMap, rowAnswerKeyMap) {
  if (!validation || typeof validation !== "object") return cloneJson(validation);
  const next = cloneJson(validation);
  if (Array.isArray(next.rules)) {
    next.rules = next.rules.map((rule) => {
      if (!rule || typeof rule !== "object") return rule;
      const keys = rowAnswerKeyMap && !COLLECTION_VALIDATION_RULES.has(rule.id) ? rowAnswerKeyMap : answerKeyMap;
      const adapted = { ...rule };
      if (adapted.field !== undefined) adapted.field = mapNamedKey(adapted.field, keys);
      if (adapted.config && typeof adapted.config === "object") {
        const config = { ...adapted.config };
        ["field", "fromField", "applicantField"].forEach((key) => {
          if (config[key] !== undefined) config[key] = mapNamedKey(config[key], keys);
        });
        ["fields", "fromFields", "toFields"].forEach((key) => {
          if (Array.isArray(config[key])) config[key] = config[key].map((entry) => mapNamedKey(entry, keys));
        });
        adapted.config = config;
      }
      return adapted;
    });
  }
  return next;
}

/**
 * A copied dependent section must never write the main applicant's Contact or claim a shared
 * matter field that the main applicant section already owns. Writing the dependent's own
 * Partner_Dependents record is kept when that destination is still free.
 */
function adaptCrmMapping(crm, usedDestinations) {
  if (!crm || typeof crm !== "object" || Array.isArray(crm)) return cloneJson(crm);
  const mode = crm.mode;
  if (mode !== "field") return cloneJson(crm);
  const target = crm.target;
  if (target === "profile_record" && crm.module === "Partner_Dependents" && crm.fieldApiName) {
    const key = `profile_record:${crm.profileRole || ""}:${crm.module}:${crm.fieldApiName}`;
    if (!usedDestinations.has(key)) {
      usedDestinations.add(key);
      return cloneJson(crm);
    }
  }
  const portalOnly = { mode: "portal_only", target: "portal_only" };
  if (crm.required === true) portalOnly.required = true;
  return portalOnly;
}

function adaptQuestionMetadata(metadata, context) {
  if (!metadata || typeof metadata !== "object") return metadata === undefined ? undefined : cloneJson(metadata);
  const fieldContext = Array.isArray(metadata.fields)
    ? createScopeContext(metadata.fields, context.reusedQuestion?.metadata?.fields || [], { ...context, inField: true })
    : null;
  const next = {};
  Object.entries(metadata).forEach(([key, value]) => {
    if (key.startsWith("original")) return;
    if (key === "crm") return;
    if (key === "fields") return;
    if (key === "validation") {
      next.validation = adaptValidation(value, context.answerKeyMap, fieldContext?.answerKeyMap);
      return;
    }
    if (key === "labelByValue" && value && typeof value === "object") {
      next[key] = { ...cloneJson(value), field: mapNamedKey(value.field, context.answerKeyMap) };
      return;
    }
    next[key] = cloneJson(value);
  });
  if (metadata.crm !== undefined) next.crm = adaptCrmMapping(metadata.crm, context.usedDestinations);
  if (fieldContext) {
    next.fields = metadata.fields.map((field) => adaptQuestion(field, fieldContext));
    if (Array.isArray(next.presentation?.columns)) {
      next.presentation.columns = next.presentation.columns.map((column) => ({
        ...column, key: mapNamedKey(column.key, fieldContext.answerKeyMap),
      }));
    }
  }
  return next;
}

// Follow-ups share their parent's storage; repeater fields have a separate scope per row.
function collectScopeQuestions(questions = [], collected = []) {
  questions.forEach((question) => {
    collected.push(question);
    collectScopeQuestions(question.followUps || [], collected);
  });
  return collected;
}

function datePartNames(question) {
  return question.parts || Object.fromEntries(["day", "month", "year"].map((part) => [part, `${question.answerKey}_${part}`]));
}

function storedKeys(question) {
  if (isQuestionnaireDisplayItem(question)) return [];
  return [question.answerKey, ...(question.type === "dateParts" ? Object.values(datePartNames(question)) : [])];
}

function collectReusedQuestions(sourceQuestions, targetQuestions, sourcePageId) {
  const reused = new Map();
  const used = new Set();
  const compatible = (source, target) => source.type === target.type
    && (source.type !== "repeater" || (source.metadata?.collection || "array") === (target.metadata?.collection || "array"));
  // Prefer recorded provenance; then match the stable keys on an existing, never-copied section.
  for (const byProvenance of [true, false]) {
    for (const source of sourceQuestions) {
      if (reused.has(source.id)) continue;
      const target = targetQuestions.find((candidate) => {
        if (used.has(candidate.id) || !compatible(source, candidate)) return false;
        const origin = candidate.metadata?.copySource;
        return byProvenance
          ? origin?.pageId === sourcePageId && (origin.questionId === source.id || (source.answerKey && origin.answerKey === source.answerKey))
          : source.answerKey && candidate.answerKey === source.answerKey;
      });
      if (target) {
        reused.set(source.id, target);
        used.add(target.id);
      }
    }
  }
  return reused;
}

function createScopeContext(sourceQuestions, targetQuestions, context) {
  const source = collectScopeQuestions(sourceQuestions);
  const target = collectScopeQuestions(targetQuestions);
  const reusedQuestions = collectReusedQuestions(source, target, context.sourcePageId);
  const answerKeyMap = buildAnswerKeyMap(source, target, reusedQuestions, context);
  return { ...context, reusedQuestions, answerKeyMap };
}

function withCopySource(metadata, context, sourceQuestion) {
  const next = metadata ? { ...metadata } : {};
  if (sourceQuestion?.id) {
    next.copySource = {
      pageId: context.sourcePageId,
      questionId: sourceQuestion.id,
      ...(sourceQuestion.answerKey ? { answerKey: sourceQuestion.answerKey } : {}),
      ...(context.inField ? { field: true } : {}),
    };
  }
  return Object.keys(next).length ? next : undefined;
}

function adaptIntroBlocks(introBlocks) {
  return (introBlocks || []).map((block) => {
    const next = cloneJson(block);
    if (typeof next.text === "string") next.text = adaptTokens(next.text);
    if (typeof next.lead === "string") next.lead = adaptTokens(next.lead);
    if (Array.isArray(next.items)) next.items = next.items.map((item) => adaptTokens(item));
    return next;
  });
}

function adaptQuestion(question, context) {
  const reused = context.reusedQuestions.get(question.id);
  const scopedContext = { ...context, reusedQuestion: reused };
  if (isQuestionnaireDisplayItem(question)) {
    const metadata = adaptQuestionMetadata(question.metadata, scopedContext);
    const next = {
      ...cloneJson(question),
      id: uniqueNodeId(context.takenIds, `${context.pageId}-${question.id}`, reused?.id),
    };
    delete next.answerKey;
    delete next.required;
    delete next.options;
    if (next.visibleIf) next.visibleIf = adaptConditions(next.visibleIf, context.answerKeyMap);
    if (next.visibleIf && !next.visibleIf.length) delete next.visibleIf;
    next.metadata = withCopySource(metadata, context, question);
    if (next.label) next.label = adaptTokens(next.label);
    return next;
  }

  const sourceKey = question.answerKey;
  const answerKey = context.answerKeyMap.get(sourceKey);
  const metadata = adaptQuestionMetadata(question.metadata, scopedContext);
  const next = {
    ...cloneJson(question),
    id: uniqueNodeId(
      context.takenIds,
      `${context.pageId}-${question.id || sourceKey}`,
      reused?.id,
    ),
    answerKey,
  };
  if (question.type === "dateParts") {
    next.parts = Object.fromEntries(Object.entries(datePartNames(question))
      .map(([part, key]) => [part, context.answerKeyMap.get(key)]));
  }
  if (next.label) next.label = adaptTokens(next.label);
  if (next.description) next.description = adaptTokens(next.description);
  if (next.placeholder) next.placeholder = adaptTokens(next.placeholder);
  if (next.visibleIf) next.visibleIf = adaptConditions(next.visibleIf, context.answerKeyMap);
  if (next.visibleIf && !next.visibleIf.length) delete next.visibleIf;
  if (next.followUps) next.followUps = next.followUps.map((followUp) => adaptQuestion(followUp, scopedContext));
  next.metadata = withCopySource(metadata, scopedContext, question);
  if (question.validation !== undefined) next.validation = adaptValidation(question.validation, context.answerKeyMap);
  return next;
}

function adaptPrefill(prefill, answerKeyMap) {
  if (!Array.isArray(prefill)) return undefined;
  const rules = [];
  prefill.forEach((rule) => {
    if (!rule || typeof rule !== "object" || !answerKeyMap.has(rule.answerKey)) return;
    const mainApplicantIdentity = /main_?applicant/i.test(`${rule.answerKey} ${rule.field || ""}`);
    if (mainApplicantIdentity && Object.prototype.hasOwnProperty.call(rule, "value")) return;
    const next = { ...cloneJson(rule), answerKey: answerKeyMap.get(rule.answerKey) };
    if (typeof next.field === "string") next.field = adaptTokens(next.field);
    rules.push(next);
  });
  return rules.length ? rules : undefined;
}

function buildPageMetadata(sourcePage, targetPage, { answerKeyMap, profileRole }) {
  const metadata = {};
  Object.entries(sourcePage.metadata || {}).forEach(([key, value]) => {
    if (key.startsWith("original") || SOURCE_PAGE_METADATA_KEYS.has(key)) return;
    if (key === "prefill") return;
    metadata[key] = cloneJson(value);
  });
  const prefill = adaptPrefill(sourcePage.metadata?.prefill, answerKeyMap);
  if (prefill) metadata.prefill = prefill;
  metadata.renderer = "dynamic";
  metadata.profileRole = profileRole;
  DESTINATION_PAGE_METADATA_KEYS.forEach((key) => {
    if (Object.prototype.hasOwnProperty.call(targetPage.metadata || {}, key)) {
      metadata[key] = cloneJson(targetPage.metadata[key]);
    }
  });
  return metadata;
}

function buildAnswerKeyMap(sourceQuestions, targetQuestions, reusedQuestions, { sectionKey, inField }) {
  // Removed/unmatched destination questions still have saved answers. New fields may not claim them.
  const used = new Set(targetQuestions.flatMap(storedKeys));
  const map = new Map();
  sourceQuestions.forEach((question) => {
    const reused = reusedQuestions.get(question.id);
    if (!reused?.answerKey) return;
    map.set(question.answerKey, reused.answerKey);
    if (question.type === "dateParts") {
      const targetParts = datePartNames(reused);
      Object.entries(datePartNames(question)).forEach(([part, key]) => map.set(key, targetParts[part]));
    }
  });
  const allocate = (base) => {
    let candidate = base;
    let suffix = 2;
    while (used.has(candidate)) {
      const tail = `_${suffix}`;
      candidate = `${base.slice(0, MAX_DATA_KEY_LENGTH - tail.length)}${tail}`;
      suffix += 1;
    }
    used.add(candidate);
    return candidate;
  };
  sourceQuestions.forEach((question) => {
    if (isQuestionnaireDisplayItem(question) || map.has(question.answerKey)) return;
    const sourceKey = question.answerKey;
    const answerKey = allocate(inField ? sourceKey : composeAnswerKey(sectionKey, sourceKey));
    map.set(sourceKey, answerKey);
    if (question.type === "dateParts") {
      Object.entries(datePartNames(question)).forEach(([part, key]) => {
        const base = key === `${sourceKey}_${part}`
          ? `${answerKey}_${part}`
          : inField ? key : composeAnswerKey(sectionKey, key);
        map.set(key, allocate(base));
      });
    }
  });
  return map;
}

function collectDefinitionQuestionIds(definition, excludePageId = null) {
  const ids = new Set();
  const walk = (questions) => {
    (questions || []).forEach((question) => {
      if (question?.id) ids.add(question.id);
      walk(question.followUps);
      walk(question.metadata?.fields);
    });
  };
  (definition?.pages || [])
    .filter((page) => page.id !== excludePageId)
    .forEach((page) => walk(page.questions));
  return ids;
}

function collectCrmDestinations(definition, groupKey, excludePageId) {
  const destinations = new Set();
  const walk = (questions) => {
    (questions || []).forEach((question) => {
      const crm = question.metadata?.crm;
      if (crm && crm.mode === "field" && crm.target === "profile_record" && crm.fieldApiName) {
        destinations.add(`profile_record:${crm.profileRole || ""}:${crm.module}:${crm.fieldApiName}`);
      }
      walk(question.followUps);
    });
  };
  getGroupPages(definition, groupKey)
    .filter((page) => page.id !== excludePageId)
    .forEach((page) => walk(page.questions));
  return destinations;
}

function buildCopiedSection(sourcePage, targetPage, {
  groupKey,
  copyTitle,
  takenIds,
  usedDestinations,
}) {
  const profileRole = NAVIGATION_GROUPS[groupKey]?.profileRole;
  const context = createScopeContext(sourcePage.questions || [], targetPage.questions || [], {
    sourcePageId: sourcePage.id,
    pageId: targetPage.id,
    sectionKey: targetPage.sectionKey,
    takenIds,
    usedDestinations,
    inField: false,
  });
  const questions = (sourcePage.questions || []).map((question) => adaptQuestion(question, context));
  const metadata = buildPageMetadata(sourcePage, targetPage, { answerKeyMap: context.answerKeyMap, profileRole });
  metadata.copiedFrom = {
    pageId: sourcePage.id,
    title: sourcePage.title,
    groupKey: getPageGroupKey(sourcePage),
  };
  return {
    ...targetPage,
    title: copyTitle,
    scope: NAVIGATION_GROUPS[groupKey]?.scope || targetPage.scope,
    introBlocks: adaptIntroBlocks(sourcePage.introBlocks),
    questions,
    metadata,
  };
}

/**
 * Copy a Main Applicant section to one or more dependent groups.
 *
 * @param {object} definition
 * @param {{
 *   sourcePageId: string,
 *   targetGroupKeys: string[],
 *   replacePageIds?: string[],
 *   builtInRoutes?: Array<{href: string}>,
 * }} options
 * @returns {{
 *   definition: object,
 *   copied: Array<{ groupKey: string, groupLabel: string, pageId: string, title: string, replaced: boolean }>,
 * }}
 */
export function copySectionToDependents(definition, {
  sourcePageId,
  targetGroupKeys = [],
  replacePageIds = [],
  builtInRoutes = [],
} = {}) {
  const sourcePage = (definition?.pages || []).find((page) => page.id === sourcePageId);
  if (!sourcePage) throw new Error("Choose a Main Applicant section to copy.");
  if (!isCopyableMainApplicantSection(sourcePage)) {
    throw new Error("Only dynamic Main Applicant content sections can be copied. Built-in legacy sections keep their original answer structure until parity is certified.");
  }

  const requested = DEPENDENT_SECTION_GROUP_KEYS.filter((groupKey) => targetGroupKeys.includes(groupKey));
  if (!requested.length) throw new Error("Choose at least one dependent group.");

  const included = new Set(getIncludedGroupKeys(definition));
  if (isDefinitionNavigation(definition)) {
    const excluded = requested.filter((groupKey) => !included.has(groupKey));
    if (excluded.length) {
      throw new Error(`Cannot copy to ${excluded.map((key) => NAVIGATION_GROUPS[key]?.label || key).join(", ")} because ${excluded.length === 1 ? "that group is" : "those groups are"} not included in this questionnaire.`);
    }
  }

  const replaceIds = new Set(replacePageIds);
  const copyTitle = getCopiedSectionTitle(sourcePage);
  const operations = requested.map((groupKey) => {
    const existing = findCorrespondingSection(definition, groupKey, sourcePage, copyTitle);
    if (!existing) return { groupKey, kind: "create" };
    if (!isReplaceableSection(existing)) {
      throw new Error(`${NAVIGATION_GROUPS[groupKey]?.label || groupKey} already has the built-in section “${existing.title}”. Built-in sections keep their original answer structure until parity is certified, so it cannot be replaced.`);
    }
    if (!replaceIds.has(existing.id)) {
      throw new Error(`${NAVIGATION_GROUPS[groupKey]?.label || groupKey} already has “${existing.title}”. Confirm replacing its configuration to continue.`);
    }
    return { groupKey, kind: "replace", existingId: existing.id };
  });

  let next = definition;
  const copied = [];
  operations.forEach((operation) => {
    const groupKey = operation.groupKey;
    const groupLabel = NAVIGATION_GROUPS[groupKey]?.label || groupKey;
    const takenIds = collectDefinitionQuestionIds(next, operation.kind === "replace" ? operation.existingId : null);
    const usedDestinations = collectCrmDestinations(next, groupKey, operation.kind === "replace" ? operation.existingId : null);

    let targetPage;
    if (operation.kind === "replace") {
      targetPage = next.pages.find((page) => page.id === operation.existingId);
    } else {
      const created = createCustomSection(next, { title: copyTitle, groupKey, builtInRoutes });
      next = created.definition;
      targetPage = created.page;
    }

    const section = buildCopiedSection(sourcePage, targetPage, {
      groupKey,
      copyTitle,
      takenIds,
      usedDestinations,
    });
    next = {
      ...next,
      pages: next.pages.map((page) => (page.id === targetPage.id ? section : page)),
    };
    copied.push({
      groupKey,
      groupLabel,
      pageId: section.id,
      title: section.title,
      replaced: operation.kind === "replace",
    });
  });

  return { definition: next, copied };
}

/** Human-readable success message naming the destination sections. */
export function describeSectionCopyResult(copied) {
  if (!copied?.length) return "";
  const destinations = copied.map((item) => `${item.groupLabel} › ${item.title}${item.replaced ? " (replaced)" : ""}`);
  return `Copied the section to ${destinations.join(", ")}. Changes are unsaved; use Save changes to keep them.`;
}
