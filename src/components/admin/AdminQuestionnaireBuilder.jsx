"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowDown,
  ArrowUp,
  Braces,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  CircleAlert,
  Copy,
  Ellipsis,
  Eye,
  FileText,
  FileJson,
  GitBranch,
  GripVertical,
  Heading,
  LayoutGrid,
  Layers3,
  List,
  Loader2,
  LockKeyhole,
  Pencil,
  Pilcrow,
  Plus,
  History,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  Settings2,
  Trash2,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";
import { useMatterData } from "@/components/matter/MatterDataContext";
import MatterTabLoadingState from "@/components/matter/MatterTabLoadingState";
import { QuestionnaireClientPreview } from "@/components/admin/QuestionnaireClientPreview";
import { PREVIEW_PERSON_IDS } from "@/lib/questionnairePreviewAdmin";
import { getRegisteredQuestionnaireRoutes } from "@/lib/routes";
import { temporaryWork482Definition } from "@/lib/questionnaireStarterTemplates";
import { questionnaireBuiltInTemplates } from "@/lib/questionnaireBuiltIns";
import { completeAdminQuestionnairePages } from "@/lib/questionnaireAdminCoverage";
import { hydrateLegacyQuestionnaireDefinition } from "@/lib/questionnaireLegacyProtection";
import { createQuestionnaireDraft, createQuestionnaireDraftForMatterType } from "@/lib/questionnaireDrafts";
import {
  getQuestionnairePageGroupKey,
  groupQuestionnairePages,
} from "@/lib/questionnairePageGroups";
import {
  CRM_CLEAR_POLICIES,
  CRM_MAPPING_MODES,
  compatibleTransformsFor,
  listCrmCatalogFields,
  moduleForCrmTarget,
} from "@/lib/crmFieldCatalog";
import { getCrmCoverageSummary, normalizeCrmMapping } from "@/lib/questionnaireCrmContract";
import {
  describeClientCondition,
  getClientQuestionnairePresentation,
} from "@/lib/questionnaireClientPresentation";
import { isDisplayEntry } from "@/lib/questionnaireClientPresentation";
import { isQuestionnaireDisplayItem, QUESTIONNAIRE_DISPLAY_TYPE_LABELS } from "@/lib/questionnaireContentItems";
import {
  buildConditionalForest,
  descendantNodes,
  followUpInsertIndex,
  getAnswerBranches,
  indexAfter,
  moveItemBlock,
  nodeBranchPosition,
  nodeForQuestion,
  nodeQuestionIds,
  rootNodeOf,
  ruleAnswerValues,
} from "@/lib/questionnaireConditionalBranches";
import {
  columnsFor,
  planQuestionDeletion,
  prefillRulesFor,
  removeFieldsFromRepeater,
  removeQuestionsFromPage,
  singleQuestionNode,
} from "@/lib/questionnaireQuestionDeletion";
import {
  buildQuestionnaireSidebar,
  getReorderableSidebarPages,
  moveSidebarSection as moveQuestionnaireSidebarSection,
  reorderSidebarSection,
} from "@/lib/questionnaireNavigation";
import {
  NAVIGATION_GROUPS,
  SELECTABLE_GROUP_KEYS,
  createCustomSection,
  enableDefinitionNavigation,
  getGroupPages,
  getIncludedGroupKeys,
  getPageGroupKey as getNavigationGroupKey,
  isDefinitionNavigation,
  moveGroup,
  reorderGroup,
  setGroupIncluded,
} from "@/lib/questionnaireNavigationModel";
import {
  DragHandle,
  FieldOrderList,
  NewSectionDialog,
  CopySectionToDependentsDialog,
  QuestionnaireStructurePanel,
  ReorderButtons,
  useDragReorder,
} from "@/components/admin/QuestionnaireStructureControls";
import {
  copySectionToDependents,
  describeSectionCopyResult,
  getCopiedSectionTitle,
  getSectionCopyTargets,
  isCopyableMainApplicantSection,
} from "@/lib/questionnaireSectionCopy";
import { useDialogs } from "@/components/ui/confirm-dialog";
import { PublishReviewDialog } from "@/components/admin/PublishReviewDialog";
import { QuestionnaireVersionHistory } from "@/components/admin/QuestionnaireVersionHistory";
import { compareQuestionnaires } from "@/lib/questionnaireChangeSummary";
import { describeBuilderError } from "@/lib/questionnaireFriendlyErrors";
import { findLiveDefinitionForAudience } from "@/lib/questionnairePublications";

const QUESTION_TYPES = [
  ["text", "Short text"],
  ["textarea", "Long text"],
  ["yesNo", "Yes / No"],
  ["radio", "Radio choices"],
  ["select", "Dropdown"],
  ["checkbox", "Checkbox"],
  ["dateParts", "Date (day / month / year)"],
  ["repeater", "Table where clients add rows"],
];

const CONDITION_OPERATORS = [
  ["equals", "Equals"],
  ["notEquals", "Does not equal"],
  ["in", "Is one of"],
  ["notIn", "Is not one of"],
  ["exists", "Has an answer"],
  ["notExists", "Has no answer"],
];

const CRM_QUESTIONNAIRE_MATTER_TYPES = [
  { value: "820", label: "Partner Visa (Subclass 820)", visaType: "partner", visaContexts: [] },
  { value: "801", label: "Partner Visa (Subclass 801)", visaType: "partner", visaContexts: [] },
  { value: "482", label: "Skills in Demand (Subclass 482)", visaType: "temporary-work", visaContexts: ["482"] },
  { value: "866", label: "Protection Visa (Subclass 866)", visaType: "protection", visaContexts: [] },
  { value: "309", label: "Partner Visa (Subclass 309)", visaType: "partner", visaContexts: [] },
  { value: "100", label: "Partner Visa (Subclass 100)", visaType: "partner", visaContexts: [] },
  { value: "186", label: "Employer Nomination Visa (Subclass 186)", visaType: "temporary-work", visaContexts: ["186"] },
];

const STATUS_STYLES = {
  active: "border-emerald-200 bg-emerald-50 text-emerald-700",
  draft: "border-amber-200 bg-amber-50 text-amber-700",
  archived: "border-slate-200 bg-slate-100 text-slate-600",
  template: "border-sky-200 bg-sky-50 text-sky-700",
};

const inputClassName = "h-10 border-[#d7e4de] bg-white text-[#17372e]";
const selectClassName =
  "h-10 w-full rounded-md border border-[#d7e4de] bg-white px-3 text-sm text-[#17372e] outline-none transition focus:border-[#4F726B] focus:ring-2 focus:ring-[#4F726B]/15 disabled:cursor-not-allowed disabled:bg-[#f3f6f4] disabled:text-[#80928b]";
const RESERVED_WORKFLOW_ROUTE = /\/submit$/;
const BUILDER_LAYOUTS = {
  CURRENT: "current",
  PROPOSED: "proposed",
};

function normalizeBuilderLayout(value) {
  return value === BUILDER_LAYOUTS.PROPOSED
    ? BUILDER_LAYOUTS.PROPOSED
    : BUILDER_LAYOUTS.CURRENT;
}

function getRouteScope(route) {
  return /^\/intake\/(?:temporary-work|partner|protection)\/(?:main-applicant|spouse-partner|children\/[^/]+|non-migrating\/[^/]+)\//.test(route)
    ? "profile"
    : "shared";
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function slugify(value, fallback = "item") {
  const slug = String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return slug || fallback;
}

function uniqueId(existingIds, base) {
  const normalizedBase = slugify(base);
  if (!existingIds.has(normalizedBase)) return normalizedBase;

  let suffix = 2;
  while (existingIds.has(`${normalizedBase}-${suffix}`)) suffix += 1;
  return `${normalizedBase}-${suffix}`;
}

function normalizeQuestion(question = {}, index = 0) {
  if (isQuestionnaireDisplayItem(question)) {
    // Headings and explanatory text never get answer fields (answerKey, required, options).
    const { answerKey: _answerKey, required: _required, options: _options, followUps: _followUps, ...item } = question;
    return { ...item, id: String(question.id || `${question.type}-${index + 1}`), label: String(question.label || "") };
  }
  const id = String(question.id || question.answerKey || `question-${index + 1}`);
  return {
    ...question,
    id,
    answerKey: String(question.answerKey || id).replace(/-/g, "_"),
    label: String(question.label || "Untitled question"),
    type: String(question.type || "text"),
    required: Boolean(question.required),
    ...(Array.isArray(question.options)
      ? {
          options: question.options.map((option, optionIndex) => ({
            ...option,
            value: String(option?.value ?? `option_${optionIndex + 1}`),
            label: String(option?.label ?? option?.value ?? `Option ${optionIndex + 1}`),
          })),
        }
      : {}),
    ...(Array.isArray(question.followUps)
      ? {
          followUps: question.followUps.map((followUp, followUpIndex) =>
            normalizeQuestion(followUp, followUpIndex)
          ),
        }
      : {}),
  };
}

function normalizePage(page = {}, index = 0) {
  const id = String(page.id || `page-${index + 1}`);
  const normalized = {
    ...page,
    id,
    title: String(page.title || "Untitled page"),
    route: String(page.route || ""),
    sectionKey: String(page.sectionKey || id.replace(/-/g, "_")),
    completionKey: String(page.completionKey || ""),
    scope: page.scope === "profile" ? "profile" : "shared",
    order: Number.isFinite(Number(page.order)) ? Number(page.order) : (index + 1) * 10,
    introBlocks: Array.isArray(page.introBlocks) ? page.introBlocks : [],
    questions: Array.isArray(page.questions)
      ? page.questions.map((question, questionIndex) => normalizeQuestion(question, questionIndex))
      : [],
  };
  delete normalized.createdAt;
  delete normalized.createdBy;
  delete normalized.updatedAt;
  delete normalized.updatedBy;
  return normalized;
}

function normalizeDefinition(definition = {}) {
  const legacyContext = definition.visaContext ? [String(definition.visaContext)] : [];
  const visaContexts = Array.isArray(definition.visaContexts)
    ? definition.visaContexts.map(String).map((value) => value.trim()).filter(Boolean)
    : legacyContext;
  const normalized = {
    ...definition,
    schemaVersion: Number.isFinite(Number(definition.schemaVersion))
      ? Number(definition.schemaVersion)
      : 1,
    id: String(definition.id || ""),
    title: String(definition.title || "Untitled questionnaire"),
    version: String(definition.version || "1.0.0"),
    visaType: String(definition.visaType || "temporary-work"),
    visaContexts: [...new Set(visaContexts)],
    status: ["draft", "active", "archived"].includes(String(definition.status || "draft").toLowerCase())
      ? String(definition.status || "draft").toLowerCase()
      : "draft",
    revision: Number.isInteger(Number(definition.revision)) ? Number(definition.revision) : 0,
    pages: Array.isArray(definition.pages)
      ? definition.pages.map((page, pageIndex) => normalizePage(page, pageIndex))
      : [],
  };
  if (visaContexts.length === 1) normalized.visaContext = visaContexts[0];
  else delete normalized.visaContext;
  delete normalized.pageCount;
  delete normalized.questionCount;
  return normalized;
}

function collectQuestionMachineKeys(questions, ids, answerKeys) {
  (questions || []).forEach((question) => {
    if (question.id) ids.add(question.id);
    if (question.answerKey) answerKeys.add(question.answerKey);
    collectQuestionMachineKeys(question.followUps, ids, answerKeys);
    collectQuestionMachineKeys(question.metadata?.fields, ids, answerKeys);
  });
}

function flattenQuestions(questions, flattened = []) {
  (questions || []).forEach((question) => {
    flattened.push(question);
    flattenQuestions(question.followUps, flattened);
  });
  return flattened;
}

function updateQuestionTree(questions = [], questionId, updater) {
  return questions.map((question) => {
    let nextQuestion = question.id === questionId ? updater(question) : question;

    if (nextQuestion.followUps?.length) {
      nextQuestion = {
        ...nextQuestion,
        followUps: updateQuestionTree(nextQuestion.followUps, questionId, updater),
      };
    }
    if (nextQuestion.metadata?.fields?.length) {
      nextQuestion = {
        ...nextQuestion,
        metadata: {
          ...nextQuestion.metadata,
          fields: updateQuestionTree(nextQuestion.metadata.fields, questionId, updater),
        },
      };
    }

    return nextQuestion;
  });
}

const DEFAULT_YES_NO_OPTIONS = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
];

function getQuestionOptions(question) {
  if (Array.isArray(question?.options) && question.options.length) return question.options;
  return question?.type === "yesNo" ? DEFAULT_YES_NO_OPTIONS : [];
}

function makeChoiceValue() {
  const token = globalThis.crypto?.randomUUID?.()
    || `${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`;
  return `choice_${token.replace(/[^a-z0-9_]/gi, "").toLowerCase()}`;
}

function conditionIncludesValue(condition, value) {
  if (["exists", "notExists"].includes(condition?.op)) return false;
  return Array.isArray(condition?.value)
    ? condition.value.includes(value)
    : condition?.value === value;
}

/** Individual rules, including those inside "anyOf" groups. */
function conditionLeaves(conditions) {
  return (conditions || []).flatMap((condition) => condition?.op === "anyOf" && Array.isArray(condition.value) ? condition.value : [condition]);
}

function findChoiceDependents(questions, answerKey, value, matches = []) {
  (questions || []).forEach((question) => {
    if (conditionLeaves(question.visibleIf).some(
      (condition) => condition.field === answerKey && conditionIncludesValue(condition, value)
    )) {
      matches.push(question.label || "another question");
    }
    findChoiceDependents(question.followUps, answerKey, value, matches);
    findChoiceDependents(question.metadata?.fields, answerKey, value, matches);
  });
  return [...new Set(matches)];
}

function promotePageForStructure(page) {
  if (page?.metadata?.renderer !== "legacy") return page;
  return {
    ...page,
    metadata: {
      ...page.metadata,
      renderer: "dynamic",
    },
  };
}

/** "anyOf" display rules (shown when any nested rule matches) are edited in Advanced JSON. */
function AnyOfConditionNotice({ condition }) {
  const rules = (condition?.value || []).map((nested) => {
    const value = Array.isArray(nested?.value) ? nested.value.join(", ") : nested?.value;
    return `${nested?.field || "?"} ${nested?.op || ""}${value === undefined ? "" : ` ${value}`}`;
  });
  return (
    <div className="rounded-lg border border-[#d6e4dd] bg-[#f4f8f6] px-4 py-3 text-sm text-[#38564b]" data-testid="any-of-condition">
      <p className="font-semibold">Shown when any of these rules match</p>
      <ul className="mt-1 list-disc pl-5">{rules.map((rule) => <li key={rule}>{rule}</li>)}</ul>
      <p className="mt-2 text-xs text-[#60786f]">Edit these rules in Advanced JSON.</p>
    </div>
  );
}

function builtInLegacyStructureIsLocked(page) {
  return page?.metadata?.renderer === "legacy"
    && Boolean(page.metadata?.builtInPageId);
}

function isProposedAdminPageVisible(page) {
  return !page?.metadata?.adminHiddenInProposed;
}

function parseBooleanConditionValue(value) {
  if (typeof value === "boolean") return value;
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  if (normalized === "true") return true;
  if (normalized === "false") return false;
  return null;
}

function normalizeConditionForSource(condition, sourceQuestion) {
  const normalized = { ...condition };
  if (["exists", "notExists"].includes(normalized.op)) {
    delete normalized.value;
    return normalized;
  }

  if (["in", "notIn"].includes(normalized.op)) {
    const rawValues = Array.isArray(normalized.value) ? normalized.value : [normalized.value];
    if (sourceQuestion?.type !== "checkbox") {
      normalized.value = rawValues.filter((value) => value !== undefined && value !== "");
      return normalized;
    }
    const booleanValues = rawValues
      .map(parseBooleanConditionValue)
      .filter((value) => value !== null);
    normalized.value = booleanValues.length ? [...new Set(booleanValues)] : [true];
    return normalized;
  }

  const rawValue = Array.isArray(normalized.value) ? normalized.value[0] : normalized.value;
  normalized.value = sourceQuestion?.type === "checkbox"
    ? parseBooleanConditionValue(rawValue) ?? true
    : rawValue ?? "";
  return normalized;
}

function getCheckboxConditionEditorValue(condition) {
  if (["in", "notIn"].includes(condition?.op)) {
    if (!Array.isArray(condition?.value) || condition.value.some((value) => typeof value !== "boolean")) {
      return "";
    }
    const values = new Set(condition.value);
    if (values.has(true) && values.has(false)) return "both";
    if (values.has(true)) return "true";
    if (values.has(false)) return "false";
    return "";
  }
  return typeof condition?.value === "boolean" ? String(condition.value) : "";
}

function getDefinitionsFromResponse(payload) {
  const candidates = [
    payload?.definitions,
    payload?.data?.definitions,
    Array.isArray(payload?.data) ? payload.data : null,
  ];
  return candidates.find(Array.isArray) || [];
}

function getDefinitionFromResponse(payload) {
  const candidates = [payload?.definition, payload?.data?.definition, payload?.data];
  return candidates.find(
    (candidate) => candidate && typeof candidate === "object" && !Array.isArray(candidate)
  );
}

function questionnaireAudienceKey(definition) {
  const contexts = Array.isArray(definition?.visaContexts)
    ? definition.visaContexts
    : definition?.visaContext
      ? [definition.visaContext]
      : [];
  return `${definition?.visaType || ""}|${[...contexts].sort().join(",")}`;
}

function getMatterTypeOption(value) {
  return CRM_QUESTIONNAIRE_MATTER_TYPES.find((option) => option.value === String(value || ""));
}

function getDefinitionMatterTypeOption(definition) {
  const contexts = Array.isArray(definition?.visaContexts)
    ? definition.visaContexts.map(String)
    : definition?.visaContext
      ? [String(definition.visaContext)]
      : [];
  if (definition?.visaType === "temporary-work") {
    return getMatterTypeOption(contexts.includes("186") ? "186" : "482");
  }
  if (definition?.visaType === "protection") return getMatterTypeOption("866");
  if (definition?.visaType === "partner") return getMatterTypeOption("820");
  return null;
}

function definitionMatchesMatterType(definition, matterType) {
  if (!matterType || definition?.visaType !== matterType.visaType) return false;
  if (matterType.visaType !== "temporary-work") return true;
  const contexts = Array.isArray(definition?.visaContexts)
    ? definition.visaContexts.map(String)
    : definition?.visaContext
      ? [String(definition.visaContext)]
      : [];
  return contexts.includes(matterType.value);
}

function getApplicationMatterTypeOption(application) {
  const description = [
    application?.type,
    application?.visaType,
    application?.visaTypeCode,
    application?.visaContext,
    application?.reference,
    application?.Deal_Name,
    application?.Visa_Type,
  ].filter(Boolean).join(" ").toLowerCase();
  if (/\b309\b/.test(description)) return getMatterTypeOption("309");
  if (/\b820\b/.test(description)) return getMatterTypeOption("820");
  if (/\b866\b/.test(description) || description.includes("protection")) return getMatterTypeOption("866");
  if (/\b186\b/.test(description) || description.includes("employer nomination")) return getMatterTypeOption("186");
  if (
    /\b482\b/.test(description)
    || description.includes("skills in demand")
    || description.includes("temporary work")
    || description.includes("temporary skill")
  ) {
    return getMatterTypeOption("482");
  }
  if (description.includes("partner")) return getMatterTypeOption("820");
  return null;
}

function definitionUpdatedAt(definition) {
  return Date.parse(definition?.updatedAt || definition?.createdAt || "") || 0;
}

function getOwnerQuestionnaires(definitions) {
  const currentActiveByAudience = new Map();
  const tests = [];
  const backups = [];
  definitions.forEach((candidate) => {
    if (!candidate) return;
    if (candidate.status === "archived") {
      backups.push(candidate);
      return;
    }
    if (candidate.status !== "active") {
      tests.push(candidate);
      return;
    }
    const audienceKey = questionnaireAudienceKey(candidate);
    const current = currentActiveByAudience.get(audienceKey);
    if (!current || definitionUpdatedAt(candidate) > definitionUpdatedAt(current)) {
      currentActiveByAudience.set(audienceKey, candidate);
    }
  });

  const statusOrder = { active: 0, draft: 1, archived: 2 };
  return [...currentActiveByAudience.values(), ...tests, ...backups]
    .sort((left, right) =>
      (statusOrder[left.status] ?? 3) - (statusOrder[right.status] ?? 3) ||
      definitionUpdatedAt(right) - definitionUpdatedAt(left) ||
      String(left?.title || left?.id || "").localeCompare(String(right?.title || right?.id || ""))
    );
}

function getEmbeddedQuestionnaireCatalog(definitions) {
  const ownerQuestionnaires = getOwnerQuestionnaires(definitions);
  const supportedAudiences = new Set(
    questionnaireBuiltInTemplates.map(questionnaireAudienceKey)
  );
  const savedEntries = ownerQuestionnaires
    .filter((definition) => supportedAudiences.has(questionnaireAudienceKey(definition)))
    .map((definition) => ({
      audienceKey: questionnaireAudienceKey(definition),
      definition,
      source: "saved",
    }));
  const activeAudiences = new Set(
    ownerQuestionnaires
      .filter((definition) => definition.status === "active")
      .map(questionnaireAudienceKey)
  );
  const fallbackEntries = questionnaireBuiltInTemplates
    .filter((template) => !activeAudiences.has(questionnaireAudienceKey(template)))
    .map((template) => ({
      audienceKey: questionnaireAudienceKey(template),
      definition: template,
      source: "builtIn",
    }));

  return [...savedEntries, ...fallbackEntries].sort((left, right) =>
    Number(right.definition.status === "active") - Number(left.definition.status === "active") ||
    definitionUpdatedAt(right.definition) - definitionUpdatedAt(left.definition) ||
    String(left.definition.title || "").localeCompare(String(right.definition.title || ""))
  );
}

function getErrorMessage(payload, fallback) {
  const details = payload?.details;
  if (Array.isArray(details) && details.length) return `${payload?.error || fallback}: ${details.join("; ")}`;
  if (typeof details === "string" && details) return `${payload?.error || fallback}: ${details}`;
  return payload?.error || payload?.message || fallback;
}

async function apiRequest(url, options = {}) {
  const isRead = ["GET", "HEAD"].includes((options.method || "GET").toUpperCase());
  const readTimeout = isRead ? AbortSignal.timeout(15_000) : undefined;
  let response;
  let raw;
  try {
    response = await fetch(url, {
      cache: "no-store",
      ...options,
      ...(readTimeout ? { signal: readTimeout } : {}),
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...options.headers,
      },
    });
    raw = await response.text();
  } catch (requestError) {
    if (readTimeout?.aborted) {
      throw new Error("The server took too long to respond. Try Refresh again.");
    }
    throw requestError;
  }
  let payload = {};

  if (raw) {
    try {
      payload = JSON.parse(raw);
    } catch {
      payload = { error: raw };
    }
  }

  if (!response.ok || payload?.success === false) {
    const error = new Error(getErrorMessage(payload, `Request failed (${response.status})`));
    error.status = response.status;
    error.payload = payload;
    throw error;
  }

  return payload;
}

async function fetchDefinition(id) {
  const payload = await apiRequest(`/api/questionnaire-definitions/${encodeURIComponent(id)}`);
  const definition = getDefinitionFromResponse(payload);
  if (!definition) throw new Error("The questionnaire API returned no definition.");
  return prepareDefinition(definition);
}

function prepareDefinition(definition) {
  return normalizeDefinition(
    completeAdminQuestionnairePages(hydrateLegacyQuestionnaireDefinition(definition))
  );
}

function countQuestions(questions = []) {
  return questions.reduce(
    (total, question) => total + (isQuestionnaireDisplayItem(question) ? 0 : 1) + countQuestions(question?.followUps || []) + countQuestions(question?.metadata?.fields || []),
    0
  );
}

function flattenFollowUps(questions = [], depth = 1) {
  return questions.flatMap((question) => [
    { question, depth },
    ...flattenFollowUps(question.followUps || [], depth + 1),
  ]);
}

function definitionCounts(definition) {
  const pages = Array.isArray(definition?.pages) ? definition.pages : [];
  const pageCount = Number.isFinite(Number(definition?.pageCount))
    ? Number(definition.pageCount)
    : pages.length;
  const questionCount = Number.isFinite(Number(definition?.questionCount))
    ? Number(definition.questionCount)
    : pages.reduce((total, page) => total + countQuestions(page.questions || []), 0);
  return { pageCount, questionCount };
}

function getRegisteredRoutes(definition) {
  return getRegisteredQuestionnaireRoutes(
    definition?.visaType,
    definition?.visaContexts?.length
      ? definition.visaContexts
      : definition?.visaContext
        ? [definition.visaContext]
        : []
  ).filter((route) =>
        route?.href?.startsWith("/intake/") && !RESERVED_WORKFLOW_ROUTE.test(route.href)
      );
}

function audienceLabel(definition) {
  const contexts = Array.isArray(definition?.visaContexts)
    ? definition.visaContexts
    : definition?.visaContext
      ? [definition.visaContext]
      : [];
  return [definition?.visaType || "No visa type", contexts.length ? contexts.join(", ") : "All contexts"].join(" · ");
}

function formatDefinitionStamp(value) {
  const time = Date.parse(value || "");
  if (!time) return "";
  return new Date(time).toLocaleString("en-AU", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
}

function DefinitionStamps({ definition }) {
  const version = Number.isInteger(definition?.revision) && definition.revision > 0 ? definition.revision : null;
  const created = formatDefinitionStamp(definition?.createdAt);
  const modified = formatDefinitionStamp(definition?.updatedAt);
  if (!version && !created && !modified) return null;
  return (
    <span className="mt-1 block space-y-0.5 text-xs text-[#71857d]" data-testid="questionnaire-stamps">
      {version ? <span className="block">Version {version}</span> : null}
      {created ? <span className="block">Created {created}</span> : null}
      {modified ? <span className="block">Last modified {modified}</span> : null}
    </span>
  );
}

function visaTypeLabel(definition) {
  if (definition?.visaType === "partner") return "Partner Visa (820 / 801 / 309 / 100)";
  return getDefinitionMatterTypeOption(definition)?.label
    || definition?.visaType
    || "Other visa type";
}

function getIntroText(page) {
  return (page?.introBlocks || [])
    .filter((block) => block?.type === "paragraph" && block.text)
    .map((block) => block.text)
    .join("\n\n");
}

function setIntroText(page, text) {
  const nonParagraphBlocks = (page.introBlocks || []).filter((block) => block?.type !== "paragraph");
  const paragraphs = text
    .split(/\n\s*\n/)
    .filter(Boolean)
    .map((value) => ({ type: "paragraph", text: value }));
  return { ...page, introBlocks: [...paragraphs, ...nonParagraphBlocks] };
}

function makeNewDefinition() {
  const token = Date.now().toString(36);
  return normalizeDefinition({
    id: `questionnaire-${token}`,
    title: "New questionnaire",
    version: "1.0.0",
    visaType: "temporary-work",
    visaContexts: ["482"],
    status: "draft",
    revision: 0,
    // A blank questionnaire owns its structure: only the groups listed here exist for clients, and
    // sections are exactly the ones added below (no built-in pages are mixed in).
    navigation: { mode: "definition", groups: ["main-applicant"] },
    pages: [],
  });
}

/** "⋯" actions for one questionnaire in the library list (Edit, Make active / Reactivate, Delete). */
// Stateless: the builder owns which row's menu is open (and closes it on outside click / Escape).
function QuestionnaireRowMenu({ entry, open, disabled, onToggle, onClose, onEdit, onEditClassic, onMakeLive, onDelete }) {
  const item = entry.definition;
  const saved = entry.source === "saved";
  const title = item.title || item.id;

  const run = (action) => () => {
    onClose();
    return action();
  };
  const itemClassName = "flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm text-[#24453b] hover:bg-[#f0f7f3] focus:bg-[#f0f7f3] focus:outline-none";

  return (
    <div className="relative" data-questionnaire-row-menu="">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="text-[#4d6b60] hover:bg-[#e8f4ee] hover:text-[#17372e]"
        aria-label={`Actions for ${title}`}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onClick={onToggle}
        data-testid={`questionnaire-actions-${item.id}`}
      >
        <Ellipsis className="h-5 w-5" />
      </Button>
      {open ? (
        <div role="menu" aria-label={`Actions for ${title}`} className="absolute right-0 top-full z-30 mt-1 w-56 overflow-hidden rounded-lg border border-[#dbe7e1] bg-white py-1 shadow-lg">
          <button type="button" role="menuitem" className={itemClassName} onClick={run(onEdit)}>
            <Pencil className="h-4 w-4 text-[#4F726B]" />
            {saved ? "Edit" : "Use template"}
          </button>
          <button type="button" role="menuitem" className={itemClassName} onClick={run(onEditClassic)}>
            <Layers3 className="h-4 w-4 text-[#4F726B]" />
            {saved ? "Edit in old layout" : "Use template in old layout"}
          </button>
          {saved && item.status !== "active" ? (
            <button type="button" role="menuitem" className={itemClassName} onClick={run(onMakeLive)}>
              {item.status === "archived" ? <RotateCcw className="h-4 w-4 text-[#4F726B]" /> : <Send className="h-4 w-4 text-[#4F726B]" />}
              {item.status === "archived" ? "Reactivate" : "Make active"}
            </button>
          ) : null}
          {saved ? (
            <>
              <div className="my-1 border-t border-[#e8eeeb]" />
              <button type="button" role="menuitem" className={`${itemClassName} text-red-600 hover:bg-red-50 focus:bg-red-50`} onClick={run(onDelete)}>
                <Trash2 className="h-4 w-4" />
                Delete
              </button>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Questionnaire stages shown to administrators (stored statuses are unchanged):
 *   active   → Active   — what clients see now
 *   archived → Inactive — was active once, since replaced
 *   draft    → Draft    — created but never made active
 */
const QUESTIONNAIRE_STAGE_LABELS = { active: "Active", archived: "Inactive", draft: "Draft", template: "Template" };
const QUESTIONNAIRE_STAGE_ORDER = { active: 0, draft: 1, archived: 2, template: 3 };

function StatusBadge({ status }) {
  const label = QUESTIONNAIRE_STAGE_LABELS[status] || "Draft";
  return (
    <Badge variant="outline" className={STATUS_STYLES[status] || STATUS_STYLES.draft}>
      {label}
    </Badge>
  );
}

function FieldLabel({ children, htmlFor, hint }) {
  return (
    <label htmlFor={htmlFor} className="block text-sm font-medium text-[#224238]">
      {children}
      {hint ? <span className="ml-1 font-normal text-[#71857d]">{hint}</span> : null}
    </label>
  );
}

const WORKFLOW_PARAGRAPH_LABELS = {
  start: [
    "Introduction",
    "What happens after submission",
    "Accuracy callout heading",
    "Accuracy callout message",
    "Save-progress reminder",
  ],
  profile: [
    "Introduction",
    "Main applicant heading",
    "Main applicant guidance",
    "Family members heading",
    "Family members guidance",
  ],
};

function WorkflowPagePreview({ page }) {
  const blocks = page?.introBlocks || [];
  const workflowPage = page?.metadata?.workflowPage;
  const paragraph = (index) => blocks[index]?.type === "paragraph" ? blocks[index].text : "";
  const list = blocks.find((block) => block?.type === "list");

  if (workflowPage === "start") {
    return (
      <div className="mt-3 space-y-3 text-sm font-normal leading-6 text-[#506a61]">
        {paragraph(0) ? <p>{paragraph(0)}</p> : null}
        {paragraph(1) ? <p>{paragraph(1)}</p> : null}
        {paragraph(2) || paragraph(3) ? (
          <div className="rounded-xl border border-[#ded8f4] bg-[#f8f7fc] px-4 py-3 text-[#53615d]">
            {paragraph(2) ? <strong className="font-semibold text-[#24453b]">{paragraph(2)} </strong> : null}
            {paragraph(3)}
          </div>
        ) : null}
      </div>
    );
  }

  if (workflowPage === "profile") {
    return (
      <div className="mt-3 space-y-4 text-sm font-normal leading-6 text-[#506a61]">
        {paragraph(0) ? <p>{paragraph(0)}</p> : null}
        <div>
          {paragraph(1) ? <h3 className="font-semibold text-[#17372e]">{paragraph(1)}</h3> : null}
          {paragraph(2) ? <p>{paragraph(2)}</p> : null}
        </div>
        <div>
          {paragraph(3) ? <h3 className="font-semibold text-[#17372e]">{paragraph(3)}</h3> : null}
          {paragraph(4) ? <p>{paragraph(4)}</p> : null}
        </div>
        {list ? (
          <div className="rounded-xl border border-[#cbddee] bg-[#eef6ff] px-4 py-3 text-[#45685d]">
            {list.lead ? <p className="font-semibold">{list.lead}</p> : null}
            <ul className="mt-1 list-inside list-disc font-semibold">
              {(list.items || []).map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}
            </ul>
          </div>
        ) : null}
      </div>
    );
  }

  return null;
}

function IntroListEditor({ page, canRestructure, onChange }) {
  const blocks = page?.introBlocks || [];
  const listIndexes = blocks.map((block, index) => (block?.type === "list" ? index : -1)).filter((index) => index >= 0);
  if (!listIndexes.length) return null;
  const updateBlock = (index, patch) => onChange(blocks.map((block, i) => (i === index ? { ...block, ...patch } : block)));
  return (
    <div className="space-y-4 md:col-span-2">
      {listIndexes.map((blockIndex, listNumber) => {
        const block = blocks[blockIndex];
        const items = block.items || [];
        return (
          <div key={`intro-list-${blockIndex}`} className="space-y-3 rounded-xl border border-[#d7e4de] bg-white p-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold text-[#24453b]">Bullet list{listIndexes.length > 1 ? ` ${listNumber + 1}` : ""}</p>
              {canRestructure ? (
                <Button type="button" variant="ghost" size="sm" className="text-red-600 hover:bg-red-50" onClick={() => onChange(blocks.filter((_, i) => i !== blockIndex))}><Trash2 className="h-4 w-4" />Remove whole list</Button>
              ) : null}
            </div>
            <div className="space-y-2">
              <FieldLabel htmlFor={`intro-list-${blockIndex}-lead`}>Text above the bullets</FieldLabel>
              <Input id={`intro-list-${blockIndex}-lead`} className={inputClassName} value={block.lead || ""} onChange={(event) => updateBlock(blockIndex, { lead: event.target.value })} />
            </div>
            <div className="space-y-2">
              <FieldLabel>Bullet points</FieldLabel>
              {items.map((item, itemIndex) => (
                <div key={`${blockIndex}-${itemIndex}`} className="flex items-start gap-2">
                  <Textarea rows={2} className="border-[#cddbd5] bg-white" aria-label={`Bullet point ${itemIndex + 1}`} value={item} onChange={(event) => updateBlock(blockIndex, { items: items.map((value, i) => (i === itemIndex ? event.target.value : value)) })} />
                  {canRestructure ? (
                    <Button type="button" variant="ghost" size="icon" className="text-red-600 hover:bg-red-50" aria-label={`Remove bullet point ${itemIndex + 1}`} onClick={() => updateBlock(blockIndex, { items: items.filter((_, i) => i !== itemIndex) })}><Trash2 /></Button>
                  ) : null}
                </div>
              ))}
              {canRestructure ? (
                <Button type="button" variant="outline" size="sm" onClick={() => updateBlock(blockIndex, { items: [...items, ""] })}><Plus className="h-4 w-4" />Add bullet point</Button>
              ) : <p className="text-xs text-[#71857d]">Bullets can be reworded here. They can be added or removed once this page has been rebuilt.</p>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

const OTHER_FAMILY_PARTS_DEFAULTS = {
  partnerChildren: {
    enabled: true,
    heading: "Spouse, Partner and Children",
    question: "Do any of the applicants have a spouse or de facto partner, children or stepchildren who are not already included in this questionnaire?",
    addLabel: "Add Family Member",
  },
  parentsSiblings: {
    enabled: true,
    heading: "Parents and Siblings",
    question: "Do any of the applicants have parents or siblings whose details have not already been provided in this questionnaire?",
    addLabel: "Add Family Member",
  },
  applicantQuestion: "Which applicant does this relate to?",
};

function isOtherFamilyPage(page) {
  return /-workflow-other-family$/.test(String(page?.metadata?.builtInPageId || ""));
}

/** Per-questionnaire switch for the two-part Other Family page. Off = the original single question. */
function OtherFamilyPartsEditor({ page, disabled, onChange }) {
  const settings = page?.metadata?.otherFamilyParts || null;
  const setPart = (key, patch) => onChange({ ...settings, [key]: { ...settings[key], ...patch } });
  const partFields = [
    ["partnerChildren", "Part 1: spouse, partner and children"],
    ["parentsSiblings", "Part 2: parents and siblings"],
  ];
  const anyPartShown = settings ? partFields.some(([key]) => settings[key]?.enabled !== false && settings[key]) : false;
  return (
    <div className="space-y-4 rounded-xl border border-[#d7e4de] bg-white p-4" data-testid="other-family-parts-editor">
      <label className="flex items-start gap-2 text-sm font-medium text-[#24453b]">
        <input
          type="checkbox"
          className="mt-0.5 h-4 w-4 accent-[#244D42]"
          checked={Boolean(settings)}
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked ? OTHER_FAMILY_PARTS_DEFAULTS : null)}
        />
        <span>
          Ask about family members in two parts
          <span className="mt-1 block text-xs font-normal text-[#71857d]">Spouse, partner and children, then parents and siblings. When this is off, clients see the single original question. Existing clients keep the version they started on.</span>
        </span>
      </label>
      {settings ? (
        <div className="space-y-4">
          {partFields.map(([key, title]) => {
            const part = settings[key] || OTHER_FAMILY_PARTS_DEFAULTS[key];
            return (
              <div key={key} className="space-y-3 rounded-lg border border-[#e1e9e5] bg-[#f8fbf9] p-3">
                <label className="flex items-center gap-2 text-sm font-semibold text-[#24453b]">
                  <input type="checkbox" className="h-4 w-4 accent-[#244D42]" checked={part.enabled !== false} disabled={disabled} onChange={(event) => setPart(key, { ...part, enabled: event.target.checked })} />
                  {title}
                </label>
                {part.enabled !== false ? (
                  <div className="grid gap-3">
                    <div className="space-y-1"><FieldLabel htmlFor={`other-family-${key}-heading`}>Heading</FieldLabel><Input id={`other-family-${key}-heading`} className={inputClassName} value={part.heading ?? ""} onChange={(event) => setPart(key, { ...part, heading: event.target.value })} /></div>
                    <div className="space-y-1"><FieldLabel htmlFor={`other-family-${key}-question`}>Yes / No question</FieldLabel><Textarea id={`other-family-${key}-question`} rows={3} className="border-[#cddbd5] bg-white" value={part.question ?? ""} onChange={(event) => setPart(key, { ...part, question: event.target.value })} /></div>
                    <div className="space-y-1"><FieldLabel htmlFor={`other-family-${key}-add`}>Add button text</FieldLabel><Input id={`other-family-${key}-add`} className={inputClassName} value={part.addLabel ?? ""} onChange={(event) => setPart(key, { ...part, addLabel: event.target.value })} /></div>
                  </div>
                ) : null}
              </div>
            );
          })}
          <div className="space-y-1">
            <FieldLabel htmlFor="other-family-applicant-question">Question asking which applicant a family member belongs to</FieldLabel>
            <Input id="other-family-applicant-question" className={inputClassName} value={settings.applicantQuestion ?? ""} onChange={(event) => onChange({ ...settings, applicantQuestion: event.target.value })} />
            <p className="text-xs text-[#71857d]">Clients choose from the main applicant and the spouse or partner. Each family member is saved with the applicant they relate to.</p>
          </div>
          {!anyPartShown ? <p className="text-xs text-amber-700">Tick at least one part, or clients will see the original single question.</p> : null}
        </div>
      ) : null}
    </div>
  );
}

function WorkflowPageContentEditor({ page, onChange }) {
  const workflowPage = page?.metadata?.workflowPage;
  const paragraphLabels = WORKFLOW_PARAGRAPH_LABELS[workflowPage] || [];
  if (!workflowPage) return null;

  return (
    <div className="space-y-4">
      {(page.introBlocks || []).map((block, blockIndex) => {
        if (block.type === "paragraph") {
          const label = paragraphLabels[blockIndex] || `Content block ${blockIndex + 1}`;
          const compact = /heading$/i.test(label);
          return (
            <div key={`${block.type}-${blockIndex}`} className="space-y-2">
              <FieldLabel htmlFor={`workflow-intro-${blockIndex}`}>{label}</FieldLabel>
              {compact ? (
                <Input
                  id={`workflow-intro-${blockIndex}`}
                  className={inputClassName}
                  value={block.text || ""}
                  onChange={(event) => onChange(blockIndex, { ...block, text: event.target.value })}
                />
              ) : (
                <Textarea
                  id={`workflow-intro-${blockIndex}`}
                  rows={3}
                  className="border-[#cddbd5] bg-white"
                  value={block.text || ""}
                  onChange={(event) => onChange(blockIndex, { ...block, text: event.target.value })}
                />
              )}
            </div>
          );
        }

        if (block.type === "list") {
          return (
            <div key={`${block.type}-${blockIndex}`} className="space-y-3 rounded-xl border border-[#d7e4de] bg-white p-4">
              <div className="space-y-2">
                <FieldLabel htmlFor={`workflow-list-${blockIndex}-lead`}>Information box heading</FieldLabel>
                <Input
                  id={`workflow-list-${blockIndex}-lead`}
                  className={inputClassName}
                  value={block.lead || ""}
                  onChange={(event) => onChange(blockIndex, { ...block, lead: event.target.value })}
                />
              </div>
              {(block.items || []).map((item, itemIndex) => (
                <div key={itemIndex} className="space-y-2">
                  <FieldLabel htmlFor={`workflow-list-${blockIndex}-item-${itemIndex}`}>Information item {itemIndex + 1}</FieldLabel>
                  <Input
                    id={`workflow-list-${blockIndex}-item-${itemIndex}`}
                    className={inputClassName}
                    value={item}
                    onChange={(event) => {
                      const items = [...block.items];
                      items[itemIndex] = event.target.value;
                      onChange(blockIndex, { ...block, items });
                    }}
                  />
                </div>
              ))}
            </div>
          );
        }
        return null;
      })}
    </div>
  );
}

/**
 * One sidebar step: the client's step number (none for pages the client lists without one),
 * the client navigation label, and the page's client-facing question count on the right.
 */
function ProposedNavigationPageButton({ active, count, label, onSelect, page, stepNumber }) {
  const heading = page.title && page.title !== label ? `${label} (page heading: ${page.title})` : label;
  return (
    <button
      type="button"
      aria-current={active ? "page" : undefined}
      data-testid="sidebar-section"
      onClick={onSelect}
      className={`group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors ${active ? "bg-[#EEF7F2]/60 font-semibold text-slate-900" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"}`}
    >
      {stepNumber ? (
        <span data-testid="sidebar-step-number" className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs transition-colors ${active ? "bg-[#244D42] font-bold text-white shadow-sm" : "border border-slate-200 font-medium text-slate-400"}`}>{stepNumber}</span>
      ) : (
        <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center"><span className={`h-1.5 w-1.5 rounded-full ${active ? "bg-[#244D42]" : "bg-slate-300"}`} /></span>
      )}
      <span data-testid="sidebar-section-label" className="min-w-0 flex-1 whitespace-normal break-words leading-snug" title={heading}>{label}</span>
      <span data-testid="sidebar-question-count" className="text-xs text-slate-400" title="Client-facing questions">{count}</span>
    </button>
  );
}

function groupRepeaterFields(fields = [], sections = []) {
  const groups = [];
  fields.forEach((field) => {
    const key = field.metadata?.group || "";
    const current = groups.at(-1);
    if (!current || current.key !== key) groups.push({ key, fields: [field] });
    else current.fields.push(field);
  });
  return groups.map((group, index) => ({
    ...group,
    label: sections[index]?.heading || group.key,
  }));
}

/** Top-level fields of a repeater as reorderable blocks (a field plus the fields only it reveals). */
function repeaterFieldBlocks(question) {
  return groupRepeaterFieldConditions(question?.metadata?.fields || []).map(({ field, conditionalGroups }) => ({
    id: field.id,
    label: field.label || field.answerKey || field.id,
    dependents: conditionalGroups.reduce((total, group) => total + group.fields.length, 0),
  }));
}

function groupRepeaterFieldConditions(fields = []) {
  const sourceByAnswerKey = new Map(
    fields.filter((field) => field.answerKey).map((field) => [field.answerKey, field])
  );
  const sourceIndexById = new Map(fields.map((field, index) => [field.id, index]));
  const conditionalGroupsBySourceId = new Map();
  const nestedFieldIds = new Set();

  fields.forEach((field, fieldIndex) => {
    const conditions = Array.isArray(field.visibleIf) ? field.visibleIf : [];
    if (conditions.length !== 1) return;
    const condition = conditions[0];
    const source = sourceByAnswerKey.get(condition.field);
    if (
      !source
      || source.id === field.id
      || sourceIndexById.get(source.id) >= fieldIndex
    ) return;

    const signature = JSON.stringify({ op: condition.op || "equals", value: condition.value });
    const sourceGroups = conditionalGroupsBySourceId.get(source.id) || [];
    const existingGroup = sourceGroups.find((group) => group.signature === signature);
    if (existingGroup) existingGroup.fields.push(field);
    else sourceGroups.push({ signature, conditions, fields: [field] });
    conditionalGroupsBySourceId.set(source.id, sourceGroups);
    nestedFieldIds.add(field.id);
  });

  return fields
    .filter((field) => !nestedFieldIds.has(field.id))
    .map((field) => ({
      field,
      conditionalGroups: conditionalGroupsBySourceId.get(field.id) || [],
    }));
}

function describeRepeaterFieldCondition(conditions, fields) {
  return describeClientCondition(
    conditions,
    fields.map((field) => ({
      id: field.id,
      label: field.label,
      questions: [{ ...field, options: getQuestionOptions(field) }],
    }))
  );
}

function questionTypeLabel(type) {
  return QUESTION_TYPES.find(([value]) => value === type)?.[1] || type || "Question";
}

function QuestionPreview({ question }) {
  if (!question) return null;
  const options = getQuestionOptions(question);

  return (
    <div className="rounded-xl border border-[#dbe6e0] bg-white p-5 shadow-[0_1px_2px_rgba(23,55,46,0.04)]">
      <p className="text-lg font-semibold leading-7 text-[#17372e]">
        {question.label}
        {question.required ? <span className="ml-1 text-[#c04438]">*</span> : null}
      </p>
      {question.description ? (
        <p className="mt-2 text-sm leading-6 text-[#6c8078]">{question.description}</p>
      ) : null}

      {options.length ? (
        <div className="mt-5 space-y-3">
          {options.map((option) => (
            <div key={option.value} className="flex items-center gap-3 text-sm text-[#38564b]">
              <span className={`h-5 w-5 shrink-0 border border-[#9eb6ac] bg-white ${question.type === "select" ? "rounded-md" : "rounded-full"}`} />
              <span>{option.label}</span>
            </div>
          ))}
        </div>
      ) : question.type === "textarea" ? (
        <div className="mt-5 h-24 rounded-lg border border-[#cddbd5] bg-[#fbfcfb] px-3 py-2 text-sm text-[#91a29b]">
          {question.placeholder || "Enter your answer"}
        </div>
      ) : question.type === "dateParts" ? (
        <div className="mt-5 grid grid-cols-3 gap-2">
          {["DD", "MM", "YYYY"].map((part) => (
            <div key={part} className="rounded-lg border border-[#cddbd5] bg-[#fbfcfb] px-3 py-3 text-center text-sm text-[#91a29b]">{part}</div>
          ))}
        </div>
      ) : question.type === "checkbox" ? (
        <div className="mt-5 flex items-center gap-3 text-sm text-[#38564b]">
          <span className="h-5 w-5 rounded border border-[#9eb6ac] bg-white" />
          <span>{question.placeholder || "Yes"}</span>
        </div>
      ) : question.type === "repeater" ? (
        <div className="mt-5 h-16 rounded-lg border border-dashed border-[#bdd0c7] bg-[#f8fbf9]" aria-hidden="true" />
      ) : (
        <div className="mt-5 rounded-lg border border-[#cddbd5] bg-[#fbfcfb] px-3 py-3 text-sm text-[#91a29b]">
          {question.placeholder || (question.type === "select" ? "Choose an option" : "Enter your answer")}
        </div>
      )}
    </div>
  );
}

function clientEntryTypeLabel(entry) {
  if (entry.kind === "date") return "Date · Day, month and year";
  if (entry.kind === "repeater") {
    const count = entry.nestedEntries.length;
    return `Record list · ${count} field${count === 1 ? "" : "s"} in the Add/Edit dialog`;
  }
  const question = entry.questions[0];
  return `${questionTypeLabel(question?.type)}${entry.required ? " · Required" : ""}`;
}

function EntryEditActions({ entry, onEdit }) {
  if (entry.questions.length === 1) {
    return (
      <Button
        type="button"
        variant="ghost"
        aria-label={`Edit ${entry.label}`}
        className="justify-start text-[#45685d] sm:justify-center"
        onClick={() => onEdit(entry.questions[0])}
      >
        <Pencil />Edit
      </Button>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {entry.questions.map((question) => (
        <Button
          key={question.id}
          type="button"
          variant="ghost"
          size="sm"
          className="text-[#45685d]"
          onClick={() => onEdit(question)}
        >
          <Pencil className="h-3.5 w-3.5" />
          {String(question.answerKey || "").split("_").pop()}
        </Button>
      ))}
    </div>
  );
}

function ClientEntryRow({ entry, onEdit }) {
  return (
    <div className="rounded-lg border border-[#dce6e1] bg-white px-3 py-3 sm:flex sm:items-center sm:justify-between sm:gap-3">
      <div className="min-w-0">
        <p className="text-sm font-medium text-[#2f5146]">{entry.label}</p>
        <p className="mt-1 text-xs text-[#7a8d86]">{clientEntryTypeLabel(entry)}</p>
      </div>
      <EntryEditActions entry={entry} onEdit={onEdit} />
    </div>
  );
}

function RepeaterFields({ entry }) {
  if (entry.kind !== "repeater" || !entry.nestedEntries.length) return null;
  return (
    <details className="mt-3 rounded-lg border border-[#e0e9e4] bg-[#f8fbf9] px-3 py-2.5">
      <summary className="cursor-pointer text-xs font-semibold text-[#45685d]">
        View fields in the client Add/Edit dialog
      </summary>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {entry.nestedEntries.map((nestedEntry) => (
          <div key={nestedEntry.id} className="rounded-md bg-white px-3 py-2 ring-1 ring-[#e1e9e5]">
            <p className="text-xs font-medium text-[#38564b]">{nestedEntry.label}</p>
            <p className="mt-0.5 text-[11px] text-[#84958f]">{clientEntryTypeLabel(nestedEntry)}</p>
            {nestedEntry.conditions.length ? <p className="mt-1 text-[10px] font-medium text-[#4d7868]">{describeClientCondition(nestedEntry.conditions, entry.nestedEntries)}</p> : null}
          </div>
        ))}
      </div>
      <p className="mt-3 text-[11px] leading-5 text-[#71857d]">
        Choose Edit on this question to change any field in the record dialog.
      </p>
    </details>
  );
}

function ClientFacingQuestionCard({ entry, number, allPrimaryEntries, onEdit }) {
  return (
    <article className="rounded-xl border border-[#dce6e1] bg-white px-4 py-4 transition hover:border-[#b9d3c7] hover:shadow-[0_2px_8px_rgba(23,55,46,0.05)]">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#f0f5f2] text-xs font-semibold text-[#547368]">{number}</span>
          <div className="min-w-0">
            {entry.group ? <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#7b8e87]">{entry.group}</p> : null}
            <h4 className="text-sm font-semibold text-[#24453b]">{entry.label}</h4>
            <p className="mt-1 text-xs text-[#7a8d86]">{clientEntryTypeLabel(entry)}</p>
          </div>
        </div>
        <EntryEditActions entry={entry} onEdit={onEdit} />
      </div>

      <RepeaterFields entry={entry} />

      {entry.conditionalGroups.map((group) => (
        <div key={group.id} className="ml-4 mt-4 border-l-2 border-[#a8cdbb] pl-4 sm:ml-12">
          <p className="mb-2 text-xs font-semibold text-[#356352]">
            {describeClientCondition(group.conditions, allPrimaryEntries)}
          </p>
          <div className="space-y-2">
            {group.entries.map((conditionalEntry) => (
              <ClientEntryRow key={conditionalEntry.id} entry={conditionalEntry} onEdit={onEdit} />
            ))}
          </div>
        </div>
      ))}
    </article>
  );
}

function getEntryQuestions(entry) {
  return [
    ...(entry?.questions || []),
    ...(entry?.conditionalGroups || []).flatMap((group) =>
      (group.entries || []).flatMap((conditionalEntry) => conditionalEntry.questions || [])
    ),
  ];
}

function getEntryInsertIndex(entry, questions = []) {
  const entryIds = new Set(getEntryQuestions(entry).map((question) => question.id));
  return questions.reduce(
    (insertIndex, question, index) => entryIds.has(question.id) ? index + 1 : insertIndex,
    0
  );
}

function PortalAnswerPreview({ entry }) {
  const question = entry.questions?.[0] || {};
  const options = getQuestionOptions(question);
  const answerClassName = "border-2 border-[#a9beb6] bg-[#E9F0FE] text-[#17372e]";
  const dateAnswerClassName = "border border-[#a9beb6] bg-[#E9F0FE] text-[#17372e]";

  if (entry.kind === "date" || question.type === "dateParts") {
    return (
      <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-3">
        {["Day", "Month", "Year"].map((part) => (
          <div key={part} className="space-y-2">
            <p className="text-xs text-gray-600">{part}</p>
            <div className={`flex h-9 items-center justify-between rounded-md px-3 py-2 text-sm ${dateAnswerClassName}`}>
              <span>{part}</span><ChevronDown className="h-4 w-4 text-[#779087]" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (["yesNo", "radio"].includes(question.type)) {
    return (
      <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:flex-wrap">
        {options.map((option) => (
          <span key={option.value} className="flex items-center space-x-2 text-sm font-normal leading-none text-[#17372e]">
            <span className="h-4 w-4 rounded-full border border-[#244D42] bg-[#E9F0FE]" />
            {option.label}
          </span>
        ))}
      </div>
    );
  }

  if (question.type === "checkbox") {
    return (
      <div className="mt-3 flex items-start space-x-3 text-sm text-[#17372e]">
        <span className="mt-1 h-4 w-4 shrink-0 rounded-sm border border-[#244D42] bg-[#E9F0FE]" />
        <span>{question.placeholder || "Select if applicable"}</span>
      </div>
    );
  }

  if (question.type === "repeater") {
    const presentation = question.metadata?.presentation || {};
    const columns = (presentation.columns || []).slice(0, 3);
    return (
      <div className="mt-4 space-y-3">
        {presentation.sections?.length ? (
          <div className="flex flex-wrap gap-2">
            {presentation.sections.map((section, index) => (
              <span key={`${section.heading}-${index}`} className="rounded-full border border-[#d6e4dd] bg-[#f3f8f5] px-2.5 py-1 text-[11px] font-medium text-[#45685d]">{section.heading}</span>
            ))}
          </div>
        ) : null}
        <div className="flex justify-end">
          <span className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#244D42] px-3 text-xs font-semibold text-white"><Plus className="h-3.5 w-3.5" />{presentation.addLabel || "Add"}</span>
        </div>
        <div className="overflow-hidden rounded-xl border border-[#dce5e1]">
          <div className="grid grid-cols-3 gap-3 bg-[#f8faf9] px-4 py-3 text-xs font-semibold text-[#405c53]">
            {(columns.length ? columns : [{ label: "Record" }, { label: "Details" }, { label: "Actions" }]).map((column, index) => (
              <span key={`${column.key || column.label}-${index}`} className={index === 2 ? "text-right" : undefined}>{column.label}</span>
            ))}
          </div>
          <div className="px-4 py-4 text-xs text-[#84958f]">{presentation.emptyMessage || "Added records will appear here."}</div>
        </div>
      </div>
    );
  }

  if (question.type === "textarea") {
    return <div data-testid="portal-textarea-preview" className={`mt-2 min-h-[80px] rounded-md px-3 py-2 text-base text-[#779087] md:text-sm ${answerClassName}`}>{question.placeholder || "Enter your answer"}</div>;
  }

  if (question.type === "select") {
    return (
      <div data-testid="portal-select-preview" className={`mt-2 flex h-9 items-center justify-between rounded-md px-3 py-2 text-sm text-[#779087] ${answerClassName}`}>
        <span>{question.placeholder || "Choose an option"}</span><ChevronDown className="h-4 w-4" />
      </div>
    );
  }

  return <div data-testid="portal-text-input-preview" className={`mt-2 flex h-11 items-center rounded-md px-3 py-2 text-base text-[#779087] md:text-sm ${answerClassName}`}>{question.placeholder || "Enter your answer"}</div>;
}

const CONTENT_INSERT_CHOICES = [
  { kind: "question", label: "Question", Icon: CircleHelp },
  { kind: "heading", label: "Heading", Icon: Heading },
  { kind: "paragraph", label: "Explanatory text", Icon: Pilcrow },
];

/**
 * "Add content here": inserts a question, heading or explanatory text at this position.
 * Stateless — the builder owns which insert menu is open.
 */
function ContentInsertControl({ label, open, disabled, onToggle, onChoose }) {
  return (
    <div className="group/insert relative flex h-10 items-center justify-center" data-testid="question-insert-control" data-questionnaire-insert-menu="">
      <span className="absolute inset-x-0 top-1/2 h-px bg-[#dce6e1] opacity-40 transition group-hover/insert:opacity-100 group-focus-within/insert:opacity-100" />
      <button
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        className={`relative z-10 inline-flex h-8 items-center gap-1.5 rounded-full border border-[#96b5a8] bg-white px-3 text-xs font-semibold text-[#315f50] shadow-sm transition hover:bg-[#eef7f2] hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F726B]/30 group-hover/insert:opacity-100 ${open ? "opacity-100" : "opacity-40"}`}
        onClick={onToggle}
      >
        <Plus className="h-3.5 w-3.5" />Add content here
      </button>
      {open ? (
        <div role="menu" aria-label={label} className="absolute left-1/2 top-full z-30 mt-1 w-56 -translate-x-1/2 overflow-hidden rounded-lg border border-[#dbe7e1] bg-white py-1 shadow-lg">
          {CONTENT_INSERT_CHOICES.map(({ kind, label: choiceLabel, Icon }) => (
            <button
              key={kind}
              type="button"
              role="menuitem"
              className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm text-[#24453b] hover:bg-[#f0f7f3] focus:bg-[#f0f7f3] focus:outline-none"
              onClick={() => onChoose(kind)}
            >
              <Icon className="h-4 w-4 text-[#4F726B]" />
              {choiceLabel}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Edit, reorder or remove a heading / explanatory text item. */
function ContentItemEditor({ item, disabled, locked = false, canMoveUp, canMoveDown, onChange, onMove, onDelete, onClose, showActions = true }) {
  const kindLabel = QUESTIONNAIRE_DISPLAY_TYPE_LABELS[item.type] || "Content";
  const inputId = `content-item-${item.id}`;
  return (
    <div className="mt-3 space-y-3 rounded-lg border border-[#d6e4dd] bg-[#f7faf8] p-4" data-testid="content-item-editor">
      <FieldLabel htmlFor={inputId}>{item.type === "heading" ? "Heading text" : "Explanatory text"}</FieldLabel>
      {item.type === "heading" ? (
        <Input id={inputId} className={inputClassName} value={item.label || ""} disabled={disabled} onChange={(event) => onChange("label", event.target.value)} />
      ) : (
        <Textarea id={inputId} rows={4} className="border-[#d7e4de] bg-white" value={item.label || ""} disabled={disabled} onChange={(event) => onChange("label", event.target.value)} />
      )}
      <p className="text-xs text-[#71857d]">{kindLabel} is shown to clients in this position. It does not collect an answer.</p>
      {showActions ? <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" className="border-[#d2dfd8] bg-white text-[#38564b]" disabled={disabled || locked || !canMoveUp} onClick={() => onMove(-1)}><ArrowUp />Move earlier</Button>
        <Button type="button" variant="outline" size="sm" className="border-[#d2dfd8] bg-white text-[#38564b]" disabled={disabled || locked || !canMoveDown} onClick={() => onMove(1)}><ArrowDown />Move later</Button>
        <Button type="button" variant="ghost" size="sm" className="text-red-600 hover:bg-red-50" disabled={disabled || locked} onClick={onDelete}><Trash2 />Remove {kindLabel.toLowerCase()}</Button>
        {onClose ? <Button type="button" size="sm" className="ml-auto bg-[#244D42] text-white hover:bg-[#183a31]" onClick={onClose}>Done</Button> : null}
      </div> : null}
    </div>
  );
}

/** A heading or explanatory text item in the client-style canvas. */
function PortalBuilderContentItem({ entry, activeQuestion, disabled, legacy, canMoveUp, canMoveDown, onEdit, onChange, onMove, onDelete, onCloseEditor }) {
  const item = entry.questions[0];
  const isEditing = activeQuestion?.id === item.id;
  const kindLabel = QUESTIONNAIRE_DISPLAY_TYPE_LABELS[item.type] || "Content";
  return (
    <article className="group/question relative rounded-xl border border-transparent pb-2 transition hover:border-[#dce6e1] hover:bg-[#fbfcfb]" data-testid="portal-builder-content-item">
      <button
        type="button"
        aria-label={`Edit ${kindLabel.toLowerCase()} ${item.label}`}
        className="absolute right-3 top-2 inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#d2dfd8] bg-white text-[#45685d] opacity-100 shadow-sm transition hover:border-[#8eb2a3] hover:bg-[#eef7f2] focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F726B]/30 sm:opacity-0 sm:group-hover/question:opacity-100"
        onClick={() => onEdit(item)}
      >
        <Pencil className="h-4 w-4" />
      </button>
      {item.type === "heading"
        ? <h3 data-testid="portal-content-heading" className="border-b border-[#dce5e1] pb-2 pt-2 pr-12 text-lg font-semibold text-[#17372e]">{item.label}</h3>
        : <p data-testid="portal-content-text" className="whitespace-pre-line pt-2 pr-12 text-sm text-gray-600">{item.label}</p>}
      {isEditing ? (
        <ContentItemEditor
          item={item}
          disabled={disabled}
          locked={legacy}
          canMoveUp={canMoveUp}
          canMoveDown={canMoveDown}
          onChange={onChange}
          onMove={onMove}
          onDelete={onDelete}
          onClose={onCloseEditor}
        />
      ) : null}
    </article>
  );
}

function InlinePresentationEditor({ presentation = {}, onChange, structureLocked = false }) {
  const update = (key, value) => onChange({ [key]: value });
  const updateAction = (key, value) => update("actions", { ...presentation.actions, [key]: value });
  const updateColumn = (index, key, value) => {
    const columns = [...(presentation.columns || [])];
    columns[index] = { ...columns[index], [key]: value };
    update("columns", columns);
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <FieldLabel htmlFor="presentation-layout">List style</FieldLabel>
        <select id="presentation-layout" className={selectClassName} value={presentation.layout || "table"} disabled={structureLocked} onChange={(event) => update("layout", event.target.value)}>
          <option value="table">Table with pop-up form</option>
          <option value="inline">Inline cards</option>
        </select>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-2">
          <FieldLabel htmlFor="presentation-add-label">Add button</FieldLabel>
          <Input id="presentation-add-label" className={inputClassName} value={presentation.addLabel || ""} onChange={(event) => update("addLabel", event.target.value)} />
        </div>
        <div className="space-y-2">
          <FieldLabel htmlFor="presentation-empty-message">Empty state</FieldLabel>
          <Input id="presentation-empty-message" className={inputClassName} value={presentation.emptyMessage || ""} onChange={(event) => update("emptyMessage", event.target.value)} />
        </div>
        <div className="space-y-2">
          <FieldLabel htmlFor="presentation-add-dialog-title">Add dialog title</FieldLabel>
          <Input id="presentation-add-dialog-title" className={inputClassName} value={presentation.addDialogTitle || ""} onChange={(event) => update("addDialogTitle", event.target.value)} />
        </div>
        <div className="space-y-2">
          <FieldLabel htmlFor="presentation-edit-dialog-title">Edit dialog title</FieldLabel>
          <Input id="presentation-edit-dialog-title" className={inputClassName} value={presentation.editDialogTitle || ""} onChange={(event) => update("editDialogTitle", event.target.value)} />
        </div>
      </div>
      <div className="space-y-2">
        <FieldLabel htmlFor="presentation-dialog-subtitle">Dialog subtitle</FieldLabel>
        <Textarea id="presentation-dialog-subtitle" rows={2} className="border-[#cddbd5] bg-white" value={presentation.dialogSubtitle || ""} onChange={(event) => update("dialogSubtitle", event.target.value)} />
      </div>
      <div className="space-y-2">
        <FieldLabel>Table columns</FieldLabel>
        <div className="space-y-2">
          {(presentation.columns || []).map((column, index) => (
            <div key={column.key || index} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_110px]">
              <Input aria-label={`Column ${index + 1} label`} className={inputClassName} value={column.label || ""} onChange={(event) => updateColumn(index, "label", event.target.value)} />
              <select aria-label={`Column ${index + 1} formatter`} className={selectClassName} value={column.format || ""} disabled={structureLocked} onChange={(event) => updateColumn(index, "format", event.target.value || undefined)}>
                <option value="">No formatter</option>
                <option value="groupedDate">Date</option>
                <option value="groupedDateOrOngoing">Date or Ongoing</option>
                <option value="protectionDate">Date (866 alias)</option>
                <option value="protectionDateOrOngoing">Date or Ongoing (866 alias)</option>
                <option value="yearFromDateParts">Year</option>
                <option value="applicantNames">Applicant names</option>
                <option value="yesNoLabel">Yes/No</option>
                <option value="commaSeparatedLabels">Comma-separated labels</option>
                <option value="fullName">Full name (given names + family name)</option>
                <option value="monthDayYear">Date as "March 5, 1990"</option>
                <option value="visaDecisionDate">Visa decision date (cancelled, decided or granted)</option>
                <option value="dashIfEmpty">Text, or "-" when empty</option>
                <option value="shortDate">Date as "5 Mar 2020"</option>
                <option value="shortDateOrOngoing">Date as "5 Mar 2020", or "Ongoing" when empty</option>
                <option value="addressLine">Whole address on one line</option>
                <option value="travelRoute">Route: City, Country to City, Country</option>
                <option value="slashDate">Date as 5/3/2027</option>
                <option value="applicantDob">Applicant's date of birth</option>
                <option value="monthDayYearOrOngoing">Date as "March 5, 1990", or "Ongoing" when empty</option>
                <option value="relationshipPair">Two relationships: Friend / Cousin</option>
                <option value="sponsoredPersonName">Name of a chosen person, or the typed name</option>
                <option value="rowNumber">Position in the list (1, 2, 3)</option>
                <option value="yesNoBoolean">Ticked = Yes, not ticked = No</option>
              </select>
            </div>
          ))}
        </div>
      </div>
      <div className="space-y-2">
        <FieldLabel>Popup sections</FieldLabel>
        <div className="space-y-2">
          {(presentation.sections || []).map((section, index) => (
            <div key={index} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
              <Input
                aria-label={`Section ${index + 1} heading`}
                className={inputClassName}
                value={section.heading || ""}
                onChange={(event) => {
                  const sections = [...(presentation.sections || [])];
                  sections[index] = { ...sections[index], heading: event.target.value };
                  update("sections", sections);
                }}
              />
              <Input
                aria-label={`Section ${index + 1} description`}
                className={inputClassName}
                value={section.description || ""}
                onChange={(event) => {
                  const sections = [...(presentation.sections || [])];
                  sections[index] = { ...sections[index], description: event.target.value };
                  update("sections", sections);
                }}
              />
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="border-[#cfddd6] bg-white text-[#38564b]"
            disabled={structureLocked}
            onClick={() => update("sections", [...(presentation.sections || []), { heading: "Section heading", description: "" }])}
          >
            <Plus />
            Add popup section
          </Button>
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {["edit", "delete", "cancel", "confirm", "actionsHeading"].map((action) => (
          <div key={action} className="space-y-2">
            <FieldLabel htmlFor={`presentation-action-${action}`}>{action === "actionsHeading" ? "Actions heading" : action.charAt(0).toUpperCase() + action.slice(1)}</FieldLabel>
            <Input id={`presentation-action-${action}`} className={inputClassName} value={presentation.actions?.[action] || ""} onChange={(event) => updateAction(action, event.target.value)} />
          </div>
        ))}
      </div>
    </div>
  );
}

function ProposedInlineQuestionEditor({
  disabled,
  inDialog = false,
  legacy,
  onAddOption,
  onChange,
  onChangeType,
  onClose,
  onDeleteNestedOption,
  onDeleteQuestion,
  onDeleteOption,
  onOpenFollowUps,
  onUpdateNestedQuestion,
  onUpdateOption,
  options,
  question,
  showOptions,
}) {
  return (
    <div
      data-testid={inDialog ? "follow-up-question-editor" : "inline-question-editor"}
      className={inDialog ? "" : "mt-5 rounded-xl border border-[#bcd3c8] bg-[#f4f8f6] p-4 sm:p-5"}
    >
      {inDialog ? null : (
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-[#24453b]">Edit question</p>
            <p className="mt-1 text-xs text-[#71857d]">Changes update the builder preview immediately.</p>
          </div>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="text-red-600 hover:bg-red-50 hover:text-red-700"
              aria-label="Delete question"
              title="Delete question"
              disabled={disabled}
              onClick={onDeleteQuestion}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
            <Button type="button" variant="ghost" size="sm" className="text-[#45685d]" onClick={onClose}><X className="h-4 w-4" />Close</Button>
          </div>
        </div>
      )}
      <div className={`${inDialog ? "" : "mt-4 "}grid gap-4 md:grid-cols-2`}>
        <div className="space-y-2 md:col-span-2">
          <FieldLabel htmlFor={`inline-label-${question.id}`}>Question title</FieldLabel>
          <Textarea id={`inline-label-${question.id}`} rows={2} className="border-[#cddbd5] bg-white" value={question.label} onChange={(event) => onChange("label", event.target.value)} />
        </div>
        <div className="space-y-2 md:col-span-2">
          <FieldLabel htmlFor={`inline-description-${question.id}`}>Description or help text</FieldLabel>
          <Textarea id={`inline-description-${question.id}`} rows={2} className="border-[#cddbd5] bg-white" value={question.description || ""} onChange={(event) => onChange("description", event.target.value)} />
        </div>
        <div className="space-y-2">
          <FieldLabel htmlFor={`inline-type-${question.id}`}>Answer field</FieldLabel>
          <select id={`inline-type-${question.id}`} className={selectClassName} value={question.type} disabled={disabled} onChange={(event) => onChangeType(event.target.value)}>
            {QUESTION_TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        <div className="space-y-2">
          <FieldLabel htmlFor={`inline-placeholder-${question.id}`}>Placeholder</FieldLabel>
          <Input id={`inline-placeholder-${question.id}`} className={inputClassName} value={question.placeholder || ""} onChange={(event) => onChange("placeholder", event.target.value)} />
        </div>
        <label className="flex items-center gap-2 text-sm font-medium text-[#38564b] md:col-span-2">
          <input type="checkbox" className="h-4 w-4 accent-[#244D42]" checked={question.required} disabled={disabled} onChange={(event) => onChange("required", event.target.checked)} />
          Required question
        </label>
      </div>
      {question.type === "select" && [undefined, "countries"].includes(question.optionsSource) ? (
        <div className="mt-5 space-y-2 rounded-lg border border-[#e1e9e5] bg-white p-3">
          <FieldLabel htmlFor={`inline-choices-source-${question.id}`}>Where do the choices come from?</FieldLabel>
          <select
            id={`inline-choices-source-${question.id}`}
            className={selectClassName}
            disabled={disabled}
            value={question.optionsSource === "countries" ? "countries" : "own"}
            onChange={(event) => onChange("optionsSource", event.target.value === "countries" ? "countries" : "")}
          >
            <option value="own">My own list of choices</option>
            <option value="countries">List of countries</option>
          </select>
          {question.optionsSource === "countries" ? (
            <p className="text-xs text-[#71857d]">Clients pick from the full country list, the same list used elsewhere in the questionnaire.</p>
          ) : null}
        </div>
      ) : null}
      {showOptions && !question.optionsSource ? (
        <div className="mt-5 border-t border-[#d9e5df] pt-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-semibold text-[#24453b]">Answer choices</p>
            <Button type="button" variant="outline" size="sm" className="border-[#c8d9d1] bg-white text-[#38564b]" disabled={disabled || question.type === "yesNo"} onClick={onAddOption}><Plus className="h-4 w-4" />Add choice</Button>
          </div>
          <div className="mt-3 space-y-2">
            {options.map((option, index) => (
              <div key={`${option.value}-${index}`} className="flex items-center gap-2">
                <Input aria-label={`Inline option ${index + 1}`} className={inputClassName} value={option.label} onChange={(event) => onUpdateOption(index, "label", event.target.value)} />
                <Button type="button" variant="ghost" size="icon" className="text-red-600 hover:bg-red-50" aria-label={`Remove inline option ${index + 1}`} disabled={disabled || question.type === "yesNo" || options.length <= 1} onClick={() => onDeleteOption(index)}><Trash2 className="h-4 w-4" /></Button>
              </div>
            ))}
          </div>
          {question.type === "yesNo" ? (
            <p className="mt-3 text-xs leading-5 text-[#71857d]">Yes / No questions always offer exactly these two answers. To offer more answers, change the answer field to Radio choices or Dropdown, then add choices.</p>
          ) : null}
        </div>
      ) : null}

      {onOpenFollowUps && !inDialog && getTriggerChoices(question).length ? (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#d9e5df] pt-4">
          <div>
            <p className="text-sm font-semibold text-[#24453b]">Follow-up questions</p>
            <p className="mt-1 text-xs text-[#71857d]">Ask extra questions only after a particular answer, such as “Yes”.</p>
          </div>
          <Button type="button" variant="outline" size="sm" className="border-[#c8d9d1] bg-white text-[#38564b]" disabled={disabled} onClick={onOpenFollowUps}><GitBranch className="h-4 w-4" />Add follow-up questions</Button>
        </div>
      ) : null}

      {inDialog && question.type === "repeater" ? (
        <p className="mt-5 rounded-lg border border-[#dce6e1] bg-[#f6faf8] px-3 py-2 text-xs leading-5 text-[#60786f]">
          The fields clients fill in for each record are listed under this question on the left. Choose one to edit it, or add a field there.
        </p>
      ) : null}

      {!inDialog && question.type === "repeater" && Array.isArray(question.metadata?.fields) && question.metadata.fields.length > 0 ? (
        <div className="mt-5 border-t border-[#d9e5df] pt-4">
          <p className="text-sm font-semibold text-[#24453b]">Entry fields</p>
          <p className="mt-1 text-xs text-[#71857d]">Edit the wording shown inside each Add/Edit dialog.</p>
          <div className="mt-3 space-y-5">
            {groupRepeaterFields(question.metadata.fields, question.metadata.presentation?.sections).map((group, groupIndex) => (
              <section key={`${group.key || "fields"}-${groupIndex}`} className={group.label ? "rounded-xl border border-[#dce6e1] bg-white p-4" : "space-y-3"}>
                {group.label ? <h4 className="mb-3 text-sm font-semibold text-[#31564a]">{group.label}</h4> : null}
                <div className="space-y-3">
                  {groupRepeaterFieldConditions(group.fields).map(({ field, conditionalGroups }) => (
                    <Fragment key={field.id}>
                      <EmbeddedNestedQuestionEditor
                        question={field}
                        kind="record"
                        legacy={legacy}
                        sourceQuestions={flattenQuestions(question.metadata.fields)}
                        onUpdate={onUpdateNestedQuestion}
                        onDeleteOption={onDeleteNestedOption}
                      />
                      {conditionalGroups.map((conditionalGroup) => (
                        <div
                          key={`${field.id}-${conditionalGroup.signature}`}
                          className="ml-4 space-y-3 border-l-2 border-[#a8cdbb] pl-4"
                        >
                          <p className="text-xs font-semibold text-[#356352]">
                            {describeRepeaterFieldCondition(conditionalGroup.conditions, group.fields)}
                          </p>
                          {conditionalGroup.fields.map((conditionalField) => (
                            <EmbeddedNestedQuestionEditor
                              key={conditionalField.id}
                              question={conditionalField}
                              kind="record"
                              legacy={legacy}
                              sourceQuestions={flattenQuestions(question.metadata.fields)}
                              onUpdate={onUpdateNestedQuestion}
                              onDeleteOption={onDeleteNestedOption}
                            />
                          ))}
                        </div>
                      ))}
                    </Fragment>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </div>
      ) : null}

      {question.type === "repeater" && question.metadata?.presentation ? (
        <Collapsible className="mt-5 border-t border-[#d9e5df] pt-4">
          <CollapsibleTrigger className="flex w-full items-center justify-between text-left">
            <div>
              <p className="text-sm font-semibold text-[#24453b]">Table and popup wording</p>
              <p className="mt-1 text-xs text-[#71857d]">Edit add/empty/dialog text, column labels and row formatting.</p>
            </div>
            <ChevronDown className="h-4 w-4 text-[#60786f] transition-transform data-[state=open]:rotate-180" />
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-3 space-y-3">
            <InlinePresentationEditor structureLocked={disabled} presentation={question.metadata.presentation} onChange={(patch) => onChange("metadata", { ...question.metadata, presentation: { ...question.metadata.presentation, ...patch } })} />
          </CollapsibleContent>
        </Collapsible>
      ) : null}
    </div>
  );
}

function PortalBuilderQuestion({
  activeQuestion,
  allEntries = [],
  canAddFollowUps = false,
  disabled,
  entry,
  followUpNode = null,
  legacy,
  onAddOption,
  onChangeQuestion,
  onChangeQuestionType,
  onCloseEditor,
  onDeleteNestedOption,
  onDeleteQuestion,
  onDeleteEntry = null,
  onDeleteOption,
  onEdit,
  onOpenFollowUps,
  onUpdateNestedQuestion,
  onUpdateOption,
  options,
  showOptions,
  onMoveQuestion,
  canMoveUp = false,
  canMoveDown = false,
  structureLocked = false,
}) {
  if (isDisplayEntry(entry)) {
    return (
      <PortalBuilderContentItem
        entry={entry}
        activeQuestion={activeQuestion}
        disabled={disabled}
        legacy={structureLocked}
        canMoveUp={canMoveUp}
        canMoveDown={canMoveDown}
        onEdit={onEdit}
        onChange={onChangeQuestion}
        onMove={onMoveQuestion}
        onDelete={onDeleteQuestion}
        onCloseEditor={onCloseEditor}
      />
    );
  }
  const entryQuestions = getEntryQuestions(entry);
  const isEditing = Boolean(activeQuestion && entryQuestions.some((question) => question.id === activeQuestion.id));
  const primaryQuestion = entry.questions?.[0];
  const canDelete = Boolean(onDeleteEntry) && Boolean(primaryQuestion);

  return (
    <article className="group/question space-y-3 border-b border-[#dce5e1] pb-6 last:border-0 last:pb-0" data-testid="portal-builder-question">
      <div className="relative rounded-xl border border-transparent transition hover:border-[#dce6e1] hover:bg-[#fbfcfb]">
        <div className="absolute right-3 top-3 flex items-center gap-1.5">
          {canDelete ? (
            <button
              type="button"
              aria-label={`Delete ${entry.label}`}
              title="Delete question"
              disabled={disabled}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#ecd3d3] bg-white text-red-600 opacity-100 shadow-sm transition hover:border-red-300 hover:bg-red-50 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300 disabled:pointer-events-none disabled:opacity-50 sm:opacity-0 sm:group-hover/question:opacity-100"
              onClick={() => onDeleteEntry(primaryQuestion)}
            >
              <Trash2 className="h-4 w-4" />
            </button>
          ) : null}
          <button
            type="button"
            aria-label={`Edit ${entry.label}`}
            title="Edit question"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#d2dfd8] bg-white text-[#45685d] opacity-100 shadow-sm transition hover:border-[#8eb2a3] hover:bg-[#eef7f2] focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F726B]/30 sm:opacity-0 sm:group-hover/question:opacity-100"
            onClick={() => onEdit(primaryQuestion)}
          >
            <Pencil className="h-4 w-4" />
          </button>
        </div>
        {entry.showGroup ? <h3 data-testid="portal-group-heading" className={`border-b border-[#dce5e1] pb-2 pt-2 ${canDelete ? "pr-24" : "pr-12"} text-lg font-semibold text-[#17372e]`}>{entry.group}</h3> : null}
        <div className={`px-0.5 pt-3 ${canDelete ? "pr-24" : "pr-12"}`}>
          <p className="text-sm font-medium leading-none text-[#17372e]">{entry.label}{entry.required ? <span className="ml-1 text-red-600">*</span> : null}</p>
          {primaryQuestion?.description ? <p className="mt-2 text-sm font-normal text-gray-600">{primaryQuestion.description}</p> : null}
        </div>
        <div className="px-0.5"><PortalAnswerPreview entry={entry} /></div>

        {followUpNode?.branches.length ? (
          <FollowUpSummary node={followUpNode} entries={allEntries} onOpen={onOpenFollowUps} />
        ) : canAddFollowUps && entryCanHaveFollowUps(entry) && !isEditing ? (
          <button
            type="button"
            className="mt-3 inline-flex items-center gap-1.5 rounded-md px-1 py-0.5 text-xs font-semibold text-[#2b5f4d] opacity-100 transition hover:underline focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F726B]/30 sm:opacity-0 sm:group-hover/question:opacity-100"
            onClick={() => onOpenFollowUps(primaryQuestion.id)}
          >
            <GitBranch className="h-3.5 w-3.5" />Add follow-up question
          </button>
        ) : null}

        {isEditing ? (
          <ProposedInlineQuestionEditor
            disabled={disabled}
            legacy={legacy}
            onAddOption={onAddOption}
            onChange={onChangeQuestion}
            onChangeType={onChangeQuestionType}
            onClose={onCloseEditor}
            onDeleteNestedOption={onDeleteNestedOption}
            onDeleteQuestion={onDeleteQuestion}
            onDeleteOption={onDeleteOption}
            onOpenFollowUps={canAddFollowUps ? () => onOpenFollowUps(activeQuestion.id) : undefined}
            onUpdateNestedQuestion={onUpdateNestedQuestion}
            onUpdateOption={onUpdateOption}
            options={options}
            question={activeQuestion}
            showOptions={showOptions}
          />
        ) : null}
      </div>
    </article>
  );
}

function QuestionCrmSyncPanel({ question, disabled, onChange }) {
  const mapping = normalizeCrmMapping(question?.metadata?.crm) || { mode: CRM_MAPPING_MODES.unconfigured };
  const mode = mapping.mode || CRM_MAPPING_MODES.unconfigured;
  const moduleName = mapping.module || moduleForCrmTarget(mapping.target);
  const fields = moduleName ? listCrmCatalogFields(moduleName) : [];
  const selectedField = fields.find((field) => field.apiName === mapping.fieldApiName);
  const transforms = selectedField ? compatibleTransformsFor(question.type, selectedField.type) : [];
  const optionValues = Array.isArray(question.options) ? question.options : [];

  function emit(patch) {
    if (patch.mode === CRM_MAPPING_MODES.unconfigured) {
      onChange(null);
      return;
    }
    if (patch.mode === CRM_MAPPING_MODES.portal_only) {
      onChange({ mode: CRM_MAPPING_MODES.portal_only });
      return;
    }
    const next = {
      mode: CRM_MAPPING_MODES.field,
      target: patch.target || mapping.target || "",
      module: "",
      fieldApiName: patch.fieldApiName || mapping.fieldApiName || "",
      transform: patch.transform || mapping.transform || "",
      clearPolicy: patch.clearPolicy || mapping.clearPolicy || CRM_CLEAR_POLICIES.preserve_when_empty,
      optionMap: patch.optionMap || mapping.optionMap || {},
    };
    next.module = moduleForCrmTarget(next.target) || "";
    if (patch.target && patch.target !== mapping.target) {
      next.fieldApiName = "";
      next.transform = "";
      next.optionMap = {};
    }
    onChange(next);
  }

  return (
    <div className="space-y-3 rounded-xl border border-[#e1e9e5] bg-[#f8fbf9] p-4">
      <div>
        <h4 className="text-sm font-semibold text-[#24453b]">CRM synchronization</h4>
        <p className="text-xs text-[#71857d]">Map this answer to a verified Zoho field. Module and field names cannot be typed freely.</p>
      </div>
      <div className="space-y-2">
        <FieldLabel htmlFor="crm-mode">CRM handling</FieldLabel>
        <select id="crm-mode" className={selectClassName} value={mode} disabled={disabled} onChange={(event) => emit({ mode: event.target.value })}>
          <option value="unconfigured">Not configured</option>
          <option value="portal_only">Portal only</option>
          <option value="field">Sync to a CRM field</option>
        </select>
      </div>
      {mode === CRM_MAPPING_MODES.field ? (
        <>
          <div className="space-y-2">
            <FieldLabel htmlFor="crm-target">Target record</FieldLabel>
            <select id="crm-target" className={selectClassName} value={mapping.target || ""} disabled={disabled} onChange={(event) => emit({ mode: "field", target: event.target.value })}>
              <option value="">Select a target</option>
              <option value="matter">Matter (Deals)</option>
              <option value="main_contact">Main applicant contact</option>
              <option value="profile_record">This profile&apos;s dependant record</option>
            </select>
          </div>
          <div className="space-y-2">
            <FieldLabel htmlFor="crm-field">Zoho field</FieldLabel>
            <select id="crm-field" className={selectClassName} value={mapping.fieldApiName || ""} disabled={disabled || !moduleName} onChange={(event) => emit({ mode: "field", fieldApiName: event.target.value })}>
              <option value="">Select an approved field</option>
              {fields.map((field) => (
                <option key={field.apiName} value={field.apiName}>{field.label} ({field.apiName})</option>
              ))}
            </select>
            {selectedField ? (
              <p className="text-xs text-[#71857d]">{selectedField.label} · {selectedField.apiName} · {moduleName} · {selectedField.type}</p>
            ) : null}
          </div>
          <div className="space-y-2">
            <FieldLabel htmlFor="crm-transform">Transform</FieldLabel>
            <select id="crm-transform" className={selectClassName} value={mapping.transform || ""} disabled={disabled || !transforms.length} onChange={(event) => emit({ mode: "field", transform: event.target.value })}>
              <option value="">Select a transform</option>
              {transforms.map((transform) => <option key={transform} value={transform}>{transform}</option>)}
            </select>
          </div>
          <div className="space-y-2">
            <FieldLabel htmlFor="crm-clear-policy">Empty value policy</FieldLabel>
            <select id="crm-clear-policy" className={selectClassName} value={mapping.clearPolicy || CRM_CLEAR_POLICIES.preserve_when_empty} disabled={disabled} onChange={(event) => emit({ mode: "field", clearPolicy: event.target.value })}>
              <option value="preserve_when_empty">Preserve CRM value when empty</option>
              <option value="clear_when_empty">Clear CRM value when empty</option>
            </select>
          </div>
          {selectedField?.type === "picklist" && optionValues.length ? (
            <div className="space-y-2">
              <FieldLabel hint="portal value → Zoho value">Option mapping</FieldLabel>
              {optionValues.map((option) => (
                <div key={option.value} className="grid gap-2 md:grid-cols-[1fr_1fr]">
                  <p className="flex h-10 items-center font-mono text-xs text-[#60786f]">{option.value}</p>
                  <select
                    aria-label={`Map ${option.value}`}
                    className={selectClassName}
                    value={mapping.optionMap?.[option.value] || ""}
                    disabled={disabled}
                    onChange={(event) => emit({
                      mode: "field",
                      optionMap: { ...mapping.optionMap, [option.value]: event.target.value },
                    })}
                  >
                    <option value="">Not mapped</option>
                    {(selectedField.picklistValues || []).map((value) => <option key={value} value={value}>{value}</option>)}
                  </select>
                </div>
              ))}
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function RecordFieldWording({ fields, onChange, legacy, depth = 0 }) {
  return <div className="space-y-4">
    {fields.map((field) => field.metadata?.storageOnly || field.metadata?.editorLocked ? (
      <div key={field.id} className="rounded-lg border border-dashed border-[#cbdad3] bg-[#f6f8f7] px-3 py-2" style={{ marginLeft: `${Math.min(depth, 3) * 10}px` }}>
        <p className="font-mono text-[11px] text-[#71857d]">{field.answerKey} · {field.type}</p>
        <p className="mt-1 text-xs text-[#60786f]">Locked compatibility value{field.metadata?.lockReason ? `: ${field.metadata.lockReason}` : ""}</p>
      </div>
    ) : <div key={field.id} className="space-y-3 border-l-2 border-[#b9d6ca] pl-4" style={{ marginLeft: `${Math.min(depth, 3) * 10}px` }}>
      <p className="font-mono text-[11px] text-[#71857d]">{field.answerKey} · {field.type}</p>
      <FieldLabel htmlFor={`record-${field.id}-label`}>Field text</FieldLabel>
      <Textarea id={`record-${field.id}-label`} rows={2} className="border-[#d7e4de] bg-white" value={field.label} onChange={(event) => onChange(field.id, "label", event.target.value)} />
      <div className="space-y-2">
        <FieldLabel htmlFor={`record-${field.id}-description`}>Help text</FieldLabel>
        <Input id={`record-${field.id}-description`} className={inputClassName} value={field.description || ""} onChange={(event) => onChange(field.id, "description", event.target.value)} />
      </div>
      <div className="space-y-2">
        <FieldLabel htmlFor={`record-${field.id}-placeholder`}>Placeholder</FieldLabel>
        <Input id={`record-${field.id}-placeholder`} className={inputClassName} value={field.placeholder || ""} onChange={(event) => onChange(field.id, "placeholder", event.target.value)} />
      </div>
      {field.options?.map((option, index) => <div key={option.value} className="space-y-1">
        <FieldLabel htmlFor={`record-${field.id}-option-${index}`}>Option label <span className="font-mono font-normal text-[#71857d]">({option.value})</span></FieldLabel>
        <Input id={`record-${field.id}-option-${index}`} className={inputClassName} value={option.label} onChange={(event) => onChange(field.id, "option", { index, label: event.target.value })} />
      </div>)}
      {field.metadata?.fields?.length ? <RecordFieldWording fields={field.metadata.fields} onChange={onChange} legacy={legacy} depth={depth + 1} /> : null}
    </div>)}
  </div>;
}

function FriendlyConditionEditor({ question, idBase, sourceQuestions, onUpdate }) {
  const firstCondition = question.visibleIf?.[0] || null;
  const availableSources = sourceQuestions.filter(
    (candidate) => candidate.id !== question.id && candidate.answerKey
  );
  const sourceQuestion = availableSources.find(
    (candidate) => candidate.answerKey === firstCondition?.field
  );
  const sourceOptions = getQuestionOptions(sourceQuestion);
  const checkboxValue = getCheckboxConditionEditorValue(firstCondition);
  const conditionValue = Array.isArray(firstCondition?.value)
    ? firstCondition.value.join(", ")
    : firstCondition?.value === undefined
      ? ""
      : String(firstCondition.value);

  const updateCondition = (field, value) => {
    onUpdate(question.id, (current) => {
      const conditions = current.visibleIf?.length
        ? [...current.visibleIf]
        : [{ field: "answer_key", op: "equals", value: "yes" }];
      const nextCondition = { ...conditions[0], [field]: value };
      const nextSource = availableSources.find(
        (candidate) => candidate.answerKey === nextCondition.field
      );
      conditions[0] = normalizeConditionForSource(nextCondition, nextSource);
      return { ...current, visibleIf: conditions };
    }, true);
  };

  const updateSource = (answerKey) => {
    const nextSource = availableSources.find(
      (candidate) => candidate.answerKey === answerKey
    );
    const options = getQuestionOptions(nextSource);
    onUpdate(question.id, (current) => {
      const conditions = current.visibleIf?.length
        ? [...current.visibleIf]
        : [{ field: answerKey, op: "equals", value: "" }];
      conditions[0] = normalizeConditionForSource({
        ...conditions[0],
        field: answerKey,
        op: "equals",
        value: nextSource?.type === "checkbox" ? true : options[0]?.value ?? "",
      }, nextSource);
      return { ...current, visibleIf: conditions };
    }, true);
  };

  const toggleCondition = (enabled) => {
    if (!enabled) {
      onUpdate(question.id, (current) => ({ ...current, visibleIf: [] }), true);
      return;
    }
    const fallbackQuestion = availableSources[0];
    const fallbackOptions = getQuestionOptions(fallbackQuestion);
    onUpdate(question.id, (current) => ({
      ...current,
      visibleIf: [{
        field: fallbackQuestion?.answerKey || "answer_key",
        op: "equals",
        value: fallbackQuestion?.type === "checkbox"
          ? true
          : fallbackOptions[0]?.value ?? "",
      }, ...(current.visibleIf || []).slice(1)],
    }), true);
  };

  return (
    <div className="space-y-3 rounded-lg border border-[#e1e9e5] bg-white p-3">
      <label className="flex items-center gap-3 text-sm font-semibold text-[#24453b]">
        <input
          id={`${idBase}-conditional`}
          type="checkbox"
          className="h-4 w-4 accent-[#4F726B]"
          checked={Boolean(firstCondition)}
          disabled={!firstCondition && availableSources.length === 0}
          onChange={(event) => toggleCondition(event.target.checked)}
        />
        Show this question conditionally
      </label>
      {firstCondition?.op === "anyOf" ? <AnyOfConditionNotice condition={firstCondition} /> : firstCondition ? (
        <div className="grid gap-3 md:grid-cols-3">
          <div className="space-y-2">
            <FieldLabel htmlFor={`${idBase}-condition-question`}>After this question</FieldLabel>
            <select
              id={`${idBase}-condition-question`}
              className={selectClassName}
              value={firstCondition.field || ""}
              onChange={(event) => updateSource(event.target.value)}
            >
              <option value="" disabled>Select a question</option>
              {!sourceQuestion && firstCondition.field ? (
                <option value={firstCondition.field}>Current linked question</option>
              ) : null}
              {availableSources.map((candidate) => (
                <option key={candidate.id} value={candidate.answerKey}>{candidate.label}</option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <FieldLabel htmlFor={`${idBase}-condition-operator`}>Rule</FieldLabel>
            <select
              id={`${idBase}-condition-operator`}
              className={selectClassName}
              value={firstCondition.op || "equals"}
              onChange={(event) => updateCondition("op", event.target.value)}
            >
              {CONDITION_OPERATORS.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <FieldLabel htmlFor={`${idBase}-condition-answer`}>Answer</FieldLabel>
            {["exists", "notExists"].includes(firstCondition.op) ? (
              <p id={`${idBase}-condition-answer`} className="flex h-10 items-center text-sm text-[#60786f]">
                No answer needs to be selected.
              </p>
            ) : sourceOptions.length ? (
              <select
                id={`${idBase}-condition-answer`}
                className={selectClassName}
                multiple={["in", "notIn"].includes(firstCondition.op)}
                value={["in", "notIn"].includes(firstCondition.op)
                  ? Array.isArray(firstCondition.value)
                    ? firstCondition.value
                    : [firstCondition.value].filter(Boolean)
                  : firstCondition.value ?? ""}
                onChange={(event) => updateCondition(
                  "value",
                  ["in", "notIn"].includes(firstCondition.op)
                    ? Array.from(event.target.selectedOptions || []).map((option) => option.value)
                    : event.target.value
                )}
              >
                <option value="" disabled>Select an answer</option>
                {sourceOptions.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            ) : sourceQuestion?.type === "checkbox" ? (
              <select
                id={`${idBase}-condition-answer`}
                className={selectClassName}
                value={checkboxValue}
                onChange={(event) => updateCondition(
                  "value",
                  ["in", "notIn"].includes(firstCondition.op)
                    ? event.target.value === "both"
                      ? [true, false]
                      : [event.target.value === "true"]
                    : event.target.value === "true"
                )}
              >
                <option value="true">Checked</option>
                <option value="false">Not checked</option>
                {["in", "notIn"].includes(firstCondition.op) ? (
                  <option value="both">Either answer</option>
                ) : null}
              </select>
            ) : (
              <Input
                id={`${idBase}-condition-answer`}
                className={inputClassName}
                value={conditionValue}
                onChange={(event) => updateCondition(
                  "value",
                  ["in", "notIn"].includes(firstCondition.op)
                    ? event.target.value.split(",").map((value) => value.trim())
                    : event.target.value
                )}
              />
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function EmbeddedNestedQuestionEditor({
  question,
  kind,
  depth = 0,
  legacy,
  sourceQuestions,
  onUpdate,
  onDeleteOption,
  onChangeType = null,
  showCondition = true,
  showNested = true,
  plain = false,
}) {
  const idBase = `${kind}-${question.id}`;
  const options = getQuestionOptions(question);
  const recordFieldSources = flattenQuestions(question.metadata?.fields || []);
  const showOptions = ["select", "radio", "yesNo"].includes(question.type)
    || Array.isArray(question.options);

  const updateOptionLabel = (optionIndex, label) => {
    onUpdate(question.id, (current) => ({
      ...current,
      options: getQuestionOptions(current).map((option, index) =>
        index === optionIndex ? { ...option, label } : option
      ),
    }), true);
  };

  const addOption = () => {
    onUpdate(question.id, (current) => ({
      ...current,
      options: [
        ...getQuestionOptions(current),
        { value: makeChoiceValue(), label: `Option ${getQuestionOptions(current).length + 1}` },
      ],
    }), true);
  };

  return (
    <div
      className={plain ? "space-y-4" : "space-y-4 rounded-lg border border-[#d9e6e0] bg-[#f8fbf9] p-4"}
      style={plain ? undefined : { marginLeft: `${Math.min(depth, 3) * 10}px` }}
    >
      {plain ? null : (
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#70877e]">
          {kind === "follow-up" ? "Follow-up question" : "Record field"}
        </p>
      )}
      <div className="space-y-2">
        <FieldLabel htmlFor={`${idBase}-label`}>Question text</FieldLabel>
        <Textarea
          id={`${idBase}-label`}
          rows={2}
          className="border-[#d7e4de] bg-white"
          value={question.label || ""}
          onChange={(event) => onUpdate(
            question.id,
            (current) => ({ ...current, label: event.target.value }),
            false
          )}
        />
      </div>
      {onChangeType ? (
        <div className="space-y-2">
          <FieldLabel htmlFor={`${idBase}-type`}>Answer field</FieldLabel>
          <select id={`${idBase}-type`} className={selectClassName} value={question.type} onChange={(event) => onChangeType(event.target.value)}>
            {QUESTION_TYPES.filter(([value]) => value !== "repeater" || question.type === "repeater").map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </div>
      ) : null}
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-2">
          <FieldLabel htmlFor={`${idBase}-description`}>Help text</FieldLabel>
          <Input
            id={`${idBase}-description`}
            className={inputClassName}
            value={question.description || ""}
            onChange={(event) => onUpdate(
              question.id,
              (current) => ({ ...current, description: event.target.value }),
              legacy && !Object.hasOwn(question.metadata || {}, "originalDescription")
            )}
          />
        </div>
        <div className="space-y-2">
          <FieldLabel htmlFor={`${idBase}-placeholder`}>Placeholder</FieldLabel>
          <Input
            id={`${idBase}-placeholder`}
            className={inputClassName}
            value={question.placeholder || ""}
            onChange={(event) => onUpdate(
              question.id,
              (current) => ({ ...current, placeholder: event.target.value }),
              legacy && !Object.hasOwn(question.metadata || {}, "originalPlaceholder")
            )}
          />
        </div>
      </div>
      <label className="flex items-start gap-3 rounded-lg border border-[#e1e9e5] bg-white p-3 text-sm text-[#38564b]">
        <input
          type="checkbox"
          className="mt-0.5 h-4 w-4 accent-[#1f6654]"
          checked={Boolean(question.required)}
          onChange={(event) => onUpdate(
            question.id,
            (current) => ({ ...current, required: event.target.checked }),
            true
          )}
        />
        <span>
          <span className="block font-semibold text-[#24453b]">Answer is required</span>
          <span className="mt-1 block text-xs text-[#71857d]">Clients must complete this field before continuing.</span>
        </span>
      </label>
      {question.type === "select" && [undefined, "countries"].includes(question.optionsSource) ? (
        <div className="space-y-2 rounded-lg border border-[#e1e9e5] bg-white p-3">
          <FieldLabel htmlFor={`${idBase}-choices-source`}>Where do the choices come from?</FieldLabel>
          <select
            id={`${idBase}-choices-source`}
            className={selectClassName}
            disabled={legacy}
            value={question.optionsSource === "countries" ? "countries" : "own"}
            onChange={(event) => onUpdate(
              question.id,
              (current) => {
                const next = { ...current };
                if (event.target.value === "countries") next.optionsSource = "countries";
                else delete next.optionsSource;
                return next;
              },
              false
            )}
          >
            <option value="own">My own list of choices</option>
            <option value="countries">List of countries</option>
          </select>
          {question.optionsSource === "countries" ? (
            <p className="text-xs text-[#71857d]">Clients pick from the full country list, the same list used elsewhere in the questionnaire.</p>
          ) : null}
        </div>
      ) : null}
      {showOptions && !question.optionsSource ? (
        <div className="space-y-3 rounded-lg border border-[#e1e9e5] bg-white p-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h5 className="text-sm font-semibold text-[#24453b]">Answer choices</h5>
              <p className="text-xs text-[#71857d]">Edit the labels clients see.</p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              id={`${idBase}-add-option`}
              aria-label={`Add choice for ${question.label}`}
              disabled={question.type === "yesNo"}
              onClick={addOption}
            >
              <Plus />
              Add answer choice
            </Button>
          </div>
          <div className="space-y-2">
            {options.map((option, optionIndex) => (
              <div key={`${option.value}-${optionIndex}`} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_36px]">
                <Input
                  id={`${idBase}-option-${optionIndex + 1}-label`}
                  className={inputClassName}
                  aria-label={`Choice ${optionIndex + 1} for ${question.label}`}
                  value={option.label}
                  onChange={(event) => updateOptionLabel(optionIndex, event.target.value)}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  id={`${idBase}-delete-option-${optionIndex + 1}`}
                  aria-label={`Delete choice ${optionIndex + 1} for ${question.label}`}
                  className="text-red-600 hover:bg-red-50"
                  disabled={question.type === "yesNo" || options.length <= 1}
                  onClick={() => onDeleteOption(question, optionIndex)}
                >
                  <Trash2 />
                </Button>
              </div>
            ))}
          </div>
        </div>
      ) : null}
      {showCondition ? (
        <FriendlyConditionEditor
          question={question}
          idBase={idBase}
          sourceQuestions={sourceQuestions}
          onUpdate={onUpdate}
        />
      ) : null}
      {showNested && question.followUps?.map((followUp) => (
        <EmbeddedNestedQuestionEditor
          key={followUp.id}
          question={followUp}
          kind="follow-up"
          depth={depth + 1}
          legacy={legacy}
          sourceQuestions={sourceQuestions}
          onUpdate={onUpdate}
          onDeleteOption={onDeleteOption}
        />
      ))}
      {showNested && question.metadata?.fields?.map((field) => (
        <EmbeddedNestedQuestionEditor
          key={field.id}
          question={field}
          kind="record"
          depth={depth + 1}
          legacy={legacy}
          sourceQuestions={recordFieldSources}
          onUpdate={onUpdate}
          onDeleteOption={onDeleteOption}
        />
      ))}
    </div>
  );
}

/*
 * Follow-up questions (new layout).
 * A follow-up is a question with a display rule on an earlier answer. The canvas shows a
 * short summary under the question that reveals it; editing opens one large dialog with the
 * trigger, a branch per answer and every follow-up (including fields inside a record popup).
 */
const FOLLOW_UP_TRIGGER_TYPES = new Set(["yesNo", "radio", "select", "checkbox"]);
// Triggers with more choices than this list only the answers that already have follow-ups.
const FOLLOW_UP_ALL_BRANCHES_LIMIT = 4;
const STRUCTURE_LOCKED_MESSAGE = "This page hasn't been rebuilt in the new system yet, so you can change its wording and choices but not its layout. To add or move questions, ask your developer to rebuild this page.";
const CORE_PAGE_LOCKED_MESSAGE = "This is a core page that the client portal needs in its current layout. You can change its wording and choices, but not add, move or remove its questions.";
// Start, Included Applicants and Other Family are fixed on purpose; every other locked page is simply not rebuilt yet.
function isCoreWorkflowPage(page) {
  return /-workflow-(start|profile|other-family)$/.test(String(page?.metadata?.builtInPageId || ""));
}
function structureLockedMessage(page) {
  return isCoreWorkflowPage(page) ? CORE_PAGE_LOCKED_MESSAGE : STRUCTURE_LOCKED_MESSAGE;
}

/** Answers a follow-up rule can name. Choices loaded at run time (optionsSource) cannot be listed. */
function getTriggerChoices(question) {
  if (!question || question.optionsSource || !FOLLOW_UP_TRIGGER_TYPES.has(question.type)) return [];
  if (question.type === "checkbox") return [{ value: true, label: "Checked" }, { value: false, label: "Not checked" }];
  return getQuestionOptions(question).map((option) => ({ value: option.value, label: option.label || String(option.value) }));
}

function entryCanTrigger(entry) {
  return entry?.kind === "question" && entry.questions?.length === 1 && getTriggerChoices(entry.questions[0]).length > 0;
}

/**
 * Any single-answer question can reveal follow-ups. Choice questions offer one branch per
 * answer; every other type (text, number, long text, a single date field, a choice list loaded
 * at run time…) uses a display rule built from the supported operators. Split dates and
 * repeating lists cannot: a record list has no single answer to read.
 */
function entryCanHaveFollowUps(entry) {
  return entry?.kind === "question"
    && entry.questions?.length === 1
    && entry.questions[0]?.type !== "repeater"
    && Boolean(entry.questions[0]?.answerKey);
}

const FOLLOW_UP_RULE_LIMITATIONS = "Only the first display rule can be edited here; any other rules on this item are kept. Combined “any of” rules are edited in Advanced JSON.";

/** Answer type change for a record (popup) field; record fields cannot hold their own records. */
function applyRecordFieldType(question, type) {
  const metadata = { ...(question.metadata || {}) };
  delete metadata.fields;
  delete metadata.collection;
  const next = { ...question, type };
  if (Object.keys(metadata).length) next.metadata = metadata;
  else delete next.metadata;
  if (type === "yesNo") return { ...next, options: DEFAULT_YES_NO_OPTIONS.map((option) => ({ ...option })) };
  if (["select", "radio"].includes(type)) {
    const existing = getQuestionOptions(question);
    return {
      ...next,
      options: existing.length ? existing : [{ value: "option_1", label: "Option 1" }, { value: "option_2", label: "Option 2" }],
    };
  }
  return next;
}

function followUpBranchHeading(branch, choices, entries) {
  if (branch.kind === "answer") return `If “${branch.label}”`;
  const values = ruleAnswerValues(branch.conditions || []);
  if (values) {
    return `If ${values.map((value) => `“${choices.find((choice) => choice.value === value)?.label ?? String(value)}”`).join(" or ")}`;
  }
  return describeClientCondition(branch.conditions, entries)
    .replace(/^Shown /, "")
    .replace(/^./, (character) => character.toUpperCase());
}

function followUpNodeMeta(entry) {
  if (isDisplayEntry(entry)) return QUESTIONNAIRE_DISPLAY_TYPE_LABELS[entry.kind] || "Content";
  if (entry.kind === "date") return "Date";
  if (entry.kind === "repeater") {
    const count = entry.nestedEntries?.length || 0;
    return `Record list · ${count} popup field${count === 1 ? "" : "s"}`;
  }
  return `${questionTypeLabel(entry.questions?.[0]?.type)}${entry.required ? " · Required" : ""}`;
}

function followUpNoun(entry, level) {
  if (level === "record") return "field";
  if (entry?.kind === "heading") return "heading";
  if (entry?.kind === "paragraph") return "explanatory text";
  return "question";
}

/** Canvas summary under a question that reveals others: which answer shows what. Stateless. */
function FollowUpSummary({ node, entries, onOpen }) {
  const followUps = descendantNodes(node);
  if (!followUps.length) return null;
  const choices = entryCanHaveFollowUps(node.entry) ? getTriggerChoices(node.entry.questions[0]) : [];
  const branches = getAnswerBranches(node, choices).filter((branch) => branch.children.length);
  return (
    <div data-testid="follow-up-summary" className="mt-4 rounded-lg border border-[#d6e4dd] bg-[#f6faf8] px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-semibold text-[#24453b]">
          <GitBranch className="h-4 w-4 text-[#4F726B]" />
          {followUps.length} follow-up {followUps.length === 1 ? "question" : "questions"}
        </p>
        <Button type="button" variant="outline" size="sm" className="border-[#c8d9d1] bg-white text-[#38564b]" onClick={() => onOpen(node.entry.questions[0].id)}>
          <Pencil className="h-3.5 w-3.5" />Edit follow-up questions
        </Button>
      </div>
      <ul className="mt-2 space-y-1.5">
        {branches.map((branch) => (
          <li key={branch.id} className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm">
            <span className="font-medium text-[#356352]">{followUpBranchHeading(branch, choices, entries)}</span>
            <span aria-hidden="true" className="text-[#8aa39a]">→</span>
            {branch.children.map((child, index) => {
              const nested = descendantNodes(child).length;
              return (
                <span key={child.entry.id} className="inline-flex items-baseline gap-1">
                  <button
                    type="button"
                    aria-label={`Edit follow-up ${child.entry.label}`}
                    className="rounded text-left text-[#24453b] underline decoration-[#a8cdbb] underline-offset-4 hover:decoration-[#244D42] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F726B]/30"
                    onClick={() => onOpen(child.entry.questions[0].id)}
                  >
                    {child.entry.label}
                  </button>
                  {nested ? <span className="text-xs text-[#71857d]">+{nested} more</span> : null}
                  {index < branch.children.length - 1 ? <span aria-hidden="true" className="text-[#8aa39a]">·</span> : null}
                </span>
              );
            })}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** "Show this question when the answer to … is [Yes] [No]". Stateless. */
function FollowUpRuleControl({ idBase, noun, triggerLabel, choices, conditions, entries, disabled, onChange, onChangeCondition }) {
  const selected = ruleAnswerValues(conditions.slice(0, 1)) || [];
  if (!choices.length && onChangeCondition) {
    // The question has no fixed answers to pick from: edit the rule with the supported operators.
    const condition = conditions[0] || {};
    const op = condition.op || "equals";
    const noValue = ["exists", "notExists"].includes(op);
    const multi = ["in", "notIn"].includes(op);
    const valueText = Array.isArray(condition.value) ? condition.value.join(", ") : condition.value === undefined ? "" : String(condition.value);
    return (
      <div className="mt-4 rounded-xl border border-[#b9d9c8] bg-[#f0f7f3] p-4" data-testid="follow-up-rule">
        <p className="text-sm font-semibold text-[#24453b]">Show this {noun} when the answer to “{triggerLabel}”</p>
        {condition.op === "anyOf" ? (
          <p className="mt-3 text-xs leading-5 text-[#60786f]">This is a combined “any of” rule: {describeClientCondition(conditions, entries).replace(/^Shown /, "shown ")}. Edit it in Advanced JSON.</p>
        ) : (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <select
              id={`${idBase}-rule-operator`}
              aria-label="Rule"
              className={selectClassName}
              value={op}
              disabled={disabled}
              onChange={(event) => onChangeCondition({ op: event.target.value, value: condition.value })}
            >
              {CONDITION_OPERATORS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            {noValue ? (
              <p className="flex h-10 items-center text-sm text-[#60786f]">No answer needs to be entered.</p>
            ) : (
              <Input
                id={`${idBase}-rule-value`}
                aria-label={multi ? "Answers, separated by commas" : "Answer"}
                className={inputClassName}
                value={valueText}
                disabled={disabled}
                placeholder={multi ? "Answer 1, Answer 2" : "Answer"}
                onChange={(event) => onChangeCondition({
                  op,
                  value: multi ? event.target.value.split(",").map((value) => value.trim()) : event.target.value,
                })}
              />
            )}
          </div>
        )}
        <p className="mt-3 text-xs leading-5 text-[#60786f]">
          {FOLLOW_UP_RULE_LIMITATIONS}
        </p>
      </div>
    );
  }
  const toggle = (value) => {
    const isOn = selected.includes(value);
    const next = choices
      .map((choice) => choice.value)
      .filter((candidate) => (candidate === value ? !isOn : selected.includes(candidate)));
    if (next.length) onChange(next);
  };
  const help = !selected.length
    ? `Current rule: ${describeClientCondition(conditions, entries).replace(/^Shown /, "shown ")}.${choices.length ? " Choose an answer to replace it." : " Edit this rule in Advanced JSON."}`
    : selected.length > 1
      ? `Clients see this ${noun} when they choose any of the selected answers.`
      : `Select more answers to show this ${noun} for any of them.`;
  return (
    <div className="mt-4 rounded-xl border border-[#b9d9c8] bg-[#f0f7f3] p-4" data-testid="follow-up-rule">
      <p className="text-sm font-semibold text-[#24453b]">Show this {noun} when the answer to “{triggerLabel}” is</p>
      {choices.length ? (
        <div role="group" aria-label={`Answers that show this ${noun}`} className="mt-3 flex flex-wrap gap-2">
          {choices.map((choice, index) => {
            const isOn = selected.includes(choice.value);
            const locked = disabled || (isOn && selected.length === 1);
            return (
              <label
                key={String(choice.value)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition focus-within:ring-2 focus-within:ring-[#4F726B]/30 ${isOn ? "border-[#244D42] bg-[#244D42] text-white" : "border-[#c8d9d1] bg-white text-[#38564b] hover:border-[#8eb2a3]"} ${locked ? "cursor-default" : "cursor-pointer"} ${disabled ? "opacity-60" : ""}`}
              >
                <input
                  id={`${idBase}-answer-${index + 1}`}
                  type="checkbox"
                  className="sr-only"
                  aria-label={`Show when the answer is ${choice.label}`}
                  checked={isOn}
                  disabled={locked}
                  onChange={() => toggle(choice.value)}
                />
                {isOn ? <Check className="h-3.5 w-3.5" /> : null}
                {choice.label}
              </label>
            );
          })}
        </div>
      ) : null}
      <p className="mt-3 text-xs leading-5 text-[#60786f]">
        {help}
        {conditions.length > 1 ? " Its other display rules are kept." : ""}
      </p>
    </div>
  );
}

/**
 * The follow-up dialog: the trigger and every follow-up it reveals on the left, the selected
 * one on the right. Stateless — the builder owns the selection and does every edit; `editor`
 * is the builder's editor for the selected question or record field.
 */
function FollowUpQuestionsDialog({
  rootNodes,
  onAddQuestion,
  newRootIds = new Set(),
  pageForest,
  pageEntries,
  selectedPageNode,
  record,
  selectedRecordNode,
  locked,
  lockedCorePage = false,
  disabled,
  error,
  editor,
  onSelect,
  onAdd,
  onAddRecordField,
  onSetRule,
  onSetCondition,
  onMove,
  recordFieldDrag = null,
  onDelete,
  onClose,
  onDiscardNew,
}) {
  const activeNode = selectedRecordNode || selectedPageNode;
  // The question group (a question plus its follow-ups) the selection belongs to; names the dialog.
  const rootNode = rootNodes.find((root) => root === selectedPageNode || descendantNodes(root).includes(selectedPageNode)) || rootNodes[0];
  const isNewQuestion = newRootIds.size > 0;
  const activeRootIsNew = newRootIds.has(rootNode.entry.id);
  const level = selectedRecordNode ? "record" : "page";
  const forest = level === "record" ? record.forest : pageForest;
  const entries = level === "record" ? record.entries : pageEntries;
  const position = activeNode ? nodeBranchPosition(forest, activeNode) : null;
  const siblings = position ? position.siblings : level === "record" ? record.forest.roots : [];
  const siblingIndex = activeNode ? siblings.indexOf(activeNode) : -1;
  const noun = followUpNoun(activeNode?.entry, level);
  const kindLabel = !activeNode
    ? ""
    : level === "record"
      ? position ? "Popup follow-up field" : "Popup field"
      : rootNodes.includes(activeNode) ? "Question" : `Follow-up ${noun}`;
  const ruleParent = position?.parent || null;
  const ruleField = activeNode?.entry.conditions?.[0]?.field;
  const ruleTrigger = ruleParent
    ? ruleParent.entry.questions.find((question) => question.answerKey === ruleField) || ruleParent.entry.questions[0]
    : null;

  const isSelected = (node, nodeLevel) => (nodeLevel === "record"
    ? node === selectedRecordNode
    : node === selectedPageNode && !selectedRecordNode);
  const select = (node, nodeLevel) => (nodeLevel === "record"
    ? onSelect(selectedPageNode.entry.questions[0].id, node.entry.questions[0].id)
    : onSelect(node.entry.questions[0].id, ""));

  const addButtonClassName = "mt-1 inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-xs font-semibold text-[#2b5f4d] transition hover:bg-[#e3f0ea] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F726B]/30 disabled:cursor-not-allowed disabled:opacity-50";

  function renderBranches(node, nodeLevel, nodeEntries) {
    const canTrigger = entryCanHaveFollowUps(node.entry);
    const choices = canTrigger ? getTriggerChoices(node.entry.questions[0]) : [];
    // Empty answers are offered for the dialog's own question and for whichever trigger is selected.
    const offerEmpty = canTrigger && (rootNodes.includes(node) || isSelected(node, nodeLevel));
    if (!node.branches.length && !offerEmpty) return null;
    const freeRule = canTrigger && !choices.length;
    const branches = getAnswerBranches(node, choices);
    const listEveryAnswer = offerEmpty && choices.length <= FOLLOW_UP_ALL_BRANCHES_LIMIT;
    const visible = branches.filter((branch) => branch.children.length || (branch.kind === "answer" && listEveryAnswer));
    const otherAnswers = offerEmpty && !listEveryAnswer
      ? branches.filter((branch) => branch.kind === "answer" && !branch.children.length)
      : [];
    const addNoun = nodeLevel === "record" ? "field" : "question";
    return (
      <div className="mt-1 space-y-2 pl-3">
        {visible.map((branch) => (
          <div key={branch.id} className="border-l-2 border-[#cfe2d8] pl-3" data-testid="follow-up-branch">
            <p className="pt-1 text-xs font-semibold text-[#356352]">{followUpBranchHeading(branch, choices, nodeEntries)}</p>
            {branch.children.length ? (
              <ul className="mt-1 space-y-1">{branch.children.map((child) => renderNode(child, nodeLevel, nodeEntries))}</ul>
            ) : null}
            <button type="button" className={addButtonClassName} disabled={disabled || locked} onClick={() => onAdd({ level: nodeLevel, node, branch })}>
              <Plus className="h-3.5 w-3.5" />
              {branch.kind === "answer" ? `Add ${addNoun} for “${branch.label}”` : `Add ${addNoun} with this rule`}
            </button>
          </div>
        ))}
        {freeRule && offerEmpty ? (
          <div className="border-l-2 border-[#cfe2d8] pl-3">
            <button
              type="button"
              className={addButtonClassName}
              disabled={disabled || locked}
              onClick={() => onAdd({ level: nodeLevel, node, branch: { kind: "new-rule", conditions: null, children: [] } })}
            >
              <Plus className="h-3.5 w-3.5" />Add {addNoun} shown by a rule
            </button>
            {!node.branches.length ? (
              <p className="pl-1.5 text-[11px] leading-4 text-[#71857d]">This question has no fixed answers, so a follow-up starts with the rule “has an answer”. Change the rule on the right.</p>
            ) : null}
          </div>
        ) : null}
        {otherAnswers.length ? (
          <select
            aria-label={`Add a follow-up ${addNoun} for another answer`}
            className={`${selectClassName} h-9 text-xs`}
            value=""
            disabled={disabled || locked}
            onChange={(event) => {
              const branch = otherAnswers[Number(event.target.value)];
              if (branch) onAdd({ level: nodeLevel, node, branch });
            }}
          >
            <option value="" disabled>Add a follow-up {addNoun} for the answer…</option>
            {otherAnswers.map((branch, index) => <option key={branch.id} value={index}>{branch.label}</option>)}
          </select>
        ) : null}
      </div>
    );
  }

  function renderNode(node, nodeLevel, nodeEntries) {
    const selected = isSelected(node, nodeLevel);
    const followUpCount = descendantNodes(node).length;
    const showRecordFields = nodeLevel === "page" && record && node === selectedPageNode;
    // Popup fields can be dragged into a new order (the Move up / Move down buttons stay available).
    const reorderable = nodeLevel === "record" && Boolean(recordFieldDrag) && record?.forest.roots.includes(node) && record.forest.roots.length > 1;
    return (
      <li
        key={node.entry.id}
        {...(reorderable ? recordFieldDrag.bind(node.entry.questions[0]?.id || node.entry.id, { disabled: disabled || locked }) : {})}
        data-testid={nodeLevel === "record" ? "record-field-row" : undefined}
        data-field-id={nodeLevel === "record" ? (node.entry.questions[0]?.id || node.entry.id) : undefined}
        title={reorderable ? "Drag to reorder" : undefined}
        className={reorderable ? "rounded-lg data-[drop-target=true]:ring-2 data-[drop-target=true]:ring-[#79ae97] data-[dragging=true]:opacity-50" : undefined}
      >
        <button
          type="button"
          aria-current={selected ? "true" : undefined}
          aria-label={`Edit “${node.entry.label}”`}
          className={`flex w-full items-start gap-2 rounded-lg border px-3 py-2 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F726B]/30 ${selected ? "border-[#244D42] bg-white shadow-sm ring-1 ring-[#244D42]" : "border-transparent hover:border-[#d2dfd8] hover:bg-white"}`}
          onClick={() => select(node, nodeLevel)}
        >
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium leading-snug text-[#17372e] [overflow-wrap:anywhere]">
              {node.entry.label}{node.entry.required ? <span className="ml-1 text-red-600">*</span> : null}
            </span>
            <span className="mt-0.5 block text-xs text-[#71857d]">
              {followUpNodeMeta(node.entry)}{followUpCount ? ` · ${followUpCount} follow-up${followUpCount === 1 ? "" : "s"}` : ""}
            </span>
          </span>
          {selected ? <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-[#244D42]" /> : null}
        </button>
        {renderBranches(node, nodeLevel, nodeEntries)}
        {showRecordFields ? (
          <div className="ml-3 mt-2 rounded-lg border border-[#dce6e1] bg-white/70 p-2" data-testid="follow-up-record-fields">
            <p className="px-1 pb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#70877e]">Fields in the Add/Edit popup</p>
            {record.forest.roots.length ? (
              <ul className="space-y-1">{record.forest.roots.map((field) => renderNode(field, "record", record.entries))}</ul>
            ) : (
              <p className="px-1 py-2 text-xs text-[#8a9b95]">No fields yet.</p>
            )}
            <button type="button" className={addButtonClassName} disabled={disabled || locked} onClick={onAddRecordField}>
              <Plus className="h-3.5 w-3.5" />Add field to the popup
            </button>
          </div>
        ) : null}
      </li>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#18352d]/35 p-2 backdrop-blur-[1px] sm:p-4"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="follow-up-dialog-title"
        aria-describedby="follow-up-dialog-description"
        data-testid="follow-up-dialog"
        className="flex h-[min(92vh,880px)] w-full max-w-[1180px] flex-col overflow-hidden rounded-2xl border border-[#dce6e1] bg-white text-[#17372e] shadow-2xl"
      >
        <header className="flex items-start justify-between gap-4 border-b border-[#e3eae6] px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#5d776d]"><GitBranch className="h-4 w-4" />Question and follow-ups</p>
            <h2 id="follow-up-dialog-title" className="mt-1 text-lg font-semibold leading-snug text-[#17372e] [overflow-wrap:anywhere] sm:text-xl">{rootNode.entry.label}</h2>
            <p id="follow-up-dialog-description" className="mt-1 hidden text-sm text-[#6d8179] sm:block">Clients only see a follow-up after giving the answer it is listed under. Choose any item on the left to edit it.</p>
          </div>
          <button type="button" className="inline-flex shrink-0 items-center gap-2 rounded-md px-2 py-1 text-sm font-medium text-[#5d776d] hover:bg-[#f0f5f2] hover:text-[#24453b]" onClick={onClose}>Close <X className="h-4 w-4" /></button>
        </header>
        {locked ? (
          <div className="border-b border-amber-200 bg-amber-50 px-5 py-2.5 text-sm text-amber-800 sm:px-6">
            {lockedCorePage
              ? "This is a core page that the client portal needs in its current layout. You can change wording and choices, but you cannot add follow-up questions here. To leave this page out of a questionnaire, untick it under Customise structure."
              : "On this page you can change wording and remove questions. Adding follow-up questions needs this page to be rebuilt first."}
          </div>
        ) : null}
        <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,2fr)_minmax(0,3fr)] lg:grid-cols-[minmax(300px,380px)_minmax(0,1fr)] lg:grid-rows-1">
          <nav aria-label="Question and follow-ups" className="min-h-0 overflow-y-auto border-b border-[#e3eae6] bg-[#f8fbf9] p-3 lg:border-b-0 lg:border-r">
            <ul className="space-y-1">{rootNodes.map((root) => renderNode(root, "page", pageEntries))}</ul>
            <div className="mt-3 border-t border-[#e3eae6] pt-3" data-testid="add-standalone-question">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full justify-center border-[#244D42] bg-white font-semibold text-[#244D42] hover:bg-[#e3f0ea]"
                disabled={disabled || locked}
                onClick={onAddQuestion}
              >
                <Plus />Add question
              </Button>
              <p className="mt-1.5 text-[11px] leading-4 text-[#71857d]">
                Adds a regular question that clients always see. To show a question only after a certain answer, use the “Add question for …” buttons under that answer instead.
              </p>
            </div>
          </nav>
          <div className="min-h-0 overflow-y-auto p-5 sm:p-6">
            {error ? (
              <div role="alert" className="mb-4 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"><CircleAlert className="mt-0.5 h-4 w-4 shrink-0" /><span className="whitespace-pre-wrap">{error}</span></div>
            ) : null}
            {activeNode ? (
              <>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#70877e]">{kindLabel}</p>
                {/* The dialog title already names its own question. */}
                {activeNode !== rootNode ? (
                  <h3 className="mt-1 text-lg font-semibold leading-snug text-[#17372e] [overflow-wrap:anywhere]">{activeNode.entry.label}</h3>
                ) : null}
                {ruleParent ? (
                  <FollowUpRuleControl
                    idBase={`follow-up-${activeNode.entry.id}`}
                    noun={noun}
                    triggerLabel={ruleParent.entry.label}
                    choices={getTriggerChoices(ruleTrigger)}
                    conditions={activeNode.entry.conditions}
                    entries={entries}
                    disabled={disabled || locked}
                    onChange={(values) => onSetRule({ level, node: activeNode, values })}
                    onChangeCondition={(rule) => onSetCondition({ level, node: activeNode, ...rule })}
                  />
                ) : null}
                <div className="mt-5">{editor}</div>
                <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-[#e6ece9] pt-4">
                  {siblings.length > 1 ? (
                    <>
                      <Button type="button" variant="outline" size="sm" className="border-[#d2dfd8] bg-white text-[#38564b]" disabled={disabled || locked || siblingIndex <= 0} onClick={() => onMove({ level, node: activeNode, direction: -1 })}><ArrowUp />Move up</Button>
                      <Button type="button" variant="outline" size="sm" className="border-[#d2dfd8] bg-white text-[#38564b]" disabled={disabled || locked || siblingIndex < 0 || siblingIndex >= siblings.length - 1} onClick={() => onMove({ level, node: activeNode, direction: 1 })}><ArrowDown />Move down</Button>
                    </>
                  ) : null}
                  <Button type="button" variant="ghost" size="sm" className="ml-auto text-red-600 hover:bg-red-50 hover:text-red-700" disabled={disabled} onClick={() => onDelete({ level, node: activeNode })}><Trash2 />Delete {noun}</Button>
                </div>
              </>
            ) : (
              <p className="text-sm text-[#71857d]">Choose a question on the left to edit it.</p>
            )}
          </div>
        </div>
        <footer className="flex flex-col gap-3 border-t border-[#e3eae6] bg-[#fbfcfb] px-5 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p className="text-xs text-[#71857d]">
            {isNewQuestion
              ? "Choose Keep question to keep this new question in your draft, or discard it. Use Save changes on the page to save the draft; nothing becomes active automatically."
              : "Changes go into your draft straight away. Use Save changes on the page to keep them."}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {activeRootIsNew ? (
              <Button type="button" variant="outline" className="border-[#d2dfd8] bg-white text-[#38564b]" onClick={() => onDiscardNew(rootNode.entry.id)}><Trash2 />Discard new question</Button>
            ) : null}
            <Button type="button" className="bg-[#244D42] text-white hover:bg-[#183a31]" onClick={isNewQuestion ? () => onClose({ keep: true }) : onClose}><Check />{isNewQuestion ? "Keep question" : "Done"}</Button>
          </div>
        </footer>
      </section>
    </div>
  );
}

/**
 * Confirmation before a question (with its follow-ups) leaves the definition, or the reason it
 * cannot yet. Stateless: the request is built by requestQuestionDeletion in the builder.
 */
function DeleteQuestionDialog({ request, disabled, onCancel, onConfirm }) {
  const blocked = request.blockers.length > 0;
  const quoted = `“${request.label}”`;
  const list = (items) => (
    <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
      {items.map((item) => <li key={item} className="[overflow-wrap:anywhere]">{item}</li>)}
    </ul>
  );
  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#18352d]/45 p-4 backdrop-blur-[1px]"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onCancel(); }}
    >
      <section
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-question-title"
        aria-describedby="delete-question-description"
        data-testid="delete-question-dialog"
        className="w-full max-w-lg rounded-2xl border border-[#d6e4dd] bg-white p-5 shadow-xl sm:p-6"
      >
        <div className="flex items-start gap-3">
          <span className={`mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${blocked ? "bg-amber-50 text-amber-700" : "bg-red-50 text-red-600"}`}>
            {blocked ? <CircleAlert className="h-4 w-4" /> : <Trash2 className="h-4 w-4" />}
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="delete-question-title" className="text-base font-semibold text-[#17372e] [overflow-wrap:anywhere]">
              {blocked ? `${quoted} can’t be deleted yet` : `Delete the ${request.noun} ${quoted}?`}
            </h2>
            <div id="delete-question-description" className="mt-2 space-y-3 text-sm leading-relaxed text-[#38564b]">
              {blocked ? (
                <>
                  <div>
                    <p>{quoted} controls when {request.blockers.length === 1 ? "this appears" : "these appear"}:</p>
                    {list(request.blockers)}
                  </div>
                  <p>Change {request.blockers.length === 1 ? "its display rule" : "their display rules"} or delete {request.blockers.length === 1 ? "it" : "them"} first. Nothing has been changed.</p>
                </>
              ) : (
                <>
                  <p>It will disappear from the client portal when these changes are published.</p>
                  {request.collectsAnswers ? <p>Answers clients have already saved will not be deleted.</p> : null}
                  {request.followUpLabels.length ? (
                    <div>
                      <p className="font-medium text-[#24453b]">Its follow-up {request.followUpLabels.length === 1 ? "question is" : "questions are"} deleted too:</p>
                      {list(request.followUpLabels)}
                    </div>
                  ) : null}
                  {request.cleanups.length ? (
                    <div data-testid="delete-question-cleanups" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900">
                      <p className="font-medium">This also removes:</p>
                      {list(request.cleanups)}
                    </div>
                  ) : null}
                </>
              )}
            </div>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          {blocked ? (
            <Button type="button" className="bg-[#4F726B] text-white hover:bg-[#3d625a]" onClick={onCancel}>OK</Button>
          ) : (
            <>
              <Button type="button" variant="outline" className="border-[#cfddd6] bg-white text-[#38564b]" onClick={onCancel}>Cancel</Button>
              <Button type="button" className="bg-red-600 text-white hover:bg-red-700" disabled={disabled} onClick={onConfirm}><Trash2 />Delete {request.noun}</Button>
            </>
          )}
        </div>
      </section>
    </div>
  );
}

function EmptyPane({ onCreate }) {
  return (
    <section className="flex min-h-[560px] flex-col items-center justify-center rounded-2xl border border-dashed border-[#cbdad3] bg-white/70 px-6 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#e8f4ee] text-[#4F726B]">
        <Layers3 className="h-7 w-7" />
      </div>
      <h2 className="mt-5 text-xl font-semibold text-[#17372e]">Choose a questionnaire to edit</h2>
      <p className="mt-2 max-w-md text-sm leading-6 text-[#60786f]">
        Select a saved questionnaire or a built-in visa questionnaire on the left to see its current pages and questions.
      </p>
      <Button type="button" className="mt-5 bg-[#4F726B] text-white" onClick={onCreate}>
        <Plus className="h-4 w-4" />
        Add questionnaire
      </Button>
    </section>
  );
}

function BuilderLayoutToggle({ value, onChange }) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#d8e4de] bg-white p-1.5 shadow-sm">
      <span className="px-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#71857d]">
        Layout
      </span>
      <div className="flex rounded-lg bg-[#f1f5f3] p-1" role="group" aria-label="Questionnaire builder layout">
        <button
          type="button"
          aria-pressed={value === BUILDER_LAYOUTS.CURRENT}
          className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
            value === BUILDER_LAYOUTS.CURRENT
              ? "bg-white text-[#24453b] shadow-sm"
              : "text-[#6d8179] hover:text-[#24453b]"
          }`}
          onClick={() => onChange(BUILDER_LAYOUTS.CURRENT)}
        >
          Old layout
        </button>
        <button
          type="button"
          aria-pressed={value === BUILDER_LAYOUTS.PROPOSED}
          className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
            value === BUILDER_LAYOUTS.PROPOSED
              ? "bg-[#244D42] text-white shadow-sm"
              : "text-[#6d8179] hover:text-[#24453b]"
          }`}
          onClick={() => onChange(BUILDER_LAYOUTS.PROPOSED)}
        >
          Current layout
        </button>
      </div>
    </div>
  );
}

function BuilderSaveActions({ isBusy, isDirty, isSaving, savedDefinition, onCancel, onSave }) {
  return (
    <section aria-label="Questionnaire changes" className="flex flex-col gap-4 rounded-xl border border-[#dbe7e1] bg-white px-5 py-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
      <p aria-live="polite" className="text-sm text-[#60786f]">{isDirty ? "You have unsaved changes." : "All changes saved."}</p>
      <div className="flex flex-wrap gap-2 sm:justify-end">
        <Button type="button" variant="outline" className="border-[#cfddd6] bg-white text-[#38564b]" disabled={isBusy || !isDirty || !savedDefinition} onClick={onCancel}>Cancel changes</Button>
        <Button type="button" className="bg-[#4F726B] text-white hover:bg-[#3d625a]" disabled={isBusy || !isDirty} onClick={onSave}>{isSaving ? <Loader2 className="animate-spin" /> : <Save />}Save changes</Button>
      </div>
    </section>
  );
}

export default function AdminQuestionnaireBuilder({
  embeddedInMatter = false,
  initialLayout = BUILDER_LAYOUTS.CURRENT,
  initialView = "editor",
} = {}) {
  const matterData = useMatterData();
  const { confirm } = useDialogs();
  const [publishReview, setPublishReview] = useState(null);
  const publishReviewResolver = useRef(null);
  const [versionHistoryOpen, setVersionHistoryOpen] = useState(false);
  const [definitions, setDefinitions] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [definition, setDefinition] = useState(null);
  const [savedDefinition, setSavedDefinition] = useState(null);
  const [activePageId, setActivePageId] = useState("");
  const [activeQuestionId, setActiveQuestionId] = useState("");
  const [jsonText, setJsonText] = useState("");
  const [jsonError, setJsonError] = useState("");
  const [jsonHasPendingEdits, setJsonHasPendingEdits] = useState(false);
  const [error, setError] = useState("");
  const [savedQuestionnairesError, setSavedQuestionnairesError] = useState("");
  const [notice, setNotice] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingDefinition, setIsLoadingDefinition] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [openRowMenuKey, setOpenRowMenuKey] = useState("");
  const [openInsertMenuKey, setOpenInsertMenuKey] = useState("");
  const [definitionSearch, setDefinitionSearch] = useState("");
  const [libraryView, setLibraryView] = useState("grid");
  const [activeVisaTab, setActiveVisaTab] = useState("all");
  const [adminView, setAdminView] = useState(() =>
    embeddedInMatter && initialView !== "list" ? "editor" : "library"
  );
  const [editorLayout, setEditorLayout] = useState(() => normalizeBuilderLayout(initialLayout));
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewPersonId, setPreviewPersonId] = useState(PREVIEW_PERSON_IDS["main-applicant"]);
  const [expandedPageGroupKeys, setExpandedPageGroupKeys] = useState([]);
  const [newSectionDialog, setNewSectionDialog] = useState(null);
  const [copySectionDialog, setCopySectionDialog] = useState(null);
  // Drag and drop (each also has keyboard-accessible move buttons).
  const sectionDrag = useDragReorder((sourceId, targetId) => dropSectionOnSection(sourceId, targetId), "section");
  const groupDrag = useDragReorder((sourceKey, targetKey) => dropStructureGroup(sourceKey, targetKey), "group");
  const recordFieldDrag = useDragReorder((sourceId, targetId) => reorderRepeaterField(sourceId, targetId), "record-field");
  const questionDrag = useDragReorder((sourceId, targetId) => reorderPrimaryEntry(sourceId, targetId), "question");
  const [proposedNavigationOpen, setProposedNavigationOpen] = useState(false);
  const [pageSearch, setPageSearch] = useState("");
  const [questionEditorOpen, setQuestionEditorOpen] = useState(false);
  const [sectionSettingsOpen, setSectionSettingsOpen] = useState(false);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [createMode, setCreateMode] = useState("copy");
  const [createName, setCreateName] = useState("");
  const [createMatterType, setCreateMatterType] = useState("482");
  const [createSourceKey, setCreateSourceKey] = useState("");
  // Open follow-up dialog: the page and trigger it belongs to, plus the selected record field
  // (when a record popup field is selected, activeQuestionId is its record question).
  const [followUpDialog, setFollowUpDialog] = useState(null);
  // Pending "Delete question" confirmation (see requestQuestionDeletion).
  const [deleteRequest, setDeleteRequest] = useState(null);
  const adminContentRef = useRef(null);
  const selectionRequestId = useRef(0);
  const listRequestId = useRef(0);

  const builderIsDirty = useMemo(
    () => JSON.stringify(definition) !== JSON.stringify(savedDefinition),
    [definition, savedDefinition]
  );
  const isDirty = builderIsDirty || jsonHasPendingEdits;
  const isBusy = isLoading || isLoadingDefinition || isSaving || isDeleting;
  const activePageIndex = useMemo(
    () => definition?.pages?.findIndex((page) => page.id === activePageId) ?? -1,
    [activePageId, definition]
  );
  const activePage = activePageIndex >= 0 ? definition.pages[activePageIndex] : null;
  const activeQuestionIndex = useMemo(
    () => activePage?.questions?.findIndex((question) => question.id === activeQuestionId) ?? -1,
    [activePage, activeQuestionId]
  );
  const activeQuestion = activeQuestionIndex >= 0 ? activePage.questions[activeQuestionIndex] : null;
  const legacyPage = activePage?.metadata?.renderer === "legacy";
  const machineKeysLocked = definition?.status === "active";
  const registeredRoutes = useMemo(() => getRegisteredRoutes(definition), [definition]);
  const nextAvailableRoute = useMemo(() => {
    const usedRoutes = new Set(definition?.pages?.map((page) => page.route));
    return registeredRoutes.find((route) => !usedRoutes.has(route.href)) || null;
  }, [definition?.pages, registeredRoutes]);
  const availableRoutesByGroup = useMemo(() => {
    const usedRoutes = new Set(definition?.pages?.map((page) => page.route));
    const routesByGroup = new Map();
    registeredRoutes.forEach((route) => {
      if (usedRoutes.has(route.href)) return;
      const groupKey = getQuestionnairePageGroupKey({ route: route.href });
      if (!routesByGroup.has(groupKey)) routesByGroup.set(groupKey, route);
    });
    return routesByGroup;
  }, [definition?.pages, registeredRoutes]);
  const pageQuestions = useMemo(
    () => flattenQuestions(activePage?.questions),
    [activePage]
  );
  const conditionSourceQuestions = useMemo(
    () => pageQuestions.filter(
      (question) => question.id !== activeQuestion?.id && question.answerKey && !isQuestionnaireDisplayItem(question)
    ),
    [activeQuestion?.id, pageQuestions]
  );
  const preferredAudienceKey = embeddedInMatter
    ? questionnaireAudienceKey(matterData?.questionnaireDefinition)
    : "";
  const availableDefinitionEntries = useMemo(
    () => embeddedInMatter
      ? getEmbeddedQuestionnaireCatalog(definitions)
      : definitions.map((item) => ({
          audienceKey: questionnaireAudienceKey(item),
          definition: item,
          source: "saved",
        })),
    [definitions, embeddedInMatter]
  );
  const filteredDefinitions = useMemo(() => {
    const search = definitionSearch.trim().toLowerCase();
    return availableDefinitionEntries.filter(({ definition: item }) =>
      [item.title, item.id, audienceLabel(item)].some((value) =>
        String(value || "").toLowerCase().includes(search)
      )
    );
  }, [availableDefinitionEntries, definitionSearch]);
  const adminLibraryEntries = useMemo(() => {
    const savedEntries = definitions.map((item) => ({
      definition: item,
      source: "saved",
      key: `saved:${item.id}`,
    }));
    const savedAudiences = new Set(
      savedEntries.map((entry) => questionnaireAudienceKey(entry.definition))
    );
    const includedBuiltInAudiences = new Set();
    const builtInEntries = [...questionnaireBuiltInTemplates, temporaryWork482Definition]
      .filter((item) => {
        const audienceKey = questionnaireAudienceKey(item);
        if (savedAudiences.has(audienceKey) || includedBuiltInAudiences.has(audienceKey)) {
          return false;
        }
        includedBuiltInAudiences.add(audienceKey);
        return true;
      })
      .map((item) => ({
        definition: item,
        source: "builtIn",
        key: `builtIn:${item.id}`,
      }));
    const stageOrder = (entry) => QUESTIONNAIRE_STAGE_ORDER[entry.source === "builtIn" ? "template" : entry.definition.status] ?? 1;
    return [...savedEntries, ...builtInEntries].sort((left, right) =>
      stageOrder(left) - stageOrder(right)
      || definitionUpdatedAt(right.definition) - definitionUpdatedAt(left.definition)
      || String(left.definition.title || left.definition.id).localeCompare(String(right.definition.title || right.definition.id))
      || left.key.localeCompare(right.key)
    );
  }, [definitions]);
  const filteredAdminLibraryEntries = useMemo(() => {
    const search = definitionSearch.trim().toLowerCase();
    return adminLibraryEntries.filter(({ definition: item }) => {
      const matchesSearch = !search || [visaTypeLabel(item), item.title, item.id, audienceLabel(item)].some((value) =>
        String(value || "").toLowerCase().includes(search)
      );
      return matchesSearch;
    });
  }, [adminLibraryEntries, definitionSearch]);
  const visaTabs = useMemo(() => {
    const groups = new Map();
    filteredAdminLibraryEntries.forEach((entry) => {
      const label = visaTypeLabel(entry.definition);
      groups.set(label, (groups.get(label) || 0) + 1);
    });
    return [...groups.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([label, count]) => ({ key: label, label, count }));
  }, [filteredAdminLibraryEntries]);
  const selectedVisaTab = visaTabs.some((tab) => tab.key === activeVisaTab) ? activeVisaTab : "all";
  const visibleLibraryEntries = useMemo(
    () => (selectedVisaTab === "all"
      ? filteredAdminLibraryEntries
      : filteredAdminLibraryEntries.filter((entry) => visaTypeLabel(entry.definition) === selectedVisaTab)),
    [filteredAdminLibraryEntries, selectedVisaTab]
  );
  const createSourceEntries = useMemo(() => {
    return definitions
      .map((item) => ({
        definition: item,
        source: "saved",
        key: `saved:${item.id}`,
      }));
  }, [definitions]);
  // Sidebar labels, order and step numbers follow the Client Portal sidebar (not page headings
  // or the order pages are stored in); see questionnaireNavigation.js.
  const allPagesSidebar = useMemo(() => buildQuestionnaireSidebar(definition), [definition]);
  const definitionDriven = isDefinitionNavigation(definition);
  const pageGroups = useMemo(
    () => (allPagesSidebar.definitionDriven
      // Definition-driven: every included group is listed, even while empty, so sections can be added to it.
      ? allPagesSidebar.entries.map((entry) => ({ key: entry.key, label: entry.label, pages: entry.items.map((item) => item.page) }))
      : groupQuestionnairePages(allPagesSidebar.items.map((item) => item.page))),
    [allPagesSidebar]
  );
  // Groups the structure panel can switch on or off, included ones first in sidebar order.
  const structureGroups = useMemo(() => {
    const includedKeys = definitionDriven ? getIncludedGroupKeys(definition) : [];
    const selectable = SELECTABLE_GROUP_KEYS.filter((key) => !includedKeys.includes(key));
    const keys = [...includedKeys, ...selectable];
    if (!keys.includes("shared") && getGroupPages(definition, "shared").length) keys.push("shared");
    return keys.map((key) => ({
      key,
      label: NAVIGATION_GROUPS[key]?.label || key,
      included: includedKeys.includes(key),
      pageCount: getGroupPages(definition, key).length,
    }));
  }, [definition, definitionDriven]);
  const navigationLabelById = allPagesSidebar.labelById;
  const proposedSidebar = useMemo(
    () => buildQuestionnaireSidebar(definition, { isVisible: isProposedAdminPageVisible }),
    [definition]
  );
  const proposedPageNumberById = proposedSidebar.stepNumberById;
  const pagePresentations = useMemo(
    () => new Map((definition?.pages || []).map((page) => [
      page.id,
      getClientQuestionnairePresentation(page, definition),
    ])),
    [definition]
  );
  const activePagePresentation = activePage
    ? pagePresentations.get(activePage.id) || getClientQuestionnairePresentation(activePage, definition)
    : null;
  const pageForest = useMemo(
    () => buildConditionalForest(activePagePresentation?.entries || []),
    [activePagePresentation]
  );
  const activePageGroupKey = activePage
    ? getQuestionnairePageGroupKey(activePage)
    : pageGroups[0]?.key || "";
  const activePageGroup = pageGroups.find((group) => group.key === activePageGroupKey)
    || pageGroups[0]
    || null;
  const filteredPages = useMemo(() => {
    const search = pageSearch.trim().toLowerCase();
    return (activePageGroup?.pages || []).filter((page) =>
      !search || [navigationLabelById.get(page.id), page.title, page.id].some((value) => String(value || "").toLowerCase().includes(search))
    );
  }, [activePageGroup?.pages, navigationLabelById, pageSearch]);

  useEffect(() => {
    let cancelled = false;
    const requestId = ++selectionRequestId.current;
    const currentListRequestId = ++listRequestId.current;

    async function load() {
      try {
        setIsLoading(true);
        const listPayload = await apiRequest("/api/questionnaire-definitions");
        const list = getDefinitionsFromResponse(listPayload);
        if (cancelled || currentListRequestId !== listRequestId.current) return;

        const ownerQuestionnaires = getOwnerQuestionnaires(list);
        setDefinitions(list);
        setSavedQuestionnairesError("");
        if (requestId !== selectionRequestId.current) return;
        if (embeddedInMatter) {
          const catalog = getEmbeddedQuestionnaireCatalog(ownerQuestionnaires);
          const preferredEntry = catalog.find(
            (entry) => entry.audienceKey === preferredAudienceKey && entry.definition.status === "active"
          ) || catalog.find(
            (entry) => entry.audienceKey === preferredAudienceKey && entry.source === "builtIn"
          ) || catalog.find(
            (entry) => entry.audienceKey === preferredAudienceKey
          ) || catalog[0];
          if (preferredEntry?.source === "builtIn") {
            createDefinitionFrom(preferredEntry.definition, {
              starter: true,
              checkDiscard: false,
            });
            return;
          }
          if (preferredEntry?.definition) {
            const loaded = prepareDefinition(preferredEntry.definition);
            if (cancelled || requestId !== selectionRequestId.current) return;

            setSelectedId(loaded.id);
            setDefinition(loaded);
            setSavedDefinition(clone(loaded));
            setActivePageId(loaded.pages[0]?.id || "");
            setActiveQuestionId(loaded.pages[0]?.questions?.[0]?.id || "");
            setJsonText(JSON.stringify(loaded, null, 2));
            setJsonHasPendingEdits(false);
            return;
          }
        }
        if (!ownerQuestionnaires.length) {
          createDefinitionFrom(questionnaireBuiltInTemplates[0], { starter: true, checkDiscard: false });
          return;
        }

        const firstId = String(ownerQuestionnaires[0].id || ownerQuestionnaires[0].definitionId || "");
        if (!firstId) return;
        const loaded = prepareDefinition(ownerQuestionnaires[0]);
        if (cancelled || requestId !== selectionRequestId.current) return;

        setSelectedId(loaded.id);
        setDefinition(loaded);
        setSavedDefinition(clone(loaded));
        setActivePageId(loaded.pages[0]?.id || "");
        setActiveQuestionId(loaded.pages[0]?.questions?.[0]?.id || "");
        setJsonText(JSON.stringify(loaded, null, 2));
        setJsonHasPendingEdits(false);
      } catch (loadError) {
        if (!cancelled && currentListRequestId === listRequestId.current) {
          setSavedQuestionnairesError(`Saved questionnaires could not be loaded. ${loadError.message}`);
          if (requestId === selectionRequestId.current) {
            const fallbackTemplate = embeddedInMatter
              ? questionnaireBuiltInTemplates.find(
                  (template) => questionnaireAudienceKey(template) === preferredAudienceKey
                ) || questionnaireBuiltInTemplates[0]
              : questionnaireBuiltInTemplates[0];
            createDefinitionFrom(fallbackTemplate, { starter: true, checkDiscard: false });
          }
        }
      } finally {
        if (!cancelled && currentListRequestId === listRequestId.current) setIsLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
    // This is the initial load only; request ids preserve the selected item while it runs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const warnBeforeUnload = (event) => {
      if (!isDirty) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnBeforeUnload);
    return () => window.removeEventListener("beforeunload", warnBeforeUnload);
  }, [isDirty]);

  useEffect(() => {
    if (embeddedInMatter || adminView !== "editor" || !activePageId) return undefined;
    const frame = window.requestAnimationFrame(() => {
      adminContentRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activePageId, adminView, embeddedInMatter, questionEditorOpen]);

  async function confirmDiscard() {
    if (!isDirty) return true;
    return confirm({
      tone: "warning",
      title: "Discard unsaved changes?",
      description: "Your questionnaire edits have not been saved yet. Continuing will discard them.",
      details: ["The version saved on the server stays available."],
      cancelLabel: "Keep editing",
      confirmLabel: "Discard changes",
    });
  }

  function selectPageGroup(groupKey) {
    const firstPage = pageGroups.find((group) => group.key === groupKey)?.pages?.[0];
    if (!firstPage) return;
    setPageSearch("");
    setActivePageId(firstPage.id);
    setActiveQuestionId(firstPage.questions?.[0]?.id || "");
    setQuestionEditorOpen(false);
    setSectionSettingsOpen(false);
  }

  function discardDefinitionChanges() {
    if (!savedDefinition || !isDirty) return;
    const restored = clone(savedDefinition);
    setDefinition(restored);
    setJsonText(JSON.stringify(restored, null, 2));
    setJsonHasPendingEdits(false);
    setJsonError("");
    setError("");
    setNotice("Unsaved changes discarded.");
    const restoredPage = restored.pages?.find((page) => page.id === activePageId) || restored.pages?.[0];
    setActivePageId(restoredPage?.id || "");
    if (!restoredPage?.questions?.some((question) => question.id === activeQuestionId)) {
      setActiveQuestionId(restoredPage?.questions?.[0]?.id || "");
      setQuestionEditorOpen(false);
    }
  }

  async function loadList(preferredId = selectedId) {
    const requestId = ++selectionRequestId.current;
    const currentListRequestId = ++listRequestId.current;
    try {
      setError("");
      setSavedQuestionnairesError("");
      setNotice("");
      setIsLoading(true);
      const payload = await apiRequest("/api/questionnaire-definitions");
      if (currentListRequestId !== listRequestId.current) return;
      const list = getDefinitionsFromResponse(payload);
      const ownerQuestionnaires = getOwnerQuestionnaires(list);
      setDefinitions(list);
      if (requestId !== selectionRequestId.current) return;

      if (embeddedInMatter) {
        const catalog = getEmbeddedQuestionnaireCatalog(ownerQuestionnaires);
        const selectedAudienceKey = questionnaireAudienceKey(definition);
        const preferredEntry = catalog.find(
          (entry) => entry.source === "saved" && String(entry.definition.id) === String(preferredId)
        ) || catalog.find(
          (entry) => entry.audienceKey === selectedAudienceKey && entry.definition.status === "active"
        ) || catalog.find(
          (entry) => entry.audienceKey === selectedAudienceKey && entry.source === "builtIn"
        ) || catalog.find(
          (entry) => entry.audienceKey === selectedAudienceKey
        ) || catalog.find(
          (entry) => entry.audienceKey === preferredAudienceKey && entry.definition.status === "active"
        ) || catalog.find(
          (entry) => entry.audienceKey === preferredAudienceKey && entry.source === "builtIn"
        ) || catalog.find(
          (entry) => entry.audienceKey === preferredAudienceKey
        ) || catalog[0];

        if (preferredEntry?.source === "builtIn") {
          createDefinitionFrom(preferredEntry.definition, {
            starter: true,
            checkDiscard: false,
          });
          return;
        }
        if (preferredEntry?.definition) {
          const loaded = await fetchDefinition(preferredEntry.definition.id);
          if (requestId !== selectionRequestId.current) return;
          setSelectedId(loaded.id);
          setDefinition(loaded);
          setSavedDefinition(clone(loaded));
          setJsonText(JSON.stringify(loaded, null, 2));
          setJsonHasPendingEdits(false);
          setJsonError("");
          setActivePageId(loaded.pages[0]?.id || "");
          setActiveQuestionId(loaded.pages[0]?.questions?.[0]?.id || "");
          setIsCreating(false);
          return;
        }
      }

      if (!ownerQuestionnaires.length) {
        createDefinitionFrom(questionnaireBuiltInTemplates[0], { starter: true, checkDiscard: false });
        return;
      }

      const matchingId = ownerQuestionnaires.some((item) => String(item.id) === String(preferredId))
        ? preferredId
        : ownerQuestionnaires[0].id;
      const loaded = await fetchDefinition(matchingId);
      if (requestId !== selectionRequestId.current) return;
      setSelectedId(loaded.id);
      setDefinition(loaded);
      setSavedDefinition(clone(loaded));
      setJsonText(JSON.stringify(loaded, null, 2));
      setJsonHasPendingEdits(false);
      setJsonError("");
      setActivePageId(loaded.pages[0]?.id || "");
      setActiveQuestionId(loaded.pages[0]?.questions?.[0]?.id || "");
      setIsCreating(false);
    } catch (loadError) {
      if (currentListRequestId === listRequestId.current) {
        setSavedQuestionnairesError(`Saved questionnaires could not be loaded. ${loadError.message}`);
      }
    } finally {
      if (currentListRequestId === listRequestId.current) setIsLoading(false);
    }
  }

  async function selectDefinition(id) {
    if (id === selectedId && !isCreating) return true;
    if (!(await confirmDiscard())) return false;
    const requestId = ++selectionRequestId.current;

    try {
      setError("");
      setNotice("");
      setIsLoadingDefinition(true);
      const loaded = await fetchDefinition(id);
      if (requestId !== selectionRequestId.current) return false;
      setSelectedId(id);
      setDefinition(loaded);
      setSavedDefinition(clone(loaded));
      setJsonText(JSON.stringify(loaded, null, 2));
      setJsonHasPendingEdits(false);
      setJsonError("");
      setActivePageId(loaded.pages[0]?.id || "");
      setActiveQuestionId(loaded.pages[0]?.questions?.[0]?.id || "");
      setIsCreating(false);
      return true;
    } catch (loadError) {
      if (requestId === selectionRequestId.current) setError(loadError.message);
      return false;
    } finally {
      if (requestId === selectionRequestId.current) setIsLoadingDefinition(false);
    }
  }

  async function persistNewDraft(nextDefinition) {
    const payload = await apiRequest("/api/questionnaire-definitions", {
      method: "POST",
      body: JSON.stringify({ ...nextDefinition, status: "draft", revision: 0 }),
    });
    const persisted = normalizeDefinition(
      getDefinitionFromResponse(payload) || await fetchDefinition(nextDefinition.id)
    );
    upsertDefinitionSummary(persisted);
    setDefinitionSearch("");
    return persisted;
  }

  async function createDefinitionFrom(source, {
    starter = false,
    asTestCopy = false,
    checkDiscard = true,
  } = {}) {
    if (checkDiscard && !(await confirmDiscard())) return false;
    selectionRequestId.current += 1;
    setIsLoading(false);
    setIsLoadingDefinition(false);
    const definitionId = `questionnaire-${crypto.randomUUID()}`;
    // Older copies were suffixed "— Test"; strip either suffix so copies of copies don't stack them.
    const sourceTitle = String(source.title || "Questionnaire").replace(/\s+— (?:Test|Draft)$/, "");
    let nextDefinition = normalizeDefinition({
      ...(asTestCopy ? createQuestionnaireDraft(source, definitionId) : clone(source)),
      id: definitionId,
      title: asTestCopy ? `${sourceTitle} — Draft` : source.title,
      status: asTestCopy ? "draft" : source.status || "active",
      revision: 0,
    });
    if (asTestCopy) {
      try {
        setIsSaving(true);
        setError("");
        setNotice("");
        nextDefinition = await persistNewDraft(nextDefinition);
      } catch (createError) {
        setError(createError.message || "Could not create the questionnaire.");
        return false;
      } finally {
        setIsSaving(false);
      }
    }
    setDefinition(nextDefinition);
    setSavedDefinition(starter || asTestCopy ? clone(nextDefinition) : null);
    setSelectedId(nextDefinition.id);
    setActivePageId(nextDefinition.pages[0]?.id || "");
    setActiveQuestionId(nextDefinition.pages[0]?.questions?.[0]?.id || "");
    setJsonText(JSON.stringify(nextDefinition, null, 2));
    setJsonHasPendingEdits(false);
    setJsonError("");
    setIsCreating(!asTestCopy);
    setError("");
    setNotice(asTestCopy
      ? "Draft copy created and saved. Make it active when it is ready for clients."
      : starter
        ? `${source.title} is ready to edit. Its existing forms and client answers are preserved while you make changes.`
        : "A new draft questionnaire is ready. Add pages and questions, then save it when you are finished.");
    return true;
  }

  async function copyDefinitionAsTest() {
    if (!definition) return;
    await createDefinitionFrom(savedDefinition || definition, { asTestCopy: true });
  }

  function openCreateQuestionnaireDialog() {
    const crmMatterType = getApplicationMatterTypeOption(matterData?.application);
    const matterType = crmMatterType || getDefinitionMatterTypeOption(createSourceEntries[0]?.definition) || getMatterTypeOption("482");
    const firstSource = createSourceEntries.find((entry) => definitionMatchesMatterType(entry.definition, matterType))
      || createSourceEntries.find((entry) => entry.definition.visaType === matterType.visaType);
    setCreateMode(firstSource ? "copy" : "blank");
    setCreateSourceKey(firstSource?.key || "");
    setCreateName(firstSource ? `${matterType.label} — working copy` : "New questionnaire");
    setCreateMatterType(matterType.value);
    setError("");
    setCreateDialogOpen(true);
  }

  function changeCreateMatterType(value) {
    const matterType = getMatterTypeOption(value);
    if (!matterType) return;
    const previousMatterType = getMatterTypeOption(createMatterType);
    setCreateMatterType(matterType.value);
    setCreateName((current) => current === `${previousMatterType?.label} — working copy`
      ? `${matterType.label} — working copy`
      : current);
    if (createMode !== "copy") return;
    const currentSource = createSourceEntries.find((entry) => entry.key === createSourceKey);
    if (currentSource?.definition.visaType === matterType.visaType) return;
    const matchingSource = createSourceEntries.find((entry) => definitionMatchesMatterType(entry.definition, matterType))
      || createSourceEntries.find((entry) => entry.definition.visaType === matterType.visaType);
    setCreateSourceKey(matchingSource?.key || "");
    if (!matchingSource) setCreateMode("blank");
  }

  function changeCreateSource(key) {
    setCreateSourceKey(key);
  }

  async function createQuestionnaireFromDialog() {
    const title = createName.trim();
    if (!title) {
      setError("Please give the questionnaire a name.");
      return;
    }
    if (!(await confirmDiscard())) return;

    try {
      setIsLoadingDefinition(true);
      setError("");
      setNotice("");
      selectionRequestId.current += 1;
      let nextDefinition;

      if (createMode === "copy") {
        const sourceEntry = createSourceEntries.find((entry) => entry.key === createSourceKey);
        if (!sourceEntry) throw new Error("Choose a questionnaire to copy.");
        const matterType = getMatterTypeOption(createMatterType);
        const source = sourceEntry.source === "saved"
          ? await fetchDefinition(sourceEntry.definition.id)
          : sourceEntry.definition;
        nextDefinition = normalizeDefinition({
          ...createQuestionnaireDraftForMatterType(source, `questionnaire-${crypto.randomUUID()}`, matterType),
          title,
        });
      } else {
        const matterType = getMatterTypeOption(createMatterType) || getMatterTypeOption("482");
        nextDefinition = normalizeDefinition({
          ...makeNewDefinition(),
          title,
          visaType: matterType.visaType,
          visaContexts: matterType.visaContexts,
        });
      }

      nextDefinition = await persistNewDraft(nextDefinition);
      setDefinition(nextDefinition);
      setSavedDefinition(clone(nextDefinition));
      setSelectedId(nextDefinition.id);
      setActivePageId(nextDefinition.pages[0]?.id || "");
      setActiveQuestionId(nextDefinition.pages[0]?.questions?.[0]?.id || "");
      setJsonText(JSON.stringify(nextDefinition, null, 2));
      setJsonHasPendingEdits(false);
      setJsonError("");
      setIsCreating(false);
      setNotice(createMode === "copy"
        ? "Working copy created and saved as a draft. Make it active when it is ready for clients."
        : "Blank questionnaire created and saved as a draft. Add sections and questions, then save your changes.");
      setQuestionEditorOpen(false);
      setSectionSettingsOpen(nextDefinition.pages.length === 0);
      setAdminView("editor");
      if (embeddedInMatter) writeBuilderUrl(editorLayout, "editor");
      setCreateDialogOpen(false);
    } catch (createError) {
      setError(createError.message || "Could not create the questionnaire.");
    } finally {
      setIsLoadingDefinition(false);
    }
  }

  async function openAdminDefinition(entry, requestedLayout = null) {
    setQuestionEditorOpen(false);
    setSectionSettingsOpen(false);
    const opened = entry.source === "builtIn"
      ? await createDefinitionFrom(entry.definition, { starter: true })
      : await selectDefinition(entry.definition.id);
    if (!opened) return;
    if (requestedLayout) changeEditorLayout(requestedLayout);
    setAdminView("editor");
  }

  async function returnToQuestionnaireLibrary() {
    if (!(await confirmDiscard())) return;
    if (builderIsDirty && savedDefinition) {
      const restored = clone(savedDefinition);
      setDefinition(restored);
      setSelectedId(restored.id);
      setActivePageId(restored.pages[0]?.id || "");
      setActiveQuestionId(restored.pages[0]?.questions?.[0]?.id || "");
      setJsonText(JSON.stringify(restored, null, 2));
    } else if (builderIsDirty && !savedDefinition) {
      setDefinition(null);
      setSelectedId("");
      setActivePageId("");
      setActiveQuestionId("");
      setJsonText("");
      setIsCreating(false);
    }
    setJsonHasPendingEdits(false);
    setJsonError("");
    setQuestionEditorOpen(false);
    setSectionSettingsOpen(false);
    setAdminView("library");
    if (embeddedInMatter) writeBuilderUrl(editorLayout, "library");
  }

  function updateDefinitionField(field, value) {
    setDefinition((current) => ({ ...current, [field]: value }));
  }

  function updateActivePage(updater) {
    setDefinition((current) => ({
      ...current,
      pages: current.pages.map((page, index) =>
        index === activePageIndex ? updater(page) : page
      ),
    }));
  }

  function updatePageField(field, value) {
    if (!activePage) return;
    updateActivePage((page) => ({ ...page, [field]: value }));
    if (field === "id") setActivePageId(value);
  }

  function addPage(groupKey = null, explicitHref = null) {
    const existingIds = new Set((definition?.pages || []).map((page) => page.id));
    const pageNum = (definition?.pages?.length || 0) + 1;
    const id = uniqueId(existingIds, `page-${pageNum}`);
    const registeredRoute = explicitHref
      ? registeredRoutes.find((route) => route.href === explicitHref)
      : groupKey ? availableRoutesByGroup.get(groupKey) : nextAvailableRoute;
    if (groupKey && !registeredRoute) {
      setError("Every available Client Portal section in this sidebar group has already been added.");
      return;
    }
    const route = registeredRoute?.href || `/intake/${definition.visaType}/${id}`;
    // Adding a shipped Client Portal screen: start from its built-in page (storage keys, renderer
    // and wording) so it behaves exactly like the same page in a copied questionnaire.
    const shippedPage = explicitHref
      ? questionnaireBuiltInTemplates
          .filter((template) => template.visaType === definition.visaType)
          .flatMap((template) => template.pages || [])
          .find((candidate) => candidate.route === route)
      : null;
    const page = normalizePage(shippedPage
      ? { ...clone(shippedPage), id: existingIds.has(shippedPage.id) ? id : shippedPage.id, order: pageNum * 10 }
      : {
        id,
        title: registeredRoute?.title || `Page ${pageNum}`,
        route,
        sectionKey: id.replace(/-/g, "_"),
        completionKey: route.replace(/^\/intake\//, ""),
        scope: getRouteScope(route),
        order: pageNum * 10,
        introBlocks: [],
        questions: [],
        metadata: {
          renderer: "dynamic",
        },
      });

    setDefinition((current) => {
      if (isDefinitionNavigation(current)) {
        // Keep the saved sidebar order: the new section goes last in its group.
        const groupKeyOfPage = getNavigationGroupKey(page);
        const siblingOrders = getGroupPages(current, groupKeyOfPage).map((candidate) => Number(candidate.order) || 0);
        const allOrders = current.pages.map((candidate) => Number(candidate.order) || 0);
        const ordered = { ...page, order: siblingOrders.length ? Math.max(...siblingOrders) + 1 : (allOrders.length ? Math.max(...allOrders) : 0) + 10 };
        return setGroupIncluded({ ...current, pages: [...current.pages, ordered] }, groupKeyOfPage, true);
      }
      const pages = [...current.pages];
      const lastGroupIndex = groupKey
        ? pages.reduce((lastIndex, candidate, index) =>
            getQuestionnairePageGroupKey(candidate) === groupKey ? index : lastIndex, -1)
        : -1;
      pages.splice(lastGroupIndex >= 0 ? lastGroupIndex + 1 : pages.length, 0, page);
      return {
        ...current,
        pages: pages.map((candidate, index) => ({ ...candidate, order: (index + 1) * 10 })),
      };
    });
    setActivePageId(page.id);
    setActiveQuestionId("");
    if (groupKey) {
      setExpandedPageGroupKeys((current) => Array.from(new Set([...current, groupKey])));
      setSectionSettingsOpen(true);
      setQuestionEditorOpen(false);
    }
    setError("");
  }

  async function deletePage() {
    if (!activePage) return;
    const confirmed = await confirm({
      tone: "danger",
      title: "Delete this page?",
      description: `“${activePage.title}” and all of its questions will be removed from this questionnaire.`,
      details: ["Answers clients have already saved will not be deleted."],
      confirmLabel: "Delete page",
    });
    if (!confirmed) return;
    const remaining = definition.pages.filter((page) => page.id !== activePage.id);
    setDefinition((current) => ({ ...current, pages: remaining }));
    setActivePageId(remaining[0]?.id || "");
    setActiveQuestionId(remaining[0]?.questions?.[0]?.id || "");
  }

  // ── Flexible structure: groups, new sections, ordering ──

  const sidebarOrderOptions = editorLayout === BUILDER_LAYOUTS.PROPOSED ? { isVisible: isProposedAdminPageVisible } : undefined;
  const activeGroupPages = activePage ? getReorderableSidebarPages(definition, activePage.id, sidebarOrderOptions) : [];
  const activeGroupIndex = activeGroupPages.findIndex((page) => page.id === activePageId);
  const canMoveActivePage = (direction) => activeGroupIndex >= 0 && activeGroupIndex + direction >= 0 && activeGroupIndex + direction < activeGroupPages.length;

  /** Previous / next section as clients see the sidebar. */
  function adjacentPage(direction) {
    const items = proposedSidebar.items;
    const index = items.findIndex((item) => item.page.id === activePageId);
    return index < 0 ? null : items[index + direction]?.page || null;
  }

  function openNewSectionDialog(groupKey = "") {
    const preferred = groupKey || (activePage ? getNavigationGroupKey(activePage) : "") || "main-applicant";
    setNewSectionDialog({ groupKey: SELECTABLE_GROUP_KEYS.includes(preferred) ? preferred : "main-applicant", error: "" });
  }

  /** Built-in Client Portal screens that could still be added, for the dialog's optional second source. */
  const builtInSectionOptions = useMemo(() => {
    const used = new Set((definition?.pages || []).map((page) => page.route));
    return registeredRoutes
      .filter((route) => !used.has(route.href))
      .map((route) => ({ href: route.href, title: route.title, groupKey: getNavigationGroupKey({ route: route.href }) }))
      // Children / Other Family screens are per-person placeholders; only their template routes are addable.
      .filter((option) => SELECTABLE_GROUP_KEYS.includes(option.groupKey));
  }, [definition?.pages, registeredRoutes]);

  async function createSectionFromDialog({ groupKey, title, builtInHref }) {
    if (!definition) return;
    if (builtInHref) {
      setNewSectionDialog(null);
      addPage(groupKey, builtInHref);
      return;
    }
    if (!definitionDriven && definition.pages.length) {
      const confirmed = await confirm({
        title: "Let this questionnaire control its own structure?",
        description: "Your own sections are only shown to clients when the questionnaire defines its sidebar. The groups and sections you already have are kept, in a sidebar built from this questionnaire instead of the standard Client Portal order.",
        details: ["Saved client answers are not changed.", "Hand-written Client Portal pages keep working in the groups they belong to."],
        confirmLabel: "Add section",
      });
      if (!confirmed) return;
    }
    try {
      const { definition: next, page } = createCustomSection(definition, { title, groupKey, builtInRoutes: registeredRoutes });
      setDefinition(next);
      setActivePageId(page.id);
      setActiveQuestionId("");
      setExpandedPageGroupKeys((current) => Array.from(new Set([...current, groupKey])));
      setSectionSettingsOpen(true);
      setQuestionEditorOpen(false);
      setNewSectionDialog(null);
      setError("");
    } catch (createError) {
      setNewSectionDialog((current) => current && ({ ...current, error: createError.message || "Could not create the section." }));
    }
  }

  function enableStructure() {
    setDefinition((current) => enableDefinitionNavigation(current));
  }

  function openCopySectionDialog(page) {
    if (!page || !isCopyableMainApplicantSection(page)) return;
    setCopySectionDialog({ pageId: page.id, error: "" });
  }

  async function copySectionToDependentsFromDialog({ targetGroupKeys, replacePageIds }) {
    if (!definition || !copySectionDialog) return;
    if (!definitionDriven && definition.pages.length) {
      const confirmed = await confirm({
        title: "Let this questionnaire control its own structure?",
        description: "Copied sections are shown to clients when the questionnaire defines its sidebar. The groups and sections you already have are kept, in a sidebar built from this questionnaire instead of the standard Client Portal order.",
        details: ["Saved client answers are not changed.", "Hand-written Client Portal pages keep working in the groups they belong to."],
        confirmLabel: "Copy section",
      });
      if (!confirmed) return;
    }
    try {
      const { definition: next, copied } = copySectionToDependents(definition, {
        sourcePageId: copySectionDialog.pageId,
        targetGroupKeys,
        replacePageIds,
        builtInRoutes: registeredRoutes,
      });
      setDefinition(next);
      setCopySectionDialog(null);
      setError("");
      setNotice(describeSectionCopyResult(copied));
      const first = copied[0];
      if (first) {
        setActivePageId(first.pageId);
        setActiveQuestionId("");
        setQuestionEditorOpen(false);
        setSectionSettingsOpen(false);
        setExpandedPageGroupKeys((current) => Array.from(new Set([...current, ...copied.map((item) => item.groupKey)])));
      }
    } catch (copyError) {
      setCopySectionDialog((current) => current && ({ ...current, error: copyError.message || "Could not copy the section." }));
    }
  }

  async function toggleStructureGroup(groupKey, included) {
    if (!definition) return;
    const pageCount = getGroupPages(definition, groupKey).length;
    if (!included) {
      const label = NAVIGATION_GROUPS[groupKey]?.label || groupKey;
      const confirmed = await confirm({
        title: `Hide ${label} from this questionnaire?`,
        description: `${label} will no longer appear in the client sidebar, count towards progress, block submission or be reachable by link.`,
        details: [
          pageCount ? `${pageCount} section${pageCount === 1 ? "" : "s"} stay in the questionnaire so you can include the group again.` : "You can include the group again at any time.",
          "Answers clients have already saved are kept.",
        ],
        confirmLabel: `Hide ${label}`,
      });
      if (!confirmed) return;
    }
    const next = setGroupIncluded(definition, groupKey, included);
    setDefinition(next);
    if (!included && activePage && getNavigationGroupKey(activePage) === groupKey) {
      const fallback = buildQuestionnaireSidebar(next).items[0]?.page;
      setActivePageId(fallback?.id || "");
      setActiveQuestionId(fallback?.questions?.[0]?.id || "");
      setQuestionEditorOpen(false);
      setSectionSettingsOpen(false);
    }
  }

  function moveStructureGroup(groupKey, direction) {
    setDefinition((current) => moveGroup(current, groupKey, direction));
  }

  function dropStructureGroup(sourceKey, targetKey) {
    setDefinition((current) => reorderGroup(current, sourceKey, targetKey));
  }

  /** Drop one sidebar section on another (same group only: the group decides the route and storage). */
  function dropSectionOnSection(sourceId, targetId) {
    if (isBusy) return;
    setDefinition((current) => reorderSidebarSection(current, sourceId, targetId, sidebarOrderOptions));
  }

  function moveSidebarSection(page, direction) {
    if (isBusy) return;
    setDefinition((current) => moveQuestionnaireSidebarSection(current, page.id, direction, sidebarOrderOptions));
  }

  function movePage(direction) {
    if (activePage) moveSidebarSection(activePage, direction);
  }

  function updateActiveQuestion(updater) {
    if (!activeQuestion) return;
    updateActivePage((page) => ({
      ...page,
      questions: page.questions.map((question, index) =>
        index === activeQuestionIndex ? updater(question) : question
      ),
    }));
  }

  function updateActiveQuestionStructure(updater) {
    if (!activeQuestion) return;
    if (builtInLegacyStructureIsLocked(activePage)) {
      setError(structureLockedMessage(activePage));
      return;
    }
    updateActivePage((currentPage) => {
      const page = promotePageForStructure(currentPage);
      return {
        ...page,
        questions: page.questions.map((question, index) =>
          index === activeQuestionIndex ? updater(question) : question
        ),
      };
    });
  }

  function updateQuestionField(field, value) {
    if (field === "optionsSource") {
      updateActiveQuestionStructure((question) => {
        const next = { ...question };
        if (value) next.optionsSource = value;
        else delete next.optionsSource;
        return next;
      });
      return;
    }
    const originalCopyKey = field === "description"
      ? "originalDescription"
      : field === "placeholder"
        ? "originalPlaceholder"
        : null;
    const needsDynamicRenderer = Boolean(
      legacyPage && originalCopyKey && !Object.hasOwn(activeQuestion?.metadata || {}, originalCopyKey)
    );
    if (needsDynamicRenderer) {
      setNotice("Clients will now see your new help text. This page switches to the newer form to show it.");
    }
    const updateQuestion = needsDynamicRenderer || ["id", "answerKey", "type", "required"].includes(field)
      ? updateActiveQuestionStructure
      : updateActiveQuestion;
    updateQuestion((question) => ({ ...question, [field]: value }));
    if (field === "id") setActiveQuestionId(value);
  }

  function updateQuestionCrm(nextCrm) {
    updateActiveQuestion((question) => {
      const metadata = { ...(question.metadata || {}) };
      if (!nextCrm) delete metadata.crm;
      else metadata.crm = nextCrm;
      return { ...question, metadata };
    });
  }

  function updateFollowUpText(questionId, field, value) {
    const updateQuestions = (questions = []) => questions.map((question) => ({
      ...question,
      ...(question.id === questionId ? { [field]: value } : {}),
      ...(question.followUps
        ? { followUps: updateQuestions(question.followUps) }
        : {}),
    }));

    const nestedQuestion = pageQuestions.find((question) => question.id === questionId);
    const originalCopyKey = field === "description"
      ? "originalDescription"
      : field === "placeholder"
        ? "originalPlaceholder"
        : null;
    const updateQuestion = legacyPage && originalCopyKey
      && !Object.hasOwn(nestedQuestion?.metadata || {}, originalCopyKey)
      ? updateActiveQuestionStructure
      : updateActiveQuestion;
    if (updateQuestion === updateActiveQuestionStructure) {
      setNotice("Clients will now see your new help text. This page switches to the newer form to show it.");
    }
    updateQuestion((question) => ({
      ...question,
      followUps: updateQuestions(question.followUps),
    }));
  }

  function updateRecordFieldText(questionId, field, value) {
    const updateFields = (fields) => fields.map((question) => ({
      ...question,
      ...(question.id === questionId ? field === "option"
        ? { options: question.options.map((option, index) => index === value.index ? { ...option, label: value.label } : option) }
        : { [field]: value } : {}),
      ...(question.metadata?.fields ? { metadata: { ...question.metadata, fields: updateFields(question.metadata.fields) } } : {}),
    }));
    const nestedQuestion = flattenQuestions(activeQuestion?.metadata?.fields).find(
      (question) => question.id === questionId
    );
    const originalCopyKey = field === "description"
      ? "originalDescription"
      : field === "placeholder"
        ? "originalPlaceholder"
        : null;
    const updateQuestion = legacyPage && originalCopyKey
      && !Object.hasOwn(nestedQuestion?.metadata || {}, originalCopyKey)
      ? updateActiveQuestionStructure
      : updateActiveQuestion;
    if (updateQuestion === updateActiveQuestionStructure) {
      setNotice("Clients will now see your new help text. This page switches to the newer form to show it.");
    }
    updateQuestion((question) => ({ ...question, metadata: { ...question.metadata, fields: updateFields(question.metadata.fields) } }));
  }

  function updateNestedQuestion(questionId, updater, structural = false) {
    const updateQuestion = structural
      ? updateActiveQuestionStructure
      : updateActiveQuestion;
    updateQuestion((question) => updateQuestionTree([question], questionId, updater)[0]);
  }

  function deleteNestedOption(question, optionIndex) {
    const options = getQuestionOptions(question);
    if (options.length <= 1) {
      setError("Add at least one choice, or this question can't be answered.");
      return;
    }
    const option = options[optionIndex];
    const dependents = findChoiceDependents(
      activePage?.questions,
      question.answerKey,
      option?.value
    );
    if (dependents.length) {
      setError(
        `“${option?.label || "This choice"}” controls ${dependents.join(", ")}. Change ${dependents.length === 1 ? "that question's" : "those questions'"} display rule before deleting this choice.`
      );
      return;
    }
    updateNestedQuestion(question.id, (current) => ({
      ...current,
      options: getQuestionOptions(current).filter((_, index) => index !== optionIndex),
    }), true);
    setError("");
  }

  function changeQuestionType(type) {
    const existingIds = new Set();
    const existingAnswerKeys = new Set();
    definition.pages.forEach((page) =>
      collectQuestionMachineKeys(page.questions, existingIds, existingAnswerKeys)
    );
    updateActiveQuestionStructure((question) => {
      const metadata = { ...(question.metadata || {}) };
      if (type !== "repeater") {
        delete metadata.fields;
        delete metadata.collection;
      }
      const nextQuestion = { ...question, type };
      if (Object.keys(metadata).length) nextQuestion.metadata = metadata;
      else delete nextQuestion.metadata;
      if (type === "yesNo") {
        return {
          ...nextQuestion,
          options: [
            { value: "yes", label: "Yes" },
            { value: "no", label: "No" },
          ],
        };
      }
      if (type === "repeater") {
        const fields = Array.isArray(question.metadata?.fields) && question.metadata.fields.length
          ? question.metadata.fields
          : [normalizeQuestion({
              id: uniqueId(existingIds, `${question.id}-item`),
              answerKey: uniqueId(existingAnswerKeys, `${question.answerKey}_item`).replace(/-/g, "_"),
              label: "Item",
              type: "text",
              required: false,
            })];
        return {
          ...nextQuestion,
          metadata: { ...metadata, collection: question.metadata?.collection || "array", fields },
        };
      }
      if (!["select", "radio"].includes(type) || question.options?.length) {
        return nextQuestion;
      }

      const options = [
        { value: "option_1", label: "Option 1" },
        { value: "option_2", label: "Option 2" },
      ];
      return {
        ...nextQuestion,
        options,
      };
    });
  }

  function addQuestionAt(insertIndex = activePage?.questions?.length || 0, openEditor = false) {
    if (!activePage) return;
    if (builtInLegacyStructureIsLocked(activePage)) {
      setError(structureLockedMessage(activePage));
      return;
    }
    const existingIds = new Set();
    const existingAnswerKeys = new Set();
    definition.pages.forEach((page) =>
      collectQuestionMachineKeys(page.questions, existingIds, existingAnswerKeys)
    );
    const id = uniqueId(existingIds, `question-${existingIds.size + 1}`);
    const answerKey = uniqueId(existingAnswerKeys, id.replace(/-/g, "_")).replace(/-/g, "_");
    const question = normalizeQuestion({
      id,
      answerKey,
      label: "New question",
      type: "text",
      required: false,
    });
    updateActivePage((page) => {
      const editablePage = promotePageForStructure(page);
      const questions = [...editablePage.questions];
      const safeInsertIndex = Math.max(0, Math.min(insertIndex, questions.length));
      questions.splice(safeInsertIndex, 0, question);
      return { ...editablePage, questions };
    });
    setActiveQuestionId(question.id);
    if (openEditor && editorLayout === BUILDER_LAYOUTS.PROPOSED) {
      // Creating a question uses the same "Question and follow-ups" dialog as editing one.
      setQuestionEditorOpen(false);
      setOpenInsertMenuKey("");
      setError("");
      setFollowUpDialog({
        pageId: activePage.id,
        rootId: question.id,
        fieldId: "",
        extraRootIds: [],
        created: [{ id: question.id, baseline: JSON.stringify(question) }],
      });
      return;
    }
    setFollowUpDialog(null);
    if (openEditor) setQuestionEditorOpen(true);
  }

  function addQuestion() {
    addQuestionAt(activePage?.questions?.length || 0);
  }

  /** Insert a heading or explanatory text item (display only) at a position. */
  function addContentItemAt(insertIndex, kind) {
    if (!activePage) return;
    if (builtInLegacyStructureIsLocked(activePage)) {
      setError(structureLockedMessage(activePage));
      return;
    }
    const existingIds = new Set();
    definition.pages.forEach((page) => collectQuestionMachineKeys(page.questions, existingIds, new Set()));
    const item = {
      id: uniqueId(existingIds, `${kind}-${existingIds.size + 1}`),
      type: kind,
      label: kind === "heading" ? "New heading" : "Add explanatory text for clients.",
    };
    updateActivePage((page) => {
      const editablePage = promotePageForStructure(page);
      const questions = [...editablePage.questions];
      questions.splice(Math.max(0, Math.min(insertIndex, questions.length)), 0, item);
      return { ...editablePage, questions };
    });
    setFollowUpDialog(null);
    setActiveQuestionId(item.id);
    setQuestionEditorOpen(true);
  }

  /** "Add content here": a question, heading or explanatory text at this position. */
  function addContentAt(insertIndex, kind) {
    setOpenInsertMenuKey("");
    if (kind === "question") addQuestionAt(insertIndex, true);
    else addContentItemAt(insertIndex, kind);
  }

  async function deleteQuestion() {
    if (!activeQuestion) return;
    if (isQuestionnaireDisplayItem(activeQuestion)) {
      const kindLabel = (QUESTIONNAIRE_DISPLAY_TYPE_LABELS[activeQuestion.type] || "content").toLowerCase();
      const confirmed = await confirm({
        tone: "danger",
        title: `Remove the ${kindLabel}?`,
        description: `“${activeQuestion.label}” will be removed from this page.`,
        confirmLabel: `Remove ${kindLabel}`,
      });
      if (!confirmed) return;
      const remainingItems = activePage.questions.filter((question) => question.id !== activeQuestion.id);
      updateActivePage((page) => ({ ...promotePageForStructure(page), questions: remainingItems }));
      setActiveQuestionId(remainingItems[0]?.id || "");
      setQuestionEditorOpen(false);
      setError("");
      return;
    }
    requestQuestionDeletion({ questionId: activeQuestion.id });
  }

  /**
   * Asks before deleting a page question (level "page") or a popup field of the selected
   * repeater (level "record"). The question goes together with its follow-ups; a display
   * rule elsewhere that reads its answer blocks the deletion instead. Saved client answers
   * are untouched (the client keeps stored keys a page no longer manages).
   */
  function requestQuestionDeletion({ level = "page", questionId }) {
    if (!activePage) return;
    const repeater = level === "record" ? activeQuestion : null;
    if (level === "record" && repeater?.type !== "repeater") return;
    const items = level === "record" ? repeater.metadata?.fields || [] : activePage.questions;
    const target = items.find((item) => item.id === questionId);
    if (!target) return;
    const forest = level === "record" ? followUpRecord?.forest : pageForest;
    const forestNode = forest ? nodeForQuestion(forest, questionId) : null;
    const node = forestNode || singleQuestionNode(target);
    const otherScopes = level === "record"
      ? []
      : definition.pages
        .filter((page) => page.id !== activePage.id)
        .map((page) => ({ label: page.title, items: page.questions || [] }));
    const plan = planQuestionDeletion({ items, node, otherScopes });
    // A list cannot collect records without any popup fields. Removing its final
    // field removes the list as well, through the same explicit confirmation.
    if (level === "record" && !plan.blockers.length
      && !items.some((item) => item.answerKey && !plan.removedIds.includes(item.id))) {
      requestQuestionDeletion({ questionId: repeater.id });
      setDeleteRequest((current) => current && ({
        ...current,
        cleanups: [...current.cleanups, `The “${repeater.label}” list, because its last popup field is being removed`],
      }));
      return;
    }
    const parent = forestNode?.parentId ? forest.nodeById.get(forestNode.parentId) : null;
    const cleanups = level === "record"
      ? columnsFor(repeater, plan.removedKeys).map((column) =>
        `The “${column.label || column.key}” column in the ${repeater.label || "list"} table`)
      : prefillRulesFor(activePage, plan.removedKeys).map((rule) =>
        `Automatic prefill of the “${rule.answerKey}” answer`);
    setError("");
    setDeleteRequest({
      ...plan,
      level,
      pageId: activePage.id,
      repeaterId: repeater?.id || "",
      questionId,
      parentQuestionId: parent?.entry.questions[0]?.id || "",
      label: node.entry.label || target.label || "Untitled question",
      noun: level === "record"
        ? parent ? "follow-up field" : "popup field"
        : isQuestionnaireDisplayItem(target) ? followUpNoun(node.entry, "page") : parent ? "follow-up question" : "question",
      collectsAnswers: plan.removedKeys.length > 0,
      cleanups,
    });
  }

  function cancelQuestionDeletion() {
    setDeleteRequest(null);
  }

  function confirmQuestionDeletion() {
    const request = deleteRequest;
    setDeleteRequest(null);
    if (!request || request.blockers.length) return;
    const page = definition.pages.find((candidate) => candidate.id === request.pageId);
    if (!page) return;
    setDefinition((current) => ({
      ...current,
      pages: current.pages.map((candidate) => {
        if (candidate.id !== request.pageId) return candidate;
        // Removal is supported by both renderers. Keep legacy forms on their
        // original storage/validation implementation for all remaining questions.
        const editable = candidate;
        if (request.level !== "record") return removeQuestionsFromPage(editable, request);
        return {
          ...editable,
          questions: editable.questions.map((question) =>
            question.id === request.repeaterId ? removeFieldsFromRepeater(question, request) : question),
        };
      }),
    }));
    setError("");
    if (request.level === "record") {
      if (followUpDialog) selectFollowUp(request.repeaterId, request.parentQuestionId);
      return;
    }
    const removed = new Set(request.removedIds);
    const remaining = page.questions.filter((question) => !removed.has(question.id));
    if (followUpDialog && !removed.has(followUpDialog.rootId) && request.parentQuestionId) {
      selectFollowUp(request.parentQuestionId);
      return;
    }
    // A dialog question was deleted: stay open on another question from this dialog, if any.
    const survivingRoots = [followUpDialog?.rootId, ...(followUpDialog?.extraRootIds || [])]
      .filter((id) => id && !removed.has(id) && remaining.some((question) => question.id === id));
    if (followUpDialog && survivingRoots.length) {
      setActiveQuestionId(survivingRoots[0]);
      setFollowUpDialog((current) => current && ({
        ...current,
        fieldId: "",
        extraRootIds: (current.extraRootIds || []).filter((id) => !removed.has(id)),
        created: (current.created || []).filter((item) => !removed.has(item.id)),
      }));
      return;
    }
    setFollowUpDialog(null);
    setQuestionEditorOpen(false);
    setActiveQuestionId(remaining[0]?.id || "");
  }

  function moveQuestion(direction) {
    if (builtInLegacyStructureIsLocked(activePage)) {
      setError(structureLockedMessage(activePage));
      return;
    }
    const nextIndex = activeQuestionIndex + direction;
    if (activeQuestionIndex < 0 || nextIndex < 0 || nextIndex >= activePage.questions.length) return;
    updateActivePage((page) => {
      const editablePage = promotePageForStructure(page);
      const questions = [...editablePage.questions];
      [questions[activeQuestionIndex], questions[nextIndex]] = [
        questions[nextIndex],
        questions[activeQuestionIndex],
      ];
      return { ...editablePage, questions };
    });
  }

  function updateOption(optionIndex, field, value) {
    const updater = (question) => ({
      ...question,
      options: getQuestionOptions(question).map((option, index) =>
        index === optionIndex ? { ...option, [field]: value } : option
      ),
    });
    if (embeddedInMatter || !Array.isArray(activeQuestion?.options) || field === "value") {
      updateActiveQuestionStructure(updater);
    } else {
      updateActiveQuestion(updater);
    }
  }

  function addOption() {
    const options = getQuestionOptions(activeQuestion);
    updateActiveQuestionStructure((question) => ({
      ...question,
      options: [
        ...getQuestionOptions(question),
        { value: makeChoiceValue(), label: `Option ${options.length + 1}` },
      ],
    }));
    setError("");
  }

  function deleteOption(optionIndex) {
    const options = getQuestionOptions(activeQuestion);
    if (options.length <= 1) {
      setError("Add at least one choice, or this question can't be answered.");
      return;
    }
    const option = options[optionIndex];
    const dependents = findChoiceDependents(
      activePage?.questions,
      activeQuestion?.answerKey,
      option?.value
    );
    if (dependents.length) {
      setError(
        `“${option?.label || "This choice"}” controls ${dependents.join(", ")}. Change ${dependents.length === 1 ? "that question's" : "those questions'"} display rule before deleting this choice.`
      );
      return;
    }
    updateActiveQuestionStructure((question) => ({
      ...question,
      options: getQuestionOptions(question).filter((_, index) => index !== optionIndex),
    }));
    setError("");
  }

  function toggleCondition(enabled) {
    if (!enabled) {
      updateActiveQuestionStructure((question) => ({ ...question, visibleIf: [] }));
      return;
    }

    const fallbackQuestion = conditionSourceQuestions[0];
    const fallbackOptions = getQuestionOptions(fallbackQuestion);
    updateActiveQuestionStructure((question) => ({
      ...question,
      visibleIf: [
        {
          field: fallbackQuestion?.answerKey || "answer_key",
          op: "equals",
          value: fallbackQuestion?.type === "checkbox"
            ? true
            : fallbackOptions[0]?.value ?? "",
        },
        ...(question.visibleIf || []).slice(1),
      ],
    }));
  }

  function updateConditionSource(answerKey) {
    const sourceQuestion = conditionSourceQuestions.find(
      (candidate) => candidate.answerKey === answerKey
    );
    const options = getQuestionOptions(sourceQuestion);
    updateActiveQuestionStructure((question) => {
      const conditions = question.visibleIf?.length
        ? [...question.visibleIf]
        : [{ field: answerKey, op: "equals", value: "" }];
      conditions[0] = normalizeConditionForSource({
        ...conditions[0],
        field: answerKey,
        op: "equals",
        value: sourceQuestion?.type === "checkbox" ? true : options[0]?.value ?? "",
      }, sourceQuestion);
      return { ...question, visibleIf: conditions };
    });
  }

  function updateCondition(field, value) {
    updateActiveQuestionStructure((question) => {
      const conditions = question.visibleIf?.length
        ? [...question.visibleIf]
        : [{ field: "answer_key", op: "equals", value: "yes" }];
      const nextCondition = { ...conditions[0], [field]: value };
      const sourceQuestion = conditionSourceQuestions.find(
        (candidate) => candidate.answerKey === nextCondition.field
      );
      conditions[0] = normalizeConditionForSource(nextCondition, sourceQuestion);
      return { ...question, visibleIf: conditions };
    });
  }

  /* ---- Follow-up dialog (new layout) ---- */

  /** Open the dialog for the trigger group containing this question, with it selected. */
  function openFollowUpDialog(questionId, fieldId = "") {
    const root = rootNodeOf(pageForest, nodeForQuestion(pageForest, questionId));
    if (!activePage || !root) return;
    setActiveQuestionId(questionId);
    setQuestionEditorOpen(false);
    setOpenInsertMenuKey("");
    setError("");
    setFollowUpDialog({ pageId: activePage.id, rootId: root.entry.id, fieldId });
  }

  /** True when a question created in this dialog is still as it was created (no edits, no follow-ups). */
  function newQuestionIsUntouched(created) {
    const current = activePage?.questions?.find((question) => question.id === created.id);
    const root = pageForest.nodeById.get(created.id);
    return !current || (JSON.stringify(current) === created.baseline && !(root && descendantNodes(root).length));
  }

  /**
   * Removes just-created questions (default: all of them) and every follow-up added beneath each.
   * The dialog stays open on whatever remains, and closes when nothing is left.
   */
  function discardNewQuestions(createdItems = followUpDialog?.created || []) {
    if (!createdItems.length) return;
    const ids = new Set();
    createdItems.forEach((created) => {
      const root = pageForest.nodeById.get(created.id);
      (root ? nodeQuestionIds(root) : [created.id]).forEach((id) => ids.add(id));
    });
    const discardedRoots = new Set(createdItems.map((created) => created.id));
    const remaining = (activePage?.questions || []).filter((question) => !ids.has(question.id));
    updateActivePage((page) => ({ ...page, questions: page.questions.filter((question) => !ids.has(question.id)) }));
    const rootIds = [followUpDialog?.rootId, ...(followUpDialog?.extraRootIds || [])]
      .filter((id) => id && !discardedRoots.has(id) && remaining.some((question) => question.id === id));
    setError("");
    if (!rootIds.length) {
      setFollowUpDialog(null);
      setActiveQuestionId(remaining[0]?.id || "");
      return;
    }
    setActiveQuestionId(rootIds[0]);
    setFollowUpDialog((current) => current && ({
      ...current,
      fieldId: "",
      extraRootIds: (current.extraRootIds || []).filter((id) => !discardedRoots.has(id)),
      created: (current.created || []).filter((item) => !discardedRoots.has(item.id)),
    }));
  }

  /**
   * Done / Close / Escape. Questions created in the dialog and left untouched are discarded
   * silently; if any has edits or follow-ups it asks first, so nothing is lost or left behind by accident.
   */
  async function closeFollowUpDialog(options) {
    const createdItems = followUpDialog?.created || [];
    if (createdItems.length && !options?.keep) {
      const touched = createdItems.filter((created) => !newQuestionIsUntouched(created));
      if (!touched.length || (await confirm({
        tone: "warning",
        title: touched.length > 1 ? "Discard these new questions?" : "Discard this new question?",
        description: touched.length > 1
          ? "These questions and their follow-ups have not been added to the questionnaire yet."
          : "The question and its follow-ups have not been added to the questionnaire yet.",
        cancelLabel: "Keep editing",
        confirmLabel: touched.length > 1 ? "Discard questions" : "Discard question",
      }))) {
        discardNewQuestions(createdItems);
      }
      return;
    }
    setFollowUpDialog(null);
    setError("");
  }

  /** "Add question" in the dialog: a regular question with no display rule, listed after the others. */
  function addStandaloneQuestion() {
    if (!followUpDialog || followUpStructureIsLocked()) return;
    const existingIds = new Set();
    const existingAnswerKeys = new Set();
    definition.pages.forEach((page) =>
      collectQuestionMachineKeys(page.questions, existingIds, existingAnswerKeys)
    );
    const id = uniqueId(existingIds, `question-${existingIds.size + 1}`);
    const answerKey = uniqueId(existingAnswerKeys, id.replace(/-/g, "_")).replace(/-/g, "_");
    const question = normalizeQuestion({ id, answerKey, label: "New question", type: "text", required: false });
    const lastRoot = followUpRoots[followUpRoots.length - 1];
    updatePageQuestionsStructure((questions) => {
      const treeIds = new Set(lastRoot ? nodeQuestionIds(lastRoot) : []);
      let after = -1;
      questions.forEach((item, index) => { if (treeIds.has(item.id)) after = index; });
      const next = [...questions];
      next.splice(after < 0 ? next.length : after + 1, 0, question);
      return next;
    });
    setActiveQuestionId(question.id);
    setError("");
    setFollowUpDialog((current) => current && ({
      ...current,
      fieldId: "",
      extraRootIds: [...(current.extraRootIds || []), question.id],
      created: [...(current.created || []), { id: question.id, baseline: JSON.stringify(question) }],
    }));
  }

  /** Canvas pencil: every question opens the "Question and follow-ups" dialog; content items keep their editor. */
  function editCanvasQuestion(question) {
    const node = nodeForQuestion(pageForest, question.id);
    if (!isQuestionnaireDisplayItem(question) && node) {
      openFollowUpDialog(question.id);
      return;
    }
    setFollowUpDialog(null);
    setActiveQuestionId(question.id);
    setQuestionEditorOpen(true);
  }

  function selectFollowUp(questionId, fieldId = "") {
    setActiveQuestionId(questionId);
    setFollowUpDialog((current) => (current ? { ...current, fieldId } : current));
    setError("");
  }

  function followUpStructureIsLocked() {
    if (!builtInLegacyStructureIsLocked(activePage)) return false;
    setError(structureLockedMessage(activePage));
    return true;
  }

  function updatePageQuestionsStructure(updater) {
    if (followUpStructureIsLocked()) return;
    updateActivePage((page) => {
      const editablePage = promotePageForStructure(page);
      return { ...editablePage, questions: updater(editablePage.questions) };
    });
  }

  function updateRecordFieldsStructure(updater) {
    if (activeQuestion?.type !== "repeater" || followUpStructureIsLocked()) return;
    updateActiveQuestionStructure((question) => ({
      ...question,
      metadata: { ...question.metadata, fields: updater(question.metadata?.fields || []) },
    }));
  }

  function followUpForest(level) {
    return level === "record" ? followUpRecord?.forest : pageForest;
  }

  /** Adds a follow-up to one of a trigger's branches (an answer, or an existing rule). */
  function addFollowUp({ level, node, branch }) {
    if (followUpStructureIsLocked()) return;
    const trigger = node.entry.questions[0];
    const conditions = branch.kind === "answer"
      ? [normalizeConditionForSource({ field: trigger.answerKey, op: "equals", value: branch.value }, trigger)]
      : branch.kind === "new-rule"
        ? [{ field: trigger.answerKey, op: "exists" }]
        : clone(branch.conditions);
    if (level === "record") {
      addRecordField({ node, branchChildren: branch.children, conditions });
      return;
    }
    const existingIds = new Set();
    const existingAnswerKeys = new Set();
    definition.pages.forEach((page) =>
      collectQuestionMachineKeys(page.questions, existingIds, existingAnswerKeys)
    );
    const id = uniqueId(existingIds, `question-${existingIds.size + 1}`);
    const answerKey = uniqueId(existingAnswerKeys, id.replace(/-/g, "_")).replace(/-/g, "_");
    const question = normalizeQuestion({
      id,
      answerKey,
      label: "New follow-up question",
      type: "text",
      required: false,
      visibleIf: conditions,
    });
    updatePageQuestionsStructure((questions) => {
      const next = [...questions];
      next.splice(followUpInsertIndex(next, node, branch.children), 0, question);
      return next;
    });
    selectFollowUp(question.id);
  }

  /** Adds a field to the selected record's Add/Edit popup — at the end, or as a follow-up. */
  function addRecordField({ node = null, branchChildren = [], conditions = null } = {}) {
    if (activeQuestion?.type !== "repeater" || followUpStructureIsLocked()) return;
    const existingIds = new Set();
    definition.pages.forEach((page) => collectQuestionMachineKeys(page.questions, existingIds, new Set()));
    // uniqueId compares slugs, so compare against the slug form of the record's answer keys.
    const fieldAnswerSlugs = new Set((activeQuestion.metadata?.fields || []).map((field) => slugify(field.answerKey)));
    const field = normalizeQuestion({
      id: uniqueId(existingIds, `${activeQuestion.id}-field`),
      answerKey: uniqueId(fieldAnswerSlugs, "new_field").replace(/-/g, "_"),
      label: "New field",
      type: "text",
      required: false,
      ...(conditions ? { visibleIf: conditions } : {}),
    });
    updateRecordFieldsStructure((fields) => {
      const next = [...fields];
      next.splice(node ? followUpInsertIndex(next, node, branchChildren) : next.length, 0, field);
      return next;
    });
    selectFollowUp(activeQuestion.id, field.id);
  }

  /** Which answers of its trigger show this follow-up ("equals" for one, "is one of" for several). */
  function setFollowUpRule({ level, node, values }) {
    if (!values.length || followUpStructureIsLocked()) return;
    const parent = followUpForest(level)?.nodeById.get(node.parentId);
    const field = node.entry.conditions?.[0]?.field;
    const trigger = parent?.entry.questions.find((question) => question.answerKey === field) || parent?.entry.questions[0];
    if (!trigger || !field) return;
    const rule = normalizeConditionForSource(
      values.length > 1 ? { field, op: "in", value: values } : { field, op: "equals", value: values[0] },
      trigger
    );
    // Split dates are one follow-up: every part takes the same rule.
    const ids = new Set(node.entry.questions.map((question) => question.id));
    const apply = (items) => items.map((item) => (ids.has(item.id)
      ? { ...item, visibleIf: [rule, ...(item.visibleIf || []).slice(1)] }
      : item));
    if (level === "record") updateRecordFieldsStructure(apply);
    else updatePageQuestionsStructure(apply);
  }

  /** Sets the operator and value of a follow-up's first rule (questions without fixed answers). */
  function setFollowUpCondition({ level, node, op, value }) {
    if (followUpStructureIsLocked()) return;
    const parent = followUpForest(level)?.nodeById.get(node.parentId);
    const current = node.entry.conditions?.[0];
    const field = current?.field;
    const trigger = parent?.entry.questions.find((question) => question.answerKey === field) || parent?.entry.questions[0];
    if (!trigger || !field || current?.op === "anyOf") return;
    const rule = normalizeConditionForSource({ ...current, field, op, value }, trigger);
    const ids = new Set(node.entry.questions.map((question) => question.id));
    const apply = (items) => items.map((item) => (ids.has(item.id)
      ? { ...item, visibleIf: [rule, ...(item.visibleIf || []).slice(1)] }
      : item));
    if (level === "record") updateRecordFieldsStructure(apply);
    else updatePageQuestionsStructure(apply);
  }

  /** Swap a follow-up (with its own follow-ups) with its neighbour under the same answer. */
  function moveFollowUp({ level, node, direction }) {
    const forest = followUpForest(level);
    const siblings = node.parentId ? nodeBranchPosition(forest, node)?.siblings : forest?.roots;
    const target = siblings?.[siblings.indexOf(node) + direction];
    if (!target) return;
    const move = (items) => moveItemBlock(items, nodeQuestionIds(node), nodeQuestionIds(target), direction);
    if (level === "record") updateRecordFieldsStructure(move);
    else updatePageQuestionsStructure(move);
  }

  /** The ids a question moves together with: itself plus the follow-ups it reveals. */
  function entryBlockIds(entry) {
    const node = pageForest.nodeById.get(entry.id);
    return node ? nodeQuestionIds(node) : getEntryQuestions(entry).map((question) => question.id);
  }

  /** Drop one question of the page onto another (drag and drop), moving its follow-ups with it. */
  function reorderPrimaryEntry(sourceId, targetId) {
    const entries = activePagePresentation?.primaryEntries || [];
    const sourceIndex = entries.findIndex((entry) => entry.id === sourceId);
    const targetIndex = entries.findIndex((entry) => entry.id === targetId);
    if (sourceIndex < 0 || targetIndex < 0 || sourceIndex === targetIndex) return;
    const direction = sourceIndex < targetIndex ? 1 : -1;
    const source = entryBlockIds(entries[sourceIndex]);
    const target = entryBlockIds(entries[targetIndex]);
    updatePageQuestionsStructure((items) => moveItemBlock(items, source, target, direction));
  }

  /** Keyboard / button fallback: swap a question with its neighbour. */
  function moveEntry(entry, direction) {
    const entries = activePagePresentation?.primaryEntries || [];
    const index = entries.findIndex((candidate) => candidate.id === entry.id);
    const neighbour = entries[index + direction];
    if (neighbour) reorderPrimaryEntry(entry.id, neighbour.id);
  }

  /** Reorder the top-level fields of a repeater (a field moves with the fields it reveals). */
  function reorderRepeaterField(sourceId, targetId) {
    const fields = activeQuestion?.metadata?.fields || [];
    const blocks = groupRepeaterFieldConditions(fields).map(({ field, conditionalGroups }) => ({
      id: field.id,
      ids: [field.id, ...conditionalGroups.flatMap((group) => group.fields.map((nested) => nested.id))],
    }));
    const sourceIndex = blocks.findIndex((block) => block.id === sourceId);
    const targetIndex = blocks.findIndex((block) => block.id === targetId);
    if (sourceIndex < 0 || targetIndex < 0 || sourceIndex === targetIndex) return;
    updateRecordFieldsStructure((items) => moveItemBlock(items, blocks[sourceIndex].ids, blocks[targetIndex].ids, sourceIndex < targetIndex ? 1 : -1));
  }

  function moveRepeaterField(fieldId, direction) {
    const blocks = groupRepeaterFieldConditions(activeQuestion?.metadata?.fields || []);
    const index = blocks.findIndex(({ field }) => field.id === fieldId);
    const neighbour = blocks[index + direction];
    if (neighbour) reorderRepeaterField(fieldId, neighbour.field.id);
  }

  function deleteFollowUp({ level, node }) {
    const questionId = node?.entry.questions[0]?.id;
    if (questionId) requestQuestionDeletion({ level, questionId });
  }

  function changeRecordFieldType(fieldId, type) {
    updateNestedQuestion(fieldId, (current) => applyRecordFieldType(current, type), true);
  }

  async function applyJson() {
    try {
      const parsed = JSON.parse(jsonText);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("The JSON root must be a questionnaire object.");
      }
      if (machineKeysLocked) {
        throw new Error("Advanced JSON changes are not available for this built-in page. Use the wording and option fields above.");
      }
      if (
        builderIsDirty &&
        jsonHasPendingEdits &&
        !(await confirm({
          tone: "warning",
          title: "Replace the builder changes?",
          description: "The visual-builder edits you have made will be replaced by this JSON.",
          cancelLabel: "Keep builder changes",
          confirmLabel: "Replace with JSON",
        }))
      ) {
        return;
      }
      const normalized = normalizeDefinition({
        ...parsed,
        id: isCreating ? parsed.id : definition.id,
        revision: definition.revision,
        status: definition.status,
      });
      setDefinition(normalized);
      setSelectedId(normalized.id);
      setActivePageId(normalized.pages[0]?.id || "");
      setActiveQuestionId(normalized.pages[0]?.questions?.[0]?.id || "");
      setJsonText(JSON.stringify(normalized, null, 2));
      setJsonHasPendingEdits(false);
      setJsonError("");
      setNotice("JSON applied to the builder. Save to persist it.");
    } catch (parseError) {
      setJsonError(parseError.message);
    }
  }

  async function importJson(file) {
    if (!file) return;
    try {
      const text = await file.text();
      JSON.parse(text);
      setJsonText(text);
      setJsonHasPendingEdits(true);
      setJsonError("");
      setNotice("JSON imported. Review it, then choose Apply JSON.");
    } catch (importError) {
      setJsonError(importError.message || "Could not read that JSON file.");
    }
  }

  function upsertDefinitionSummary(nextDefinition) {
    setDefinitions((current) => {
      const summary = {
        ...nextDefinition,
        pageCount: nextDefinition.pages.length,
        questionCount: nextDefinition.pages.reduce(
          (total, page) => total + countQuestions(page.questions),
          0
        ),
      };
      const found = current.some((item) => String(item.id) === String(nextDefinition.id));
      const next = found
        ? current.map((item) => (String(item.id) === String(nextDefinition.id) ? summary : item))
        : [summary, ...current];
      return next;
    });
  }

  // Shows what would change compared with the live questionnaire and asks for a release note.
  // Resolves to { note } when the person confirms, or null when they cancel. Read-only: it never saves anything.
  function reviewBeforePublish(target) {
    const live = findLiveDefinitionForAudience(definitions, target);
    let comparison = null;
    try {
      comparison = live ? compareQuestionnaires(live, target) : null;
    } catch {
      comparison = null;
    }
    const contexts = target.visaContexts?.length ? target.visaContexts.join(", ") : "all contexts";
    return new Promise((resolve) => {
      publishReviewResolver.current = resolve;
      setPublishReview({
        target,
        live,
        comparison,
        audience: `${target.visaType || "this visa type"} (${contexts})`,
        reactivating: target.status === "archived",
      });
    });
  }

  function finishPublishReview(result) {
    const resolve = publishReviewResolver.current;
    publishReviewResolver.current = null;
    setPublishReview(null);
    if (resolve) resolve(result);
  }

  async function saveDefinition(statusOverride = null) {
    if (jsonHasPendingEdits) {
      setError("You have unfinished Advanced JSON edits. Apply or discard them first, then save.");
      return;
    }
    if (!definition?.id?.trim()) {
      setError("Questionnaire ID is required.");
      return;
    }
    let releaseNote = "";
    if (statusOverride === "active") {
      const review = await reviewBeforePublish(normalizeDefinition({ ...definition, status: "active" }));
      if (!review) return;
      releaseNote = review.note;
    }
    try {
      setIsSaving(true);
      setError("");
      setNotice("");
      const nextDefinition = normalizeDefinition({
        ...definition,
        status: statusOverride || definition.status,
      });
      const currentRevision = Number(savedDefinition?.revision ?? definition.revision ?? 0);
      const url = isCreating
        ? "/api/questionnaire-definitions"
        : `/api/questionnaire-definitions/${encodeURIComponent(savedDefinition?.id || definition.id)}`;
      const method = isCreating ? "POST" : "PUT";
      const payload = await apiRequest(url, {
        method,
        ...(releaseNote ? { headers: { "x-release-note": encodeURIComponent(releaseNote) } } : {}),
        body: JSON.stringify({
          ...nextDefinition,
          revision: isCreating ? 0 : currentRevision,
        }),
      });
      let persisted = getDefinitionFromResponse(payload);
      if (!persisted) persisted = await fetchDefinition(nextDefinition.id);
      persisted = normalizeDefinition(persisted);

      setDefinition(persisted);
      setSavedDefinition(clone(persisted));
      setJsonText(JSON.stringify(persisted, null, 2));
      setJsonHasPendingEdits(false);
      setJsonError("");
      setSelectedId(persisted.id);
      setIsCreating(false);
      setActivePageId((current) =>
        persisted.pages.some((page) => page.id === current) ? current : persisted.pages[0]?.id || ""
      );
      setActiveQuestionId((current) => {
        const selectedPage = persisted.pages.find((page) => page.id === activePageId) || persisted.pages[0];
        return selectedPage?.questions?.some((question) => question.id === current)
          ? current
          : selectedPage?.questions?.[0]?.id || "";
      });
      upsertDefinitionSummary(persisted);
      try {
        const listPayload = await apiRequest("/api/questionnaire-definitions");
        setDefinitions(getDefinitionsFromResponse(listPayload));
      } catch {
        // The saved definition is already reflected locally; Refresh can
        // reconcile any hidden legacy records.
      }
    } catch (saveError) {
      setError(describeBuilderError(saveError.message, definition));
    } finally {
      setIsSaving(false);
    }
  }

  async function deleteDefinition() {
    if (!definition) return;
    const confirmed = await confirm({
      tone: "danger",
      title: "Delete this questionnaire?",
      description: `“${definition.title}” and all of its pages will be permanently deleted.`,
      details: ["Saved client answers are not deleted.", "This cannot be undone."],
      confirmLabel: "Delete questionnaire",
    });
    if (!confirmed) return;

    try {
      setIsDeleting(true);
      setError("");
      setNotice("");
      const revision = Number(savedDefinition?.revision ?? definition.revision ?? 0);
      const payload = await apiRequest(
        `/api/questionnaire-definitions/${encodeURIComponent(savedDefinition?.id || definition.id)}?revision=${revision}`,
        {
          method: "DELETE",
          body: JSON.stringify({ revision }),
        }
      );
      const remaining = definitions.filter(
        (item) => String(item.id) !== String(savedDefinition?.id || definition.id)
      );
      setDefinitions(remaining);
      setDefinition(null);
      setSavedDefinition(null);
      setSelectedId("");
      setActivePageId("");
      setActiveQuestionId("");
      setIsCreating(false);
      setNotice("Questionnaire deleted. Saved client answers were left untouched.");
      if (remaining[0]?.id) {
        const nextDefinition = await fetchDefinition(remaining[0].id);
        setSelectedId(nextDefinition.id);
        setDefinition(nextDefinition);
        setSavedDefinition(clone(nextDefinition));
        setJsonText(JSON.stringify(nextDefinition, null, 2));
        setJsonHasPendingEdits(false);
        setActivePageId(nextDefinition.pages[0]?.id || "");
        setActiveQuestionId(nextDefinition.pages[0]?.questions?.[0]?.id || "");
      }
    } catch (deleteError) {
      setError(deleteError.message);
    } finally {
      setIsDeleting(false);
    }
  }

  /** Make a draft active, or reactivate an inactive questionnaire, from the library list. */
  // Close the library row "⋯" menu and the "Add content here" menu on an outside click or Escape.
  useEffect(() => {
    if ((!openRowMenuKey && !openInsertMenuKey) || typeof document === "undefined") return undefined;
    const closeOnOutsideClick = (event) => {
      if (!event.target?.closest?.("[data-questionnaire-row-menu]")) setOpenRowMenuKey("");
      if (!event.target?.closest?.("[data-questionnaire-insert-menu]")) setOpenInsertMenuKey("");
    };
    const closeOnEscape = (event) => {
      if (event.key !== "Escape") return;
      setOpenRowMenuKey("");
      setOpenInsertMenuKey("");
    };
    document.addEventListener("mousedown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [openInsertMenuKey, openRowMenuKey]);

  async function makeLibraryDefinitionLive(entry) {
    if (entry?.source !== "saved" || !entry.definition?.id || entry.definition.status === "active") return;

    const target = entry.definition;
    const title = target.title || target.id;
    const isInactive = target.status === "archived";
    const review = await reviewBeforePublish(target);
    if (!review) return;
    try {
      setIsSaving(true);
      setError("");
      setNotice("");
      // The server makes the currently active questionnaire for this audience inactive in the same transaction.
      await apiRequest(`/api/questionnaire-definitions/${encodeURIComponent(target.id)}`, {
        method: "PATCH",
        ...(review.note ? { headers: { "x-release-note": encodeURIComponent(review.note) } } : {}),
        body: JSON.stringify({ status: "active", revision: Number(target.revision ?? 0) }),
      });
      await loadList(selectedId);
      setNotice(`“${title}” is now active. The previously active questionnaire is now inactive.`);
    } catch (publishError) {
      setError(describeBuilderError(publishError.message, target));
    } finally {
      setIsSaving(false);
    }
  }

  async function deleteLibraryDefinition(entry) {
    if (entry?.source !== "saved" || !entry.definition?.id) return;

    const target = entry.definition;
    const liveWarning = target.status === "active"
      ? "This questionnaire is currently active. Its built-in starter template will be used until another questionnaire is made active."
      : "";
    const confirmed = await confirm({
      tone: "danger",
      title: "Delete this questionnaire?",
      description: `“${target.title || target.id}” and all of its pages will be permanently deleted.`,
      details: ["Saved client answers are not deleted.", "This cannot be undone."],
      warning: liveWarning,
      confirmLabel: "Delete questionnaire",
    });
    if (!confirmed) return;

    try {
      setIsDeleting(true);
      setError("");
      setNotice("");
      const revision = Number(target.revision ?? 0);
      await apiRequest(
        `/api/questionnaire-definitions/${encodeURIComponent(target.id)}?revision=${revision}`,
        {
          method: "DELETE",
          body: JSON.stringify({ revision }),
        }
      );
      setDefinitions((current) => current.filter((item) => String(item.id) !== String(target.id)));
      if (String(definition?.id || "") === String(target.id)) {
        setDefinition(null);
        setSavedDefinition(null);
        setSelectedId("");
        setActivePageId("");
        setActiveQuestionId("");
        setIsCreating(false);
      }
      setNotice("Questionnaire deleted. Saved client answers were left untouched.");
    } catch (deleteError) {
      setError(deleteError.message);
    } finally {
      setIsDeleting(false);
    }
  }

  function writeBuilderUrl(layout, view) {
    if (
      typeof window === "undefined"
      || !window.history?.replaceState
      || !window.location
    ) {
      return;
    }

    const params = new URLSearchParams(window.location.search || "");
    params.set("layout", layout);
    if (embeddedInMatter && view === "library") params.set("view", "list");
    else params.delete("view");
    const query = params.toString();
    const nextUrl = `${window.location.pathname || "/admin/questionnaires"}${query ? `?${query}` : ""}${window.location.hash || ""}`;
    window.history.replaceState(null, "", nextUrl);
  }

  function changeEditorLayout(nextLayout) {
    const normalizedLayout = normalizeBuilderLayout(nextLayout);
    setEditorLayout(normalizedLayout);
    setProposedNavigationOpen(false);
    setFollowUpDialog(null);
    writeBuilderUrl(normalizedLayout, "editor");
  }

  const firstCondition = activeQuestion?.visibleIf?.[0] || null;
  const conditionValue = Array.isArray(firstCondition?.value)
    ? firstCondition.value.join(", ")
    : firstCondition?.value === undefined
      ? ""
      : String(firstCondition.value);
  const conditionSourceQuestion = conditionSourceQuestions.find(
    (question) => question.answerKey === firstCondition?.field
  );
  const conditionSourceOptions = getQuestionOptions(conditionSourceQuestion);
  const checkboxConditionEditorValue = getCheckboxConditionEditorValue(firstCondition);
  const activeQuestionOptions = getQuestionOptions(activeQuestion);
  const showOptions = ["select", "radio", "yesNo"].includes(activeQuestion?.type)
    && !activeQuestion?.optionsSource;

  // Follow-up dialog: its trigger (re-resolved each render, so edits that re-parent questions
  // keep working), the selected page question, and — for a record — its popup field tree.
  const followUpRoots = [];
  if (followUpDialog && activePage && followUpDialog.pageId === activePage.id) {
    [followUpDialog.rootId, ...(followUpDialog.extraRootIds || [])].forEach((id) => {
      const root = rootNodeOf(pageForest, pageForest.nodeById.get(id));
      if (root && !followUpRoots.includes(root)) followUpRoots.push(root);
    });
  }
  const followUpRoot = followUpRoots[0] || null;
  const followUpCreatedIds = new Set((followUpDialog?.created || []).map((item) => item.id));
  const followUpPageNode = followUpRoot
    ? followUpRoots.flatMap((root) => [root, ...descendantNodes(root)]).find((node) =>
        node.entry.questions.some((question) => question.id === activeQuestionId)) || null
    : null;
  const followUpRecord = followUpPageNode?.entry.kind === "repeater"
    ? { forest: buildConditionalForest(followUpPageNode.entry.nestedEntries || []), entries: followUpPageNode.entry.nestedEntries || [] }
    : null;
  const followUpFieldNode = followUpRecord && followUpDialog?.fieldId
    ? nodeForQuestion(followUpRecord.forest, followUpDialog.fieldId)
    : null;
  const followUpField = followUpFieldNode
    ? (activeQuestion?.metadata?.fields || []).find((field) => field.id === followUpDialog.fieldId) || null
    : null;
  const followUpStructureLocked = builtInLegacyStructureIsLocked(activePage);

  const closeFollowUpDialogRef = useRef(closeFollowUpDialog);
  closeFollowUpDialogRef.current = closeFollowUpDialog;

  useEffect(() => {
    if ((!followUpDialog && !deleteRequest) || typeof document === "undefined") return undefined;
    // Escape closes the topmost dialog: the delete confirmation sits above the follow-up dialog.
    const closeOnEscape = (event) => {
      if (event.key !== "Escape") return;
      if (deleteRequest) setDeleteRequest(null);
      else closeFollowUpDialogRef.current();
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [followUpDialog, deleteRequest]);
  const deleteQuestionDialog = deleteRequest ? (
    <DeleteQuestionDialog
      request={deleteRequest}
      disabled={isBusy}
      onCancel={cancelQuestionDeletion}
      onConfirm={confirmQuestionDeletion}
    />
  ) : null;

  const followUpEditor = !followUpRoot ? null : followUpField ? (
    <EmbeddedNestedQuestionEditor
      key={followUpField.id}
      question={followUpField}
      kind="record"
      legacy={legacyPage}
      sourceQuestions={[]}
      plain
      showCondition={false}
      showNested={false}
      onChangeType={(type) => changeRecordFieldType(followUpField.id, type)}
      onUpdate={updateNestedQuestion}
      onDeleteOption={deleteNestedOption}
    />
  ) : followUpPageNode && activeQuestion && isQuestionnaireDisplayItem(activeQuestion) ? (
    <ContentItemEditor
      item={activeQuestion}
      disabled={isBusy}
      locked={followUpStructureLocked}
      showActions={false}
      onChange={updateQuestionField}
    />
  ) : followUpPageNode && activeQuestion ? (
    <ProposedInlineQuestionEditor
      inDialog
      disabled={isBusy}
      legacy={legacyPage}
      onAddOption={addOption}
      onChange={updateQuestionField}
      onChangeType={changeQuestionType}
      onDeleteNestedOption={deleteNestedOption}
      onDeleteOption={deleteOption}
      onUpdateNestedQuestion={updateNestedQuestion}
      onUpdateOption={updateOption}
      options={activeQuestionOptions}
      question={activeQuestion}
      showOptions={showOptions}
    />
  ) : null;

  const followUpDialogElement = followUpRoot ? (
    <FollowUpQuestionsDialog
      rootNodes={followUpRoots}
      onAddQuestion={addStandaloneQuestion}
      newRootIds={followUpCreatedIds}
      pageForest={pageForest}
      pageEntries={activePagePresentation?.entries || []}
      selectedPageNode={followUpPageNode}
      record={followUpRecord}
      recordFieldDrag={recordFieldDrag}
      selectedRecordNode={followUpFieldNode}
      locked={followUpStructureLocked}
      lockedCorePage={isCoreWorkflowPage(activePage)}
      disabled={isBusy}
      error={error}
      editor={followUpEditor}
      onSelect={selectFollowUp}
      onAdd={addFollowUp}
      onAddRecordField={() => addRecordField()}
      onSetRule={setFollowUpRule}
      onSetCondition={setFollowUpCondition}
      onMove={moveFollowUp}
      onDelete={deleteFollowUp}
      onClose={closeFollowUpDialog}
      onDiscardNew={async (rootId) => {
        const created = (followUpDialog?.created || []).find((item) => item.id === rootId);
        if (!created) return;
        const root = pageForest.nodeById.get(created.id);
        const confirmed = !root || !descendantNodes(root).length
          ? true
          : await confirm({
              tone: "warning",
              title: "Discard this new question?",
              description: "The question and its follow-ups have not been added to the questionnaire yet.",
              cancelLabel: "Keep editing",
              confirmLabel: "Discard question",
            });
        if (confirmed) discardNewQuestions([created]);
      }}
    />
  ) : null;

  const newSectionDialogElement = newSectionDialog ? (
    <NewSectionDialog
      open
      groups={structureGroups}
      initialGroup={newSectionDialog.groupKey}
      builtInOptions={builtInSectionOptions}
      error={newSectionDialog.error}
      disabled={isBusy}
      onCreate={createSectionFromDialog}
      onCancel={() => setNewSectionDialog(null)}
    />
  ) : null;

  const copySourcePage = copySectionDialog
    ? definition?.pages?.find((page) => page.id === copySectionDialog.pageId) || null
    : null;
  const copySectionDialogElement = copySectionDialog && copySourcePage ? (
    <CopySectionToDependentsDialog
      key={copySourcePage.id}
      open
      sourceTitle={getCopiedSectionTitle(copySourcePage)}
      targets={getSectionCopyTargets(definition, copySourcePage)}
      definitionDriven={definitionDriven}
      error={copySectionDialog.error}
      disabled={isBusy}
      onCopy={copySectionToDependentsFromDialog}
      onCancel={() => setCopySectionDialog(null)}
    />
  ) : null;

  const createQuestionnaireDialog = createDialogOpen ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#18352d]/35 p-4 backdrop-blur-[1px]" onMouseDown={(event) => { if (!isLoadingDefinition && event.target === event.currentTarget) setCreateDialogOpen(false); }}>
          <section role="dialog" aria-modal="true" aria-busy={isLoadingDefinition} aria-labelledby="new-questionnaire-title" aria-describedby="new-questionnaire-description" className="max-h-[90vh] w-full max-w-[880px] overflow-y-auto rounded-2xl border border-[#dce6e1] bg-white p-0 text-[#17372e] shadow-2xl">
            <div className="relative px-6 pt-6 sm:px-8 sm:pt-8">
              <h2 id="new-questionnaire-title" className="text-2xl font-semibold text-[#17372e]">New questionnaire</h2>
              <p id="new-questionnaire-description" className="mt-2 text-sm text-[#6d8179]">Choose a starting point, then edit the draft before making it active.</p>
              <button type="button" disabled={isLoadingDefinition} className="absolute right-5 top-5 inline-flex items-center gap-2 rounded-md px-2 py-1 text-sm font-medium text-[#5d776d] hover:bg-[#f0f5f2] hover:text-[#24453b]" onClick={() => setCreateDialogOpen(false)}>Close <X className="h-4 w-4" /></button>
            </div>
            <div className="space-y-5 px-6 py-3 sm:px-8">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <FieldLabel htmlFor="new-questionnaire-name">Questionnaire name</FieldLabel>
                  <Input id="new-questionnaire-name" disabled={isLoadingDefinition} className={`${inputClassName} h-12`} value={createName} onChange={(event) => setCreateName(event.target.value)} />
                </div>
                <div className="space-y-2">
                  <FieldLabel htmlFor="new-questionnaire-visa-type">Matter type</FieldLabel>
                  <select id="new-questionnaire-visa-type" disabled={isLoadingDefinition} className={`${selectClassName} h-12`} value={createMatterType} onChange={(event) => changeCreateMatterType(event.target.value)}>
                    {CRM_QUESTIONNAIRE_MATTER_TYPES.map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                  {getMatterTypeOption(createMatterType)?.visaType === "partner" ? (
                    <p className="text-xs leading-5 text-[#71857d]">Partner subclasses share one active questionnaire. Making this draft active replaces it for all Partner subclasses.</p>
                  ) : null}
                </div>
              </div>
              <fieldset className="space-y-3" disabled={isLoadingDefinition}>
                <legend className="mb-3 text-sm font-semibold text-[#24453b]">How would you like to start?</legend>
                <label className={`block cursor-pointer rounded-xl border p-4 transition ${createMode === "copy" ? "border-[#79ae97] bg-[#f0f7f3] ring-1 ring-[#79ae97]/25" : "border-[#dce6e1] bg-white hover:bg-[#f8fbf9]"}`}>
                  <span className="flex items-start gap-3">
                    <input type="radio" name="create-mode" className="mt-1 h-4 w-4 accent-[#1f6654]" checked={createMode === "copy"} disabled={!createSourceEntries.length} onChange={() => setCreateMode("copy")} />
                    <span className="min-w-0 flex-1">
                      <span className="font-semibold text-[#24453b]">Copy an existing questionnaire</span>
                      <span className="ml-2 rounded border border-[#bee2cf] bg-[#edf9f2] px-2 py-1 text-[10px] font-semibold text-[#2d6a55]">Recommended</span>
                      <span className="mt-1 block text-xs leading-5 text-[#71857d]">Keep its compatible sections and questions, then make your changes.</span>
                    </span>
                  </span>
                  {createMode === "copy" ? (
                    <select id="new-questionnaire-source" aria-label="Questionnaire to copy" className={`${selectClassName} mt-4 h-11`} value={createSourceKey} onChange={(event) => changeCreateSource(event.target.value)}>
                      {createSourceEntries.map((entry) => {
                        const counts = definitionCounts(entry.definition);
                        const compatible = entry.definition.visaType === getMatterTypeOption(createMatterType)?.visaType;
                        const status = QUESTIONNAIRE_STAGE_LABELS[entry.definition.status] || "Draft";
                        return <option key={entry.key} value={entry.key} disabled={!compatible}>{entry.definition.title} · {counts.pageCount} {counts.pageCount === 1 ? "section" : "sections"} · {status}{compatible ? "" : " · Different visa family"}</option>;
                      })}
                    </select>
                  ) : null}
                  {createMode === "copy" ? <span className="mt-2 block text-xs leading-5 text-[#71857d]">A 482 questionnaire can start a new 186 draft, and vice versa. Sections specific to the selected matter type use its own template.</span> : null}
                </label>
                <label className={`block cursor-pointer rounded-xl border p-4 transition ${createMode === "blank" ? "border-[#79ae97] bg-[#f0f7f3] ring-1 ring-[#79ae97]/25" : "border-[#dce6e1] bg-white hover:bg-[#f8fbf9]"}`}>
                  <span className="flex items-start gap-3">
                    <input type="radio" name="create-mode" className="mt-1 h-4 w-4 accent-[#1f6654]" checked={createMode === "blank"} onChange={() => setCreateMode("blank")} />
                    <span>
                      <span className="font-semibold text-[#24453b]">Start with a blank questionnaire</span>
                      <span className="mt-1 block text-xs leading-5 text-[#71857d]">Add your own sections and questions.</span>
                    </span>
                  </span>
                </label>
              </fieldset>
              <div className="flex items-center gap-3 rounded-lg bg-[#f3f6f4] px-4 py-3 text-xs text-[#647a72]"><LockKeyhole className="h-4 w-4" />This starts as a draft. Making it active turns the currently active questionnaire inactive.</div>
              {error ? <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}
            </div>
            <div className="flex flex-col-reverse gap-2 border-t border-[#e3eae6] px-6 py-5 sm:flex-row sm:justify-end sm:px-8">
              <Button type="button" variant="outline" className="border-[#d1ddd7] bg-white text-[#38564b]" disabled={isLoadingDefinition} onClick={() => setCreateDialogOpen(false)}>Cancel</Button>
              <Button type="button" className="bg-[#4F726B] text-white hover:bg-[#3d625a]" disabled={isLoadingDefinition || (createMode === "copy" && !createSourceKey)} onClick={createQuestionnaireFromDialog}>
                {isLoadingDefinition ? <Loader2 className="animate-spin" /> : <Plus />}
                {isLoadingDefinition ? "Creating questionnaire…" : "Create questionnaire"}
              </Button>
            </div>
          </section>
          </div>

  ) : null;

  if (adminView === "library") {
    return (
      <div className="space-y-6">
        <section className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">
            {embeddedInMatter ? "Visa questionnaires" : "Questionnaires"}
          </h1>
          <Button
            type="button"
            className="bg-[#4F726B] text-white hover:bg-[#3d625a]"
            disabled={isBusy}
            onClick={openCreateQuestionnaireDialog}
          >
            <Plus className="h-4 w-4" />
            {embeddedInMatter ? "Add questionnaire" : "New questionnaire"}
          </Button>
        </section>

        {savedQuestionnairesError ? (
          <div role="alert" className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 shadow-sm">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p>{savedQuestionnairesError}</p>
              <p className="mt-1">The complete built-in questionnaires are still available below. Saving requires the server connection.</p>
            </div>
          </div>
        ) : null}
        {error ? (
          <div role="alert" className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 shadow-sm">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="whitespace-pre-wrap">{error}</span>
          </div>
        ) : null}
        {notice ? (
          <div className="flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 shadow-sm">
            <Check className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </div>
        ) : null}

        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="w-full lg:max-w-xl">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8aa099]" />
              <Input
                value={definitionSearch}
                onChange={(event) => setDefinitionSearch(event.target.value)}
                placeholder="Search visa type or questionnaire"
                aria-label="Search questionnaires"
                className="h-10 border-[#d7e4de] bg-white pl-9 text-sm text-[#17372e] placeholder:text-gray-400 focus-visible:ring-[#4F726B]"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#71857d] lg:justify-end">
            <span aria-live="polite">{visibleLibraryEntries.length} questionnaire{visibleLibraryEntries.length === 1 ? "" : "s"}</span>
            <div role="group" aria-label="Questionnaire view" className="inline-flex rounded-lg border border-[#d7e4de] bg-white p-1">
              {[["grid", "Grid", LayoutGrid], ["list", "List", List]].map(([view, label, Icon]) => (
                <Button
                  key={view}
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={`${label} view`}
                  aria-pressed={libraryView === view}
                  className={libraryView === view ? "bg-[#4F726B] text-white hover:bg-[#3d625a]" : "text-[#4F726B] hover:bg-[#e8f4ee]"}
                  onClick={() => { setLibraryView(view); setOpenRowMenuKey(""); }}
                >
                  <Icon className="h-4 w-4" />{label}
                </Button>
              ))}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-[#4F726B] hover:bg-[#e8f4ee] hover:text-[#3d625a]"
              disabled={isBusy}
              onClick={() => loadList()}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-[#4F726B] hover:bg-[#e8f4ee] hover:text-[#3d625a]"
              onClick={() => setVersionHistoryOpen(true)}
            >
              <History className="h-3.5 w-3.5" />
              Version history
            </Button>
          </div>
        </div>

        {!isLoading && visaTabs.length > 1 ? (
          <div role="tablist" aria-label="Visa type" className="-mt-2 flex flex-wrap gap-2 border-b border-[#dbe7e1] pb-3">
            {[{ key: "all", label: "All", count: filteredAdminLibraryEntries.length }, ...visaTabs].map((tab) => {
              const selected = selectedVisaTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  data-testid="visa-type-tab"
                  onClick={() => { setActiveVisaTab(tab.key); setOpenRowMenuKey(""); }}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F726B] ${selected ? "border-[#4F726B] bg-[#4F726B] text-white" : "border-[#d7e4de] bg-white text-[#38564b] hover:bg-[#e8f4ee]"}`}
                >
                  {tab.label}
                  <span className={`rounded-full px-1.5 text-xs ${selected ? "bg-white/20 text-white" : "bg-[#e8f4ee] text-[#4F726B]"}`}>{tab.count}</span>
                </button>
              );
            })}
          </div>
        ) : null}

        {isLoading ? (
          <div className="flex min-h-64 items-center justify-center rounded-2xl border border-[#dbe7e1] bg-white text-sm text-[#647a72]">
            <Loader2 className="mr-3 h-5 w-5 animate-spin text-[#4F726B]" />
            Loading questionnaires…
          </div>
        ) : visibleLibraryEntries.length ? (
          <section
            aria-label="Questionnaires"
            className={libraryView === "grid" ? "grid auto-rows-fr gap-3 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4" : "space-y-3"}
          >
            {visibleLibraryEntries.map((entry) => {
              const item = entry.definition;
              const title = item.title || item.id;
              const counts = definitionCounts(item);
              const isGrid = libraryView === "grid";
              const rowMenu = (
                <QuestionnaireRowMenu
                  entry={entry}
                  open={openRowMenuKey === entry.key}
                  onToggle={() => setOpenRowMenuKey((current) => (current === entry.key ? "" : entry.key))}
                  onClose={() => setOpenRowMenuKey("")}
                  disabled={isBusy}
                  onEdit={() => openAdminDefinition(entry, BUILDER_LAYOUTS.PROPOSED)}
                  onEditClassic={() => openAdminDefinition(entry, BUILDER_LAYOUTS.CURRENT)}
                  onMakeLive={() => makeLibraryDefinitionLive(entry)}
                  onDelete={() => deleteLibraryDefinition(entry)}
                />
              );
              return (
                <article
                  key={entry.key}
                  data-testid={isGrid ? "questionnaire-card" : "questionnaire-row"}
                  data-questionnaire-id={item.id}
                  className={`flex min-w-0 rounded-2xl border border-[#dbe7e1] bg-white p-4 shadow-sm transition-shadow hover:shadow-md ${isGrid ? "h-full flex-col" : "items-center gap-4"}`}
                >
                  <div className={isGrid ? "flex items-center justify-between gap-3" : "hidden shrink-0 sm:block"}>
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#e8f4ee] text-[#4F726B]">
                      <FileText className="h-4 w-4" />
                    </span>
                    {isGrid ? rowMenu : null}
                  </div>
                  <button
                    type="button"
                    aria-label={`Open questionnaire ${title}`}
                    disabled={isBusy}
                    onClick={() => openAdminDefinition(entry, BUILDER_LAYOUTS.PROPOSED)}
                    className={`min-w-0 flex-1 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F726B] disabled:cursor-not-allowed ${isGrid ? "mt-3 flex w-full flex-col" : "sm:grid sm:grid-cols-[minmax(0,1fr)_180px] sm:items-center sm:gap-4 lg:grid-cols-[minmax(0,1fr)_180px_160px]"}`}
                  >
                    <div className="min-w-0">
                      <h2 className="break-words text-base font-semibold leading-snug text-[#17372e]">{title}</h2>
                      <p className="mt-1 break-words text-sm text-[#60786f]">{visaTypeLabel(item)}</p>
                    </div>
                    <div className={isGrid ? "mt-4" : "mt-2 sm:mt-0"}>
                      <StatusBadge status={entry.source === "builtIn" ? "template" : item.status} />
                      <span className="mt-2 block text-xs text-[#71857d]">{counts.pageCount} sections · {counts.questionCount} questions</span>
                      <DefinitionStamps definition={item} />
                    </div>
                    <span className={`items-center gap-1 text-sm font-semibold text-[#2b5f4d] ${isGrid ? "mt-auto inline-flex pt-4" : "hidden lg:inline-flex lg:justify-end"}`}>Open questionnaire <ChevronRight className="h-4 w-4" /></span>
                  </button>
                  {!isGrid ? rowMenu : null}
                </article>
              );
            })}
          </section>
        ) : (
          <div className="rounded-2xl border border-[#dbe7e1] bg-white px-6 py-16 text-center">
            <FileText className="mx-auto h-9 w-9 text-[#8aa099]" />
            <p className="mt-3 text-sm font-semibold text-[#17372e]">No matching questionnaires</p>
            <p className="mt-1 text-xs text-[#71857d]">Try another search.</p>
          </div>
        )}

        <p className="flex items-center gap-2 text-xs text-[#71857d]">
          <Copy className="h-4 w-4" />
          Need a similar questionnaire? Create a new questionnaire and choose an existing one as the starting point.
        </p>

        {createQuestionnaireDialog}
        {publishReview ? <PublishReviewDialog review={publishReview} onCancel={() => finishPublishReview(null)} onConfirm={(note) => finishPublishReview({ note })} /> : null}
        {versionHistoryOpen ? <QuestionnaireVersionHistory activeDefinitions={definitions.filter((item) => item.status === "active")} onClose={() => setVersionHistoryOpen(false)} /> : null}
        {deleteQuestionDialog}
      </div>
    );
  }

  if ((!embeddedInMatter && adminView === "editor") || (embeddedInMatter && editorLayout === BUILDER_LAYOUTS.PROPOSED)) {
    return (
      <div className="space-y-6">
        {createQuestionnaireDialog}
        {publishReview ? <PublishReviewDialog review={publishReview} onCancel={() => finishPublishReview(null)} onConfirm={(note) => finishPublishReview({ note })} /> : null}
        {versionHistoryOpen ? <QuestionnaireVersionHistory activeDefinitions={definitions.filter((item) => item.status === "active")} onClose={() => setVersionHistoryOpen(false)} /> : null}
        {deleteQuestionDialog}
        {newSectionDialogElement}
        {copySectionDialogElement}
        {editorLayout === BUILDER_LAYOUTS.PROPOSED ? followUpDialogElement : null}
        <header className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-fit cursor-pointer border-[#c7d8d0] bg-white text-[#38564b] shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#7ea698] hover:bg-[#edf7f2] hover:text-[#17372e] hover:shadow-md"
              onClick={returnToQuestionnaireLibrary}
            >
              <ArrowLeft className="h-4 w-4" />
              {embeddedInMatter ? "Visa questionnaires" : "All questionnaires"}
            </Button>
            <div className="flex flex-wrap items-center gap-2">
              <BuilderLayoutToggle value={editorLayout} onChange={changeEditorLayout} />
              {definition ? (
                <Button
                  type="button"
                  variant="outline"
                  aria-haspopup="dialog"
                  data-testid="toggle-client-preview"
                  className={`border-[#c7d8d0] bg-white ${previewOpen ? "text-[#17372e] ring-1 ring-[#4F726B]/40" : "text-[#38564b]"}`}
                  disabled={isBusy}
                  onClick={() => setPreviewOpen(true)}
                >
                  <Eye />Client preview
                </Button>
              ) : null}
              {embeddedInMatter ? <Button type="button" className="bg-[#4F726B] text-white" disabled={isBusy} onClick={openCreateQuestionnaireDialog}><Plus />Add questionnaire</Button> : null}
            </div>
          </div>
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="truncate text-2xl font-bold tracking-tight text-gray-900">{definition?.title || "Questionnaire"}</h1>
                {definition ? <StatusBadge status={definition.status} /> : null}
                {isDirty ? <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-700">Draft changes</Badge> : null}
              </div>
              {definition ? (
                <p className="mt-2 flex items-center gap-2 text-sm text-[#71857d]"><LockKeyhole className="h-4 w-4" />{definition.status === "active" ? "LIVE questionnaire. Saved changes are seen by clients straight away. Make a working copy to try changes safely." : definition.status === "archived" ? "Inactive questionnaire. Clients cannot see it until you reactivate it." : "Draft. Clients cannot see it until you make it active."}</p>
              ) : null}
            </div>
            {definition ? (
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" className="border-[#cfddd6] bg-white text-[#38564b]" disabled={isBusy} onClick={copyDefinitionAsTest}><Copy />Copy as draft</Button>
                {definition.status !== "active" ? <Button type="button" className="bg-[#173f35] text-white hover:bg-[#102f28]" disabled={isBusy} onClick={() => saveDefinition("active")}>{definition.status === "archived" ? <RotateCcw /> : <Send />}{definition.status === "archived" ? "Reactivate" : "Make active"}</Button> : null}
              </div>
            ) : null}
          </div>
        </header>

          {savedQuestionnairesError ? (
            <div role="alert" className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"><CircleAlert className="mt-0.5 h-4 w-4 shrink-0" /><span>{savedQuestionnairesError}</span></div>
          ) : null}
          {error ? (
            <div role="alert" className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"><CircleAlert className="mt-0.5 h-4 w-4 shrink-0" /><span className="whitespace-pre-wrap">{error}</span></div>
          ) : null}
          {notice ? (
            <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700"><Check className="mt-0.5 h-4 w-4 shrink-0" /><span>{notice}</span></div>
          ) : null}

          {isLoading || isLoadingDefinition ? (
            <section className="flex min-h-[560px] items-center justify-center rounded-xl border border-[#dce6e1] bg-white"><p role="status" className="flex items-center gap-3 text-sm text-[#60786f]"><Loader2 className="h-6 w-6 animate-spin text-[#1f6654]" />Loading questionnaire…</p></section>
          ) : !definition ? (
            <EmptyPane onCreate={openCreateQuestionnaireDialog} />
          ) : (
            <fieldset disabled={isSaving || isDeleting} className="m-0 min-w-0 border-0 p-0 disabled:cursor-wait">
              {editorLayout === BUILDER_LAYOUTS.PROPOSED ? (
                <div className="mb-3 flex items-center justify-between rounded-xl border border-[#e4e1d9] bg-[#FAF8F5] px-4 py-3 lg:hidden">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">Section navigation</p>
                    <p className="mt-1 text-sm font-medium text-slate-700">Section {proposedPageNumberById.get(activePageId) || 0} of {proposedSidebar.sectionCount}</p>
                  </div>
                  <Button type="button" variant="outline" size="sm" className="border-slate-200 bg-white text-slate-700" onClick={() => setProposedNavigationOpen((current) => !current)}>
                    {proposedNavigationOpen ? "Hide steps" : "View steps"}
                  </Button>
                </div>
              ) : null}
              <div className={`min-w-0 flex-1 ${editorLayout === BUILDER_LAYOUTS.PROPOSED
                ? "questionnaire-proposed-portal grid overflow-hidden rounded-2xl border border-white/70 bg-[#FAF8F5] text-sm font-normal shadow-[0_4px_24px_rgba(20,40,30,0.05)] lg:grid-cols-[320px_minmax(0,1fr)]"
                : "grid gap-5 lg:grid-cols-[260px_minmax(0,1fr)]"}`}>
                {editorLayout === BUILDER_LAYOUTS.PROPOSED ? (
                  <aside className={`${proposedNavigationOpen ? "block" : "hidden"} w-full shrink-0 border-b border-[#EBE7DF]/80 p-5 shadow-sm sm:p-6 lg:block lg:border-b-0 lg:border-r`}>
                    <div>
                      <span className="mb-1 block text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">Questionnaire</span>
                      <p className="text-sm font-semibold text-slate-800">{proposedSidebar.sectionCount} section{proposedSidebar.sectionCount === 1 ? "" : "s"}</p>
                      <p className="mt-2 text-xs leading-5 text-slate-500">Drag sections or use the arrows to change their order in the client portal.</p>
                      <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full rounded-full bg-[#244D42] transition-all duration-500" style={{ width: `${proposedSidebar.sectionCount ? ((proposedPageNumberById.get(activePageId) || 1) / proposedSidebar.sectionCount) * 100 : 0}%` }} />
                      </div>
                    </div>

                    <ScrollArea className="mt-6 h-[min(62vh,680px)] pr-2">
                      <nav className="space-y-2" aria-label="Questionnaire sections">
                        {proposedSidebar.entries.map((entry) => {
                          const selectProposedPage = (page) => {
                            setActivePageId(page.id);
                            setActiveQuestionId(page.questions?.[0]?.id || "");
                            setQuestionEditorOpen(false);
                            setSectionSettingsOpen(false);
                            setProposedNavigationOpen(false);
                          };
                          const renderItem = (item) => {
                            const button = (
                              <ProposedNavigationPageButton
                                key={item.page.id}
                                active={item.page.id === activePageId}
                                count={pagePresentations.get(item.page.id)?.primaryCount ?? 0}
                                label={item.label}
                                onSelect={() => selectProposedPage(item.page)}
                                page={item.page}
                                stepNumber={item.stepNumber}
                              />
                            );
                            const peers = getReorderableSidebarPages(definition, item.page.id, sidebarOrderOptions);
                            const position = peers.findIndex((page) => page.id === item.page.id);
                            const reorderable = position >= 0 && peers.length >= 2;
                            const copyButton = isCopyableMainApplicantSection(item.page) ? (
                              <button
                                type="button"
                                data-testid="sidebar-copy-section"
                                aria-label={`Copy ${item.label} to dependents`}
                                title="Copy section to dependents"
                                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded border border-transparent text-[#60786f] hover:border-[#d2dfd8] hover:bg-white focus-visible:border-[#8eb2a3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F726B]/30"
                                onClick={(event) => { event.stopPropagation(); openCopySectionDialog(item.page); }}
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </button>
                            ) : null;
                            if (!reorderable && !copyButton) return button;
                            return (
                              <div
                                key={item.page.id}
                                data-testid={reorderable ? "sidebar-row" : "sidebar-copy-row"}
                                data-page-id={item.page.id}
                                {...(reorderable ? sectionDrag.bind(item.page.id, { disabled: isBusy }) : {})}
                                className="group/row flex items-center gap-0.5 rounded-xl data-[drop-target=true]:ring-2 data-[drop-target=true]:ring-[#79ae97] data-[dragging=true]:opacity-50"
                              >
                                {reorderable ? <DragHandle className="opacity-30 transition group-hover/row:opacity-100 group-focus-within/row:opacity-100" /> : null}
                                <div className="min-w-0 flex-1">{button}</div>
                                {copyButton}
                                {reorderable ? (
                                  <ReorderButtons
                                    label={item.label}
                                    disabled={isBusy}
                                    canMoveUp={position > 0}
                                    canMoveDown={position < peers.length - 1}
                                    onMove={(direction) => moveSidebarSection(item.page, direction)}
                                    className="opacity-60 transition group-hover/row:opacity-100 group-focus-within/row:opacity-100"
                                  />
                                ) : null}
                              </div>
                            );
                          };
                          if (entry.kind === "page") return renderItem(entry.item);
                          const groupIsActive = entry.items.some((item) => item.page.id === activePageId);
                          const isExpanded = groupIsActive || expandedPageGroupKeys.includes(entry.key) || (definitionDriven && entry.items.length === 0);
                          const includedGroupKeys = definitionDriven ? getIncludedGroupKeys(definition) : [];
                          const groupPosition = includedGroupKeys.indexOf(entry.key);
                          return (
                            <div
                              key={entry.key}
                              data-testid="sidebar-group-block"
                              data-group={entry.key}
                              {...(definitionDriven ? groupDrag.bindTarget(entry.key) : {})}
                              className="rounded-xl data-[drop-target=true]:ring-2 data-[drop-target=true]:ring-[#79ae97]"
                            >
                            <Collapsible
                              open={isExpanded}
                              onOpenChange={(open) => setExpandedPageGroupKeys((current) => open
                                ? Array.from(new Set([...current, entry.key]))
                                : current.filter((key) => key !== entry.key))}
                            >
                              <div className="group/group flex items-center gap-0.5">
                                <CollapsibleTrigger asChild>
                                  <button
                                    type="button"
                                    data-testid="sidebar-group"
                                    {...(definitionDriven ? groupDrag.bindSource(entry.key, { disabled: isBusy }) : {})}
                                    className={`flex min-w-0 flex-1 items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition-colors ${groupIsActive ? "bg-slate-100 text-slate-900" : "text-slate-700 hover:bg-slate-50"}`}
                                  >
                                    {definitionDriven ? <DragHandle /> : null}
                                    <span className="min-w-0 flex-1 truncate">{entry.label}</span>
                                    <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${isExpanded ? "rotate-180" : ""}`} />
                                  </button>
                                </CollapsibleTrigger>
                                {definitionDriven ? (
                                  <ReorderButtons
                                    label={`${entry.label} group`}
                                    disabled={isBusy}
                                    canMoveUp={groupPosition > 0}
                                    canMoveDown={groupPosition >= 0 && groupPosition < includedGroupKeys.length - 1}
                                    onMove={(direction) => moveStructureGroup(entry.key, direction)}
                                    className="opacity-0 transition group-hover/group:opacity-100 group-focus-within/group:opacity-100"
                                  />
                                ) : null}
                              </div>
                              <CollapsibleContent className="ml-3 mt-1 space-y-0.5 border-l-2 border-slate-100 pl-3">
                                {entry.items.map((item) => renderItem(item))}
                                <button
                                  type="button"
                                  data-testid="sidebar-add-section"
                                  className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#b9ccc3] bg-white px-2.5 py-2 text-xs font-semibold text-[#45685d] transition hover:border-[#7fa494] hover:bg-[#eef7f2] disabled:cursor-not-allowed disabled:opacity-50"
                                  disabled={isBusy}
                                  title={`Add a section to ${entry.label}`}
                                  onClick={() => openNewSectionDialog(entry.key)}
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                  Add section here
                                </button>
                              </CollapsibleContent>
                            </Collapsible>
                            </div>
                          );
                        })}
                      </nav>
                    </ScrollArea>

                    <Button type="button" variant="outline" className="mt-5 w-full border-[#d2dfd8] bg-white text-[#38564b]" disabled={isBusy} onClick={() => openNewSectionDialog()}><Plus />Add section</Button>
                    <div className="mt-4">
                      <QuestionnaireStructurePanel
                        definitionDriven={definitionDriven}
                        groups={structureGroups}
                        disabled={isBusy}
                        onEnable={enableStructure}
                        onToggleGroup={toggleStructureGroup}
                        onMoveGroup={moveStructureGroup}
                        onReorderGroup={dropStructureGroup}
                      />
                    </div>
                  </aside>
                ) : (
                <aside className="self-start overflow-hidden rounded-xl border border-[#dce6e1] bg-white shadow-[0_1px_2px_rgba(23,55,46,0.04)] lg:sticky lg:top-6">
                  <div className="flex items-center justify-between px-4 pb-3 pt-4">
                    <div>
                      <h2 className="font-semibold text-[#17372e]">Sections</h2>
                      <p className="mt-1 text-xs text-[#7a8e86]">{definition.pages.length} total</p>
                      <p className="mt-2 text-xs text-[#7a8e86]">Drag sections or use the arrows to reorder.</p>
                    </div>
                  </div>
                  <div className="space-y-3 px-3 pb-3">
                    <div className="space-y-1.5">
                      <label htmlFor="questionnaire-page-group" className="px-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6f837b]">
                        Applicant / section group
                      </label>
                      <select
                        id="questionnaire-page-group"
                        className={selectClassName}
                        value={activePageGroupKey}
                        onChange={(event) => selectPageGroup(event.target.value)}
                      >
                        {pageGroups.map((group) => (
                          <option key={group.key} value={group.key}>
                            {group.label} ({group.pages.length})
                          </option>
                        ))}
                      </select>
                      <p className="px-1 text-[11px] text-[#7a8e86]">
                        {activePageGroup?.pages.length || 0} of {definition.pages.length} sections
                      </p>
                    </div>
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#71857d]" />
                      <Input value={pageSearch} onChange={(event) => setPageSearch(event.target.value)} placeholder="Find in this group…" aria-label="Search sections in the selected group" className={`${inputClassName} pl-9`} />
                    </div>
                  </div>
                  <div className="border-y border-[#e5ebe8] px-3 py-3">
                    <p className="px-2 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#7b8e87]">{activePageGroup?.label || "Questionnaire sections"}</p>
                    <div className="max-h-[calc(100vh-460px)] space-y-1 overflow-y-auto">
                      {filteredPages.map((page) => {
                        const pageButton = (
                          <button key={page.id} type="button" onClick={() => {
                            setActivePageId(page.id);
                            setActiveQuestionId(page.questions?.[0]?.id || "");
                            setQuestionEditorOpen(false);
                            setSectionSettingsOpen(false);
                          }} className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-3 text-left text-sm transition ${page.id === activePageId ? "bg-[#e5f1ea] font-semibold text-[#2b5f4d] ring-1 ring-[#add0bf]" : "text-[#587067] hover:bg-[#f2f7f4]"}`}>
                            <span className="min-w-0 flex-1 whitespace-normal break-words leading-snug" title={page.title}>{navigationLabelById.get(page.id) || page.title}</span>
                            <span className="flex shrink-0 items-center gap-2 text-xs text-[#789087]" title="Client-facing questions"><span>{pagePresentations.get(page.id)?.primaryCount ?? 0}</span><ChevronRight className="h-4 w-4" /></span>
                          </button>
                        );
                        const peers = getReorderableSidebarPages(definition, page.id, sidebarOrderOptions);
                        const position = peers.findIndex((item) => item.id === page.id);
                        const reorderable = !pageSearch && position >= 0 && peers.length >= 2;
                        const copyButton = !pageSearch && isCopyableMainApplicantSection(page) ? (
                          <button
                            type="button"
                            data-testid="sidebar-copy-section"
                            aria-label={`Copy ${navigationLabelById.get(page.id) || page.title} to dependents`}
                            title="Copy section to dependents"
                            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded border border-transparent text-[#60786f] hover:border-[#d2dfd8] hover:bg-white focus-visible:border-[#8eb2a3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F726B]/30"
                            onClick={(event) => { event.stopPropagation(); openCopySectionDialog(page); }}
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                        ) : null;
                        if (!reorderable && !copyButton) return pageButton;
                        return (
                          <div
                            key={page.id}
                            data-testid={reorderable ? "sidebar-row" : "sidebar-copy-row"}
                            data-page-id={page.id}
                            {...(reorderable ? sectionDrag.bind(page.id, { disabled: isBusy }) : {})}
                            className="flex items-center gap-1 rounded-lg data-[drop-target=true]:ring-2 data-[drop-target=true]:ring-[#79ae97] data-[dragging=true]:opacity-50"
                          >
                            {reorderable ? <DragHandle /> : null}
                            <div className="min-w-0 flex-1">{pageButton}</div>
                            {copyButton}
                            {reorderable ? (
                              <ReorderButtons
                                label={navigationLabelById.get(page.id) || page.title}
                                disabled={isBusy}
                                canMoveUp={position > 0}
                                canMoveDown={position < peers.length - 1}
                                onMove={(direction) => moveSidebarSection(page, direction)}
                              />
                            ) : null}
                          </div>
                        );
                      })}
                      {!filteredPages.length ? <p className="px-3 py-8 text-center text-xs leading-5 text-[#7a8e86]">{pageSearch ? "No matching sections in this group." : "No sections in this group."}</p> : null}
                    </div>
                  </div>
                  <div className="p-3">
                    <Button type="button" variant="outline" className="w-full border-[#d2dfd8] bg-white text-[#38564b]" disabled={isBusy} onClick={() => openNewSectionDialog()}><Plus />Add section</Button>
                    <div className="mt-3">
                      <QuestionnaireStructurePanel
                        definitionDriven={definitionDriven}
                        groups={structureGroups}
                        disabled={isBusy}
                        onEnable={enableStructure}
                        onToggleGroup={toggleStructureGroup}
                        onMoveGroup={moveStructureGroup}
                        onReorderGroup={dropStructureGroup}
                      />
                    </div>
                  </div>
                </aside>
                )}

                <main ref={adminContentRef} className={editorLayout === BUILDER_LAYOUTS.PROPOSED ? "min-w-0 scroll-mt-6 p-5 sm:p-8 lg:p-10" : "min-w-0 scroll-mt-6"}>
                  {editorLayout === BUILDER_LAYOUTS.PROPOSED ? (
                    !activePage ? (
                      <section className="flex min-h-[500px] flex-col items-center justify-center rounded-[22px] border border-[#dce6e1] bg-white px-6 text-center shadow-[0_6px_20px_rgba(23,55,46,0.08)]">
                        <FileText className="h-10 w-10 text-[#9fb4ac]" />
                        <h2 className="mt-4 text-lg font-semibold text-[#17372e]">Add your first section</h2>
                        <p className="mt-2 max-w-md text-sm text-[#71857d]">Sections group related questions and preserve the existing Client Portal routes and answer storage.</p>
                        <Button type="button" className="mt-5 bg-[#244D42] text-white hover:bg-[#183a31]" onClick={() => openNewSectionDialog()}><Plus />Add section</Button>
                      </section>
                    ) : (
                      <section data-testid="portal-style-builder" className="overflow-hidden rounded-2xl border border-[#dbe4e0] bg-white shadow-md">
                        <div className="p-6">
                          <div className="group/section relative border-b border-[#dce5e1] pb-6">
                            <div className="absolute right-0 top-0 flex items-center gap-2">
                              <Button type="button" size="sm" className="bg-[#244D42] text-white hover:bg-[#183a31]" disabled={isBusy} onClick={() => addQuestionAt(activePage.questions.length, true)}><Plus className="h-4 w-4" />Add question</Button>
                              <button
                                type="button"
                                aria-label="Edit section title and description"
                                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#d2dfd8] bg-white text-[#45685d] shadow-sm transition hover:border-[#8eb2a3] hover:bg-[#eef7f2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F726B]/30"
                                onClick={() => setSectionSettingsOpen((current) => !current)}
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                            </div>
                            <div className="pt-12 sm:pt-0 sm:pr-44">
                              <h2 data-testid="portal-section-title" className="text-2xl font-semibold leading-none tracking-tight text-[#17372e]">{activePage.title}</h2>
                              {activePage.metadata?.workflowPage ? (
                                <WorkflowPagePreview page={activePage} />
                              ) : getIntroText(activePage) ? (
                                <p className="mt-3 max-w-4xl whitespace-pre-line text-sm font-normal text-[#506a61]">{getIntroText(activePage)}</p>
                              ) : (
                                <p className="mt-3 text-sm font-normal text-[#8a9b95]">Add a short description to guide the client through this section.</p>
                              )}
                            </div>

                            {sectionSettingsOpen ? (
                              <div className="mt-6 rounded-xl border border-[#bcd3c8] bg-[#f4f8f6] p-4 sm:p-5">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                  <div><p className="text-sm font-semibold text-[#24453b]">Edit section</p><p className="mt-1 text-xs text-[#71857d]">The title and description update above as you type.</p></div>
                                  <div className="flex items-center gap-1">
                                    <Button type="button" variant="ghost" size="icon" disabled={isBusy || !canMoveActivePage(-1)} onClick={() => movePage(-1)} aria-label="Move section up"><ArrowUp /></Button>
                                    <Button type="button" variant="ghost" size="icon" disabled={isBusy || !canMoveActivePage(1)} onClick={() => movePage(1)} aria-label="Move section down"><ArrowDown /></Button>
                                    <Button type="button" variant="ghost" size="icon" className="text-red-600 hover:bg-red-50" disabled={isBusy} onClick={deletePage} aria-label="Delete section"><Trash2 /></Button>
                                    <Button type="button" variant="ghost" size="sm" className="text-[#45685d]" onClick={() => setSectionSettingsOpen(false)}><X className="h-4 w-4" />Close</Button>
                                  </div>
                                </div>
                                <div className="mt-4 grid gap-4">
                                  <div className="space-y-2"><FieldLabel htmlFor="proposed-page-title">Section title</FieldLabel><Input id="proposed-page-title" className={inputClassName} value={activePage.title} onChange={(event) => updatePageField("title", event.target.value)} /></div>
                                  {activePage.metadata?.workflowPage ? (
                                    <WorkflowPageContentEditor
                                      page={activePage}
                                      onChange={(blockIndex, block) => updateActivePage((page) => ({
                                        ...page,
                                        introBlocks: page.introBlocks.map((candidate, index) => index === blockIndex ? block : candidate),
                                      }))}
                                    />
                                  ) : (
                                    <div className="space-y-2"><FieldLabel htmlFor="proposed-page-intro">Section description</FieldLabel><Textarea id="proposed-page-intro" rows={3} className="border-[#cddbd5] bg-white" disabled={legacyPage && !activePage.metadata?.originalIntroBlocks?.length} value={getIntroText(activePage)} onChange={(event) => updateActivePage((page) => setIntroText(page, event.target.value))} /><IntroListEditor page={activePage} canRestructure={!legacyPage} onChange={(introBlocks) => updateActivePage((page) => ({ ...page, introBlocks }))} /></div>
                                  )}
                                  {isOtherFamilyPage(activePage) ? (
                                    <OtherFamilyPartsEditor
                                      page={activePage}
                                      disabled={isBusy}
                                      onChange={(next) => updateActivePage((page) => {
                                        const metadata = { ...(page.metadata || {}) };
                                        if (next) metadata.otherFamilyParts = next;
                                        else delete metadata.otherFamilyParts;
                                        return { ...page, metadata };
                                      })}
                                    />
                                  ) : null}
                                  <details className="group/settings">
                                    <summary className="flex cursor-pointer list-none items-center gap-2 text-xs font-semibold text-[#45685d]"><Settings2 className="h-4 w-4" />Route and storage settings<ChevronRight className="h-4 w-4 transition group-open/settings:rotate-90" /></summary>
                                    <div className="mt-4 grid gap-4 md:grid-cols-2">
                                      <div className="space-y-2"><FieldLabel htmlFor="proposed-page-id" hint="machine key">Section ID</FieldLabel><Input id="proposed-page-id" className={`${inputClassName} font-mono`} value={activePage.id} disabled={machineKeysLocked} onChange={(event) => updatePageField("id", event.target.value)} /></div>
                                      <div className="space-y-2"><FieldLabel htmlFor="proposed-page-section" hint="answer storage key">Section key</FieldLabel><Input id="proposed-page-section" className={`${inputClassName} font-mono`} value={activePage.sectionKey} disabled={machineKeysLocked} onChange={(event) => updatePageField("sectionKey", event.target.value)} /></div>
                                      <div className="space-y-2 md:col-span-2"><FieldLabel htmlFor="proposed-page-route" hint="existing Client Portal route">Client route</FieldLabel><Input id="proposed-page-route" list="registered-questionnaire-routes-proposed" className={`${inputClassName} font-mono`} value={activePage.route} disabled={machineKeysLocked} onChange={(event) => { const route = event.target.value; updateActivePage((page) => ({ ...page, route, completionKey: route.replace(/^\/intake\//, ""), scope: getRouteScope(route) })); }} /><datalist id="registered-questionnaire-routes-proposed">{registeredRoutes.map((route) => <option key={route.href} value={route.href}>{route.title}</option>)}</datalist></div>
                                    </div>
                                  </details>
                                </div>
                              </div>
                            ) : null}
                          </div>

                          <div className="mt-6 space-y-6 rounded-lg border border-[#dce5e1] p-6">
                            <ContentInsertControl label={"Add content at the beginning of this section"} open={openInsertMenuKey === "start"} disabled={isBusy} onToggle={() => setOpenInsertMenuKey((current) => (current === "start" ? "" : "start"))} onChoose={(kind) => addContentAt(0, kind)} />
                            {[
                              ...activePagePresentation.primaryEntries.map((entry) => ({ entry, orphan: false })),
                              // Follow-ups whose trigger is on another page stay at the end, as before.
                              ...pageForest.roots
                                .filter((node) => node.entry.conditions.length)
                                .map((node) => ({ entry: { ...node.entry, conditionalGroups: [] }, orphan: true })),
                            ].map(({ entry, orphan }) => {
                              const followUpNode = pageForest.nodeById.get(entry.id) || null;
                              // Insert after the question and everything it reveals, so follow-ups stay together.
                              const insertIndex = followUpNode
                                ? indexAfter(activePage.questions, nodeQuestionIds(followUpNode))
                                : getEntryInsertIndex(entry, activePage.questions);
                              const primaryEntries = activePagePresentation.primaryEntries;
                              const primaryIndex = orphan ? -1 : primaryEntries.findIndex((candidate) => candidate.id === entry.id);
                              const canReorderEntries = !orphan && primaryEntries.length > 1 && !builtInLegacyStructureIsLocked(activePage);
                              return (
                                <div
                                  key={orphan ? `orphan-${entry.id}` : entry.id}
                                  data-testid="question-row"
                                  data-entry-id={entry.id}
                                  {...(canReorderEntries ? questionDrag.bindTarget(entry.id) : {})}
                                  className={`${orphan ? "rounded-xl border-l-2 border-[#a8cdbb] pl-3" : ""} ${canReorderEntries ? "rounded-xl data-[drop-target=true]:ring-2 data-[drop-target=true]:ring-[#79ae97]" : ""}`}
                                >
                                  {canReorderEntries ? (
                                    <div data-testid="question-reorder-bar" className="mb-1 flex items-center gap-1 text-[#9fb4ac]">
                                      <span
                                        {...questionDrag.bindSource(entry.id, { disabled: isBusy })}
                                        data-testid="question-drag-handle"
                                        title="Drag to reorder"
                                        aria-hidden="true"
                                        className="inline-flex cursor-grab items-center rounded px-1 py-0.5 hover:bg-[#eef7f2]"
                                      >
                                        <DragHandle />
                                      </span>
                                      <ReorderButtons
                                        label={`question “${entry.label}”`}
                                        disabled={isBusy}
                                        canMoveUp={primaryIndex > 0}
                                        canMoveDown={primaryIndex >= 0 && primaryIndex < primaryEntries.length - 1}
                                        onMove={(direction) => moveEntry(entry, direction)}
                                      />
                                    </div>
                                  ) : null}
                                  <PortalBuilderQuestion
                                    activeQuestion={questionEditorOpen ? activeQuestion : null}
                                    allEntries={activePagePresentation.entries}
                                    canAddFollowUps={!builtInLegacyStructureIsLocked(activePage)}
                                    disabled={isBusy}
                                    entry={entry}
                                    followUpNode={followUpNode}
                                    legacy={legacyPage}
                                    onAddOption={addOption}
                                    onChangeQuestion={updateQuestionField}
                                    onChangeQuestionType={changeQuestionType}
                                    onCloseEditor={() => setQuestionEditorOpen(false)}
                                    onDeleteNestedOption={deleteNestedOption}
                                    onDeleteEntry={(question) => requestQuestionDeletion({ questionId: question.id })}
                                    onDeleteQuestion={deleteQuestion}
                                    onDeleteOption={deleteOption}
                                    onEdit={editCanvasQuestion}
                                    onOpenFollowUps={openFollowUpDialog}
                                    onUpdateNestedQuestion={updateNestedQuestion}
                                    onUpdateOption={updateOption}
                                    options={activeQuestionOptions}
                                    showOptions={showOptions}
                                    onMoveQuestion={moveQuestion}
                                    canMoveUp={activeQuestionIndex > 0}
                                    canMoveDown={activeQuestionIndex >= 0 && activeQuestionIndex < activePage.questions.length - 1}
                                    structureLocked={builtInLegacyStructureIsLocked(activePage)}
                                  />
                                  <ContentInsertControl label={`Add content after ${entry.label}`} open={openInsertMenuKey === `after:${entry.id}`} disabled={isBusy} onToggle={() => setOpenInsertMenuKey((current) => (current === `after:${entry.id}` ? "" : `after:${entry.id}`))} onChoose={(kind) => addContentAt(insertIndex, kind)} />
                                </div>
                              );
                            })}

                            {!activePage.questions.length ? (
                              <div className="rounded-xl border border-dashed border-[#cbdad3] bg-[#fbfcfb] px-6 py-14 text-center">
                                <p className="text-sm text-[#71857d]">No questions in this section yet.</p>
                                <Button type="button" className="mt-4 bg-[#244D42] text-white hover:bg-[#183a31]" disabled={isBusy} onClick={() => addQuestionAt(0, true)}><Plus />Add first question</Button>
                              </div>
                            ) : null}

                            {activePagePresentation.storageQuestions.length ? (
                              <details className="mt-4 rounded-xl border border-dashed border-[#cbdad3] bg-[#f6f8f7] px-4 py-3">
                                <summary className="cursor-pointer text-xs font-semibold text-[#60786f]">{activePagePresentation.storageQuestions.length} storage-only field{activePagePresentation.storageQuestions.length === 1 ? "" : "s"}</summary>
                                <p className="mt-2 text-xs leading-5 text-[#7a8d86]">These compatibility fields remain saved but are not displayed to clients.</p>
                              </details>
                            ) : null}
                          </div>
                        </div>

                        <div className="flex flex-col gap-3 border-t border-[#e0e7e3] bg-[#fbfcfb] px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-8">
                          <Button type="button" variant="outline" className="border-[#d2dfd8] bg-white text-[#38564b]" disabled={isBusy || !adjacentPage(-1)} onClick={() => { const page = adjacentPage(-1); setActivePageId(page.id); setActiveQuestionId(page.questions?.[0]?.id || ""); setQuestionEditorOpen(false); setSectionSettingsOpen(false); }}><ArrowLeft />Previous section</Button>
                          <div className="flex flex-wrap items-center justify-end gap-2">
                            <Button type="button" className="bg-[#4F726B] text-white hover:bg-[#3d625a]" disabled={isBusy || !adjacentPage(1)} onClick={() => { const page = adjacentPage(1); setActivePageId(page.id); setActiveQuestionId(page.questions?.[0]?.id || ""); setQuestionEditorOpen(false); setSectionSettingsOpen(false); }}>Next section<ChevronRight /></Button>
                          </div>
                        </div>
                      </section>
                    )
                  ) : !activePage ? (
                    <section className="flex min-h-[500px] flex-col items-center justify-center rounded-xl border border-[#dce6e1] bg-white px-6 text-center">
                      <FileText className="h-10 w-10 text-[#9fb4ac]" />
                      <h2 className="mt-4 text-lg font-semibold text-[#17372e]">Add your first section</h2>
                      <p className="mt-2 max-w-md text-sm text-[#71857d]">Sections group related questions and preserve the existing Client Portal routes and answer storage.</p>
                      <Button type="button" className="mt-5 bg-[#1f6654] text-white hover:bg-[#174f42]" onClick={() => openNewSectionDialog()}><Plus />Add section</Button>
                    </section>
                  ) : questionEditorOpen && activeQuestion && isQuestionnaireDisplayItem(activeQuestion) ? (
                    <section className="space-y-5" data-testid="content-item-screen">
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <p className="text-xs text-[#6c8179]">{definition.title} <ChevronRight className="mx-1 inline h-3 w-3" /> {activePage.title}</p>
                          <h2 className="mt-2 text-2xl font-semibold text-[#17372e]">Edit {(QUESTIONNAIRE_DISPLAY_TYPE_LABELS[activeQuestion.type] || "content").toLowerCase()}</h2>
                        </div>
                        <Button type="button" variant="outline" className="border-[#cfddd6] bg-white text-[#38564b]" onClick={() => setQuestionEditorOpen(false)}><ArrowLeft />Back to questions</Button>
                      </div>
                      <ContentItemEditor
                        item={activeQuestion}
                        disabled={isBusy}
                        locked={builtInLegacyStructureIsLocked(activePage)}
                        canMoveUp={activeQuestionIndex > 0}
                        canMoveDown={activeQuestionIndex >= 0 && activeQuestionIndex < activePage.questions.length - 1}
                        onChange={updateQuestionField}
                        onMove={moveQuestion}
                        onDelete={deleteQuestion}
                        onClose={() => setQuestionEditorOpen(false)}
                      />
                    </section>
                  ) : questionEditorOpen && activeQuestion ? (
                    <section className="space-y-5">
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <p className="text-xs text-[#6c8179]">{definition.title} <ChevronRight className="mx-1 inline h-3 w-3" /> {activePage.title}</p>
                          <h2 className="mt-2 text-2xl font-semibold text-[#17372e]">Edit question</h2>
                          <p className="mt-1 text-sm text-[#70837c]">Use everyday language. The preview updates as you edit.</p>
                        </div>
                        <Button type="button" variant="outline" className="border-[#cfddd6] bg-white text-[#38564b]" onClick={() => setQuestionEditorOpen(false)}><ArrowLeft />Back to questions</Button>
                      </div>

                      {legacyPage && ["protection", "temporary-work", "partner"].includes(definition.visaType) ? (
                        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                          <p className="font-semibold">{definition.visaType === "protection" ? "Protection Visa" : definition.visaType === "partner" ? "Partner Visa" : `${definition.visaContext || "Temporary Work"} Visa`} pages use the original client form</p>
                          <p className="mt-1">{builtInLegacyStructureIsLocked(activePage) ? (isCoreWorkflowPage(activePage) ? "This is a core page the client portal needs in its current layout. You can change wording and choices, but not add, move or remove questions or follow-ups. To leave it out of a questionnaire, untick it under Customise structure." : "You can change wording and remove any question, including default ones. Other changes (answer types, required settings, choices, show/hide rules, tables) need this page to be rebuilt in the new system first.") : "Wording edits are safe. Changing the answer type, required setting, choices, show/hide rules or table layout switches this page to the newer form."}</p>
                        </div>
                      ) : activePage?.metadata?.dynamicParity === "certified" ? (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900" data-testid="dynamic-certified-notice">
                          <p className="font-semibold">This page is fully managed by the questionnaire</p>
                          <p className="mt-1">Questions, order, answer types, required settings, choices, conditions and repeating lists can all be changed. Changes reach the Client Portal once the questionnaire is active. Removing a question hides it from clients; answers already saved are kept.</p>
                        </div>
                      ) : null}

                      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(300px,.85fr)]">
                        <div className="space-y-5 rounded-xl border border-[#dce6e1] bg-white p-5 shadow-[0_1px_2px_rgba(23,55,46,0.04)] sm:p-6">
                          <div className="grid gap-4 md:grid-cols-2">
                            <div className="space-y-2">
                              <FieldLabel htmlFor="question-label">Question</FieldLabel>
                              <Textarea id="question-label" rows={2} className="border-[#d7e4de] bg-white" value={activeQuestion.label} onChange={(event) => updateQuestionField("label", event.target.value)} />
                            </div>
                            <div className="space-y-2">
                              <FieldLabel htmlFor="question-type">How should clients answer?</FieldLabel>
                              <select id="question-type" className={selectClassName} value={activeQuestion.type} disabled={isBusy} onChange={(event) => changeQuestionType(event.target.value)}>
                                {QUESTION_TYPES.map(([value, label]) => <option key={value} value={value} disabled={value === "repeater"}>{label}</option>)}
                              </select>
                            </div>
                          </div>

                          {showOptions ? (
                            <div className="space-y-3">
                              <div className="flex items-center justify-between gap-3">
                                <div><h3 className="text-sm font-semibold text-[#24453b]">Answer options</h3><p className="mt-1 text-xs text-[#71857d]">Labels can change without changing saved answer values.</p></div>
                                <Button type="button" variant="outline" size="sm" className="border-[#d2dfd8] bg-white text-[#38564b]" disabled={activeQuestion.type === "yesNo" || isBusy} onClick={addOption}><Plus />Add option</Button>
                              </div>
                              <div className="space-y-2">
                                {activeQuestionOptions.map((option, optionIndex) => (
                                  <div key={`${option.value}-${optionIndex}`} className="grid items-center gap-2 sm:grid-cols-[24px_minmax(0,1fr)_auto]">
                                    <GripVertical className="hidden h-4 w-4 text-[#8ba098] sm:block" />
                                    <Input className={inputClassName} aria-label={`Option ${optionIndex + 1} label`} value={option.label} onChange={(event) => updateOption(optionIndex, "label", event.target.value)} />
                                    <Button type="button" variant="ghost" size="sm" className="text-red-600 hover:bg-red-50" disabled={activeQuestion.type === "yesNo" || activeQuestionOptions.length <= 1 || isBusy} onClick={() => deleteOption(optionIndex)}><Trash2 />Remove</Button>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ) : null}

                          <div className="grid gap-4 border-t border-[#e6ece9] pt-5 md:grid-cols-2">
                            <div className="space-y-2">
                              <FieldLabel htmlFor="question-description">Help text</FieldLabel>
                              <Textarea id="question-description" rows={2} className="border-[#d7e4de] bg-white" value={activeQuestion.description || ""} onChange={(event) => updateQuestionField("description", event.target.value)} />
                            </div>
                            <div className="space-y-2">
                              <FieldLabel htmlFor="question-placeholder">Placeholder</FieldLabel>
                              <Input id="question-placeholder" className={inputClassName} value={activeQuestion.placeholder || ""} onChange={(event) => updateQuestionField("placeholder", event.target.value)} />
                            </div>
                            <div className="space-y-2">
                              <FieldLabel htmlFor="question-width">Width</FieldLabel>
                              <select
                                id="question-width"
                                className={selectClassName}
                                value={activeQuestion.metadata?.width === "half" ? "half" : "full"}
                                disabled={isBusy || builtInLegacyStructureIsLocked(activePage)}
                                onChange={(event) => updateQuestionField("metadata", { ...activeQuestion.metadata, width: event.target.value })}
                              >
                                <option value="full">Full width</option>
                                <option value="half">Half width (pairs with the next half-width question)</option>
                              </select>
                            </div>
                          </div>

                          <label className="flex items-start gap-3 border-t border-[#e6ece9] pt-5 text-sm text-[#38564b]">
                            <input type="checkbox" className="mt-0.5 h-5 w-5 accent-[#1f6654]" checked={activeQuestion.required} disabled={isBusy} onChange={(event) => updateQuestionField("required", event.target.checked)} />
                            <span><span className="block font-semibold text-[#24453b]">Answer is required</span><span className="mt-1 block text-xs text-[#71857d]">Clients must answer before they can continue.</span></span>
                          </label>

                          <div className="border-t border-[#e6ece9] pt-5">
                            <QuestionCrmSyncPanel
                              question={activeQuestion}
                              disabled={isBusy}
                              onChange={updateQuestionCrm}
                            />
                          </div>

                          <div className="space-y-3 border-t border-[#e6ece9] pt-5">
                            <h3 className="text-sm font-semibold text-[#24453b]">When should clients see this question?</h3>
                            <label className="flex items-center gap-3 text-sm font-medium text-[#38564b]">
                              <input type="checkbox" className="h-4 w-4 accent-[#1f6654]" checked={Boolean(firstCondition)} disabled={isBusy || (!firstCondition && conditionSourceQuestions.length === 0)} onChange={(event) => toggleCondition(event.target.checked)} />
                              Only after a certain answer
                            </label>
                            {firstCondition?.op === "anyOf" ? <AnyOfConditionNotice condition={firstCondition} /> : firstCondition ? (
                              <div className="rounded-xl border border-[#b9d9c8] bg-[#f0f7f3] p-4">
                                <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-[#356352]"><ChevronRight className="h-4 w-4" />Show this question when</p>
                                <div className="grid gap-3 md:grid-cols-3">
                                  <div className="space-y-2">
                                    <FieldLabel htmlFor="condition-question">Earlier question</FieldLabel>
                                    <select id="condition-question" className={selectClassName} value={firstCondition.field || ""} onChange={(event) => updateConditionSource(event.target.value)}>
                                      <option value="" disabled>Select a question</option>
                                      {conditionSourceQuestions.map((question) => <option key={question.id} value={question.answerKey}>{question.label}</option>)}
                                    </select>
                                  </div>
                                  <div className="space-y-2">
                                    <FieldLabel htmlFor="condition-operator">Rule</FieldLabel>
                                    <select id="condition-operator" className={selectClassName} value={firstCondition.op || "equals"} onChange={(event) => updateCondition("op", event.target.value)}>
                                      {CONDITION_OPERATORS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                                    </select>
                                  </div>
                                  <div className="space-y-2">
                                    <FieldLabel htmlFor="condition-answer">Answer</FieldLabel>
                                    {["exists", "notExists"].includes(firstCondition.op) ? <p id="condition-answer" className="flex h-10 items-center text-sm text-[#60786f]">No answer needed</p> : conditionSourceOptions.length ? (
                                      <select id="condition-answer" className={selectClassName} multiple={["in", "notIn"].includes(firstCondition.op)} value={["in", "notIn"].includes(firstCondition.op) ? Array.isArray(firstCondition.value) ? firstCondition.value : [firstCondition.value].filter(Boolean) : firstCondition.value ?? ""} onChange={(event) => updateCondition("value", ["in", "notIn"].includes(firstCondition.op) ? Array.from(event.target.selectedOptions || []).map((option) => option.value) : event.target.value)}>
                                        <option value="" disabled>Select an answer</option>
                                        {conditionSourceOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                                      </select>
                                    ) : conditionSourceQuestion?.type === "checkbox" ? (
                                      <select id="condition-answer" className={selectClassName} value={checkboxConditionEditorValue} onChange={(event) => updateCondition("value", ["in", "notIn"].includes(firstCondition.op) ? event.target.value === "both" ? [true, false] : [event.target.value === "true"] : event.target.value === "true")}>
                                        <option value="true">Checked</option><option value="false">Not checked</option>{["in", "notIn"].includes(firstCondition.op) ? <option value="both">Either answer</option> : null}
                                      </select>
                                    ) : <Input id="condition-answer" className={inputClassName} value={conditionValue} onChange={(event) => updateCondition("value", ["in", "notIn"].includes(firstCondition.op) ? event.target.value.split(",").map((value) => value.trim()) : event.target.value)} />}
                                  </div>
                                </div>
                                {activeQuestion.visibleIf?.length > 1 ? <p className="mt-3 text-xs text-amber-700">Additional display rules are preserved and can be reviewed in Advanced JSON.</p> : null}
                              </div>
                            ) : null}
                          </div>

                          {activeQuestion.type === "repeater" && activeQuestion.metadata?.fields?.length > 1 && !builtInLegacyStructureIsLocked(activePage) ? (
                            <FieldOrderList fields={repeaterFieldBlocks(activeQuestion)} disabled={isBusy} onReorder={reorderRepeaterField} onMove={moveRepeaterField} />
                          ) : null}
                          {activeQuestion.metadata?.fields?.length ? (
                            <div className="space-y-4 border-t border-[#e6ece9] pt-5">
                              <div><h3 className="text-sm font-semibold text-[#24453b]">Record fields</h3><p className="mt-1 text-xs text-[#71857d]">Edit the wording shown inside each record. Saved keys stay unchanged.</p></div>
                              {activeQuestion.metadata.fields.map((field) => <EmbeddedNestedQuestionEditor key={field.id} question={field} kind="record" legacy={legacyPage} sourceQuestions={flattenQuestions(activeQuestion.metadata.fields)} onUpdate={updateNestedQuestion} onDeleteOption={deleteNestedOption} />)}
                            </div>
                          ) : null}

                          {activeQuestion.type === "repeater" && activeQuestion.metadata?.presentation ? (
                            <Collapsible className="space-y-4 border-t border-[#e6ece9] pt-5" defaultOpen>
                              <CollapsibleTrigger className="flex w-full items-center justify-between text-left">
                                <div><h3 className="text-sm font-semibold text-[#24453b]">Table and popup wording</h3><p className="mt-1 text-xs text-[#71857d]">Edit add/empty/dialog text, column labels and row formatting.</p></div>
                                <ChevronDown className="h-4 w-4 text-[#60786f] transition-transform data-[state=open]:rotate-180" />
                              </CollapsibleTrigger>
                              <CollapsibleContent>
                                <InlinePresentationEditor
                                  presentation={activeQuestion.metadata.presentation}
                                  structureLocked={builtInLegacyStructureIsLocked(activePage)}
                                  onChange={(patch) => updateQuestionField("metadata", { ...activeQuestion.metadata, presentation: { ...activeQuestion.metadata.presentation, ...patch } })}
                                />
                              </CollapsibleContent>
                            </Collapsible>
                          ) : null}

                          {activeQuestion.followUps?.length ? (
                            <div className="space-y-4 border-t border-[#e6ece9] pt-5">
                              <div><h3 className="text-sm font-semibold text-[#24453b]">Follow-up questions</h3><p className="mt-1 text-xs text-[#71857d]">These appear only when their existing rules are met.</p></div>
                              {activeQuestion.followUps.map((question) => <EmbeddedNestedQuestionEditor key={question.id} question={question} kind="follow-up" legacy={legacyPage} sourceQuestions={pageQuestions} onUpdate={updateNestedQuestion} onDeleteOption={deleteNestedOption} />)}
                            </div>
                          ) : null}

                          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e6ece9] pt-5">
                            <Button type="button" variant="ghost" className="text-red-600 hover:bg-red-50 hover:text-red-700" disabled={isBusy} onClick={deleteQuestion}><Trash2 />Remove question</Button>
                            <div className="flex gap-2">
                              <Button type="button" variant="outline" className="border-[#d2dfd8] bg-white text-[#38564b]" disabled={isBusy || activeQuestionIndex === 0} onClick={() => moveQuestion(-1)}><ArrowUp />Move question earlier</Button>
                              <Button type="button" variant="outline" className="border-[#d2dfd8] bg-white text-[#38564b]" disabled={isBusy || activeQuestionIndex === activePage.questions.length - 1} onClick={() => moveQuestion(1)}><ArrowDown />Move question later</Button>
                              <Button type="button" className="bg-[#1f6654] text-white hover:bg-[#174f42]" onClick={() => setQuestionEditorOpen(false)}><Check />Close editor</Button>
                            </div>
                          </div>
                        </div>

                        <aside className="self-start rounded-xl border border-[#dce6e1] bg-[#eef4f0] p-5 xl:sticky xl:top-6">
                          <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#5d776d]"><Eye className="h-4 w-4" />Client preview</p>
                          <div className="mt-4"><QuestionPreview question={activeQuestion} /></div>
                          <p className="mt-4 flex items-start gap-2 text-xs leading-5 text-[#71857d]"><CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />This is a layout preview. Existing Client Portal data and saved answers remain unchanged until you save the questionnaire.</p>
                          {firstCondition ? <div className="mt-8 rounded-lg bg-[#e2eee7] px-4 py-3 text-xs leading-5 text-[#4d6d61]"><p className="font-semibold">Shown conditionally</p><p className="mt-1">This question appears only when its earlier answer rule is met.</p></div> : null}
                        </aside>
                      </div>
                    </section>
                  ) : (
                    <section className="overflow-hidden rounded-xl border border-[#dce6e1] bg-white shadow-[0_1px_2px_rgba(23,55,46,0.04)]">
                      <div className="p-5 sm:p-6">
                        <div className="flex flex-col gap-4 border-b border-[#e5ebe8] pb-5 sm:flex-row sm:items-start sm:justify-between">
                          <div>
                            <h2 className="text-2xl font-semibold text-[#17372e]">{activePage.title}</h2>
                            {getIntroText(activePage) ? <p className="mt-2 max-w-3xl text-sm leading-6 text-[#70837c]">{getIntroText(activePage)}</p> : <p className="mt-2 text-sm text-[#8a9b95]">No section introduction.</p>}
                          </div>
                          <Button type="button" variant="ghost" className="text-[#45685d]" onClick={() => setSectionSettingsOpen((current) => !current)}><Pencil />Edit section</Button>
                        </div>

                        {sectionSettingsOpen ? (
                          <div className="mt-5 rounded-xl border border-[#dce6e1] bg-[#f8fbf9] p-4 sm:p-5">
                            <div className="mb-4 flex items-center justify-between"><div><h3 className="font-semibold text-[#24453b]">Section details</h3><p className="mt-1 text-xs text-[#71857d]">Order {activePageIndex + 1} of {definition.pages.length}</p></div><div className="flex gap-1"><Button type="button" variant="ghost" size="icon" disabled={isBusy || !canMoveActivePage(-1)} onClick={() => movePage(-1)} aria-label="Move section up"><ArrowUp /></Button><Button type="button" variant="ghost" size="icon" disabled={isBusy || !canMoveActivePage(1)} onClick={() => movePage(1)} aria-label="Move section down"><ArrowDown /></Button><Button type="button" variant="ghost" size="icon" className="text-red-600 hover:bg-red-50" disabled={isBusy} onClick={deletePage} aria-label="Delete section"><Trash2 /></Button></div></div>
                            <div className="grid gap-4 md:grid-cols-2">
                              <div className="space-y-2 md:col-span-2"><FieldLabel htmlFor="page-title">Section title</FieldLabel><Input id="page-title" className={inputClassName} value={activePage.title} onChange={(event) => updatePageField("title", event.target.value)} /></div>
                              <div className="space-y-2 md:col-span-2"><FieldLabel htmlFor="page-intro">Intro text</FieldLabel><Textarea id="page-intro" rows={3} className="border-[#d7e4de] bg-white" disabled={legacyPage && !activePage.metadata?.originalIntroBlocks?.length} value={getIntroText(activePage)} onChange={(event) => updateActivePage((page) => setIntroText(page, event.target.value))} /><IntroListEditor page={activePage} canRestructure={!legacyPage} onChange={(introBlocks) => updateActivePage((page) => ({ ...page, introBlocks }))} /></div>
                              <details className="group md:col-span-2">
                                <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold text-[#45685d]"><Settings2 className="h-4 w-4" />Route and storage settings<ChevronRight className="h-4 w-4 transition group-open:rotate-90" /></summary>
                                <div className="mt-4 grid gap-4 md:grid-cols-2">
                                  <div className="space-y-2"><FieldLabel htmlFor="page-id" hint="machine key">Section ID</FieldLabel><Input id="page-id" className={`${inputClassName} font-mono`} value={activePage.id} disabled={machineKeysLocked} onChange={(event) => updatePageField("id", event.target.value)} /></div>
                                  <div className="space-y-2"><FieldLabel htmlFor="page-section" hint="answer storage key">Section key</FieldLabel><Input id="page-section" className={`${inputClassName} font-mono`} value={activePage.sectionKey} disabled={machineKeysLocked} onChange={(event) => updatePageField("sectionKey", event.target.value)} /></div>
                                  <div className="space-y-2 md:col-span-2"><FieldLabel htmlFor="page-route" hint="existing Client Portal route">Client route</FieldLabel><Input id="page-route" list="registered-questionnaire-routes-admin" className={`${inputClassName} font-mono`} value={activePage.route} disabled={machineKeysLocked} onChange={(event) => { const route = event.target.value; updateActivePage((page) => ({ ...page, route, completionKey: route.replace(/^\/intake\//, ""), scope: getRouteScope(route) })); }} /><datalist id="registered-questionnaire-routes-admin">{registeredRoutes.map((route) => <option key={route.href} value={route.href}>{route.title}</option>)}</datalist></div>
                                  <div className="space-y-2"><FieldLabel htmlFor="page-completion" hint="progress key">Completion key</FieldLabel><Input id="page-completion" className={`${inputClassName} font-mono`} value={activePage.completionKey} disabled /></div>
                                  <div className="space-y-2"><FieldLabel htmlFor="page-scope">Answer scope</FieldLabel><select id="page-scope" className={selectClassName} value={activePage.scope} disabled={machineKeysLocked} onChange={(event) => updatePageField("scope", event.target.value)}><option value="shared">Shared / application</option><option value="profile">Per applicant profile</option></select></div>
                                </div>
                              </details>
                            </div>
                          </div>
                        ) : null}

                        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                          <div><h3 className="font-semibold text-[#24453b]">{activePagePresentation.primaryCount} client-facing question{activePagePresentation.primaryCount === 1 ? "" : "s"}</h3><p className="mt-1 text-xs text-[#7a8d86]">This mirrors the client portal: conditional fields and Add/Edit dialog fields are nested under their parent question.</p></div>
                          <Button type="button" className="bg-[#1f6654] text-white hover:bg-[#174f42]" disabled={isBusy} onClick={() => { addQuestion(); setQuestionEditorOpen(true); }}><Plus />Add question</Button>
                        </div>
                      </div>

                      <div className="space-y-2 bg-[#fbfcfb] px-5 pb-5 sm:px-6 sm:pb-6">
                        {activePagePresentation.primaryEntries.map((entry, index) => (
                          <ClientFacingQuestionCard
                            key={entry.id}
                            entry={entry}
                            number={index + 1}
                            allPrimaryEntries={activePagePresentation.primaryEntries}
                            onEdit={(question) => { setActiveQuestionId(question.id); setQuestionEditorOpen(true); }}
                          />
                        ))}
                        {activePagePresentation.orphanConditionalGroups.length ? (
                          <section className="rounded-xl border border-[#d6e4dd] bg-[#f3f8f5] p-4">
                            <h4 className="text-sm font-semibold text-[#31564a]">Other conditional questions</h4>
                            <p className="mt-1 text-xs text-[#71857d]">These depend on an answer outside the visible top-level questions in this section.</p>
                            <div className="mt-3 space-y-3">
                              {activePagePresentation.orphanConditionalGroups.map((group) => (
                                <div key={group.id}>
                                  <p className="mb-2 text-xs font-semibold text-[#45685d]">{describeClientCondition(group.conditions, activePagePresentation.primaryEntries)}</p>
                                  <div className="space-y-2">{group.entries.map((entry) => <ClientEntryRow key={entry.id} entry={entry} onEdit={(question) => { setActiveQuestionId(question.id); setQuestionEditorOpen(true); }} />)}</div>
                                </div>
                              ))}
                            </div>
                          </section>
                        ) : null}
                        {activePagePresentation.storageQuestions.length ? (
                          <details className="rounded-xl border border-dashed border-[#cbdad3] bg-[#f6f8f7] px-4 py-3">
                            <summary className="cursor-pointer text-xs font-semibold text-[#60786f]">
                              {activePagePresentation.storageQuestions.length} storage-only field{activePagePresentation.storageQuestions.length === 1 ? "" : "s"} excluded from the client view
                            </summary>
                            <p className="mt-2 text-xs leading-5 text-[#7a8d86]">These keys are retained for compatibility, but the client portal does not present them as questions.</p>
                            <div className="mt-3 space-y-2">
                              {activePagePresentation.storageQuestions.map((question) => (
                                <div key={question.id} className="flex items-center justify-between gap-3 rounded-lg bg-white px-3 py-2 ring-1 ring-[#e1e9e5]">
                                  <div className="min-w-0"><p className="truncate text-xs font-medium text-[#526b62]">{question.label}</p><p className="mt-0.5 truncate font-mono text-[10px] text-[#8a9b95]">{question.answerKey}</p></div>
                                  <span className="text-xs font-medium text-[#71857d]">Locked</span>
                                </div>
                              ))}
                            </div>
                          </details>
                        ) : null}
                        {!activePage.questions.length ? <div className="rounded-xl border border-dashed border-[#cbdad3] bg-white px-6 py-14 text-center text-sm text-[#71857d]">No questions in this section yet.</div> : null}
                        <div className="flex items-center justify-between pt-2 text-xs text-[#748880]"><span>{isDirty ? "Draft changes not saved" : "All changes saved"}</span>{!isDirty ? <span className="flex items-center gap-1"><Check className="h-3.5 w-3.5" />Saved</span> : null}</div>
                      </div>
                    </section>
                  )}
                </main>
              </div>
            </fieldset>
          )}
          {definition && previewOpen ? (
            <QuestionnaireClientPreview
              open={previewOpen}
              onClose={() => setPreviewOpen(false)}
              definition={definition}
              activePage={activePage}
              previewPersonId={previewPersonId}
              onPreviewPersonChange={setPreviewPersonId}
            />
          ) : null}
          {definition ? <BuilderSaveActions isBusy={isBusy} isDirty={isDirty} isSaving={isSaving} savedDefinition={savedDefinition} onCancel={discardDefinitionChanges} onSave={() => saveDefinition()} /> : null}
        </div>
    );
  }

  if (embeddedInMatter && isLoading) {
    return (
      <MatterTabLoadingState label="Loading questionnaire builder data…" />
    );
  }

  return (
    <div className="space-y-6">
      {createQuestionnaireDialog}
      {publishReview ? <PublishReviewDialog review={publishReview} onCancel={() => finishPublishReview(null)} onConfirm={(note) => finishPublishReview({ note })} /> : null}
        {versionHistoryOpen ? <QuestionnaireVersionHistory activeDefinitions={definitions.filter((item) => item.status === "active")} onClose={() => setVersionHistoryOpen(false)} /> : null}
      {deleteQuestionDialog}
      {newSectionDialogElement}
      {copySectionDialogElement}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          {embeddedInMatter ? <Button type="button" variant="outline" size="sm" className="mb-5 border-[#c7d8d0] bg-white text-[#38564b]" onClick={returnToQuestionnaireLibrary}><ArrowLeft className="h-4 w-4" />Visa questionnaires</Button> : null}
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#70877e]">
            {embeddedInMatter ? "Matter workspace" : "Admin · Questionnaires"}
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#17372e]">
            {embeddedInMatter ? "Questionnaire builder" : "Questionnaire Edit Centre"}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#60786f]">
            {embeddedInMatter
              ? "Choose a page and question, then edit its wording, answer choices, or display rules."
              : "Edit the questions, answer options and help text shown in the Client Portal. Choose a questionnaire, select a page, make your changes, then save."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {embeddedInMatter ? <BuilderLayoutToggle value={editorLayout} onChange={changeEditorLayout} /> : null}
          <Button
            type="button"
            variant="outline"
            className="border-[#d7e4de] bg-white text-[#38564b]"
            disabled={isBusy}
            onClick={async () => {
              if (await confirmDiscard()) loadList();
            }}
          >
            <RefreshCw className={isLoading ? "animate-spin" : ""} />
            Refresh
          </Button>
          <Button type="button" className="bg-[#4F726B] text-white" disabled={isBusy} onClick={openCreateQuestionnaireDialog}>
            <Plus />
            Add questionnaire
          </Button>
        </div>
      </header>

      {savedQuestionnairesError ? (
        <div role="alert" className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p>{savedQuestionnairesError}</p>
            <p className="mt-1">The complete built-in questionnaires remain available for review and editing. Saving changes requires the server connection.</p>
          </div>
        </div>
      ) : null}
      {error ? (
        <div role="alert" className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="whitespace-pre-wrap">{error}</span>
        </div>
      ) : null}
      {notice ? (
        <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          <Check className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-[300px_minmax(0,1fr)]">
        <aside className={`flex flex-col self-start overflow-hidden rounded-2xl border border-white/80 bg-white/80 shadow-sm backdrop-blur xl:sticky ${
          embeddedInMatter
            ? "xl:top-[calc(var(--matter-header-height)+1.5rem)] xl:max-h-[calc(100vh-var(--matter-header-height)-3rem)]"
            : "xl:top-6 xl:max-h-[calc(100vh-3rem)]"
        }`}>
          <div className="flex shrink-0 items-center justify-between border-b border-[#e1e9e5] px-4 py-4">
            <div>
              <h2 className="font-semibold text-[#17372e]">
                {embeddedInMatter ? "Visa questionnaires" : "Saved questionnaires"}
              </h2>
              <p className="text-xs text-[#71857d]">
                {embeddedInMatter
                  ? `${availableDefinitionEntries.length} available`
                  : `${definitions.filter((item) => item.status === "active").length} active · ${definitions.filter((item) => item.status === "archived").length} inactive · ${definitions.filter((item) => item.status === "draft").length} drafts`}
              </p>
            </div>
            {isLoading ? <Loader2 className="h-4 w-4 animate-spin text-[#4F726B]" /> : null}
          </div>
          <div className="shrink-0 border-b border-[#e1e9e5] p-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#71857d]" />
              <Input value={definitionSearch} onChange={(event) => setDefinitionSearch(event.target.value)} placeholder="Search name or visa" aria-label="Search questionnaires" className={`${inputClassName} pl-9`} />
            </div>
          </div>
          <div className="min-h-0 max-h-[420px] space-y-2 overflow-y-auto p-3 xl:max-h-none">
            {filteredDefinitions.length ? filteredDefinitions.map((entry) => {
              const item = entry.definition;
              const counts = definitionCounts(item);
              const selected = entry.source === "builtIn"
                ? isCreating && questionnaireAudienceKey(definition) === entry.audienceKey
                : !isCreating && String(item.id) === String(selectedId);
              return (
                <button
                  key={`${entry.audienceKey}:${item.id}`}
                  type="button"
                  aria-label={`Open questionnaire ${item.title || item.id}`}
                  disabled={isBusy}
                  onClick={() => {
                    if (selected) return;
                    if (entry.source === "builtIn") {
                      createDefinitionFrom(item, { starter: true });
                    } else {
                      selectDefinition(item.id);
                    }
                  }}
                  className={`w-full cursor-pointer rounded-xl border p-3 text-left transition hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F726B] focus-visible:ring-offset-2 disabled:cursor-not-allowed ${
                    selected
                      ? "border-[#8ac6ad] bg-[#e8f4ee] shadow-sm hover:border-[#4F726B] hover:bg-[#dcefe5]"
                      : "border-[#e1e9e5] bg-white hover:border-[#8ac6ad] hover:bg-[#f0f8f3]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="line-clamp-2 text-sm font-semibold text-[#17372e]">
                      {item.title || item.id}
                    </span>
                    <StatusBadge status={entry.source === "builtIn" ? "active" : item.status} />
                  </div>
                  {!embeddedInMatter ? (
                    <p className="mt-2 truncate text-xs text-[#60786f]">{audienceLabel(item)}</p>
                  ) : null}
                  <p className="mt-2 text-[11px] text-[#80928b]">
                    {counts.pageCount} pages · {counts.questionCount} questions{!embeddedInMatter ? ` · v${item.version || "1.0.0"}` : ""}
                  </p>
                </button>
              );
            }) : !isLoading ? (
              <div className="px-3 py-10 text-center text-sm text-[#71857d]">
                {savedQuestionnairesError ? "Saved questionnaires could not be loaded. Use Refresh to try again." : definitionSearch ? "No matching questionnaires." : "No saved questionnaires yet. Start with the template below or create a new one."}
              </div>
            ) : null}
          </div>
          {!embeddedInMatter ? (
            <div className="shrink-0 border-t border-[#e1e9e5] p-4">
              <h3 className="text-sm font-semibold text-[#17372e]">Built-in questionnaires</h3>
              <p className="mt-1 text-xs leading-5 text-[#60786f]">The existing questionnaire structure is bundled as a fallback. Choose a visa to open it as a new editable questionnaire.</p>
              <div className="mt-3 space-y-2">
                {questionnaireBuiltInTemplates.map((template) => (
                  <Button key={template.id} type="button" variant="outline" className="h-auto w-full justify-start whitespace-normal border-[#d7e4de] bg-white py-3 text-left text-[#38564b]" disabled={isSaving || isDeleting} onClick={() => createDefinitionFrom(template, { starter: true, asTestCopy: true })}>
                    <Copy className="h-4 w-4 shrink-0" />
                    <span>{template.title}<span className="mt-1 block text-xs font-normal text-[#71857d]">{template.pages.length} pages · {definitionCounts(template).questionCount} questions</span></span>
                  </Button>
                ))}
              </div>
              <Button type="button" variant="outline" className="mt-3 w-full border-[#d7e4de] bg-white text-[#38564b]" disabled={isSaving || isDeleting} onClick={() => createDefinitionFrom(temporaryWork482Definition, { starter: true, asTestCopy: true })}>
                <Copy className="h-4 w-4" />
                Use 482 Character starter
              </Button>
            </div>
          ) : null}
        </aside>

        {isLoading || isLoadingDefinition ? (
          <section className="flex min-h-[560px] items-center justify-center rounded-2xl border border-white/80 bg-white/80">
            <p role="status" className="flex items-center gap-3 text-sm text-[#60786f]"><Loader2 className="h-6 w-6 animate-spin text-[#4F726B]" />Loading questionnaires…</p>
          </section>
        ) : !definition ? (
          embeddedInMatter ? (
            <section className="flex min-h-[360px] items-center justify-center rounded-2xl border border-white/80 bg-white/80 px-6 text-center">
              <div>
                <h2 className="font-semibold text-[#17372e]">No questionnaire available</h2>
                <p className="mt-2 text-sm text-[#71857d]">There is no saved questionnaire to edit yet.</p>
              </div>
            </section>
          ) : (
            <EmptyPane onCreate={openCreateQuestionnaireDialog} />
          )
        ) : (
          <fieldset
            disabled={isSaving || isDeleting}
            className="m-0 min-w-0 space-y-5 border-0 p-0 disabled:cursor-wait"
          >
            <section className="rounded-2xl border border-white/80 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate text-xl font-semibold text-[#17372e]">{definition.title}</h2>
                    <StatusBadge status={definition.status} />
                    {isDirty ? (
                      <Badge variant="outline" className="border-blue-200 bg-blue-50 text-blue-700">
                        Unsaved
                      </Badge>
                    ) : null}
                  </div>
                  <p className="mt-1 text-xs text-[#71857d]">
                    {embeddedInMatter
                      ? `${definitionCounts(definition).pageCount} pages · ${definitionCounts(definition).questionCount} questions`
                      : audienceLabel(definition)}
                    {` · ${getCrmCoverageSummary(definition).mapped} mapped · ${getCrmCoverageSummary(definition).portalOnly} portal-only · ${getCrmCoverageSummary(definition).unconfigured} unconfigured`}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="border-[#d7e4de] bg-white text-[#38564b]"
                    disabled={isSaving || isDeleting}
                    onClick={copyDefinitionAsTest}
                  >
                    <Copy />
                    Copy as draft
                  </Button>
                  {definition.status !== "active" ? (
                    <Button
                      type="button"
                      className="bg-[#24453b] text-white hover:bg-[#17372e]"
                      disabled={isSaving || isDeleting}
                      onClick={() => saveDefinition("active")}
                    >
                      {definition.status === "archived" ? <RotateCcw /> : <Send />}
                      {definition.status === "archived" ? "Reactivate" : "Make active"}
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    variant="ghost"
                    className="text-red-600 hover:bg-red-50 hover:text-red-700"
                    disabled={isSaving || isDeleting || isCreating}
                    onClick={deleteDefinition}
                    aria-label="Delete questionnaire"
                  >
                    {isDeleting ? <Loader2 className="animate-spin" /> : <Trash2 />}
                  </Button>
                </div>
              </div>

              {definition.status === "active" ? (
                <div className="mt-5 flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900" data-testid="live-questionnaire-warning">
                  <CircleAlert className="mt-1 h-4 w-4 shrink-0 text-amber-600" />
                  <span>
                    <strong>You are editing the LIVE questionnaire.</strong> Changes you save are seen by clients straight away. To try changes safely, make a working copy and edit that instead.
                  </span>
                </div>
              ) : null}
            </section>

            <details className="rounded-2xl border border-white/80 bg-white p-5 shadow-sm sm:p-6" open={isCreating && !definition.pages.length}>
                <summary className="cursor-pointer text-sm font-semibold text-[#17372e]">Questionnaire settings · title, visa type and version</summary>
                <div className="mb-5 mt-4">
                  <p className="text-xs text-[#71857d]">Choose which visa applications use this questionnaire.</p>
                </div>
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                <div className="space-y-2 md:col-span-2">
                  <FieldLabel htmlFor="questionnaire-title">Title</FieldLabel>
                  <Input
                    id="questionnaire-title"
                    className={inputClassName}
                    value={definition.title}
                    onChange={(event) => updateDefinitionField("title", event.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <FieldLabel htmlFor="questionnaire-version">Version</FieldLabel>
                  <Input
                    id="questionnaire-version"
                    className={inputClassName}
                    value={definition.version}
                    onChange={(event) => updateDefinitionField("version", event.target.value)}
                  />
                </div>
                {!embeddedInMatter ? (
                  <div className="space-y-2 md:col-span-2">
                    <FieldLabel htmlFor="questionnaire-id" hint="machine key">
                      ID
                    </FieldLabel>
                    <Input
                      id="questionnaire-id"
                      className={`${inputClassName} font-mono`}
                      value={definition.id}
                      disabled={!isCreating || machineKeysLocked}
                      onChange={(event) => {
                        updateDefinitionField("id", event.target.value);
                        setSelectedId(event.target.value);
                      }}
                    />
                  </div>
                ) : null}
                <div className="space-y-2">
                  <FieldLabel htmlFor="questionnaire-visa-type">Visa type</FieldLabel>
                  <select
                    id="questionnaire-visa-type"
                    className={selectClassName}
                    value={definition.visaType}
                    disabled={machineKeysLocked}
                    onChange={(event) => {
                      const visaType = event.target.value;
                      setDefinition((current) => {
                        const next = { ...current, visaType };
                        if (visaType !== "temporary-work") {
                          next.visaContexts = [];
                          delete next.visaContext;
                        }
                        return next;
                      });
                    }}
                  >
                    <option value="temporary-work">Temporary work (482 / 186)</option>
                    <option value="partner">Partner Visa (820/801/309/100)</option>
                    <option value="protection">Protection Visa (Subclass 866)</option>
                  </select>
                </div>
                <div className="space-y-2 md:col-span-2 xl:col-span-3">
                  <FieldLabel htmlFor="questionnaire-contexts" hint="comma separated">
                    Visa contexts
                  </FieldLabel>
                  <Input
                    id="questionnaire-contexts"
                    className={inputClassName}
                    value={definition.visaContexts.join(", ")}
                    disabled={machineKeysLocked || definition.visaType !== "temporary-work"}
                    placeholder="482, 186"
                    onChange={(event) =>
                      updateDefinitionField(
                        "visaContexts",
                        event.target.value.split(",").map((value) => value.trim()).filter(Boolean)
                      )
                    }
                  />
                </div>
                </div>
            </details>

            <section className="overflow-hidden rounded-2xl border border-white/80 bg-white shadow-sm">
              <div className="grid lg:grid-cols-[230px_minmax(0,1fr)]">
                <aside className="border-b border-[#e1e9e5] bg-[#f8fbf9] lg:border-b-0 lg:border-r">
                  <div className="flex items-center justify-between border-b border-[#e1e9e5] px-4 py-4">
                    <div>
                      <h3 className="font-semibold text-[#17372e]">Pages</h3>
                      <p className="text-xs text-[#71857d]">{definition.pages.length} total</p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={isBusy}
                      onClick={() => addPage()}
                      aria-label="Add page"
                      title="Add page"
                    >
                      <Plus />
                    </Button>
                  </div>
                  <div className="space-y-1.5 border-b border-[#e1e9e5] px-3 py-3">
                    <label htmlFor="embedded-questionnaire-page-group" className="px-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6f837b]">
                      Applicant / section group
                    </label>
                    <select
                      id="embedded-questionnaire-page-group"
                      className={selectClassName}
                      value={activePageGroupKey}
                      onChange={(event) => selectPageGroup(event.target.value)}
                    >
                      {pageGroups.map((group) => (
                        <option key={group.key} value={group.key}>
                          {group.label} ({group.pages.length})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex gap-2 overflow-x-auto p-3 lg:block lg:max-h-[760px] lg:space-y-2 lg:overflow-y-auto">
                    {(activePageGroup?.pages || []).map((page, index) => (
                      <button
                        key={`${page.id}-${index}`}
                        type="button"
                        onClick={() => {
                          setActivePageId(page.id);
                          setActiveQuestionId(page.questions?.[0]?.id || "");
                        }}
                        className={`min-w-[190px] cursor-pointer rounded-lg border px-3 py-3 text-left transition hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F726B] focus-visible:ring-offset-2 lg:w-full lg:min-w-0 ${
                          page.id === activePageId
                            ? "border-[#8ac6ad] bg-white shadow-sm hover:border-[#4F726B] hover:bg-[#f0f8f3]"
                            : "border-transparent hover:border-[#8ac6ad] hover:bg-white"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="min-w-0 flex-1 whitespace-normal break-words text-sm font-semibold leading-snug text-[#24453b]" title={page.title}>{navigationLabelById.get(page.id) || page.title}</span>
                          <ChevronRight className="h-4 w-4 shrink-0 text-[#8aa099]" />
                        </div>
                        <p className="mt-1 text-[11px] text-[#71857d]">{page.metadata?.profileRole ? `${({ main_applicant: "Main Applicant", spouse: "Spouse/Partner", child: "Child", non_migrating: "Other Family" })[page.metadata.profileRole] || page.metadata.profileRole} · ` : ""}{countQuestions(page.questions)} questions</p>
                      </button>
                    ))}
                    {!activePageGroup?.pages.length ? (
                      <p className="px-2 py-8 text-center text-xs leading-5 text-[#71857d]">
                        No pages in this group yet. Add one to start building.
                      </p>
                    ) : null}
                  </div>
                </aside>

                <div className="min-w-0 p-5 sm:p-6">
                  {!activePage ? (
                    <div className="flex min-h-[360px] flex-col items-center justify-center text-center">
                      <FileJson className="h-10 w-10 text-[#9fb4ac]" />
                      <h3 className="mt-4 font-semibold text-[#17372e]">
                        {embeddedInMatter ? "No pages available" : "Add a questionnaire page"}
                      </h3>
                      <p className="mt-1 text-sm text-[#71857d]">
                        {embeddedInMatter ? "This questionnaire does not have any pages to edit." : "Pages group related questions and control where answers are stored."}
                      </p>
                      <Button
                        type="button"
                        className="mt-4 bg-[#4F726B] text-white"
                        disabled={isBusy}
                        onClick={() => addPage()}
                      >
                        <Plus />
                        Add page
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-6">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#edf1ef] pb-4">
                        <div>
                          <h3 className="font-semibold text-[#17372e]">Page details</h3>
                          <p className="text-xs text-[#71857d]">Order {activePageIndex + 1} of {definition.pages.length}</p>
                        </div>
                        <div className="flex gap-1">
                          <Button type="button" variant="ghost" size="icon" disabled={isBusy || !canMoveActivePage(-1)} onClick={() => movePage(-1)} aria-label="Move page up">
                            <ArrowUp />
                          </Button>
                          <Button type="button" variant="ghost" size="icon" disabled={isBusy || !canMoveActivePage(1)} onClick={() => movePage(1)} aria-label="Move page down">
                            <ArrowDown />
                          </Button>
                          <Button type="button" variant="ghost" size="icon" className="text-red-600 hover:bg-red-50" disabled={isBusy} onClick={deletePage} aria-label="Delete page">
                            <Trash2 />
                          </Button>
                        </div>
                      </div>

                      <div className="grid gap-4 md:grid-cols-2">
                        <div className="space-y-2 md:col-span-2">
                          <FieldLabel htmlFor="page-title">Page title</FieldLabel>
                          <Input id="page-title" className={inputClassName} value={activePage.title} onChange={(event) => updatePageField("title", event.target.value)} />
                        </div>
                        {!embeddedInMatter ? (
                          <>
                            <div className="space-y-2">
                              <FieldLabel htmlFor="page-id" hint="machine key">Page ID</FieldLabel>
                              <Input id="page-id" className={`${inputClassName} font-mono`} value={activePage.id} disabled={machineKeysLocked} onChange={(event) => updatePageField("id", event.target.value)} />
                            </div>
                            <div className="space-y-2 md:col-span-2">
                              <FieldLabel htmlFor="page-route" hint="must already exist in the client portal">Client route</FieldLabel>
                              <Input
                                id="page-route"
                                list="registered-questionnaire-routes"
                                className={`${inputClassName} font-mono`}
                                value={activePage.route}
                                disabled={machineKeysLocked}
                                placeholder="/intake/temporary-work/all-applicants/character"
                                onChange={(event) => {
                                  const route = event.target.value;
                                  updateActivePage((page) => ({
                                    ...page,
                                    route,
                                    completionKey: route.replace(/^\/intake\//, ""),
                                    scope: getRouteScope(route),
                                  }));
                                }}
                              />
                              <datalist id="registered-questionnaire-routes">
                                {registeredRoutes.map((route) => (
                                  <option key={route.href} value={route.href}>{route.title}</option>
                                ))}
                              </datalist>
                              <p className="text-xs leading-5 text-[#71857d]">
                                Choose a registered route to replace that page with this JSON definition. A brand-new URL still requires a client release.
                              </p>
                            </div>
                            <div className="space-y-2">
                              <FieldLabel htmlFor="page-section" hint="answer storage key">Section key</FieldLabel>
                              <Input id="page-section" className={`${inputClassName} font-mono`} value={activePage.sectionKey} disabled={machineKeysLocked} onChange={(event) => updatePageField("sectionKey", event.target.value)} />
                            </div>
                            <div className="space-y-2">
                              <FieldLabel htmlFor="page-completion" hint="progress key">Completion key</FieldLabel>
                              <Input id="page-completion" className={`${inputClassName} font-mono`} value={activePage.completionKey} disabled />
                            </div>
                            <div className="space-y-2">
                              <FieldLabel htmlFor="page-scope">Answer scope</FieldLabel>
                              <select id="page-scope" className={selectClassName} value={activePage.scope} disabled={machineKeysLocked} onChange={(event) => updatePageField("scope", event.target.value)}>
                                <option value="shared">Shared / application</option>
                                <option value="profile">Per applicant profile</option>
                              </select>
                            </div>
                          </>
                        ) : null}
                        <div className="space-y-2 md:col-span-2">
                          <FieldLabel htmlFor="page-intro" hint="first paragraph">Intro text</FieldLabel>
                          <Textarea id="page-intro" rows={3} className="border-[#d7e4de] bg-white" disabled={legacyPage && !activePage.metadata.originalIntroBlocks?.length} value={getIntroText(activePage)} onChange={(event) => updateActivePage((page) => setIntroText(page, event.target.value))} /><IntroListEditor page={activePage} canRestructure={!legacyPage} onChange={(introBlocks) => updateActivePage((page) => ({ ...page, introBlocks }))} />
                          {!embeddedInMatter && activePage.introBlocks?.some((block) => block.type !== "paragraph" && block.type !== "list") ? (
                            <p className="text-xs text-[#71857d]">Other intro blocks are preserved and can be edited in Advanced JSON.</p>
                          ) : null}
                        </div>
                      </div>

                      <div className="border-t border-[#edf1ef] pt-6">
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <h3 className="font-semibold text-[#17372e]">Questions</h3>
                            <p className="text-xs text-[#71857d]">
                              {embeddedInMatter ? "Choose a question to edit its wording, choices, and display rules." : "Choose a question to edit its text and behavior."}
                            </p>
                          </div>
                          <Button type="button" variant="outline" className="border-[#d7e4de] bg-white text-[#38564b]" disabled={isBusy} onClick={addQuestion}>
                            <Plus />
                            Add question
                          </Button>
                        </div>

                        <div className="grid gap-4 xl:grid-cols-[220px_minmax(0,1fr)]">
                          <div className="space-y-2 rounded-xl border border-[#e1e9e5] bg-[#f8fbf9] p-2">
                            {activePage.questions.map((question, index) => (
                              <button
                                key={`${question.id}-${index}`}
                                type="button"
                                onClick={() => setActiveQuestionId(question.id)}
                                className={`w-full cursor-pointer rounded-lg border p-3 text-left transition hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F726B] focus-visible:ring-offset-2 ${
                                  question.id === activeQuestionId
                                    ? "border-[#8ac6ad] bg-white shadow-sm hover:border-[#4F726B] hover:bg-[#f0f8f3]"
                                    : "border-transparent hover:border-[#8ac6ad] hover:bg-white"
                                }`}
                              >
                                {embeddedInMatter ? (
                                  <>
                                    <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#70877e]">Question {index + 1}</p>
                                    <p className="mt-1 line-clamp-2 text-xs font-semibold leading-5 text-[#24453b]">{question.label}</p>
                                  </>
                                ) : (
                                  <>
                                    <p className="line-clamp-2 text-xs font-semibold leading-5 text-[#24453b]">{question.label}</p>
                                    <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-[#71857d]">
                                      <span>{question.type}</span>
                                      {question.followUps?.length ? <span>+{question.followUps.length} follow-up</span> : null}
                                    </div>
                                  </>
                                )}
                              </button>
                            ))}
                            {!activePage.questions.length ? (
                              <p className="px-3 py-8 text-center text-xs leading-5 text-[#71857d]">No questions on this page.</p>
                            ) : null}
                          </div>

                          {!activeQuestion ? (
                            <div className="flex min-h-[280px] items-center justify-center rounded-xl border border-dashed border-[#cbdad3] px-6 text-center text-sm text-[#71857d]">
                              {embeddedInMatter ? "Select a question to edit its wording." : "Add or select a question to edit it."}
                            </div>
                          ) : isQuestionnaireDisplayItem(activeQuestion) ? (
                            <div className="rounded-xl border border-[#e1e9e5] p-4 sm:p-5">
                              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#70877e]">{QUESTIONNAIRE_DISPLAY_TYPE_LABELS[activeQuestion.type]}</p>
                              <ContentItemEditor
                        item={activeQuestion}
                        disabled={isBusy}
                        locked={builtInLegacyStructureIsLocked(activePage)}
                        canMoveUp={activeQuestionIndex > 0}
                        canMoveDown={activeQuestionIndex >= 0 && activeQuestionIndex < activePage.questions.length - 1}
                        onChange={updateQuestionField}
                        onMove={moveQuestion}
                        onDelete={deleteQuestion}
                        onClose={null}
                      />
                            </div>
                          ) : (
                            <div className="space-y-5 rounded-xl border border-[#e1e9e5] p-4 sm:p-5">
                              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#edf1ef] pb-4">
                                <div>
                                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#70877e]">Question {activeQuestionIndex + 1}</p>
                                  {!embeddedInMatter ? (
                                    <p className="mt-1 font-mono text-xs text-[#60786f]">{activeQuestion.answerKey}</p>
                                  ) : null}
                                </div>
                                <div className="flex gap-1">
                                  <Button type="button" variant="ghost" size="icon" disabled={isBusy || activeQuestionIndex === 0} onClick={() => moveQuestion(-1)} aria-label="Move question up"><ArrowUp /></Button>
                                  <Button type="button" variant="ghost" size="icon" disabled={isBusy || activeQuestionIndex === activePage.questions.length - 1} onClick={() => moveQuestion(1)} aria-label="Move question down"><ArrowDown /></Button>
                                  <Button type="button" variant="ghost" size="icon" className="text-red-600 hover:bg-red-50" disabled={isBusy} onClick={deleteQuestion} aria-label="Delete question"><Trash2 /></Button>
                                </div>
                              </div>

                              <div className="grid gap-4 md:grid-cols-2">
                                <div className="space-y-2 md:col-span-2">
                                  <FieldLabel htmlFor="question-label">Question text</FieldLabel>
                                  <Textarea id="question-label" rows={3} className="border-[#d7e4de] bg-white" value={activeQuestion.label} onChange={(event) => updateQuestionField("label", event.target.value)} />
                                </div>
                                {!embeddedInMatter ? (
                                  <>
                                    <div className="space-y-2">
                                      <FieldLabel htmlFor="question-id" hint="machine key">Question ID</FieldLabel>
                                      <Input id="question-id" className={`${inputClassName} font-mono`} value={activeQuestion.id} disabled={machineKeysLocked} onChange={(event) => updateQuestionField("id", event.target.value)} />
                                    </div>
                                    <div className="space-y-2">
                                      <FieldLabel htmlFor="question-key" hint="saved answer key">Answer key</FieldLabel>
                                      <Input id="question-key" className={`${inputClassName} font-mono`} value={activeQuestion.answerKey} disabled={machineKeysLocked} onChange={(event) => updateQuestionField("answerKey", event.target.value)} />
                                    </div>
                                  </>
                                ) : null}
                                <div className="space-y-2">
                                  <FieldLabel htmlFor="question-type">Question type</FieldLabel>
                                  <select id="question-type" className={selectClassName} value={activeQuestion.type} disabled={isBusy} onChange={(event) => changeQuestionType(event.target.value)}>
                                    {QUESTION_TYPES.map(([value, label]) => <option key={value} value={value} disabled={value === "repeater"}>{label}</option>)}
                                  </select>
                                  {activeQuestion.type === "repeater" ? (
                                    <p className="text-xs text-[#71857d]">Records preserve their existing fields and saved values. Edit the wording of their fields below.</p>
                                  ) : null}
                                </div>
                                <label className="flex h-10 items-center gap-3 self-end rounded-md border border-[#d7e4de] bg-[#f8fbf9] px-3 text-sm font-medium text-[#224238]">
                                  <input type="checkbox" className="h-4 w-4 accent-[#4F726B]" checked={activeQuestion.required} disabled={isBusy} onChange={(event) => updateQuestionField("required", event.target.checked)} />
                                  Required answer
                                </label>
                                <div className="space-y-2 md:col-span-2">
                                  <FieldLabel htmlFor="question-description">Help text</FieldLabel>
                                  <Textarea id="question-description" rows={2} className="border-[#d7e4de] bg-white" value={activeQuestion.description || ""} onChange={(event) => updateQuestionField("description", event.target.value)} />
                                </div>
                                <div className="space-y-2 md:col-span-2">
                                  <FieldLabel htmlFor="question-placeholder">Placeholder</FieldLabel>
                                  <Input id="question-placeholder" className={inputClassName} value={activeQuestion.placeholder || ""} onChange={(event) => updateQuestionField("placeholder", event.target.value)} />
                                </div>
                              </div>

                              <>
                                  {activeQuestion.type === "repeater" && activeQuestion.metadata?.fields?.length > 1 && !builtInLegacyStructureIsLocked(activePage) ? (
                                    <FieldOrderList fields={repeaterFieldBlocks(activeQuestion)} disabled={isBusy} onReorder={reorderRepeaterField} onMove={moveRepeaterField} />
                                  ) : null}
                                  {activeQuestion.metadata?.fields?.length ? <div className="space-y-4 rounded-xl border border-[#d9e6e0] bg-[#f8fbf9] p-4">
                                    <div><h4 className="text-sm font-semibold text-[#24453b]">Record field wording</h4><p className="text-xs text-[#71857d]">Edit the fields clients see inside each record. Their saved values and answer keys stay preserved.</p></div>
                                    {embeddedInMatter
                                      ? activeQuestion.metadata.fields.map((field) => (
                                          <EmbeddedNestedQuestionEditor
                                            key={field.id}
                                            question={field}
                                            kind="record"
                                            legacy={legacyPage}
                                            sourceQuestions={flattenQuestions(activeQuestion.metadata.fields)}
                                            onUpdate={updateNestedQuestion}
                                            onDeleteOption={deleteNestedOption}
                                          />
                                        ))
                                      : <RecordFieldWording fields={activeQuestion.metadata.fields} onChange={updateRecordFieldText} legacy={legacyPage} />}
                                  </div> : null}

                                  {activeQuestion.followUps?.length ? (
                                <div className="space-y-4 rounded-xl border border-[#d9e6e0] bg-[#f8fbf9] p-4">
                                  <div>
                                    <h4 className="text-sm font-semibold text-[#24453b]">Follow-up wording</h4>
                                    <p className="text-xs text-[#71857d]">Edit the wording clients see when a follow-up question appears.</p>
                                  </div>
                                  {embeddedInMatter ? activeQuestion.followUps.map((question) => (
                                    <EmbeddedNestedQuestionEditor
                                      key={question.id}
                                      question={question}
                                      kind="follow-up"
                                      legacy={legacyPage}
                                      sourceQuestions={pageQuestions}
                                      onUpdate={updateNestedQuestion}
                                      onDeleteOption={deleteNestedOption}
                                    />
                                  )) : flattenFollowUps(activeQuestion.followUps).map(({ question, depth }) => (
                                    <div key={question.id} className="space-y-3 border-l-2 border-[#b9d6ca] pl-4" style={{ marginLeft: `${Math.min(depth - 1, 3) * 12}px` }}>
                                      <p className="font-mono text-[11px] text-[#71857d]">{question.answerKey}</p>
                                      <div className="space-y-2">
                                        <FieldLabel htmlFor={`follow-up-${question.id}-label`}>Question text</FieldLabel>
                                        <Textarea
                                          id={`follow-up-${question.id}-label`}
                                          rows={2}
                                          className="border-[#d7e4de] bg-white"
                                          value={question.label || ""}
                                          onChange={(event) => updateFollowUpText(question.id, "label", event.target.value)}
                                        />
                                      </div>
                                      <div className="grid gap-3 md:grid-cols-2">
                                        <div className="space-y-2">
                                          <FieldLabel htmlFor={`follow-up-${question.id}-description`}>Help text</FieldLabel>
                                          <Input
                                            id={`follow-up-${question.id}-description`}
                                            className={inputClassName}
                                            value={question.description || ""}
                                            onChange={(event) => updateFollowUpText(question.id, "description", event.target.value)}
                                          />
                                        </div>
                                        <div className="space-y-2">
                                          <FieldLabel htmlFor={`follow-up-${question.id}-placeholder`}>Placeholder</FieldLabel>
                                          <Input
                                            id={`follow-up-${question.id}-placeholder`}
                                            className={inputClassName}
                                            value={question.placeholder || ""}
                                            onChange={(event) => updateFollowUpText(question.id, "placeholder", event.target.value)}
                                          />
                                        </div>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                                  ) : null}

                                  {showOptions ? (
                                <div className="space-y-3 rounded-xl border border-[#e1e9e5] bg-[#f8fbf9] p-4">
                                  <div className="flex items-center justify-between gap-3">
                                    <div>
                                      <h4 className="text-sm font-semibold text-[#24453b]">Answer choices</h4>
                                      <p className="text-xs text-[#71857d]">Edit the option label clients see. Keep stored values stable so existing answers continue to match.</p>
                                    </div>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      disabled={activeQuestion.type === "yesNo" || isBusy}
                                      onClick={addOption}
                                    >
                                      <Plus />
                                      {embeddedInMatter ? "Add choice" : "Add"}
                                    </Button>
                                  </div>
                                  <div className="space-y-2">
                                    {activeQuestionOptions.map((option, optionIndex) => (
                                      <div
                                        key={`${option.value}-${optionIndex}`}
                                        className={embeddedInMatter
                                          ? "grid gap-2 sm:grid-cols-[minmax(0,1fr)_36px]"
                                          : "grid gap-2 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)_36px]"}
                                      >
                                        {!embeddedInMatter ? (
                                          <Input className={`${inputClassName} font-mono`} aria-label={`Option ${optionIndex + 1} value`} value={option.value} disabled={isBusy || activeQuestion.type === "yesNo"} onChange={(event) => updateOption(optionIndex, "value", event.target.value)} />
                                        ) : null}
                                        <Input className={inputClassName} aria-label={`Option ${optionIndex + 1} label`} value={option.label} onChange={(event) => updateOption(optionIndex, "label", event.target.value)} />
                                        <Button
                                          type="button"
                                          variant="ghost"
                                          size="icon"
                                          className="text-red-600 hover:bg-red-50"
                                          disabled={activeQuestion.type === "yesNo" || activeQuestionOptions.length <= 1 || isBusy}
                                          onClick={() => deleteOption(optionIndex)}
                                          aria-label={embeddedInMatter ? `Delete choice ${optionIndex + 1}` : `Delete option ${optionIndex + 1}`}
                                        >
                                          <Trash2 />
                                        </Button>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                                  ) : null}

                                  <div className="space-y-3 rounded-xl border border-[#e1e9e5] p-4">
                                    <label className="flex items-center gap-3 text-sm font-semibold text-[#24453b]">
                                      <input
                                        type="checkbox"
                                        className="h-4 w-4 accent-[#4F726B]"
                                        checked={Boolean(firstCondition)}
                                        disabled={isBusy || (!firstCondition && conditionSourceQuestions.length === 0)}
                                        onChange={(event) => toggleCondition(event.target.checked)}
                                      />
                                      Show this question conditionally
                                    </label>
                                    {firstCondition?.op === "anyOf" ? <AnyOfConditionNotice condition={firstCondition} /> : firstCondition ? embeddedInMatter ? (
                                      <div className="grid gap-3 md:grid-cols-3">
                                        <div className="space-y-2">
                                          <FieldLabel htmlFor="condition-question">After this question</FieldLabel>
                                          <select
                                            id="condition-question"
                                            className={selectClassName}
                                            value={firstCondition.field || ""}
                                            onChange={(event) => updateConditionSource(event.target.value)}
                                          >
                                            <option value="" disabled>Select a question</option>
                                            {conditionSourceQuestions.map((question) => (
                                              <option key={question.id} value={question.answerKey}>{question.label}</option>
                                            ))}
                                          </select>
                                        </div>
                                        <div className="space-y-2">
                                          <FieldLabel htmlFor="condition-operator">Rule</FieldLabel>
                                          <select id="condition-operator" className={selectClassName} value={firstCondition.op || "equals"} onChange={(event) => updateCondition("op", event.target.value)}>
                                            {CONDITION_OPERATORS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                                          </select>
                                        </div>
                                        <div className="space-y-2">
                                          <FieldLabel htmlFor="condition-answer">Answer</FieldLabel>
                                          {["exists", "notExists"].includes(firstCondition.op) ? (
                                            <p id="condition-answer" className="flex h-10 items-center text-sm text-[#60786f]">No answer needs to be selected.</p>
                                          ) : conditionSourceOptions.length ? (
                                            <select
                                              id="condition-answer"
                                              className={selectClassName}
                                              multiple={["in", "notIn"].includes(firstCondition.op)}
                                              value={["in", "notIn"].includes(firstCondition.op)
                                                ? Array.isArray(firstCondition.value) ? firstCondition.value : [firstCondition.value].filter(Boolean)
                                                : firstCondition.value ?? ""}
                                              onChange={(event) => updateCondition(
                                                "value",
                                                ["in", "notIn"].includes(firstCondition.op)
                                                  ? Array.from(event.target.selectedOptions || []).map((option) => option.value)
                                                  : event.target.value
                                              )}
                                            >
                                              <option value="" disabled>Select an answer</option>
                                              {conditionSourceOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                                            </select>
                                          ) : conditionSourceQuestion?.type === "checkbox" ? (
                                            <select
                                              id="condition-answer"
                                              className={selectClassName}
                                              value={checkboxConditionEditorValue}
                                              onChange={(event) => updateCondition(
                                                "value",
                                                ["in", "notIn"].includes(firstCondition.op)
                                                  ? event.target.value === "both" ? [true, false] : [event.target.value === "true"]
                                                  : event.target.value === "true"
                                              )}
                                            >
                                              <option value="true">Checked</option>
                                              <option value="false">Not checked</option>
                                              {["in", "notIn"].includes(firstCondition.op) ? <option value="both">Either answer</option> : null}
                                            </select>
                                          ) : (
                                            <Input
                                              id="condition-answer"
                                              className={inputClassName}
                                              value={conditionValue}
                                              onChange={(event) => updateCondition(
                                                "value",
                                                ["in", "notIn"].includes(firstCondition.op)
                                                  ? event.target.value.split(",").map((value) => value.trim())
                                                  : event.target.value
                                              )}
                                            />
                                          )}
                                        </div>
                                      </div>
                                    ) : (
                                      <div className="grid gap-3 md:grid-cols-3">
                                        <div className="space-y-2">
                                          <FieldLabel htmlFor="condition-field">Answer key</FieldLabel>
                                          <Input id="condition-field" list="question-answer-keys" className={`${inputClassName} font-mono`} value={firstCondition.field || ""} disabled={isBusy} onChange={(event) => updateCondition("field", event.target.value)} />
                                          <datalist id="question-answer-keys">
                                            {conditionSourceQuestions.map((question) => <option key={question.id} value={question.answerKey} />)}
                                          </datalist>
                                        </div>
                                        <div className="space-y-2">
                                          <FieldLabel htmlFor="condition-operator">Rule</FieldLabel>
                                          <select id="condition-operator" className={selectClassName} value={firstCondition.op || "equals"} disabled={isBusy} onChange={(event) => updateCondition("op", event.target.value)}>
                                            {CONDITION_OPERATORS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                                          </select>
                                        </div>
                                        <div className="space-y-2">
                                          <FieldLabel htmlFor="condition-value" hint={conditionSourceQuestion?.type === "checkbox" ? "boolean" : ["in", "notIn"].includes(firstCondition.op) ? "comma separated" : ""}>Value</FieldLabel>
                                          {conditionSourceQuestion?.type === "checkbox" ? (
                                            <select id="condition-value" className={selectClassName} value={checkboxConditionEditorValue} disabled={isBusy || ["exists", "notExists"].includes(firstCondition.op)} onChange={(event) => updateCondition("value", ["in", "notIn"].includes(firstCondition.op) ? event.target.value === "both" ? [true, false] : [event.target.value === "true"] : event.target.value === "true")}>
                                              <option value="" disabled>Select a boolean</option>
                                              <option value="true">True</option>
                                              <option value="false">False</option>
                                              {["in", "notIn"].includes(firstCondition.op) ? <option value="both">True or false</option> : null}
                                            </select>
                                          ) : (
                                            <Input id="condition-value" className={inputClassName} value={conditionValue} disabled={isBusy || ["exists", "notExists"].includes(firstCondition.op)} onChange={(event) => updateCondition("value", ["in", "notIn"].includes(firstCondition.op) ? event.target.value.split(",").map((value) => value.trim()) : event.target.value)} />
                                          )}
                                        </div>
                                      </div>
                                    ) : null}
                                    {activeQuestion.visibleIf?.length > 1 ? (
                                      <p className="text-xs text-amber-700">This question has additional display rules. They remain unchanged while you edit the first rule.</p>
                                    ) : null}
                                  </div>
                                  <QuestionCrmSyncPanel
                                    question={activeQuestion}
                                    disabled={isBusy}
                                    onChange={updateQuestionCrm}
                                  />
                                </>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </section>

            {!embeddedInMatter ? (
              <details
                className="group overflow-hidden rounded-2xl border border-white/80 bg-white shadow-sm"
                onToggle={(event) => {
                  if (event.currentTarget.open && !jsonHasPendingEdits) {
                    setJsonText(JSON.stringify(definition, null, 2));
                    setJsonError("");
                  }
                }}
              >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-5 sm:px-6">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#e8f4ee] text-[#4F726B]">
                    <Braces className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-[#17372e]">Advanced JSON</h3>
                    <p className="text-xs text-[#71857d]">Inspect or import the complete definition, including nested follow-ups.</p>
                  </div>
                </div>
                <ChevronRight className="h-5 w-5 text-[#71857d] transition-transform group-open:rotate-90" />
              </summary>
              <div className="space-y-4 border-t border-[#e1e9e5] px-5 py-5 sm:px-6">
                {machineKeysLocked ? (
                  <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">Advanced JSON is read-only for this built-in page. Use the wording and option fields above to make the supported changes.</p>
                ) : null}
                <Textarea
                  value={jsonText}
                  onChange={(event) => {
                    setJsonText(event.target.value);
                    setJsonHasPendingEdits(true);
                    setJsonError("");
                  }}
                  readOnly={machineKeysLocked}
                  spellCheck={false}
                  aria-label="Questionnaire JSON"
                  className="min-h-[420px] border-[#d7e4de] bg-[#11221d] font-mono text-xs leading-5 text-[#d8eee5]"
                />
                {jsonError ? <p role="alert" className="text-sm text-red-600">{jsonError}</p> : null}
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" className="border-[#d7e4de] bg-white" disabled={machineKeysLocked || !jsonHasPendingEdits} onClick={applyJson}>
                    <Check />
                    Apply JSON
                  </Button>
                  {jsonHasPendingEdits ? (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => {
                        setJsonText(JSON.stringify(definition, null, 2));
                        setJsonHasPendingEdits(false);
                        setJsonError("");
                      }}
                    >
                      Discard JSON edits
                    </Button>
                  ) : null}
                  <label className={`inline-flex min-h-9 items-center justify-center gap-2 rounded-md border border-[#d7e4de] bg-white px-4 py-2 text-sm font-medium text-[#38564b] ${machineKeysLocked ? "cursor-not-allowed opacity-50" : "cursor-pointer hover:bg-[#f8fbf9]"}`}>
                    <FileJson className="h-4 w-4" />
                    Import file
                    <input type="file" accept="application/json,.json" className="sr-only" disabled={machineKeysLocked} onChange={(event) => {
                      importJson(event.target.files?.[0]);
                      event.target.value = "";
                    }} />
                  </label>
                </div>
              </div>
              </details>
            ) : null}
          </fieldset>
        )}
        {definition ? <BuilderSaveActions isBusy={isBusy} isDirty={isDirty} isSaving={isSaving} savedDefinition={savedDefinition} onCancel={discardDefinitionChanges} onSave={() => saveDefinition()} /> : null}
      </div>
    </div>
  );
}
