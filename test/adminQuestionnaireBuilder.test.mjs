import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire, Module } from "node:module";
import path from "node:path";
import { test } from "node:test";
import * as React from "react";
import * as crmFieldCatalog from "../src/lib/crmFieldCatalog.js";
import * as questionnaireClientPresentation from "../src/lib/questionnaireClientPresentation.js";
import * as questionnaireConditionalBranches from "../src/lib/questionnaireConditionalBranches.js";
import * as questionnaireQuestionDeletion from "../src/lib/questionnaireQuestionDeletion.js";
import * as questionnaireNavigation from "../src/lib/questionnaireNavigation.js";
import * as questionnaireNavigationModel from "../src/lib/questionnaireNavigationModel.js";
import * as questionnaireContentItems from "../src/lib/questionnaireContentItems.js";
import * as questionnaireDrafts from "../src/lib/questionnaireDrafts.js";
import * as questionnaireCrmContract from "../src/lib/questionnaireCrmContract.js";
import * as questionnairePageGroups from "../src/lib/questionnairePageGroups.js";
import * as questionnaireSectionCopy from "../src/lib/questionnaireSectionCopy.js";
import * as questionnairePreviewAdmin from "../src/lib/questionnairePreviewAdmin.js";
import { getQuestionnaireWorkflowPages } from "../src/lib/questionnaireWorkflowPages.js";
import { getBuiltInQuestionnaireDefinition } from "../src/lib/questionnaireBuiltIns.js";

const require = createRequire(import.meta.url);
const { loadBindings, transform } = require("next/dist/build/swc");
await loadBindings();

let renderingHarness;
const hooks = {
  ...React,
  useState(initial) {
    const harness = renderingHarness;
    const slot = harness.cursor++;
    if (!(slot in harness.slots)) {
      harness.slots[slot] = typeof initial === "function" ? initial() : initial;
    }
    return [harness.slots[slot], (next) => {
      harness.slots[slot] = typeof next === "function" ? next(harness.slots[slot]) : next;
    }];
  },
  useEffect(effect, dependencies) {
    const harness = renderingHarness;
    const slot = harness.cursor++;
    const previous = harness.slots[slot];
    if (!previous || dependencies.some((value, index) => !Object.is(value, previous[index]))) {
      harness.slots[slot] = dependencies;
      harness.effects.push(effect);
    }
  },
  useMemo(calculate) {
    renderingHarness.cursor++;
    return calculate();
  },
  useRef(initial) {
    const harness = renderingHarness;
    const slot = harness.cursor++;
    if (!(slot in harness.slots)) harness.slots[slot] = { current: initial };
    return harness.slots[slot];
  },
};

const icons = new Proxy({ __esModule: true }, {
  get: (target, name) => name in target ? target[name] : () => null,
});

const starterDefinition = {
  id: "starter",
  title: "Starter",
  version: "1.0.0",
  visaType: "temporary-work",
  visaContexts: ["482"],
  status: "active",
  pages: [],
};

let registeredQuestionnaireRoutes = [];

/**
 * The in-app dialog helper, backed by the harness's window.confirm/window.prompt mocks, so tests
 * keep recording the copy a confirmation shows and answering it.
 */
const dialogStub = {
  useDialogs: () => ({
    confirm: async (options) => Boolean(globalThis.window?.confirm?.(dialogText(options))),
    alert: async (options) => globalThis.window?.alert?.(dialogText(options)),
    prompt: async (options) => {
      const fields = Array.isArray(options?.fields) && options.fields.length
        ? options.fields
        : [{ name: "value", label: options?.label || "", defaultValue: options?.defaultValue ?? "" }];
      const answers = {};
      for (const field of fields) {
        const answer = globalThis.window?.prompt?.(field.label || "", field.defaultValue ?? "");
        if (answer === null || answer === undefined) return null;
        answers[field.name] = answer;
      }
      return Array.isArray(options?.fields) && options.fields.length ? answers : answers.value;
    },
  }),
};

function dialogText(options) {
  if (typeof options === "string") return options;
  if (!options) return "";
  const details = Array.isArray(options.details) ? options.details : [];
  return [options.title, options.description, options.warning, ...details].filter(Boolean).join("\n");
}

async function loadComponent(relativePath) {
  const filename = path.resolve(relativePath);
  const source = await readFile(filename, "utf8");
  const { code } = await transform(source, {
    filename,
    jsc: {
      parser: { syntax: "ecmascript", jsx: true },
      target: "es2022",
      transform: { react: { runtime: "automatic" } },
    },
    module: { type: "commonjs" },
  });
  const componentModule = new Module(filename);
  componentModule.filename = filename;
  componentModule.paths = Module._nodeModulePaths(path.dirname(filename));
  componentModule.require = (specifier) => {
    if (specifier === "react") return hooks;
    if (specifier === "lucide-react") return icons;
    if (specifier === "@/components/ui/badge") return { Badge: "span" };
    if (specifier === "@/components/ui/button") return { Button: "button" };
    if (specifier === "@/components/ui/collapsible") {
      const Passthrough = ({ children }) => children;
      return {
        Collapsible: Passthrough,
        CollapsibleContent: Passthrough,
        CollapsibleTrigger: Passthrough,
      };
    }
    if (specifier === "@/components/ui/input") return { Input: "input" };
    if (specifier === "@/components/ui/scroll-area") return { ScrollArea: "div" };
    if (specifier === "@/components/ui/textarea") return { Textarea: "textarea" };
    if (specifier === "@/components/ui/confirm-dialog") return dialogStub;
    if (specifier === "@/components/matter/MatterTabLoadingState") {
      return {
        __esModule: true,
        default: ({ label }) => React.createElement(
          "section",
          { role: "status" },
          label,
        ),
      };
    }
    if (specifier === "@/components/matter/MatterDataContext") {
      return { useMatterData: () => null };
    }
    if (specifier === "@/lib/routes") {
      return { getRegisteredQuestionnaireRoutes: () => registeredQuestionnaireRoutes };
    }
    if (specifier === "@/lib/questionnaireStarterTemplates") {
      return { temporaryWork482Definition: starterDefinition };
    }
    if (specifier === "@/lib/questionnaireBuiltIns") {
      return { questionnaireBuiltInTemplates: [] };
    }
    if (specifier === "@/lib/questionnaireLegacyProtection") {
      return { hydrateLegacyQuestionnaireDefinition: (definition) => definition };
    }
    if (specifier === "@/lib/questionnaireAdminCoverage") {
      return { completeAdminQuestionnairePages: (definition) => definition };
    }
    if (specifier === "@/lib/questionnaireClientPresentation") return questionnaireClientPresentation;
    if (specifier === "@/lib/questionnaireConditionalBranches") return questionnaireConditionalBranches;
    if (specifier === "@/lib/questionnaireQuestionDeletion") return questionnaireQuestionDeletion;
    if (specifier === "@/lib/questionnaireNavigation") return questionnaireNavigation;
    if (specifier === "@/lib/questionnaireNavigationModel") return questionnaireNavigationModel;
    if (specifier === "@/components/admin/QuestionnaireStructureControls") return structureControls;
    if (specifier === "@/lib/questionnaireContentItems") return questionnaireContentItems;
    if (specifier === "@/lib/questionnaireDrafts") return questionnaireDrafts;
    if (specifier === "@/lib/crmFieldCatalog") return crmFieldCatalog;
    if (specifier === "@/lib/questionnaireCrmContract") return questionnaireCrmContract;
    if (specifier === "@/lib/questionnairePageGroups") return questionnairePageGroups;
    if (specifier === "@/lib/questionnaireSectionCopy") return questionnaireSectionCopy;
    if (specifier === "@/lib/questionnairePreviewAdmin") return questionnairePreviewAdmin;
    if (specifier === "@/components/admin/QuestionnaireClientPreview") {
      return { QuestionnaireClientPreview: "questionnaire-client-preview" };
    }
    return require(specifier);
  };
  componentModule._compile(code, filename);
  return componentModule.exports;
}

const structureControls = await loadComponent("src/components/admin/QuestionnaireStructureControls.jsx");
const { default: AdminQuestionnaireBuilder } = await loadComponent(
  "src/components/admin/AdminQuestionnaireBuilder.jsx",
);

function* walk(node, { includeCollapsed = true } = {}) {
  if (Array.isArray(node)) {
    for (const child of node) yield* walk(child, { includeCollapsed });
  } else if (React.isValidElement(node)) {
    yield node;
    if (typeof node.type === "function") {
      yield* walk(node.type(node.props), { includeCollapsed });
    } else if (!includeCollapsed && node.type === "details" && !node.props.open) {
      // A closed native disclosure renders only its summary, even though its rows exist in JSX.
      yield* walk(React.Children.toArray(node.props.children).find((child) => child.type === "summary"), { includeCollapsed });
    } else {
      yield* walk(node.props.children, { includeCollapsed });
    }
  }
}

function text(node) {
  if (Array.isArray(node)) return node.map(text).join("");
  if (React.isValidElement(node)) return text(node.props.children);
  return node == null || typeof node === "boolean" ? "" : String(node);
}

function createHarness(Component, props = {}) {
  return {
    slots: [], effects: [], cursor: 0, tree: null,
    render() {
      renderingHarness = this;
      this.cursor = 0;
      this.tree = Component(props);
      return this.tree;
    },
    nodes() {
      return [...walk(this.tree)];
    },
    find(predicate, message = "Expected rendered control was not found") {
      const node = this.nodes().find(predicate);
      assert.ok(node, message);
      return node;
    },
    maybeControl(id) {
      return this.nodes().find((node) =>
        typeof node.type === "string" &&
        (node.props.id === id || node.props["aria-label"] === id)
      );
    },
    control(id) {
      return this.find(
        (node) => typeof node.type === "string" &&
          (node.props.id === id || node.props["aria-label"] === id),
        `Expected ${id} control was not found`,
      );
    },
    button(label) {
      return this.find(
        (node) => node.type === "button" && text(node) === label,
        `Expected ${label} button was not found`,
      );
    },
    buttonMatching(pattern, message = `Expected button matching ${pattern} was not found`) {
      return this.find(
        (node) => node.type === "button" && pattern.test(text(node)),
        message,
      );
    },
  };
}

/** "⋯" toggles on the questionnaire library rows. */
function rowActionToggles(harness) {
  return harness.nodes().filter((node) =>
    node.type === "button" && String(node.props["aria-label"] || "").startsWith("Actions for "));
}

function visibleQuestionnaireButton(harness, title) {
  const button = [...walk(harness.tree, { includeCollapsed: false })].find((node) =>
    node.type === "button" && node.props["aria-label"] === `Open questionnaire ${title}`);
  assert.ok(button, `${title} must be visible without expanding a closed questionnaire list`);
  return button;
}

/** Open a library row's "⋯" menu and choose an action (first row by default). */
async function chooseRowAction(harness, label, rowIndex = 0) {
  const toggles = rowActionToggles(harness);
  assert.ok(toggles[rowIndex], "Expected a questionnaire actions menu");
  toggles[rowIndex].props.onClick();
  harness.render();
  await harness.buttonMatching(label).props.onClick();
}

/** A question (or record field) in the follow-up dialog's tree, with everything nested under it. */
function followUpTreeItem(harness, label) {
  return harness.find(
    (node) => node.type === "li" && [].concat(node.props.children).some((child) =>
      React.isValidElement(child) && child.props?.["aria-label"] === `Edit “${label}”`),
    `Expected ${label} in the follow-up dialog`,
  );
}

/** The new layout's sidebar steps in order: `{ number, label, count, button }` (number "" if none). */
function sidebarSections(harness) {
  const navigation = harness.find((node) => node.type === "nav" && node.props["aria-label"] === "Questionnaire sections");
  return [...walk(navigation)]
    .filter((node) => node.props?.["data-testid"] === "sidebar-section")
    .map((button) => {
      const part = (testId) => [...walk(button)].find((node) => node.props?.["data-testid"] === testId);
      return {
        number: part("sidebar-step-number") ? text(part("sidebar-step-number")) : "",
        label: text(part("sidebar-section-label")),
        count: text(part("sidebar-question-count")),
        button,
      };
    });
}

/** Sidebar entries show the client navigation label; the page heading is their tooltip. */
function sidebarHasPageHeading(harness, heading) {
  return harness.nodes().some((node) =>
    typeof node.type === "string" && typeof node.props?.title === "string" &&
    (node.props.title === heading || node.props.title.endsWith(`(page heading: ${heading})`)));
}

/** The open "Delete question" confirmation, or undefined. */
function deleteDialog(harness) {
  return harness.nodes().find((node) => node.props?.["data-testid"] === "delete-question-dialog");
}

/** A button inside the delete confirmation (its own "Delete …" / "Cancel" / "OK"). */
function deleteDialogButton(harness, pattern) {
  const dialog = deleteDialog(harness);
  assert.ok(dialog, "Expected the delete confirmation to be open");
  const button = [...walk(dialog)].find((node) => node.type === "button" && pattern.test(text(node)));
  assert.ok(button, `Expected a ${pattern} button in the delete confirmation`);
  return button;
}

/** Confirm the open delete confirmation. */
function confirmDeletion(harness) {
  deleteDialogButton(harness, /^Delete /).props.onClick();
  harness.render();
}

async function flushEffects(harness) {
  for (const effect of harness.effects.splice(0)) effect();
  await new Promise((resolve) => setImmediate(resolve));
  harness.render();
}

const jsonResponse = (body, status = 200) => ({
  ok: status < 400,
  status,
  text: async () => JSON.stringify(body),
});

function richDefinition() {
  return {
    schemaVersion: 1,
    id: "rich-questionnaire",
    title: "Rich questionnaire",
    version: "2.3.4",
    visaType: "temporary-work",
    visaContexts: ["482"],
    status: "active",
    revision: 7,
    metadata: { definitionFlag: "keep-definition" },
    pages: [
      {
        id: "identity-page-internal",
        title: "Identity details",
        route: "/intake/temporary-work/main-applicant/details",
        sectionKey: "identity_storage_internal",
        completionKey: "temporary-work/main-applicant/details",
        scope: "profile",
        order: 20,
        metadata: {
          renderer: "dynamic",
          profileRole: "main_applicant",
          nested: { retain: true },
        },
        customPageFlag: "keep-page",
        introBlocks: [
          { type: "paragraph", text: "Original introduction." },
          { type: "list", lead: "Please have ready:", items: ["Passport", "Photo"] },
          { type: "callout", text: "Contact us if you need help." },
        ],
        questions: [
          {
            id: "question-internal-id",
            answerKey: "answer_key_internal",
            label: "Original question text?",
            type: "radio",
            required: true,
            description: "Original help text.",
            placeholder: "Original placeholder",
            rows: 6,
            customQuestionFlag: "keep-question",
            metadata: { analyticsName: "identity_question", nested: { retain: true } },
            options: [
              { value: "yes_internal", label: "Yes label", metadata: { retain: 1 } },
              { value: "no_internal", label: "No label", metadata: { retain: 2 } },
            ],
            visibleIf: [
              { field: "eligibility_internal", op: "equals", value: "eligible_internal" },
              { field: "eligibility_internal", op: "notEquals", value: "ineligible_internal" },
            ],
            followUps: [
              {
                id: "follow-up-internal-id",
                answerKey: "follow_up_internal_key",
                label: "Original follow-up text",
                type: "radio",
                required: false,
                description: "Follow-up help",
                placeholder: "Follow-up placeholder",
                rows: 4,
                options: [
                  { value: "follow_up_yes_internal", label: "Follow-up yes", metadata: { retain: 3 } },
                  { value: "follow_up_no_internal", label: "Follow-up no", metadata: { retain: 4 } },
                ],
                visibleIf: [
                  { field: "answer_key_internal", op: "equals", value: "yes_internal" },
                ],
                metadata: { followUpFlag: "keep-follow-up" },
              },
            ],
          },
          {
            id: "eligibility-internal-id",
            answerKey: "eligibility_internal",
            label: "Eligibility source",
            type: "yesNo",
            required: true,
            options: [
              { value: "eligible_internal", label: "Eligible" },
              { value: "ineligible_internal", label: "Not eligible" },
            ],
          },
          {
            id: "records-internal-id",
            answerKey: "records_internal",
            label: "Record question",
            type: "repeater",
            required: false,
            metadata: {
              fields: [
                {
                  id: "record-field-internal-id",
                  answerKey: "record_field_internal",
                  label: "Record field text",
                  type: "select",
                  required: false,
                  description: "Record field help",
                  placeholder: "Record field placeholder",
                  options: [
                    { value: "record_one_internal", label: "Record choice one", metadata: { retain: 5 } },
                    { value: "record_two_internal", label: "Record choice two", metadata: { retain: 6 } },
                  ],
                  visibleIf: [
                    { field: "eligibility_internal", op: "equals", value: "eligible_internal" },
                  ],
                },
              ],
            },
          },
        ],
      },
    ],
  };
}

async function mountBuilder(t, {
  definition = richDefinition(),
  embeddedInMatter = true,
  initialLayout = "current",
  initialView = "editor",
  routes = [],
  confirm = () => true,
  extraDefinitions = [],
} = {}) {
  const originalFetch = globalThis.fetch;
  const originalWindow = globalThis.window;
  const calls = [];
  const replacedUrls = [];
  const storedDefinitions = [definition, ...extraDefinitions];
  registeredQuestionnaireRoutes = routes;
  globalThis.window = {
    addEventListener() {},
    removeEventListener() {},
    confirm,
    location: {
      hash: "",
      pathname: embeddedInMatter ? "/matter/app-123/questionnaire-builder" : "/admin/questionnaires",
      search: `?layout=${initialLayout}${initialView === "list" ? "&view=list" : ""}`,
    },
    history: {
      replaceState(_state, _unused, url) {
        replacedUrls.push(url);
        const next = new URL(url, "https://portal.test");
        globalThis.window.location.pathname = next.pathname;
        globalThis.window.location.search = next.search;
        globalThis.window.location.hash = next.hash;
      },
    },
  };
  globalThis.fetch = async (url, options = {}) => {
    calls.push({ url, options });
    if (url === "/api/questionnaire-definitions" && !options.method) {
      return jsonResponse({ definitions: storedDefinitions });
    }
    if (url === "/api/questionnaire-definitions" && options.method === "POST") {
      const submitted = JSON.parse(options.body);
      const persisted = { ...submitted, revision: 1 };
      storedDefinitions.push(persisted);
      return jsonResponse({ definition: persisted }, 201);
    }
    if (url.startsWith("/api/questionnaire-definitions/") && !options.method) {
      const id = decodeURIComponent(url.slice("/api/questionnaire-definitions/".length));
      const stored = storedDefinitions.find((candidate) => candidate.id === id);
      assert.ok(stored, `Expected ${id} to exist in the questionnaire fixture`);
      return jsonResponse({ definition: stored });
    }
    if (url.startsWith("/api/questionnaire-definitions/") && options.method === "PUT") {
      const id = decodeURIComponent(url.slice("/api/questionnaire-definitions/".length));
      const submitted = JSON.parse(options.body);
      const persisted = { ...submitted, revision: Number(submitted.revision || 0) + 1 };
      const index = storedDefinitions.findIndex((candidate) => candidate.id === id);
      assert.notEqual(index, -1, `Expected ${id} to exist before update`);
      storedDefinitions[index] = persisted;
      return jsonResponse({ definition: persisted });
    }
    if (url.startsWith("/api/questionnaire-definitions/") && options.method === "PATCH") {
      // Mirrors the server: publishing archives the other live questionnaire for the audience.
      const id = decodeURIComponent(url.slice("/api/questionnaire-definitions/".length));
      const patch = JSON.parse(options.body);
      const index = storedDefinitions.findIndex((candidate) => candidate.id === id);
      assert.notEqual(index, -1, `Expected ${id} to exist before update`);
      if (patch.status === "active") {
        storedDefinitions.forEach((candidate, candidateIndex) => {
          if (candidate.status === "active" && candidate.visaType === storedDefinitions[index].visaType) {
            storedDefinitions[candidateIndex] = { ...candidate, status: "archived" };
          }
        });
      }
      storedDefinitions[index] = { ...storedDefinitions[index], ...patch, revision: Number(patch.revision || 0) + 1 };
      return jsonResponse({ definition: storedDefinitions[index] });
    }
    assert.fail(`Unexpected request: ${options.method || "GET"} ${url}`);
  };
  t.after(() => {
    globalThis.fetch = originalFetch;
    globalThis.window = originalWindow;
    registeredQuestionnaireRoutes = [];
  });

  const harness = createHarness(AdminQuestionnaireBuilder, { embeddedInMatter, initialLayout, initialView });
  harness.render();
  await flushEffects(harness);
  return { harness, calls, definition, replacedUrls, storedDefinitions };
}

const questionnaireRoutes = [
  {
    href: "/intake/temporary-work/main-applicant/details",
    title: "Identity details",
  },
  {
    href: "/intake/temporary-work/all-applicants/health",
    title: "Health details",
  },
];

test("Client preview opens with the current unsaved definition and selected applicant", async (t) => {
  const { harness, calls } = await mountBuilder(t, { initialLayout: "proposed" });
  const preview = () => harness.find((node) => node.type === "questionnaire-client-preview");
  harness.find((node) => node.props["data-testid"] === "toggle-client-preview").props.onClick();
  harness.render();
  assert.equal(preview().props.previewPersonId, questionnairePreviewAdmin.PREVIEW_PERSON_IDS["main-applicant"]);
  assert.equal(preview().props.activePage.id, preview().props.definition.pages[0].id);

  // Editing resumes after the modal is closed; the next opening uses the unsaved draft.
  preview().props.onClose();
  harness.render();

  harness.control("Edit Eligibility source").props.onClick();
  harness.render();
  harness.control("inline-label-eligibility-internal-id").props.onChange({ target: { value: "Unsaved preview wording" } });
  harness.render();
  harness.find((node) => node.props["data-testid"] === "toggle-client-preview").props.onClick();
  harness.render();
  assert.equal(preview().props.activePage.questions.find((item) => item.id === "eligibility-internal-id").label, "Unsaved preview wording");
  assert.equal(preview().props.definition.pages[0].questions.find((item) => item.id === "eligibility-internal-id").label, "Unsaved preview wording");
  assert.equal(calls.some(({ options }) => ["POST", "PUT", "PATCH"].includes(options.method)), false);

  preview().props.onPreviewPersonChange(questionnairePreviewAdmin.PREVIEW_PERSON_IDS.children[1]);
  harness.render();
  assert.equal(preview().props.previewPersonId, "preview-child-2");
  preview().props.onClose();
  harness.render();
  assert.equal(harness.nodes().some((node) => node.type === "questionnaire-client-preview"), false);
});

test("embedded live builder exposes editing controls without machine keys", async (t) => {
  const { harness } = await mountBuilder(t, { routes: questionnaireRoutes });

  for (const id of [
    "page-title",
    "page-intro",
    "question-label",
    "question-type",
    "question-description",
    "question-placeholder",
    "follow-up-follow-up-internal-id-label",
    "follow-up-follow-up-internal-id-description",
    "follow-up-follow-up-internal-id-placeholder",
    "follow-up-follow-up-internal-id-option-1-label",
    "follow-up-follow-up-internal-id-option-2-label",
    "follow-up-follow-up-internal-id-condition-question",
    "follow-up-follow-up-internal-id-condition-operator",
    "follow-up-follow-up-internal-id-condition-answer",
    "condition-question",
    "condition-operator",
    "condition-answer",
  ]) {
    assert.ok(harness.maybeControl(id), `${id} should remain editable`);
  }

  for (const id of [
    "questionnaire-title",
    "questionnaire-version",
    "questionnaire-visa-type",
    "questionnaire-contexts",
  ]) {
    assert.ok(harness.maybeControl(id), `${id} should be visible in the embedded builder`);
  }

  for (const id of [
    "questionnaire-id",
    "page-id",
    "page-route",
    "page-section",
    "page-completion",
    "page-scope",
    "question-id",
    "question-key",
    "condition-field",
    "condition-value",
    "Questionnaire JSON",
    "Option 1 value",
  ]) {
    assert.equal(harness.maybeControl(id), undefined, `${id} should be hidden`);
  }

  const renderedText = text(harness.tree);
  assert.equal(
    renderedText.includes("Choose a questionnaire to add or edit pages and questions"),
    false,
    "the questionnaire builder instruction banner should not be rendered",
  );
  assert.ok(
    renderedText.includes("Questionnaire settings · title, visa type and version"),
    "questionnaire settings should be visible",
  );
  for (const label of [
    "Advanced JSON",
  ]) {
    assert.equal(renderedText.includes(label), false, `${label} should be hidden`);
  }

  for (const label of [
    "Required answer",
    "Answer choices",
    "Show this question conditionally",
    "Follow-up wording",
  ]) {
    assert.ok(renderedText.includes(label), `${label} should be available`);
  }

  assert.equal(harness.button("Add questionnaire").props.disabled, false);
  assert.equal(harness.button("Copy as draft").props.disabled, false);
  assert.equal(harness.control("Add page").props.disabled, false);
  assert.equal(harness.control("Delete page").props.disabled, false);
  assert.equal(harness.control("Delete question").props.disabled, false);
  assert.equal(harness.control("Move page up").props.disabled, true, "first page cannot move up");
  assert.equal(harness.control("Move page down").props.disabled, true, "single page cannot move down");
  assert.equal(harness.control("Move question up").props.disabled, true, "first question cannot move up");
  assert.equal(harness.control("Move question down").props.disabled, false, "first question can move down");
  assert.equal(
    harness.control("Delete questionnaire").props.disabled,
    false,
    "the saved questionnaire itself should remain deletable",
  );

  const choiceLabels = harness.nodes().filter((node) =>
    node.type === "input" && ["Yes label", "No label"].includes(node.props.value)
  );
  assert.equal(choiceLabels.length, 2, "answer choice labels should be editable");
  assert.equal(
    harness.nodes().some((node) =>
      node.type === "input" && ["yes_internal", "no_internal"].includes(node.props.value)
    ),
    false,
    "stored answer values must not be exposed in text inputs",
  );
  assert.ok(harness.buttonMatching(/^Add choice$/));
  assert.ok(harness.maybeControl("Delete choice 1"));
  assert.ok(harness.maybeControl("Delete choice 2"));

  const questionCondition = harness.control("condition-question");
  const answerCondition = harness.control("condition-answer");
  const questionChoices = text(questionCondition.props.children);
  const answerChoices = text(answerCondition.props.children);
  assert.ok(questionChoices.includes("Eligibility source"));
  assert.equal(questionChoices.includes("eligibility_internal"), false);
  assert.ok(answerChoices.includes("Eligible"));
  assert.ok(answerChoices.includes("Not eligible"));
  assert.equal(answerChoices.includes("eligible_internal"), false);
  assert.equal(answerChoices.includes("ineligible_internal"), false);

  assert.equal(
    harness.nodes().some((node) =>
      node.type === "p" && ["answer_key_internal", "radio"].includes(text(node))
    ),
    false,
    "machine keys and question types should not be shown as question details",
  );
  for (const machineKey of [
    "answer_key_internal",
    "follow_up_internal_key",
    "eligibility_internal",
    "yes_internal",
    "no_internal",
    "follow_up_yes_internal",
    "follow_up_no_internal",
  ]) {
    assert.equal(renderedText.includes(machineKey), false, `${machineKey} must not be shown to the user`);
  }
  assert.ok(renderedText.includes("Page details"));
  assert.ok(renderedText.includes("Question 1"));

  harness.find(
    (node) => node.type === "button" && text(node).includes("Record question"),
    "Expected the record question selector",
  ).props.onClick();
  harness.render();
  for (const id of [
    "record-record-field-internal-id-label",
    "record-record-field-internal-id-description",
    "record-record-field-internal-id-placeholder",
    "record-record-field-internal-id-option-1-label",
    "record-record-field-internal-id-option-2-label",
    "record-record-field-internal-id-condition-question",
    "record-record-field-internal-id-condition-operator",
    "record-record-field-internal-id-condition-answer",
  ]) {
    assert.ok(harness.maybeControl(id), `${id} should remain editable`);
  }
  assert.ok(text(harness.tree).includes("Record field wording"));
  assert.equal(text(harness.control("record-record-field-internal-id-condition-question").props.children).includes("Eligibility source"), false);
  assert.equal(text(harness.control("record-record-field-internal-id-condition-answer").props.children).includes("Eligible"), false);
  assert.equal(text(harness.tree).includes("record_field_internal"), false);
  assert.equal(text(harness.tree).includes("record_one_internal"), false);
});

test("Copy as draft immediately saves a separate questionnaire without mutating the live source", async (t) => {
  const definition = richDefinition();
  const original = structuredClone(definition);
  const { harness, calls, storedDefinitions } = await mountBuilder(t, {
    definition,
    routes: questionnaireRoutes,
  });

  await harness.button("Copy as draft").props.onClick();
  harness.render();

  assert.equal(harness.control("questionnaire-title").props.value, "Rich questionnaire — Draft");
  assert.ok(text(harness.tree).includes("Draft copy created"));
  assert.equal(harness.maybeControl("questionnaire-id"), undefined, "the generated ID stays hidden");

  const postCall = calls.find(({ url, options }) =>
    url === "/api/questionnaire-definitions" && options.method === "POST"
  );
  assert.ok(postCall, "Copy as draft must persist the copy without a separate Save changes click");
  const submitted = JSON.parse(postCall.options.body);
  assert.equal(submitted.status, "draft");
  assert.equal(submitted.revision, 0);
  assert.notEqual(submitted.id, definition.id);
  assert.match(submitted.id, /^questionnaire-/);
  assert.equal(submitted.title, "Rich questionnaire — Draft");
  assert.deepEqual(submitted.pages, definition.pages);
  assert.deepEqual(definition, original, "copying and saving must not alter the live source object");
  assert.equal(
    calls.some(({ options }) => options.method === "PUT"),
    false,
    "a new test copy must not update the live definition",
  );
  assert.ok(
    storedDefinitions.some((candidate) => candidate.id === definition.id && candidate.status === "active"),
    "the live definition should remain active",
  );
  assert.ok(
    storedDefinitions.some((candidate) => candidate.id === submitted.id && candidate.status === "draft"),
    "the saved test copy should coexist as a draft",
  );
  assert.equal(harness.button("Save changes").props.disabled, true, "the new copy is already saved");

  harness.control("questionnaire-title").props.onChange({ target: { value: "Edited draft" } });
  harness.render();
  await harness.button("Save changes").props.onClick();
  const update = calls.find(({ options }) => options.method === "PUT");
  assert.equal(update.url, `/api/questionnaire-definitions/${submitted.id}`);
  assert.equal(JSON.parse(update.options.body).revision, 1);
  assert.equal(calls.filter(({ options }) => options.method === "POST").length, 1);
});

test("Add questionnaire copies an existing questionnaire into a separate draft", async (t) => {
  const definition = richDefinition();
  const original = structuredClone(definition);
  const { harness, calls, storedDefinitions } = await mountBuilder(t, {
    definition,
    routes: questionnaireRoutes,
  });

  harness.button("Add questionnaire").props.onClick();
  harness.render();
  assert.ok(harness.control("new-questionnaire-source"));
  assert.equal(harness.control("new-questionnaire-source").props.value, `saved:${definition.id}`);
  assert.equal(harness.control("new-questionnaire-visa-type").props.value, "482");
  harness.control("new-questionnaire-name").props.onChange({ target: { value: "Revised 482 questionnaire" } });
  harness.render();

  await harness.button("Create questionnaire").props.onClick();
  harness.render();
  assert.equal(harness.control("questionnaire-title").props.value, "Revised 482 questionnaire");
  assert.ok(text(harness.tree).includes("Working copy created"));
  assert.deepEqual(definition, original);

  const post = calls.find(({ url, options }) => url === "/api/questionnaire-definitions" && options.method === "POST");
  assert.ok(post, "Create questionnaire must save the copy immediately");
  const submitted = JSON.parse(post.options.body);
  assert.notEqual(submitted.id, definition.id);
  assert.equal(submitted.status, "draft");
  assert.equal(submitted.title, "Revised 482 questionnaire");
  assert.deepEqual(submitted.pages, definition.pages);
  assert.equal(storedDefinitions.find((item) => item.id === definition.id).status, "active");
  assert.equal(storedDefinitions.find((item) => item.id === submitted.id).status, "draft");
  assert.equal(harness.button("Save changes").props.disabled, true);
});

test("a saved copy can be copied again, survives reload and can replace the active questionnaire", async (t) => {
  const live = richDefinition();
  const { harness, calls, storedDefinitions } = await mountBuilder(t, {
    definition: live,
    embeddedInMatter: false,
  });

  async function createCopy(builder, title, sourceId) {
    builder.buttonMatching(/^(Add|New) questionnaire$/).props.onClick();
    builder.render();
    builder.control("new-questionnaire-source").props.onChange({ target: { value: `saved:${sourceId}` } });
    builder.control("new-questionnaire-name").props.onChange({ target: { value: title } });
    builder.render();
    await builder.button("Create questionnaire").props.onClick();
    builder.render();
    const saved = storedDefinitions.find((item) => item.title === title);
    assert.ok(saved, "the new questionnaire must already exist on the server");
    await builder.button("All questionnaires").props.onClick();
    builder.render();
    visibleQuestionnaireButton(builder, title);
    await builder.button("Refresh").props.onClick();
    builder.render();
    visibleQuestionnaireButton(builder, title);
    return saved;
  }

  const first = await createCopy(harness, "First copy", live.id);
  const second = await createCopy(harness, "Second copy", first.id);
  assert.notEqual(first.id, second.id);
  assert.deepEqual(second.pages, first.pages);
  assert.equal(calls.filter(({ options }) => options.method === "POST").length, 2);
  assert.equal(storedDefinitions.find((item) => item.id === live.id).status, "active");

  // Remount without the editor's local state, just as on a browser reload.
  const reloaded = createHarness(AdminQuestionnaireBuilder, { embeddedInMatter: false });
  reloaded.render();
  await flushEffects(reloaded);
  assert.equal(reloaded.control("Grid view").props["aria-pressed"], true);
  visibleQuestionnaireButton(reloaded, "Second copy");
  await visibleQuestionnaireButton(reloaded, "First copy").props.onClick();
  reloaded.render();
  assert.equal(text(reloaded.find((node) => node.type === "h1")), "First copy");
  assert.equal(reloaded.button("Save changes").props.disabled, true);
  await reloaded.button("All questionnaires").props.onClick();
  reloaded.render();
  visibleQuestionnaireButton(reloaded, "Second copy");
  reloaded.control("Actions for Second copy").props.onClick();
  reloaded.render();
  await reloaded.button("Make active").props.onClick();
  reloaded.render();

  const activation = calls.find(({ options }) => options.method === "PATCH");
  assert.equal(activation.url, `/api/questionnaire-definitions/${second.id}`);
  assert.deepEqual(JSON.parse(activation.options.body), { status: "active", revision: 1 });
  assert.equal(storedDefinitions.find((item) => item.id === second.id).status, "active");
  assert.equal(storedDefinitions.find((item) => item.id === live.id).status, "archived");
  assert.equal(storedDefinitions.find((item) => item.id === first.id).status, "draft");
});

test("failed copy creation keeps the dialog open for retry and leaves the original active", async (t) => {
  const { harness, storedDefinitions } = await mountBuilder(t);
  const workingFetch = globalThis.fetch;
  globalThis.fetch = async (url, options = {}) => options.method === "POST"
    ? jsonResponse({ error: "Could not save the draft. Please retry." }, 500)
    : workingFetch(url, options);

  harness.button("Add questionnaire").props.onClick();
  harness.render();
  harness.control("new-questionnaire-name").props.onChange({ target: { value: "Retry copy" } });
  harness.render();
  await harness.button("Create questionnaire").props.onClick();
  harness.render();
  assert.equal(harness.control("new-questionnaire-name").props.value, "Retry copy");
  assert.ok(text(harness.tree).includes("Could not save the draft. Please retry."));
  assert.equal(storedDefinitions.length, 1);
  assert.equal(storedDefinitions[0].status, "active");
  assert.equal(harness.button("Create questionnaire").props.disabled, false);

  globalThis.fetch = workingFetch;
  await harness.button("Create questionnaire").props.onClick();
  harness.render();
  assert.equal(harness.maybeControl("new-questionnaire-name"), undefined);
  assert.equal(storedDefinitions.length, 2);
  assert.equal(storedDefinitions[1].title, "Retry copy");
  assert.equal(storedDefinitions[1].status, "draft");
});

test("creating a blank questionnaire saves an empty draft immediately", async (t) => {
  const { harness, storedDefinitions } = await mountBuilder(t);
  harness.button("Add questionnaire").props.onClick();
  harness.render();
  harness.find((node) => node.type === "input" && node.props.type === "radio"
    && node.props.name === "create-mode" && !node.props.checked).props.onChange();
  harness.control("new-questionnaire-name").props.onChange({ target: { value: "Blank draft" } });
  harness.render();
  await harness.button("Create questionnaire").props.onClick();
  harness.render();

  const saved = storedDefinitions.find((item) => item.title === "Blank draft");
  assert.ok(saved, "even an empty questionnaire should be added when Create is clicked");
  assert.equal(saved.status, "draft");
  assert.equal(saved.revision, 1);
  assert.deepEqual(saved.pages, []);
  assert.deepEqual(saved.navigation, { mode: "definition", groups: ["main-applicant"] });
});

test("Add questionnaire is also available in the proposed layout", async (t) => {
  const { harness } = await mountBuilder(t, { initialLayout: "proposed" });
  harness.button("Add questionnaire").props.onClick();
  harness.render();
  assert.ok(harness.control("new-questionnaire-source"));
});

test("a copied test can add and delete registered pages and questions while keeping machine keys hidden", async (t) => {
  const definition = richDefinition();
  const { harness } = await mountBuilder(t, {
    definition,
    routes: questionnaireRoutes,
  });

  await harness.button("Copy as draft").props.onClick();
  harness.render();

  assert.equal(harness.control("Add page").props.disabled, false);
  assert.equal(harness.button("Add question").props.disabled, false);
  assert.equal(harness.control("Delete page").props.disabled, false);
  assert.equal(harness.control("Delete question").props.disabled, false);

  harness.control("Add page").props.onClick();
  harness.render();
  assert.ok(sidebarHasPageHeading(harness, "Health details"), "the added page is listed (under its client label, with its heading as the tooltip)");
  assert.equal(harness.button("Add question").props.disabled, false);

  harness.button("Add question").props.onClick();
  harness.render();
  assert.ok(text(harness.tree).includes("New question"));
  assert.ok(harness.control("question-type"), "draft questions should expose their type control");
  assert.equal(harness.maybeControl("question-id"), undefined);
  assert.equal(harness.maybeControl("question-key"), undefined);
  assert.equal(harness.control("Delete question").props.disabled, false);

  harness.control("Delete question").props.onClick();
  harness.render();
  confirmDeletion(harness);
  assert.equal(text(harness.tree).includes("New question"), false);
  assert.ok(text(harness.tree).includes("No questions on this page."));

  assert.equal(harness.control("Delete page").props.disabled, false);
  await harness.control("Delete page").props.onClick();
  harness.render();
  assert.equal(sidebarHasPageHeading(harness, "Health details"), false);
  assert.ok(text(harness.tree).includes("1 total"));
  assert.equal(definition.pages.length, 1, "draft structure edits must not mutate the live source");
  assert.equal(definition.pages[0].questions.length, 3);
});

test("a live questionnaire can add pages, add questions, edit them, and delete them directly", async (t) => {
  const definition = richDefinition();
  const { harness, calls } = await mountBuilder(t, {
    definition,
    routes: questionnaireRoutes,
  });

  // 1. Add page
  assert.equal(harness.control("Add page").props.disabled, false);
  harness.control("Add page").props.onClick();
  harness.render();
  assert.ok(sidebarHasPageHeading(harness, "Health details"), "the added page is listed (under its client label, with its heading as the tooltip)");
  assert.ok(text(harness.tree).includes("2 total"));

  // 2. Add question to the new page
  assert.equal(harness.button("Add question").props.disabled, false);
  harness.button("Add question").props.onClick();
  harness.render();
  assert.ok(text(harness.tree).includes("New question"));

  // 3. Edit question label and type
  const labelInput = harness.control("question-label");
  labelInput.props.onChange({ target: { value: "Updated Custom Question" } });
  harness.render();
  assert.ok(text(harness.tree).includes("Updated Custom Question"));

  const typeSelect = harness.control("question-type");
  assert.equal(typeSelect.props.disabled, false);
  typeSelect.props.onChange({ target: { value: "textarea" } });
  harness.render();

  // 4. Delete question
  assert.equal(harness.control("Delete question").props.disabled, false);
  harness.control("Delete question").props.onClick();
  harness.render();
  confirmDeletion(harness);
  assert.equal(text(harness.tree).includes("Updated Custom Question"), false);

  // 5. Delete page
  assert.equal(harness.control("Delete page").props.disabled, false);
  await harness.control("Delete page").props.onClick();
  harness.render();
  assert.equal(sidebarHasPageHeading(harness, "Health details"), false);
  assert.ok(text(harness.tree).includes("1 total"));
});

test("previously absent legacy help and placeholder fields are enabled and promote the page before save", async (t) => {
  const definition = richDefinition();
  definition.pages[0].metadata.renderer = "legacy";
  delete definition.pages[0].questions[0].description;
  delete definition.pages[0].questions[0].placeholder;

  const { harness, calls } = await mountBuilder(t, { definition });
  const helpText = harness.control("question-description");
  const placeholder = harness.control("question-placeholder");
  assert.notEqual(helpText.props.disabled, true);
  assert.notEqual(placeholder.props.disabled, true);
  assert.equal(harness.maybeControl("question-id"), undefined, "live machine keys remain hidden");
  assert.equal(harness.maybeControl("question-key"), undefined, "live answer keys remain hidden");

  helpText.props.onChange({ target: { value: "Newly added guidance" } });
  harness.render();
  harness.control("question-placeholder").props.onChange({
    target: { value: "Newly added placeholder" },
  });
  harness.render();

  await harness.button("Save changes").props.onClick();
  const saveCall = calls.find(({ url, options }) =>
    url === `/api/questionnaire-definitions/${definition.id}` && options.method === "PUT"
  );
  assert.ok(saveCall);
  const submitted = JSON.parse(saveCall.options.body);
  assert.equal(submitted.pages[0].metadata.renderer, "dynamic");
  assert.equal(submitted.pages[0].questions[0].description, "Newly added guidance");
  assert.equal(submitted.pages[0].questions[0].placeholder, "Newly added placeholder");
});

test("a draft source question cannot be deleted while another question depends on its answer", async (t) => {
  const definition = richDefinition();
  definition.status = "draft";
  const { harness } = await mountBuilder(t, { definition });

  harness.buttonMatching(/Eligibility source/).props.onClick();
  harness.render();
  assert.equal(harness.control("Delete question").props.disabled, false);

  harness.control("Delete question").props.onClick();
  harness.render();

  // “Original question text?” is its follow-up (it would go too), but a popup field of another
  // question also reads the answer, so deletion is blocked with an explanation and nothing changes.
  const blocked = text(deleteDialog(harness));
  assert.match(blocked, /“Eligibility source” can’t be deleted yet/);
  assert.match(blocked, /controls when this appears:Record field text/);
  assert.match(blocked, /Nothing has been changed/);
  assert.throws(() => deleteDialogButton(harness, /^Delete /), "a blocked deletion offers no Delete button");
  deleteDialogButton(harness, /^OK$/).props.onClick();
  harness.render();
  assert.equal(deleteDialog(harness), undefined);
  assert.ok(text(harness.tree).includes("Original question text?"));
  assert.ok(
    harness.nodes().some((node) =>
      node.type === "button" && text(node).includes("Eligibility source")
    ),
    "the dependency source should remain in the questionnaire",
  );
  assert.equal(harness.maybeControl("question-id"), undefined);
  assert.equal(harness.maybeControl("question-key"), undefined);
});

test("embedded edits serialize hidden choice and condition values while preserving metadata", async (t) => {
  const { harness, calls, definition } = await mountBuilder(t);
  const originalPage = structuredClone(definition.pages[0]);
  const originalQuestion = structuredClone(originalPage.questions[0]);

  harness.control("page-title").props.onChange({ target: { value: "Updated page title" } });
  harness.control("page-intro").props.onChange({ target: { value: "Updated introduction." } });
  harness.control("question-label").props.onChange({ target: { value: "Updated question text?" } });
  harness.control("question-description").props.onChange({ target: { value: "Updated help text." } });
  harness.control("question-placeholder").props.onChange({ target: { value: "Updated placeholder" } });
  harness.render();

  harness.find(
    (node) => node.type === "input" && node.props.value === "Yes label",
    "Expected the first answer choice label input",
  ).props.onChange({ target: { value: "Definitely" } });
  harness.render();
  harness.control("Delete choice 2").props.onClick();
  harness.render();
  harness.button("Add choice").props.onClick();
  harness.render();
  harness.find(
    (node) => node.type === "input" && node.props.value === "Option 2",
    "Expected the newly added answer choice label input",
  ).props.onChange({ target: { value: "Maybe" } });
  harness.render();

  harness.control("condition-question").props.onChange({
    target: { value: "eligibility_internal" },
  });
  harness.render();
  harness.control("condition-answer").props.onChange({
    target: { value: "ineligible_internal" },
  });
  harness.render();

  harness.control("follow-up-follow-up-internal-id-label").props.onChange({
    target: { value: "Updated follow-up text" },
  });
  harness.control("follow-up-follow-up-internal-id-description").props.onChange({
    target: { value: "Updated follow-up help" },
  });
  harness.control("follow-up-follow-up-internal-id-placeholder").props.onChange({
    target: { value: "Updated follow-up placeholder" },
  });
  harness.render();

  await harness.button("Save changes").props.onClick();
  harness.render();
  assert.equal(
    text(harness.tree).includes("Questionnaire saved. Changes are now available to clients."),
    false,
    "saving should not render the questionnaire success banner",
  );

  const saveCall = calls.find(({ url, options }) =>
    url === `/api/questionnaire-definitions/${definition.id}` && options.method === "PUT"
  );
  assert.ok(saveCall, "Expected the edited questionnaire to be saved");
  const payload = JSON.parse(saveCall.options.body);
  const savedPage = payload.pages[0];
  const savedQuestion = savedPage.questions[0];

  assert.equal(savedPage.title, "Updated page title");
  assert.equal(savedPage.introBlocks[0].text, "Updated introduction.");
  assert.equal(savedQuestion.label, "Updated question text?");
  assert.equal(savedQuestion.description, "Updated help text.");
  assert.equal(savedQuestion.placeholder, "Updated placeholder");

  assert.equal(savedQuestion.options.length, 2);
  assert.deepEqual(savedQuestion.options[0], {
    value: "yes_internal",
    label: "Definitely",
    metadata: { retain: 1 },
  });
  assert.equal(
    savedQuestion.options.some((option) => option.value === "no_internal"),
    false,
    "deleting a choice should remove its stored value",
  );
  assert.equal(savedQuestion.options[1].label, "Maybe");
  assert.match(savedQuestion.options[1].value, /^[a-z0-9_]+$/);
  assert.notEqual(savedQuestion.options[1].value, savedQuestion.options[1].label);
  assert.deepEqual(savedQuestion.visibleIf[0], {
    field: "eligibility_internal",
    op: "equals",
    value: "ineligible_internal",
  });
  assert.deepEqual(
    savedQuestion.visibleIf.slice(1),
    originalQuestion.visibleIf.slice(1),
    "additional conditions must remain intact",
  );
  assert.equal(savedQuestion.followUps[0].label, "Updated follow-up text");
  assert.equal(savedQuestion.followUps[0].description, "Updated follow-up help");
  assert.equal(savedQuestion.followUps[0].placeholder, "Updated follow-up placeholder");
  for (const field of ["id", "answerKey", "type", "required", "visibleIf", "metadata"]) {
    assert.deepEqual(
      savedQuestion.followUps[0][field],
      originalQuestion.followUps[0][field],
      `follow-up ${field} must be preserved`,
    );
  }

  assert.deepEqual(
    savedPage.introBlocks.slice(1),
    originalPage.introBlocks.slice(1),
    "non-paragraph introduction blocks must survive a simple intro edit",
  );
  for (const field of [
    "id",
    "route",
    "sectionKey",
    "completionKey",
    "scope",
    "order",
    "metadata",
    "customPageFlag",
  ]) {
    assert.deepEqual(savedPage[field], originalPage[field], `page ${field} must be preserved`);
  }
  for (const field of [
    "id",
    "answerKey",
    "type",
    "required",
    "rows",
    "metadata",
    "customQuestionFlag",
  ]) {
    assert.deepEqual(savedQuestion[field], originalQuestion[field], `question ${field} must be preserved`);
  }
  assert.deepEqual(
    savedPage.questions.slice(1),
    originalPage.questions.slice(1),
    "unselected questions must remain unchanged",
  );
  assert.equal(payload.revision, definition.revision);
  assert.deepEqual(payload.metadata, definition.metadata);
});

test("nested follow-up and record controls save structural edits without exposing their keys", async (t) => {
  const definition = richDefinition();
  definition.id = "nested-legacy-questionnaire";
  definition.pages[0].metadata.renderer = "legacy";
  const originalPageMetadata = structuredClone(definition.pages[0].metadata);
  const { harness, calls } = await mountBuilder(t, { definition });

  harness.control("follow-up-follow-up-internal-id-label").props.onChange({
    target: { value: "Updated nested follow-up" },
  });
  harness.control("follow-up-follow-up-internal-id-option-1-label").props.onChange({
    target: { value: "Updated follow-up choice" },
  });
  harness.control("follow-up-follow-up-internal-id-delete-option-2").props.onClick();
  harness.render();
  harness.control("follow-up-follow-up-internal-id-add-option").props.onClick();
  harness.render();
  harness.find(
    (node) => node.type === "input" && node.props.value === "Option 2",
    "Expected a new follow-up choice",
  ).props.onChange({ target: { value: "New follow-up choice" } });
  harness.control("follow-up-follow-up-internal-id-condition-answer").props.onChange({
    target: { value: "no_internal" },
  });
  harness.render();

  harness.find(
    (node) => node.type === "button" && text(node).includes("Record question"),
    "Expected the record question selector",
  ).props.onClick();
  harness.render();

  harness.control("record-record-field-internal-id-label").props.onChange({
    target: { value: "Updated record field" },
  });
  harness.control("record-record-field-internal-id-option-1-label").props.onChange({
    target: { value: "Updated record choice" },
  });
  assert.equal(
    text(harness.control("record-record-field-internal-id-condition-question")).includes("Eligibility source"),
    false,
    "record conditions must not offer page-level answers that are unavailable inside a row",
  );
  harness.control("record-record-field-internal-id-delete-option-2").props.onClick();
  harness.render();
  harness.control("record-record-field-internal-id-add-option").props.onClick();
  harness.render();
  harness.find(
    (node) => node.type === "input" && node.props.value === "Option 2",
    "Expected a new record choice",
  ).props.onChange({ target: { value: "New record choice" } });
  harness.control("record-record-field-internal-id-condition-answer").props.onChange({
    target: { value: "ineligible_internal" },
  });
  harness.render();

  await harness.button("Save changes").props.onClick();
  const saveCall = calls.find(({ url, options }) =>
    url === "/api/questionnaire-definitions/nested-legacy-questionnaire" && options.method === "PUT"
  );
  assert.ok(saveCall, "Expected nested changes to be saved");
  const payload = JSON.parse(saveCall.options.body);
  const savedPage = payload.pages[0];
  const savedFollowUp = savedPage.questions[0].followUps[0];
  const savedRecordField = savedPage.questions[2].metadata.fields[0];

  assert.equal(savedPage.metadata.renderer, "dynamic");
  assert.deepEqual(savedPage.metadata.nested, originalPageMetadata.nested);
  assert.equal(savedFollowUp.id, "follow-up-internal-id");
  assert.equal(savedFollowUp.answerKey, "follow_up_internal_key");
  assert.equal(savedFollowUp.label, "Updated nested follow-up");
  assert.deepEqual(savedFollowUp.options[0], {
    value: "follow_up_yes_internal",
    label: "Updated follow-up choice",
    metadata: { retain: 3 },
  });
  assert.equal(savedFollowUp.options[1].label, "New follow-up choice");
  assert.match(savedFollowUp.options[1].value, /^choice_[a-z0-9_]+$/);
  assert.deepEqual(savedFollowUp.visibleIf[0], {
    field: "answer_key_internal",
    op: "equals",
    value: "no_internal",
  });

  assert.equal(savedRecordField.id, "record-field-internal-id");
  assert.equal(savedRecordField.answerKey, "record_field_internal");
  assert.equal(savedRecordField.label, "Updated record field");
  assert.deepEqual(savedRecordField.options[0], {
    value: "record_one_internal",
    label: "Updated record choice",
    metadata: { retain: 5 },
  });
  assert.equal(savedRecordField.options[1].label, "New record choice");
  assert.match(savedRecordField.options[1].value, /^choice_[a-z0-9_]+$/);
  assert.deepEqual(savedRecordField.visibleIf[0], {
    field: "eligibility_internal",
    op: "equals",
    value: "ineligible_internal",
  });
});

test("adding an answer choice to a legacy page promotes it to the dynamic renderer", async (t) => {
  const definition = richDefinition();
  definition.id = "legacy-questionnaire";
  definition.pages[0].metadata.renderer = "legacy";
  const originalMetadata = structuredClone(definition.pages[0].metadata);
  const { harness, calls } = await mountBuilder(t, { definition });

  const addChoice = harness.button("Add choice");
  assert.equal(addChoice.props.disabled, false);
  addChoice.props.onClick();
  harness.render();

  const newChoice = harness.find(
    (node) => node.type === "input" && node.props.value === "Option 3",
    "Expected the newly added answer choice label input",
  );
  newChoice.props.onChange({ target: { value: "A third choice" } });
  harness.render();
  assert.equal(harness.maybeControl("question-id"), undefined);
  assert.equal(harness.maybeControl("question-key"), undefined);

  await harness.button("Save changes").props.onClick();
  const saveCall = calls.find(({ url, options }) =>
    url === "/api/questionnaire-definitions/legacy-questionnaire" && options.method === "PUT"
  );
  assert.ok(saveCall, "Expected the structurally edited legacy questionnaire to be saved");
  const savedPage = JSON.parse(saveCall.options.body).pages[0];

  assert.equal(savedPage.metadata.renderer, "dynamic");
  assert.deepEqual(savedPage.metadata.nested, originalMetadata.nested);
  assert.equal(savedPage.metadata.profileRole, originalMetadata.profileRole);
  assert.equal(savedPage.questions.length, definition.pages[0].questions.length);
  const addedChoice = savedPage.questions[0].options.at(-1);
  assert.equal(addedChoice.label, "A third choice");
  assert.ok(addedChoice.value);
  assert.notEqual(addedChoice.value, addedChoice.label);
});

test("editing an existing choice label promotes the page so that field-specific wording is rendered", async (t) => {
  const definition = richDefinition();
  definition.id = "legacy-choice-label-questionnaire";
  definition.pages[0].metadata.renderer = "legacy";
  const { harness, calls } = await mountBuilder(t, { definition });

  const firstChoice = harness.control("Option 1 label");
  firstChoice.props.onChange({ target: { value: "Updated first choice" } });
  harness.render();

  await harness.button("Save changes").props.onClick();
  const saveCall = calls.find(({ url, options }) =>
    url === "/api/questionnaire-definitions/legacy-choice-label-questionnaire"
    && options.method === "PUT"
  );
  assert.ok(saveCall, "Expected the edited choice wording to be saved");
  const savedPage = JSON.parse(saveCall.options.body).pages[0];

  assert.equal(savedPage.metadata.renderer, "dynamic");
  assert.equal(savedPage.questions[0].options[0].value, "yes_internal");
  assert.equal(savedPage.questions[0].options[0].label, "Updated first choice");
});

test("CRM synchronization panel writes metadata.crm without dropping other metadata", async (t) => {
  const definition = richDefinition();
  definition.status = "draft";
  const { harness, calls } = await mountBuilder(t, { definition, embeddedInMatter: false });

  await chooseRowAction(harness, /^(Edit in old layout|Use template in old layout)$/);
  harness.render();
  harness.control("Edit Original question text?").props.onClick();
  harness.render();
  assert.ok(harness.control("crm-mode"), "Expected the CRM synchronization control");
  harness.control("crm-mode").props.onChange({ target: { value: "portal_only" } });
  harness.render();
  await harness.button("Save changes").props.onClick();

  const saveCall = calls.find(({ url, options }) =>
    url === "/api/questionnaire-definitions/rich-questionnaire" && options.method === "PUT"
  );
  assert.ok(saveCall, "Expected CRM mapping to be saved");
  const savedQuestion = JSON.parse(saveCall.options.body).pages[0].questions[0];
  assert.equal(savedQuestion.metadata.crm.mode, "portal_only");
  assert.equal(savedQuestion.metadata.analyticsName, "identity_question");
});

test("the questionnaire library opens from the complete list payload without a duplicate detail request", async (t) => {
  const { calls } = await mountBuilder(t, {
    definition: richDefinition(),
    embeddedInMatter: false,
  });

  assert.deepEqual(
    calls
      .filter(({ options }) => !options.method)
      .map(({ url }) => url),
    ["/api/questionnaire-definitions"],
  );
});

test("the library shows every questionnaire in grid and list views, active first, then drafts and inactive", async (t) => {
  const live = { ...richDefinition(), updatedAt: "2026-12-01T00:00:00Z" };
  const backup = { ...live, id: "backup-482", title: "Older 482", status: "archived", updatedAt: "2026-12-10T00:00:00Z" };
  const employerNomination = { ...live, id: "live-186", title: "Employer Nomination Visa (186)", visaContexts: ["186"], updatedAt: "2026-12-02T00:00:00Z" };
  const olderDraft = { ...live, id: "draft-482-old", title: "A saved 482 copy", status: "draft" };
  const newerDraft = { ...live, id: "draft-482-new", title: "Z revised 482 copy", status: "draft", updatedAt: "2026-12-09T00:00:00Z" };
  const { harness, replacedUrls } = await mountBuilder(t, {
    definition: live,
    initialLayout: "proposed",
    initialView: "list",
    extraDefinitions: [backup, olderDraft, employerNomination, newerDraft],
  });

  const items = () => harness.nodes().filter((node) => node.props?.["data-questionnaire-id"]);
  const listedIds = () => items().map((node) => node.props["data-questionnaire-id"]);
  const expectedIds = [employerNomination.id, live.id, newerDraft.id, olderDraft.id, backup.id];
  assert.equal(harness.control("Grid view").props["aria-pressed"], true, "grid is the initial view");
  assert.equal(harness.control("List view").props["aria-pressed"], false);
  assert.deepEqual(listedIds(), expectedIds);
  assert.ok(items().every((node) => node.props["data-testid"] === "questionnaire-card"));
  assert.ok(text(harness.tree).includes("5 questionnaires"));
  assert.equal(harness.nodes().some((node) => node.type === "details"), false, "no questionnaire is behind a disclosure");
  for (const item of [live, backup, employerNomination, olderDraft, newerDraft]) visibleQuestionnaireButton(harness, item.title);

  harness.control("List view").props.onClick();
  harness.render();
  assert.equal(harness.control("List view").props["aria-pressed"], true);
  assert.ok(items().every((node) => node.props["data-testid"] === "questionnaire-row"));
  assert.deepEqual(listedIds(), expectedIds);
  harness.control("Search questionnaires").props.onChange({ target: { value: "482" } });
  harness.render();
  assert.deepEqual(listedIds(), expectedIds.slice(1));
  harness.control("Grid view").props.onClick();
  harness.render();
  assert.equal(harness.control("Search questionnaires").props.value, "482", "switching views keeps the search");
  assert.deepEqual(listedIds(), expectedIds.slice(1));
  harness.control("Search questionnaires").props.onChange({ target: { value: "no questionnaire matches" } });
  harness.render();
  assert.ok(text(harness.tree).includes("No matching questionnaires"));
  assert.equal(items().length, 0);
  harness.control("Search questionnaires").props.onChange({ target: { value: "" } });
  harness.render();
  harness.control("List view").props.onClick();
  harness.render();
  await harness.button("Refresh").props.onClick();
  harness.render();
  assert.equal(harness.control("List view").props["aria-pressed"], true, "refresh preserves the chosen view");
  assert.deepEqual(listedIds(), expectedIds);

  harness.control(`Actions for ${newerDraft.title}`).props.onClick();
  harness.render();
  assert.ok(harness.button("Make active"), "draft actions are available in list view");
  harness.control("Grid view").props.onClick();
  harness.render();
  assert.equal(harness.nodes().some((node) => node.props?.role === "menu"), false, "switching views closes the action menu");
  harness.control("List view").props.onClick();
  harness.render();
  await visibleQuestionnaireButton(harness, live.title).props.onClick();
  harness.render();
  assert.equal(replacedUrls.at(-1), "/matter/app-123/questionnaire-builder?layout=proposed");
  assert.equal(harness.button("Current layout").props["aria-pressed"], true);

  for (const layout of ["Current layout", "Old layout"]) {
    if (layout === "Old layout") {
      harness.button(layout).props.onClick();
      harness.render();
    }
    const footer = harness.find((node) => node.props?.["aria-label"] === "Questionnaire changes");
    const saveButtons = harness.nodes().filter((node) => node.type === "button" && text(node) === "Save changes");
    assert.equal(saveButtons.length, 1, `${layout} has one save control`);
    assert.ok([...walk(footer)].some((node) => node.type === "button" && text(node) === "Save changes"), `${layout} keeps save in the bottom action bar`);
    assert.ok([...walk(footer)].some((node) => node.type === "button" && text(node) === "Cancel changes"));
  }
  await harness.button("Visa questionnaires").props.onClick();
  harness.render();
  assert.equal(harness.control("List view").props["aria-pressed"], true, "returning from the editor preserves the chosen view");
  assert.deepEqual(listedIds(), expectedIds);
});

test("the library retains every saved questionnaire even when active records share an audience", async (t) => {
  const olderActive = { ...richDefinition(), id: "older-active", title: "Earlier active questionnaire", updatedAt: "2026-12-01T00:00:00Z" };
  const newerActive = { ...richDefinition(), id: "newer-active", title: "Later active questionnaire", updatedAt: "2026-12-02T00:00:00Z" };
  const { harness } = await mountBuilder(t, { definition: olderActive, extraDefinitions: [newerActive], embeddedInMatter: false });
  for (const item of [olderActive, newerActive]) visibleQuestionnaireButton(harness, item.title);
  assert.deepEqual(harness.nodes().filter((node) => node.props?.["data-questionnaire-id"]).map((node) => node.props["data-questionnaire-id"]), [newerActive.id, olderActive.id]);
});

test("the current questionnaire layout can be switched to the old layout", async (t) => {
  const { harness, replacedUrls } = await mountBuilder(t, {
    embeddedInMatter: false,
    routes: questionnaireRoutes,
  });

  await chooseRowAction(harness, /^(Edit|Use template)$/);
  harness.render();

  assert.equal(harness.button("Current layout").props["aria-pressed"], true);
  assert.equal(replacedUrls.at(-1), "/admin/questionnaires?layout=proposed");
  assert.ok(text(harness.tree).includes("1 section"));
  assert.equal(
    harness.maybeControl("questionnaire-page-group"),
    undefined,
    "the client-style stepper should replace the current group dropdown only in the proposed view"
  );

  harness.button("Old layout").props.onClick();
  harness.render();

  assert.equal(harness.button("Old layout").props["aria-pressed"], true);
  assert.equal(replacedUrls.at(-1), "/admin/questionnaires?layout=current");
  assert.ok(
    harness.control("questionnaire-page-group"),
    "the existing questionnaire group dropdown should remain available in the current view"
  );
});

test("the matter builder switches between its visa grid and both layouts", async (t) => {
  const { harness, replacedUrls } = await mountBuilder(t, { routes: questionnaireRoutes });

  assert.ok(harness.control("embedded-questionnaire-page-group"));
  harness.button("Current layout").props.onClick();
  harness.render();

  assert.equal(replacedUrls.at(-1), "/matter/app-123/questionnaire-builder?layout=proposed");
  assert.equal(harness.maybeControl("embedded-questionnaire-page-group"), undefined);

  await harness.button("Visa questionnaires").props.onClick();
  harness.render();

  assert.equal(replacedUrls.at(-1), "/matter/app-123/questionnaire-builder?layout=proposed&view=list");
  assert.ok(rowActionToggles(harness).length, "Expected the questionnaire list with row actions");
  assert.ok(harness.find((node) => node.type === "section" && node.props?.["aria-label"] === "Questionnaires"));
  assert.equal(harness.maybeControl("embedded-questionnaire-page-group"), undefined);

  await chooseRowAction(harness, /^(Edit|Use template)$/);
  harness.render();
  assert.equal(replacedUrls.at(-1), "/matter/app-123/questionnaire-builder?layout=proposed");
  assert.equal(harness.button("Current layout").props["aria-pressed"], true);

  harness.button("Old layout").props.onClick();
  harness.render();
  await harness.button("Visa questionnaires").props.onClick();
  harness.render();
  assert.equal(replacedUrls.at(-1), "/matter/app-123/questionnaire-builder?layout=current&view=list");
  assert.ok(rowActionToggles(harness).length, "Expected the questionnaire list with row actions");
  await chooseRowAction(harness, /^(Edit in old layout|Use template in old layout)$/);
  harness.render();
  assert.equal(replacedUrls.at(-1), "/matter/app-123/questionnaire-builder?layout=current");
  assert.ok(harness.control("embedded-questionnaire-page-group"));
});

test("a matter questionnaire list link opens the list directly", async (t) => {
  const { harness } = await mountBuilder(t, { initialLayout: "proposed", initialView: "list" });
  assert.ok(rowActionToggles(harness).length, "Expected the questionnaire list with row actions");
  assert.ok(harness.find((node) => node.type === "section" && node.props?.["aria-label"] === "Questionnaires"));
});

test("creating a questionnaire from the matter list returns to the selected editor layout", async (t) => {
  const { harness, replacedUrls } = await mountBuilder(t, {
    initialLayout: "proposed",
    initialView: "list",
  });
  harness.button("Add questionnaire").props.onClick();
  harness.render();
  assert.ok(harness.control("new-questionnaire-source"));
  await harness.button("Create questionnaire").props.onClick();
  harness.render();

  assert.equal(harness.button("Current layout").props["aria-pressed"], true);
  assert.equal(replacedUrls.at(-1), "/matter/app-123/questionnaire-builder?layout=proposed");
});

test("returning to the list keeps unsaved changes when discard is cancelled", async (t) => {
  const { harness, replacedUrls } = await mountBuilder(t, { confirm: () => false });
  harness.button("Current layout").props.onClick();
  harness.render();
  harness.control("Edit section title and description").props.onClick();
  harness.render();
  harness.control("proposed-page-intro").props.onChange({ target: { value: "Unsaved description " } });
  harness.render();
  harness.button("Visa questionnaires").props.onClick();
  harness.render();

  assert.equal(harness.button("Current layout").props["aria-pressed"], true);
  assert.equal(harness.control("proposed-page-intro").props.value, "Unsaved description ");
  assert.equal(replacedUrls.at(-1), "/matter/app-123/questionnaire-builder?layout=proposed");
});

test("the proposed section description keeps spaces while typing", async (t) => {
  const { harness, calls } = await mountBuilder(t, { routes: questionnaireRoutes });
  harness.button("Current layout").props.onClick();
  harness.render();
  harness.control("Edit section title and description").props.onClick();
  harness.render();

  const original = harness.control("proposed-page-intro").props.value;
  harness.control("proposed-page-intro").props.onChange({ target: { value: `${original} new ` } });
  harness.render();
  assert.equal(harness.control("proposed-page-intro").props.value, `${original} new `);
  harness.control("proposed-page-intro").props.onChange({ target: { value: `${original} new words` } });
  harness.render();
  assert.equal(harness.control("proposed-page-intro").props.value, `${original} new words`);

  await harness.button("Save changes").props.onClick();
  const saved = calls.find(({ options }) => options.method === "PUT");
  assert.ok(saved);
  assert.equal(JSON.parse(saved.options.body).pages[0].introBlocks[0].text, `${original} new words`);
});

test("the proposed layout edits Getting Started and Included Applicants workflow copy", async (t) => {
  const workflowDefinition = {
    schemaVersion: 1,
    id: "workflow-questionnaire",
    title: "Workflow questionnaire",
    version: "1.0.0",
    visaType: "temporary-work",
    visaContexts: ["482"],
    status: "active",
    revision: 1,
    pages: getQuestionnaireWorkflowPages("temporary-work").map((page, index) => ({
      ...page,
      order: (index + 1) * 10,
    })),
  };
  const { harness, calls } = await mountBuilder(t, {
    definition: workflowDefinition,
    embeddedInMatter: false,
    routes: [
      { href: "/intake/temporary-work/start", title: "Getting Started" },
      { href: "/intake/temporary-work/profile", title: "Included Applicants" },
    ],
  });

  await chooseRowAction(harness, /^(Edit|Use template)$/);
  harness.render();
  harness.control("Edit section title and description").props.onClick();
  harness.render();
  harness.control("workflow-intro-0").props.onChange({ target: { value: "Updated welcome copy." } });
  harness.render();
  assert.equal(harness.control("workflow-intro-0").props.value, "Updated welcome copy.");

  harness.buttonMatching(/Included Applicants/).props.onClick();
  harness.render();
  harness.control("Edit section title and description").props.onClick();
  harness.render();
  harness.control("workflow-list-5-item-0").props.onChange({ target: { value: "Primary visa applicant" } });
  harness.render();
  assert.equal(harness.control("workflow-list-5-item-0").props.value, "Primary visa applicant");

  await harness.button("Save changes").props.onClick();
  const saveCall = calls.find(({ url, options }) =>
    url === "/api/questionnaire-definitions/workflow-questionnaire" && options.method === "PUT"
  );
  assert.ok(saveCall);
  const saved = JSON.parse(saveCall.options.body);
  assert.equal(saved.pages[0].introBlocks[0].text, "Updated welcome copy.");
  assert.equal(saved.pages[1].introBlocks[5].items[0], "Primary visa applicant");
});

test("the proposed layout nests the composite Other Family page under Main Applicant", async (t) => {
  const [start, profile, otherFamily] = getQuestionnaireWorkflowPages("temporary-work");
  const mainPages = ["Details", "Other Names", "Identity", "Contact Details", "Employment"].map((title, index) => ({
    id: `main-${index}`,
    route: `/intake/temporary-work/main-applicant/${title === "Other Names" ? "other" : title.toLowerCase().replaceAll(" ", "-")}`,
    title,
    sectionKey: `main_${index}`,
    completionKey: `temporary-work/main-applicant/${index}`,
    scope: "profile",
    order: (index + 3) * 10,
    introBlocks: [],
    questions: [],
    metadata: { renderer: "legacy", profileRole: "main_applicant" },
  }));
  const technicalPages = ["Details", "Passport", "Identity Documents", "Other Names", "Citizenship", "Health"].map((title, index) => ({
    id: `other-family-technical-${index}`,
    route: `/intake/temporary-work/non-migrating/member-profile/${index}`,
    title,
    sectionKey: `other_family_${index}`,
    completionKey: `temporary-work/non-migrating/member-profile/${index}`,
    scope: "profile",
    order: (index + 9) * 10,
    introBlocks: [],
    questions: [],
    metadata: { renderer: "legacy", profileRole: "non_migrating", adminHiddenInProposed: true },
  }));
  const definition = {
    schemaVersion: 1,
    id: "nested-other-family-questionnaire",
    title: "Nested Other Family questionnaire",
    version: "1.0.0",
    visaType: "temporary-work",
    visaContexts: ["482"],
    status: "active",
    revision: 1,
    pages: [start, profile, ...mainPages, otherFamily, ...technicalPages].map((page, index) => ({ ...page, order: (index + 1) * 10 })),
  };
  const { harness } = await mountBuilder(t, { definition, embeddedInMatter: false });

  await chooseRowAction(harness, /^(Edit|Use template)$/);
  harness.render();

  const navigation = harness.find((node) => node.type === "nav" && node.props["aria-label"] === "Questionnaire sections");
  const navigationText = text(navigation);
  // As in the client: Other Family is a numbered step of Main Applicant, after Contact Details.
  assert.ok(navigationText.includes("Main Applicant"));
  assert.deepEqual(sidebarSections(harness).map(({ number, label }) => `${number} ${label}`), [
    "1 Getting Started", "2 Included Applicants",
    "3 Details", "4 Other Names", "5 Identity", "6 Contact Details", "7 Other Family", "8 Employment",
  ], "technical member pages are hidden from the new layout and take no numbers");

  harness.buttonMatching(/Other Family/).props.onClick();
  harness.render();
  assert.equal(text(harness.find((node) => node.props?.["data-testid"] === "portal-section-title")), "Other Family");
  // The member list is a follow-up of the Yes/No question: summarised under it, not stacked.
  const summary = harness.find((node) => node.props?.["data-testid"] === "follow-up-summary");
  assert.match(text(summary), /If “Yes”→Other family members/);

  harness.control("Edit follow-up Other family members").props.onClick();
  harness.render();
  assert.ok(harness.find((node) => node.props?.["data-testid"] === "follow-up-dialog"));
  const passportTrigger = followUpTreeItem(harness, "Does this person have a current passport?");
  assert.match(text(passportTrigger), /If “Yes”.*Family Name.*Given Names.*Sex.*Date of Birth/, "passport details should be nested under their Yes trigger");
  assert.equal(
    harness.button("Add field for “Yes”").props.disabled,
    true,
    "the original client form keeps its structure locked",
  );
});

test("the proposed layout supports pencil editing and inserts a question between client fields", async (t) => {
  const { harness, calls } = await mountBuilder(t, {
    definition: richDefinition(),
    embeddedInMatter: false,
  });

  await chooseRowAction(harness, /^(Edit|Use template)$/);
  harness.render();

  assert.ok(harness.find((node) => node.props?.["data-testid"] === "portal-style-builder"));
  harness.control("Edit section title and description").props.onClick();
  harness.render();
  harness.control("proposed-page-title").props.onChange({ target: { value: "Client-style identity details" } });
  harness.render();
  assert.ok(text(harness.tree).includes("Client-style identity details"));

  harness.control("Edit Eligibility source").props.onClick();
  harness.render();
  const inlineTitle = harness.control("inline-label-eligibility-internal-id");
  inlineTitle.props.onChange({ target: { value: "Are you eligible?" } });
  harness.render();
  assert.ok(harness.control("Edit Are you eligible?"), "Expected the portal preview to update immediately");

  const insertControl = harness.control("Add content after Are you eligible?");
  assert.match(insertControl.props.className, /group-hover\/insert:opacity-100/);
  assert.equal(text(insertControl), "Add content here");
  insertControl.props.onClick();
  harness.render();
  harness.button("Question").props.onClick();
  harness.render();
  // Creating a question opens the same "Question and follow-ups" dialog as editing one.
  assert.ok(harness.find((node) => node.props?.["data-testid"] === "follow-up-dialog"));
  harness.button("Keep question").props.onClick();
  harness.render();

  await harness.button("Save changes").props.onClick();
  const saveCall = calls.find(({ url, options }) =>
    url === "/api/questionnaire-definitions/rich-questionnaire" && options.method === "PUT"
  );
  assert.ok(saveCall, "Expected the portal-style builder changes to be saved");
  const savedPage = JSON.parse(saveCall.options.body).pages[0];
  assert.equal(savedPage.title, "Client-style identity details");
  assert.deepEqual(
    savedPage.questions.map((question) => question.label),
    ["Original question text?", "Are you eligible?", "New question", "Record question"],
  );
});

test("the proposed layout exposes visible question and sidebar section creation controls", async (t) => {
  const { harness, calls } = await mountBuilder(t, {
    definition: richDefinition(),
    embeddedInMatter: false,
    routes: [
      ...questionnaireRoutes,
      { href: "/intake/temporary-work/main-applicant/other", title: "Other names" },
    ],
  });

  await chooseRowAction(harness, /^(Edit|Use template)$/);
  harness.render();

  const proposedShell = harness.find((node) =>
    typeof node.props?.className === "string" && node.props.className.includes("questionnaire-proposed-portal")
  );
  assert.match(proposedShell.props.className, /font-normal/);
  assert.match(proposedShell.props.className, /lg:grid-cols-\[320px_minmax\(0,1fr\)\]/);
  const proposedTitle = harness.find((node) => node.props?.["data-testid"] === "portal-section-title");
  assert.match(proposedTitle.props.className, /text-2xl/);
  assert.match(proposedTitle.props.className, /font-semibold/);

  harness.button("Add question").props.onClick();
  harness.render();
  const textPreview = harness.find((node) => node.props?.["data-testid"] === "portal-text-input-preview");
  for (const token of ["h-11", "rounded-md", "border-2", "bg-[#E9F0FE]", "text-base", "md:text-sm"]) {
    assert.ok(textPreview.props.className.includes(token), `Expected Client Portal field token ${token}`);
  }
  const questionType = harness.find((node) =>
    node.type === "select" && String(node.props.id || "").startsWith("inline-type-")
  );
  assert.ok(text(questionType).includes("Repeating list / records"));
  questionType.props.onChange({ target: { value: "radio" } });
  harness.render();
  harness.button("Add choice").props.onClick();
  harness.render();
  assert.ok(harness.control("Inline option 3"), "Expected a new radio option to be editable");

  harness.button("Add question").props.onClick();
  harness.render();
  const repeaterType = harness.find((node) =>
    node.type === "select" && String(node.props.id || "").startsWith("inline-type-")
  );
  repeaterType.props.onChange({ target: { value: "repeater" } });
  harness.render();

  // "Add section here" now opens the new-section dialog; a shipped Client Portal page is still one of its choices.
  harness.button("Add section here").props.onClick();
  harness.render();
  const sectionDialog = harness.find((node) => typeof node.type === "function" && node.type.name === "NewSectionDialog", "Expected the new-section dialog");
  assert.equal(sectionDialog.props.initialGroup, "main-applicant");
  assert.ok(sectionDialog.props.builtInOptions.some((option) => option.href === "/intake/temporary-work/main-applicant/other"));
  await sectionDialog.props.onCreate({ groupKey: "main-applicant", builtInHref: "/intake/temporary-work/main-applicant/other" });
  harness.render();
  assert.equal(harness.control("proposed-page-route").props.value, "/intake/temporary-work/main-applicant/other");

  await harness.button("Save changes").props.onClick();
  const saveCall = calls.find(({ url, options }) =>
    url === "/api/questionnaire-definitions/rich-questionnaire" && options.method === "PUT"
  );
  assert.ok(saveCall, "Expected visible creation controls to save through the existing API");
  const saved = JSON.parse(saveCall.options.body);
  const addedRadio = saved.pages[0].questions.at(-2);
  const addedRepeater = saved.pages[0].questions.at(-1);
  assert.equal(addedRadio.type, "radio");
  assert.equal(addedRadio.options.length, 3);
  assert.equal(addedRepeater.type, "repeater");
  assert.equal(addedRepeater.metadata.collection, "array");
  assert.equal(addedRepeater.metadata.fields.length, 1);
  assert.equal(saved.pages[1].route, "/intake/temporary-work/main-applicant/other");
});

const followUpDialogOf = (harness) => harness.nodes().find((node) => node.props?.["data-testid"] === "follow-up-dialog");

test("a newly added question can be discarded from the dialog without leaving a placeholder", async (t) => {
  const { harness, calls } = await mountBuilder(t, {
    definition: richDefinition(),
    embeddedInMatter: false,
  });

  await chooseRowAction(harness, /^(Edit|Use template)$/);
  harness.render();
  harness.button("Add question").props.onClick();
  harness.render();
  assert.ok(followUpDialogOf(harness), "Expected the new question to open the dialog");
  assert.ok(harness.maybeControl("Edit “New question”"), "Expected the new question in the dialog tree");

  harness.button("Discard new question").props.onClick();
  harness.render();

  assert.equal(followUpDialogOf(harness), undefined);
  assert.equal(harness.maybeControl("Edit New question"), undefined);

  await harness.button("Save changes").props.onClick();
  const saveCall = calls.find(({ url, options }) =>
    url === "/api/questionnaire-definitions/rich-questionnaire" && options.method === "PUT"
  );
  const savedPage = JSON.parse(saveCall.options.body).pages[0];
  assert.deepEqual(
    savedPage.questions.map((question) => question.label),
    ["Original question text?", "Eligibility source", "Record question"],
  );
});

test("closing an untouched new question discards it; closing an edited one asks first", async (t) => {
  const prompts = [];
  let answer = false;
  const { harness } = await mountBuilder(t, {
    definition: richDefinition(),
    embeddedInMatter: false,
    confirm: (message) => { prompts.push(message); return answer; },
  });
  await chooseRowAction(harness, /^(Edit|Use template)$/);
  harness.render();

  harness.button("Add question").props.onClick();
  harness.render();
  await harness.buttonMatching(/^Close\s*$/).props.onClick();
  harness.render();
  assert.equal(followUpDialogOf(harness), undefined);
  assert.equal(harness.maybeControl("Edit New question"), undefined, "untouched question is removed silently");
  assert.equal(prompts.length, 0);

  harness.button("Add question").props.onClick();
  harness.render();
  const label = harness.find((node) => node.type === "textarea" && /^inline-label-question-/.test(node.props.id || ""));
  label.props.onChange({ target: { value: "Kept unless discarded" } });
  harness.render();
  await harness.buttonMatching(/^Close\s*$/).props.onClick();
  harness.render();
  assert.match(prompts.at(-1), /Discard this new question/);
  assert.ok(followUpDialogOf(harness), "declining keeps the dialog open");
  answer = true;
  await harness.buttonMatching(/^Close\s*$/).props.onClick();
  harness.render();
  assert.equal(followUpDialogOf(harness), undefined);
  assert.equal(harness.maybeControl("Edit Kept unless discarded"), undefined);
});

test("a question can be created with a follow-up in the dialog and saved as a draft", async (t) => {
  const { harness, calls } = await openOtherPersonalDetails(t);

  harness.button("Add question").props.onClick();
  harness.render();
  const label = harness.find((node) => node.type === "textarea" && /^inline-label-question-/.test(node.props.id || ""));
  label.props.onChange({ target: { value: "Do you have a nickname?" } });
  harness.render();
  harness.find((node) => node.type === "select" && String(node.props.id || "").startsWith("inline-type-"))
    .props.onChange({ target: { value: "yesNo" } });
  harness.render();

  harness.button("Add question for “Yes”").props.onClick();
  harness.render();
  harness.find((node) => node.type === "textarea" && /^inline-label-question-/.test(node.props.id || ""))
    .props.onChange({ target: { value: "What is it?" } });
  harness.render();
  assert.match(text(followUpTreeItem(harness, "Do you have a nickname?")), /If “Yes”What is it\?/);

  harness.button("Keep question").props.onClick();
  harness.render();
  assert.equal(followUpDialogOf(harness), undefined);

  await harness.button("Save changes").props.onClick();
  const questions = savedQuestionnairePage(calls).questions;
  const trigger = questions.find((question) => question.label === "Do you have a nickname?");
  const followUp = questions.find((question) => question.label === "What is it?");
  assert.equal(trigger.type, "yesNo");
  assert.deepEqual(followUp.visibleIf, [{ field: trigger.answerKey, op: "equals", value: "yes" }]);
  assert.equal(questions.indexOf(followUp), questions.indexOf(trigger) + 1, "follow-up stays directly after its trigger");
});

test("the dialog's Add question button adds several standalone questions next to conditional follow-ups", async (t) => {
  const { harness, calls } = await openOtherPersonalDetails(t);
  const setLabel = (value) => {
    harness.find((node) => node.type === "textarea" && /^inline-label-question-/.test(node.props.id || ""))
      .props.onChange({ target: { value } });
    harness.render();
  };
  const dialogAddQuestion = () => {
    const holder = harness.find((node) => node.props?.["data-testid"] === "add-standalone-question");
    return [...walk(holder)].find((node) => node.type === "button");
  };

  harness.button("Add question").props.onClick();
  harness.render();
  setLabel("Standalone A");
  harness.find((node) => node.type === "select" && String(node.props.id || "").startsWith("inline-type-"))
    .props.onChange({ target: { value: "yesNo" } });
  harness.render();
  harness.button("Add question for “Yes”").props.onClick();
  harness.render();
  setLabel("Only if A is yes");

  dialogAddQuestion().props.onClick();
  harness.render();
  setLabel("Standalone B");
  dialogAddQuestion().props.onClick();
  harness.render();
  setLabel("Standalone C");

  // All three groups are listed; switching back to the first keeps the others.
  harness.control("Edit “Standalone A”").props.onClick();
  harness.render();
  assert.match(text(followUpTreeItem(harness, "Standalone A")), /If “Yes”Only if A is yes/);
  harness.control("Edit “Standalone B”");
  harness.control("Edit “Standalone C”");

  harness.button("Keep question").props.onClick();
  harness.render();
  assert.equal(followUpDialogOf(harness), undefined);

  await harness.button("Save changes").props.onClick();
  const questions = savedQuestionnairePage(calls).questions;
  const byLabel = (label) => questions.find((question) => question.label === label);
  const a = byLabel("Standalone A");
  assert.deepEqual(byLabel("Only if A is yes").visibleIf, [{ field: a.answerKey, op: "equals", value: "yes" }]);
  assert.ok(!byLabel("Standalone B").visibleIf?.length, "standalone question has no display rule");
  assert.ok(!byLabel("Standalone C").visibleIf?.length, "standalone question has no display rule");
  const order = ["Standalone A", "Only if A is yes", "Standalone B", "Standalone C"].map((label) => questions.indexOf(byLabel(label)));
  assert.deepEqual(order, [order[0], order[0] + 1, order[0] + 2, order[0] + 3]);
  assert.equal(questions.filter((question) => question.label === "New question").length, 0, "no placeholder is left behind");
});

test("discarding one new standalone question keeps the others", async (t) => {
  const { harness } = await openOtherPersonalDetails(t);
  harness.button("Add question").props.onClick();
  harness.render();
  const holder = () => harness.find((node) => node.props?.["data-testid"] === "add-standalone-question");
  [...walk(holder())].find((node) => node.type === "button").props.onClick();
  harness.render();
  harness.find((node) => node.type === "textarea" && /^inline-label-question-/.test(node.props.id || ""))
    .props.onChange({ target: { value: "Second one" } });
  harness.render();
  assert.ok(harness.maybeControl("Edit “New question”"));
  harness.control("Edit “New question”").props.onClick();
  harness.render();
  await harness.button("Discard new question").props.onClick();
  harness.render();
  assert.ok(followUpDialogOf(harness), "the dialog stays open on the remaining question");
  assert.equal(harness.maybeControl("Edit “New question”"), undefined);
  assert.ok(harness.maybeControl("Edit “Second one”"));
});

test("editing a question that has no follow-ups opens the dialog and keeps its ids", async (t) => {
  const { harness, calls } = await openOtherPersonalDetails(t);

  harness.control("Edit Is your name spelt differently anywhere?").props.onClick();
  harness.render();
  assert.ok(followUpDialogOf(harness), "every question edits in the dialog");
  assert.equal(harness.maybeControl("Keep question"), undefined, "an existing question has no discard step");
  harness.find((node) => node.type === "textarea" && node.props.id === "inline-label-other_spelling")
    .props.onChange({ target: { value: "Is your name spelt another way?" } });
  harness.render();
  harness.button("Done").props.onClick();
  harness.render();
  assert.equal(followUpDialogOf(harness), undefined);

  await harness.button("Save changes").props.onClick();
  const edited = savedQuestionnairePage(calls).questions.find((question) => question.id === "other_spelling");
  assert.equal(edited.label, "Is your name spelt another way?");
  assert.equal(edited.answerKey, "other_spelling");
});

test("a question without fixed answers can reveal a follow-up through a display rule", async (t) => {
  const { harness, calls } = await openOtherPersonalDetails(t);

  harness.control("Edit Do you use a Chinese Commercial Code?").props.onClick();
  harness.render();
  harness.control("Edit “Chinese Commercial Code”").props.onClick();
  harness.render();
  harness.button("Add question shown by a rule").props.onClick();
  harness.render();
  harness.find((node) => node.type === "textarea" && /^inline-label-question-/.test(node.props.id || ""))
    .props.onChange({ target: { value: "Why this code?" } });
  harness.render();

  harness.control("Rule").props.onChange({ target: { value: "equals" } });
  harness.render();
  harness.control("Answer").props.onChange({ target: { value: "ABC" } });
  harness.render();
  harness.button("Done").props.onClick();
  harness.render();

  await harness.button("Save changes").props.onClick();
  const followUp = savedQuestionnairePage(calls).questions.find((question) => question.label === "Why this code?");
  assert.deepEqual(followUp.visibleIf, [{ field: "chinese_code", op: "equals", value: "ABC" }]);
});

test("the questionnaire list row menu reactivates an inactive questionnaire and makes the active one inactive", async (t) => {
  const live = { ...richDefinition(), id: "live-482", title: "Live 482", status: "active", revision: 3 };
  const backup = { ...richDefinition(), id: "backup-482", title: "Inactive 482", status: "archived", revision: 2 };
  const confirmations = [];
  const { harness, calls, storedDefinitions } = await mountBuilder(t, {
    definition: live,
    extraDefinitions: [backup],
    initialLayout: "proposed",
    initialView: "list",
    confirm: (message) => { confirmations.push(message); return true; },
  });

  // The active questionnaire offers Edit and Delete, but not Make active.
  harness.control("Actions for Live 482").props.onClick();
  harness.render();
  assert.ok(harness.buttonMatching(/^Edit$/));
  assert.ok(harness.buttonMatching(/^Delete$/));
  assert.equal(harness.nodes().some((node) => node.type === "button" && /make active|reactivate/i.test(text(node))), false);

  // Opening another row's menu closes the first; the inactive questionnaire can be reactivated.
  harness.control("Actions for Inactive 482").props.onClick();
  harness.render();
  await harness.buttonMatching(/^Reactivate$/).props.onClick();
  harness.render();

  const patch = calls.find((call) => call.options.method === "PATCH");
  assert.equal(patch.url, "/api/questionnaire-definitions/backup-482");
  assert.deepEqual(JSON.parse(patch.options.body), { status: "active", revision: 2 });
  assert.match(confirmations.at(-1), /Reactivate this questionnaire/);
  assert.equal(storedDefinitions.find((item) => item.id === "backup-482").status, "active");
  assert.equal(storedDefinitions.find((item) => item.id === "live-482").status, "archived");
  assert.ok(text(harness.tree).includes("is now active"));
  // Stage badges: Active / Inactive.
  const badges = harness.nodes().filter((node) => node.type === "span" && ["Active", "Inactive", "Draft"].includes(text(node))).map(text);
  assert.ok(badges.includes("Active") && badges.includes("Inactive"));
});

test("a draft can be made live from the list row menu", async (t) => {
  const draft = { ...richDefinition(), id: "draft-482", title: "Draft 482", status: "draft", revision: 4 };
  const { harness, calls } = await mountBuilder(t, { definition: draft, initialLayout: "proposed", initialView: "list" });
  harness.control("Actions for Draft 482").props.onClick();
  harness.render();
  await harness.buttonMatching(/^Make active$/).props.onClick();
  const patch = calls.find((call) => call.options.method === "PATCH");
  assert.deepEqual(JSON.parse(patch.options.body), { status: "active", revision: 4 });
});

test("Add content here inserts headings and explanatory text that save in client order", async (t) => {
  const confirmations = [];
  const { harness, calls } = await mountBuilder(t, {
    definition: richDefinition(),
    embeddedInMatter: false,
    confirm: (message) => { confirmations.push(message); return true; },
  });
  await chooseRowAction(harness, /^(Edit|Use template)$/);
  harness.render();

  // Heading at the very start of the section.
  harness.control("Add content at the beginning of this section").props.onClick();
  harness.render();
  assert.ok(harness.button("Heading") && harness.button("Explanatory text") && harness.button("Question"));
  harness.button("Heading").props.onClick();
  harness.render();
  const headingEditor = harness.find((node) => node.props?.["data-testid"] === "content-item-editor");
  assert.ok(headingEditor, "a new heading opens its editor");
  const headingInput = harness.nodes().find((node) => node.type === "input" && String(node.props.id || "").startsWith("content-item-"));
  headingInput.props.onChange({ target: { value: "Personal Information" } });
  harness.render();
  assert.ok(harness.nodes().some((node) => node.props?.["data-testid"] === "portal-content-heading" && text(node) === "Personal Information"));

  // Explanatory text after "Eligibility source" (and the question it controls), then move it
  // one place earlier and back again.
  harness.control("Add content after Eligibility source").props.onClick();
  harness.render();
  harness.button("Explanatory text").props.onClick();
  harness.render();
  const textInput = harness.nodes().find((node) => node.type === "textarea" && String(node.props.id || "").startsWith("content-item-"));
  textInput.props.onChange({ target: { value: "Enter names exactly as shown in your passport." } });
  harness.render();
  harness.buttonMatching(/Move earlier/).props.onClick();
  harness.render();
  harness.buttonMatching(/Move later/).props.onClick();
  harness.render();

  // A throw-away heading can be removed again.
  harness.control("Add content after Record question").props.onClick();
  harness.render();
  harness.button("Heading").props.onClick();
  harness.render();
  await harness.buttonMatching(/^Remove heading$/).props.onClick();
  harness.render();
  assert.match(confirmations.at(-1), /Remove the heading/);

  await harness.button("Save changes").props.onClick();
  const saveCall = calls.find(({ url, options }) => url === "/api/questionnaire-definitions/rich-questionnaire" && options.method === "PUT");
  assert.ok(saveCall, "Expected the content items to be saved");
  const saved = JSON.parse(saveCall.options.body).pages[0].questions;
  assert.deepEqual(
    saved.map((item) => (["heading", "paragraph"].includes(item.type) ? `${item.type}:${item.label}` : item.label)),
    ["heading:Personal Information", "Original question text?", "Eligibility source", "paragraph:Enter names exactly as shown in your passport.", "Record question"],
  );
  for (const item of saved.filter((entry) => ["heading", "paragraph"].includes(entry.type))) {
    assert.equal(item.answerKey, undefined, "display content never has an answerKey");
    assert.equal(item.required, undefined);
    assert.equal(item.options, undefined);
  }
  assert.deepEqual(
    saved.filter((item) => item.answerKey).map((item) => item.answerKey),
    ["answer_key_internal", "eligibility_internal", "records_internal"],
    "existing answer keys are untouched",
  );
});

// Shape of the spouse/partner "Other Personal Details" page once certified for the dynamic form.
function otherPersonalDetailsDefinition() {
  const yesNo = [{ value: "yes", label: "Yes" }, { value: "no", label: "No" }];
  const onYes = (field) => [{ field, op: "equals", value: "yes" }];
  return {
    schemaVersion: 1,
    id: "spouse-other-details",
    title: "Spouse other details",
    version: "1.0.0",
    visaType: "temporary-work",
    visaContexts: ["482"],
    status: "draft",
    revision: 2,
    pages: [{
      id: "spouse-other",
      title: "Other Personal Details",
      route: "/intake/temporary-work/spouse-partner/other-details",
      sectionKey: "temporary_work_spouse_other",
      completionKey: "temporary-work/spouse-partner/other-details",
      scope: "profile",
      order: 10,
      introBlocks: [],
      metadata: { dynamicParity: "certified", profileRole: "spouse" },
      questions: [
        { id: "has_other_names", answerKey: "has_other_names", label: "Have you ever had another name?", type: "yesNo", required: true, options: yesNo },
        {
          id: "other_names",
          answerKey: "other_names",
          label: "Other Names",
          type: "repeater",
          required: false,
          visibleIf: onYes("has_other_names"),
          metadata: {
            collection: "array",
            fields: [
              { id: "other_names-family_name", answerKey: "family_name", label: "Family Name", type: "text", required: true },
              { id: "other_names-has_evidence", answerKey: "has_evidence", label: "Do you have identity documents for this name?", type: "yesNo", required: false, options: yesNo },
              { id: "other_names-evidence_type", answerKey: "evidence_type", label: "Evidence Type", type: "select", required: false, options: [{ value: "Marriage Certificate", label: "Marriage Certificate" }], visibleIf: onYes("has_evidence") },
            ],
          },
        },
        { id: "use_chinese_code", answerKey: "use_chinese_code", label: "Do you use a Chinese Commercial Code?", type: "yesNo", required: true, options: yesNo },
        { id: "chinese_code", answerKey: "chinese_code", label: "Chinese Commercial Code", type: "text", required: false, visibleIf: onYes("use_chinese_code") },
        { id: "other_spelling", answerKey: "other_spelling", label: "Is your name spelt differently anywhere?", type: "radio", required: false, options: yesNo },
      ],
    }],
  };
}

async function openOtherPersonalDetails(t) {
  const mounted = await mountBuilder(t, { definition: otherPersonalDetailsDefinition(), embeddedInMatter: false });
  await chooseRowAction(mounted.harness, /^(Edit|Use template)$/);
  mounted.harness.render();
  return mounted;
}

function savedQuestionnairePage(calls) {
  const saveCall = calls.find(({ url, options }) =>
    url === "/api/questionnaire-definitions/spouse-other-details" && options.method === "PUT");
  assert.ok(saveCall, "Expected the follow-up changes to be saved");
  return JSON.parse(saveCall.options.body).pages[0];
}

test("the proposed layout summarises follow-ups and edits them in one dialog", async (t) => {
  const { harness, calls } = await openOtherPersonalDetails(t);

  // The canvas lists follow-ups under their trigger instead of stacking their full previews.
  const summaries = harness.nodes().filter((node) => node.props?.["data-testid"] === "follow-up-summary");
  assert.deepEqual(summaries.map(text).map((value) => value.match(/If “Yes”→[^·]+/)?.[0]), [
    "If “Yes”→Other Names",
    "If “Yes”→Chinese Commercial Code",
  ]);
  assert.equal(harness.maybeControl("Edit Other Names"), undefined, "follow-ups are no longer stacked on the canvas");

  // The pencil on a trigger opens the dialog with every answer as a branch.
  harness.control("Edit Have you ever had another name?").props.onClick();
  harness.render();
  assert.ok(harness.find((node) => node.props?.["data-testid"] === "follow-up-dialog"));
  assert.equal(harness.maybeControl("inline-question-editor"), undefined);
  const branches = harness.nodes().filter((node) => node.props?.["data-testid"] === "follow-up-branch").map(text);
  assert.match(branches[0], /^If “Yes”Other Names/);
  assert.match(branches[1], /^If “No”Add question for “No”$/);

  // Add a follow-up for "Yes", word it, and move it above Other Names.
  harness.button("Add question for “Yes”").props.onClick();
  harness.render();
  const newLabel = harness.find((node) => node.type === "textarea" && /^inline-label-question-/.test(node.props.id || ""));
  newLabel.props.onChange({ target: { value: "What was your maiden name?" } });
  harness.render();
  assert.match(text(followUpTreeItem(harness, "Have you ever had another name?")), /If “Yes”Other Names.*What was your maiden name\?/);
  harness.button("Move up").props.onClick();
  harness.render();
  assert.match(text(followUpTreeItem(harness, "Have you ever had another name?")), /If “Yes”What was your maiden name\?.*Other Names/);

  // Change which answer shows it: both answers, then only "No".
  harness.control("Show when the answer is No").props.onChange();
  harness.render();
  harness.control("Show when the answer is Yes").props.onChange();
  harness.render();
  assert.match(text(followUpTreeItem(harness, "Have you ever had another name?")), /If “No”What was your maiden name\?/);

  // Record popup fields are part of the same tree, with their own follow-ups.
  harness.control("Edit “Other Names”").props.onClick();
  harness.render();
  const recordFields = harness.find((node) => node.props?.["data-testid"] === "follow-up-record-fields");
  assert.match(text(followUpTreeItem(harness, "Do you have identity documents for this name?")), /If “Yes”Evidence Type/);
  assert.match(text(recordFields), /Family Name/);

  harness.control("Edit “Do you have identity documents for this name?”").props.onClick();
  harness.render();
  harness.button("Add field for “No”").props.onClick();
  harness.render();
  const fieldLabel = harness.find((node) => node.type === "textarea" && /^record-other-names-field.*-label$/.test(node.props.id || ""));
  fieldLabel.props.onChange({ target: { value: "Why not?" } });
  harness.render();
  const fieldType = harness.find((node) => node.type === "select" && /^record-other-names-field.*-type$/.test(node.props.id || ""));
  assert.equal(text(fieldType).includes("Repeating list / records"), false, "record fields cannot hold their own records");
  fieldType.props.onChange({ target: { value: "textarea" } });
  harness.render();

  // Deleting a field that reveals others names the follow-ups that would go with it; Cancel keeps all.
  harness.control("Edit “Do you have identity documents for this name?”").props.onClick();
  harness.render();
  harness.button("Delete field").props.onClick();
  harness.render();
  assert.match(text(deleteDialog(harness)), /Delete the popup field “Do you have identity documents for this name\?”\?/);
  assert.match(text(deleteDialog(harness)), /follow-up questions are deleted too:Evidence TypeWhy not\?/);
  deleteDialogButton(harness, /^Cancel$/).props.onClick();
  harness.render();
  assert.equal(deleteDialog(harness), undefined);
  assert.match(text(followUpTreeItem(harness, "Do you have identity documents for this name?")), /If “Yes”Evidence Type/);

  harness.button("Done").props.onClick();
  harness.render();
  assert.equal(harness.nodes().some((node) => node.props?.["data-testid"] === "follow-up-dialog"), false);

  await harness.button("Save changes").props.onClick();
  const page = savedQuestionnairePage(calls);
  assert.deepEqual(page.questions.map((question) => question.answerKey), [
    "has_other_names", page.questions[1].answerKey, "other_names", "use_chinese_code", "chinese_code", "other_spelling",
  ]);
  const added = page.questions[1];
  assert.equal(added.label, "What was your maiden name?");
  assert.deepEqual(added.visibleIf, [{ field: "has_other_names", op: "equals", value: "no" }]);
  const fields = page.questions.find((question) => question.answerKey === "other_names").metadata.fields;
  assert.deepEqual(fields.map((field) => field.answerKey), ["family_name", "has_evidence", "evidence_type", "new_field"]);
  assert.equal(fields[3].label, "Why not?");
  assert.equal(fields[3].type, "textarea");
  assert.deepEqual(fields[3].visibleIf, [{ field: "has_evidence", op: "equals", value: "no" }]);
});

test("a choice question without follow-ups offers to add one from the canvas", async (t) => {
  const { harness, calls } = await openOtherPersonalDetails(t);

  // Only the radio question has no follow-ups yet, so it is the one offering to add them.
  harness.button("Add follow-up question").props.onClick();
  harness.render();
  assert.equal(
    text(harness.find((node) => node.props?.id === "follow-up-dialog-title")),
    "Is your name spelt differently anywhere?",
  );
  harness.button("Add question for “Yes”").props.onClick();
  harness.render();
  harness.button("Done").props.onClick();
  harness.render();

  const summaries = harness.nodes().filter((node) => node.props?.["data-testid"] === "follow-up-summary");
  assert.match(text(summaries.at(-1)), /^1 follow-up question.*If “Yes”→New follow-up question/);

  await harness.button("Save changes").props.onClick();
  const page = savedQuestionnairePage(calls);
  const added = page.questions.at(-1);
  assert.equal(page.questions.at(-2).answerKey, "other_spelling", "the follow-up is placed right after its trigger");
  assert.equal(added.label, "New follow-up question");
  assert.deepEqual(added.visibleIf, [{ field: "other_spelling", op: "equals", value: "yes" }]);
});

// ── Deleting questions ────────────────────────────────────────────────────────────────────

async function openDefinitionInEditor(t, definition) {
  const mounted = await mountBuilder(t, { definition, embeddedInMatter: false });
  const listText = text(mounted.harness.tree);
  await chooseRowAction(mounted.harness, /^(Edit|Use template)$/);
  mounted.harness.render();
  return { ...mounted, listText };
}

const pageQuestionKeys = (page) => page.questions.map((question) => question.answerKey);

test("a question card's trash action confirms, deletes, marks the builder dirty and saves", async (t) => {
  const { harness, calls, storedDefinitions, listText } = await openDefinitionInEditor(t, otherPersonalDetailsDefinition());
  assert.match(listText, /8 questions/);
  assert.equal(harness.button("Save changes").props.disabled, true, "nothing to save yet");

  harness.control("Delete Is your name spelt differently anywhere?").props.onClick();
  harness.render();
  const dialog = deleteDialog(harness);
  assert.equal(dialog.props.role, "alertdialog");
  assert.match(text(dialog), /Delete the question “Is your name spelt differently anywhere\?”\?/);
  assert.match(text(dialog), /It will disappear from the client portal when these changes are published\./);
  assert.match(text(dialog), /Answers clients have already saved will not be deleted\./);
  assert.doesNotMatch(text(dialog), /follow-up/);

  confirmDeletion(harness);
  assert.equal(deleteDialog(harness), undefined);
  assert.equal(harness.maybeControl("Edit Is your name spelt differently anywhere?"), undefined);
  assert.equal(harness.button("Save changes").props.disabled, false, "the deletion is an unsaved change");
  assert.equal(calls.some(({ options }) => options.method === "PUT"), false, "deleting does not save by itself");

  await harness.button("Save changes").props.onClick();
  const page = savedQuestionnairePage(calls);
  assert.deepEqual(pageQuestionKeys(page), ["has_other_names", "other_names", "use_chinese_code", "chinese_code"]);
  // Everything else keeps its stable keys.
  const original = otherPersonalDetailsDefinition().pages[0];
  for (const key of ["id", "route", "sectionKey", "completionKey"]) assert.equal(page[key], original[key]);
  assert.deepEqual(page.questions, original.questions.slice(0, 4));

  // Reloading the saved definition shows the question gone and the smaller count.
  const reloaded = await openDefinitionInEditor(t, storedDefinitions[0]);
  assert.match(reloaded.listText, /7 questions/);
  assert.equal(reloaded.harness.maybeControl("Edit Is your name spelt differently anywhere?"), undefined);
  assert.ok(reloaded.harness.maybeControl("Edit Do you use a Chinese Commercial Code?"));
});

test("cancelling a question deletion leaves the definition unchanged", async (t) => {
  const { harness, calls } = await openDefinitionInEditor(t, otherPersonalDetailsDefinition());

  harness.control("Delete Do you use a Chinese Commercial Code?").props.onClick();
  harness.render();
  deleteDialogButton(harness, /^Cancel$/).props.onClick();
  harness.render();

  assert.equal(deleteDialog(harness), undefined);
  assert.ok(harness.maybeControl("Edit Do you use a Chinese Commercial Code?"));
  assert.equal(harness.button("Save changes").props.disabled, true, "cancelling is not a change");
  assert.equal(calls.some(({ options }) => options.method === "PUT"), false);
});

test("deleting a trigger removes its follow-ups; deleting a follow-up keeps its trigger", async (t) => {
  const { harness, calls } = await openDefinitionInEditor(t, otherPersonalDetailsDefinition());

  // A follow-up chosen in the follow-up dialog goes on its own; the dialog returns to its trigger.
  harness.control("Edit Have you ever had another name?").props.onClick();
  harness.render();
  harness.control("Edit “Other Names”").props.onClick();
  harness.render();
  harness.button("Delete question").props.onClick();
  harness.render();
  assert.match(text(deleteDialog(harness)), /Delete the follow-up question “Other Names”\?/);
  confirmDeletion(harness);
  assert.ok(harness.nodes().some((node) => node.props?.["data-testid"] === "follow-up-dialog"), "the follow-up dialog stays open");
  assert.equal(harness.maybeControl("Edit “Other Names”"), undefined);
  harness.button("Done").props.onClick();
  harness.render();

  // A trigger takes the follow-ups its answers reveal with it, and the confirmation names them.
  harness.control("Delete Do you use a Chinese Commercial Code?").props.onClick();
  harness.render();
  assert.match(text(deleteDialog(harness)), /follow-up question is deleted too:Chinese Commercial Code/);
  confirmDeletion(harness);

  await harness.button("Save changes").props.onClick();
  assert.deepEqual(pageQuestionKeys(savedQuestionnairePage(calls)), ["has_other_names", "other_spelling"]);
});

test("a display rule elsewhere blocks deletion, while table columns and prefill are cleaned up with a warning", async (t) => {
  const definition = otherPersonalDetailsDefinition();
  const page = definition.pages[0];
  // Not a follow-up of has_other_names (its first rule reads use_chinese_code), but it still reads it.
  page.questions[4].visibleIf = [
    { field: "use_chinese_code", op: "equals", value: "yes" },
    { field: "has_other_names", op: "equals", value: "yes" },
  ];
  page.metadata.prefill = [{ answerKey: "chinese_code", value: "0000", mode: "whenEmpty" }];
  page.questions[1].metadata.presentation = { columns: [
    { key: "family_name", label: "Family Name" },
    { key: "evidence_type", label: "Evidence" },
  ] };
  // Another page reads the Chinese code answer through an "any of these" rule.
  definition.pages.push({
    id: "spouse-extra", title: "Spouse extra", route: "/intake/temporary-work/spouse-partner/extra",
    sectionKey: "temporary_work_spouse_extra", completionKey: "temporary-work/spouse-partner/extra",
    scope: "profile", order: 20, introBlocks: [], metadata: { dynamicParity: "certified" },
    questions: [{
      id: "code_reason", answerKey: "code_reason", label: "Why do you use the code?", type: "text", required: false,
      visibleIf: [{ op: "anyOf", value: [{ field: "use_chinese_code", op: "equals", value: "yes" }] }],
    }],
  });
  const { harness, calls } = await openDefinitionInEditor(t, definition);

  harness.control("Delete Have you ever had another name?").props.onClick();
  harness.render();
  assert.match(text(deleteDialog(harness)), /“Have you ever had another name\?” can’t be deleted yet.*controls when this appears:Is your name spelt differently anywhere\?/);
  deleteDialogButton(harness, /^OK$/).props.onClick();
  harness.render();

  harness.control("Delete Do you use a Chinese Commercial Code?").props.onClick();
  harness.render();
  // “Is your name spelt…” is its follow-up (first rule) and would go with it; the other page's rule blocks.
  assert.match(text(deleteDialog(harness)), /controls when this appears:Why do you use the code\? \(Spouse extra\)/);
  deleteDialogButton(harness, /^OK$/).props.onClick();
  harness.render();
  assert.equal(harness.button("Save changes").props.disabled, true, "blocked deletions change nothing");

  // The follow-up itself only has a prefill rule pointing at it: removed, and the dialog says so.
  harness.control("Edit Do you use a Chinese Commercial Code?").props.onClick();
  harness.render();
  harness.control("Edit “Chinese Commercial Code”").props.onClick();
  harness.render();
  harness.button("Delete question").props.onClick();
  harness.render();
  assert.match(text(harness.find((node) => node.props?.["data-testid"] === "delete-question-cleanups")), /Automatic prefill of the “chinese_code” answer/);
  confirmDeletion(harness);

  // A popup field shown as a table column: the column goes with it.
  harness.button("Done").props.onClick();
  harness.render();
  harness.control("Edit Have you ever had another name?").props.onClick();
  harness.render();
  harness.control("Edit “Other Names”").props.onClick();
  harness.render();
  harness.control("Edit “Evidence Type”").props.onClick();
  harness.render();
  harness.button("Delete field").props.onClick();
  harness.render();
  assert.match(text(deleteDialog(harness)), /Delete the follow-up field “Evidence Type”\?/);
  assert.match(text(deleteDialog(harness)), /The “Evidence” column in the Other Names table/);
  confirmDeletion(harness);

  await harness.button("Save changes").props.onClick();
  const saved = savedQuestionnairePage(calls);
  assert.deepEqual(pageQuestionKeys(saved), ["has_other_names", "other_names", "use_chinese_code", "other_spelling"]);
  assert.deepEqual(saved.metadata.prefill, []);
  const record = saved.questions[1];
  assert.deepEqual(record.metadata.fields.map((field) => field.answerKey), ["family_name", "has_evidence"]);
  assert.deepEqual(record.metadata.presentation.columns, [{ key: "family_name", label: "Family Name" }]);
});

test("legacy pages allow question deletion while other structure remains locked", async (t) => {
  const definition = otherPersonalDetailsDefinition();
  definition.pages[0].metadata = { renderer: "legacy", builtInPageId: "spouse-other", profileRole: "spouse" };
  const { harness, calls } = await openDefinitionInEditor(t, definition);
  assert.ok(harness.nodes().some((node) => node.type === "button" && /^Delete /.test(node.props["aria-label"] || "")));
  harness.control("Edit Is your name spelt differently anywhere?").props.onClick();
  harness.render();
  assert.notEqual(harness.button("Delete question").props.disabled, true);
  const dialogAdds = [...walk(followUpDialogOf(harness))].filter((node) => node.type === "button" && /^Add (question|field)/.test(text(node)));
  assert.ok(dialogAdds.every((node) => node.props.disabled));
  harness.button("Delete question").props.onClick();
  harness.render();
  confirmDeletion(harness);
  await harness.button("Save changes").props.onClick();
  const saved = savedQuestionnairePage(calls);
  assert.equal(saved.metadata.renderer, "legacy");
  assert.equal(saved.questions.some((question) => question.answerKey === "other_spelling"), false);
  assert.ok(saved.metadata.removedQuestions.length);
});

// ── Sidebar navigation matches the Client Portal ──────────────────────────────────────────

function builtIn482() {
  return { ...getBuiltInQuestionnaireDefinition({ visaType: "temporary-work", visaContext: "482" }), id: "built-in-482", status: "draft", revision: 1 };
}

test("the new layout sidebar uses the client's 482 labels, order and consecutive step numbers", async (t) => {
  const definition = builtIn482();
  const { harness } = await openDefinitionInEditor(t, definition);
  const sections = sidebarSections(harness);

  assert.deepEqual(sections.slice(0, 11).map(({ number, label }) => `${number} ${label}`), [
    "1 Getting Started", "2 Included Applicants",
    "3 Details", "4 Other Names", "5 Identity", "6 Contact Details", "7 Other Family",
    "8 Employment", "9 Education", "10 Skills", "11 Language",
  ]);
  assert.deepEqual(sections.map(({ number }) => Number(number)), sections.map((_, index) => index + 1), "no gaps across the whole sidebar");
  assert.equal(sections.length, 23);
  assert.equal(sections.some(({ label }) => label === "Passport"), false, "hidden member template pages are not listed");
  assert.match(text(harness.tree), /23 sections/);

  // The right-hand number is still each page's client-facing question count.
  const byTitle = new Map(definition.pages.map((page) => [page.title, page]));
  const otherNames = sections[3];
  const page = byTitle.get("Main Applicant's Other Details");
  assert.equal(otherNames.count, String(questionnaireClientPresentation.getClientQuestionnairePresentation(page, definition).primaryCount));
  sections.forEach((section) => assert.match(section.count, /^\d+$/));

  // Choosing a step opens that page; its heading is unchanged.
  otherNames.button.props.onClick();
  harness.render();
  assert.equal(text(harness.find((node) => node.props?.["data-testid"] === "portal-section-title")), "Main Applicant's Other Details");
  assert.equal(sidebarSections(harness)[3].button.props["aria-current"], "page");
  assert.match(text(harness.tree), /Section 4 of 23/);

  sidebarSections(harness)[6].button.props.onClick();
  harness.render();
  assert.equal(text(harness.find((node) => node.props?.["data-testid"] === "portal-section-title")), "Other Family");
  assert.equal(sidebarSections(harness)[6].label, "Other Family");
});

test("the current layout lists sections under their client labels in client order", async (t) => {
  const definition = builtIn482();
  // Stored with the Other Family page last, as older saved definitions may be.
  const otherFamily = definition.pages.find((page) => page.route === "/intake/temporary-work/non-migrating");
  definition.pages = [...definition.pages.filter((page) => page !== otherFamily), otherFamily];
  const { harness } = await mountBuilder(t, { definition });

  harness.control("embedded-questionnaire-page-group").props.onChange({ target: { value: "main-applicant" } });
  harness.render();
  const mainHeadings = new Set(definition.pages
    .filter((page) => page.route.includes("/main-applicant/"))
    .map((page) => page.title));
  const listed = harness.nodes()
    .filter((node) => node.type === "span" && mainHeadings.has(node.props.title))
    .map((node) => [text(node), node.props.title]);
  assert.deepEqual(listed.map(([label]) => label), ["Details", "Other Names", "Identity", "Contact Details", "Employment", "Education", "Skills", "Language"]);
  assert.deepEqual(listed[1], ["Other Names", "Main Applicant's Other Details"], "the heading stays available as the tooltip");
});

// ── Flexible structure: new sections, groups, drag and drop ordering ──

function blankDraft(overrides = {}) {
  const question = (id, label) => ({ id, answerKey: id, label, type: "text", required: false });
  const page = (id, title, order, questions) => ({
    id,
    title,
    route: `/intake/temporary-work/main-applicant/${id.replace(/^custom-main-applicant-/, "")}`,
    sectionKey: `custom_${id.replace(/-/g, "_")}`,
    completionKey: `temporary-work/main-applicant/${id.replace(/^custom-main-applicant-/, "")}`,
    scope: "profile",
    order,
    introBlocks: [],
    metadata: { renderer: "dynamic", customSection: true, profileRole: "main_applicant" },
    questions,
  });
  return {
    schemaVersion: 1,
    id: "blank-draft",
    title: "Blank draft",
    version: "1.0.0",
    visaType: "temporary-work",
    visaContexts: ["482"],
    status: "draft",
    revision: 0,
    navigation: { mode: "definition", groups: ["main-applicant"] },
    pages: [
      page("custom-main-applicant-employer-background", "Employer background", 10, [
        question("first_q", "First"),
        question("second_q", "Second"),
        question("third_q", "Third"),
      ]),
      page("custom-main-applicant-work-authorisation", "Work authorisation", 20, [question("only_q", "Only")]),
    ],
    ...overrides,
  };
}

const dragEvent = () => ({
  preventDefault() {},
  stopPropagation() {},
  currentTarget: { closest: () => null },
  dataTransfer: { setData() {}, setDragImage() {}, effectAllowed: "", dropEffect: "" },
});

/** Drag the element returned by `source(harness)` onto `target(harness)`, re-rendering between events like a browser would. */
function dragAndDrop(harness, source, target) {
  source(harness).props.onDragStart(dragEvent());
  harness.render();
  target(harness).props.onDragOver(dragEvent());
  harness.render();
  target(harness).props.onDrop(dragEvent());
  harness.render();
}

const sidebarRow = (pageId) => (harness) => harness.find(
  (node) => node.props?.["data-testid"] === "sidebar-row" && node.props["data-page-id"] === pageId,
  `Expected sidebar row for ${pageId}`,
);
const questionRow = (entryId) => (harness) => harness.find(
  (node) => node.props?.["data-testid"] === "question-row" && node.props["data-entry-id"] === entryId,
  `Expected question row for ${entryId}`,
);
const questionHandle = (entryId) => (harness) => [...walk(questionRow(entryId)(harness))]
  .find((node) => node.props?.["data-testid"] === "question-drag-handle");
const questionRowIds = (harness) => harness.nodes()
  .filter((node) => node.props?.["data-testid"] === "question-row")
  .map((node) => node.props["data-entry-id"]);

test("a blank questionnaire is created definition-driven and an admin can add entirely new sections under Main Applicant", async (t) => {
  const { harness, calls } = await mountBuilder(t, { embeddedInMatter: false, extraDefinitions: [], definition: blankDraft({ pages: [] }) });
  await chooseRowAction(harness, /^(Edit|Use template)$/);
  harness.render();

  // Empty state offers "Add section"; it opens the dialog rather than a list of built-in pages.
  harness.buttonMatching(/^Add section$/).props.onClick();
  harness.render();
  const dialog = () => harness.find((node) => typeof node.type === "function" && node.type.name === "NewSectionDialog");
  assert.equal(dialog().props.initialGroup, "main-applicant");
  assert.ok(dialog().props.groups.some((group) => group.key === "main-applicant" && group.included));

  await dialog().props.onCreate({ groupKey: "main-applicant", title: "Employer background" });
  harness.render();
  harness.buttonMatching(/^Add section$/).props.onClick();
  harness.render();
  await dialog().props.onCreate({ groupKey: "main-applicant", title: "Work authorisation" });
  harness.render();

  assert.deepEqual(sidebarSections(harness).map((section) => section.label), ["Employer background", "Work authorisation"]);
  assert.deepEqual(sidebarSections(harness).map((section) => section.number), ["1", "2"]);

  await harness.button("Save changes").props.onClick();
  const save = calls.find(({ options }) => options.method === "PUT");
  assert.ok(save, "Expected the new sections to be saved");
  const saved = JSON.parse(save.options.body);
  assert.deepEqual(saved.navigation, { mode: "definition", groups: ["main-applicant"] });
  assert.deepEqual(saved.pages.map((page) => page.title), ["Employer background", "Work authorisation"]);
  assert.deepEqual(saved.pages.map((page) => page.route), [
    "/intake/temporary-work/main-applicant/employer-background",
    "/intake/temporary-work/main-applicant/work-authorisation",
  ]);
  assert.equal(new Set(saved.pages.map((page) => page.sectionKey)).size, 2);
  assert.ok(saved.pages.every((page) => page.metadata.renderer === "dynamic" && page.scope === "profile"));
});

test("the structure panel includes or excludes groups, keeping their sections", async (t) => {
  const withSpouse = blankDraft();
  withSpouse.pages.push({
    id: "custom-spouse-partner-partner-info", title: "Partner info", route: "/intake/temporary-work/spouse-partner/partner-info",
    sectionKey: "custom_partner_info", completionKey: "temporary-work/spouse-partner/partner-info", scope: "profile", order: 30,
    introBlocks: [], metadata: { renderer: "dynamic", profileRole: "spouse" }, questions: [{ id: "p_q", answerKey: "p_q", label: "Partner q", type: "text", required: false }],
  });
  withSpouse.navigation = { mode: "definition", groups: ["main-applicant", "spouse-partner"] };
  const { harness, calls } = await mountBuilder(t, { embeddedInMatter: false, definition: withSpouse, confirm: () => true });
  await chooseRowAction(harness, /^(Edit|Use template)$/);
  harness.render();
  assert.deepEqual(harness.nodes().filter((node) => node.props?.["data-testid"] === "sidebar-group").length, 2);

  await harness.control("Include Spouse / Partner").props.onChange({ target: { checked: false } });
  harness.render();
  assert.equal(harness.nodes().filter((node) => node.props?.["data-testid"] === "sidebar-group").length, 1);
  assert.deepEqual(sidebarSections(harness).map((section) => section.label), ["Employer background", "Work authorisation"]);

  await harness.button("Save changes").props.onClick();
  const saved = JSON.parse(calls.find(({ options }) => options.method === "PUT").options.body);
  assert.deepEqual(saved.navigation.groups, ["main-applicant"]);
  assert.ok(saved.pages.some((page) => page.id === "custom-spouse-partner-partner-info"), "the hidden group's section is kept in the definition");

  // Re-including restores it (and an unrelated group can be added too).
  await harness.control("Include Spouse / Partner").props.onChange({ target: { checked: true } });
  harness.render();
  assert.equal(harness.nodes().filter((node) => node.props?.["data-testid"] === "sidebar-group").length, 2);
});

test("a Main Applicant section can be copied to dependent groups from the sidebar", async (t) => {
  const definition = blankDraft({ navigation: { mode: "definition", groups: ["main-applicant", "spouse-partner", "children"] } });
  const { harness, calls } = await mountBuilder(t, { embeddedInMatter: false, definition, confirm: () => true });
  await chooseRowAction(harness, /^(Edit|Use template)$/);
  harness.render();

  const copyButton = () => harness.nodes().find(
    (node) => node.props?.["data-testid"] === "sidebar-copy-section"
      && node.props["aria-label"] === "Copy Employer background to dependents",
  );
  assert.ok(copyButton(), "an eligible Main Applicant section offers Copy section to dependents");
  assert.equal(
    harness.nodes().filter((node) => node.props?.["data-testid"] === "sidebar-copy-section").length,
    2,
    "only the two dynamic Main Applicant sections are copyable",
  );
  copyButton().props.onClick({ stopPropagation() {} });
  harness.render();

  const dialog = () => harness.nodes().find(
    (node) => typeof node.type === "function" && node.type.name === "CopySectionToDependentsDialog",
  );
  assert.ok(dialog(), "the copy dialog opens");
  assert.equal(dialog().props.sourceTitle, "Employer background");
  assert.deepEqual(dialog().props.targets.map((target) => target.groupKey), ["spouse-partner", "children"]);
  assert.ok(dialog().props.targets.every((target) => target.existing === null));

  await dialog().props.onCopy({ targetGroupKeys: ["spouse-partner", "children"], replacePageIds: [] });
  harness.render();

  const noticeText = harness.nodes()
    .filter((node) => typeof node.props?.className === "string" && node.props.className.includes("text-emerald-700"))
    .map((node) => text(node))
    .join(" ");
  assert.match(noticeText, /Copied the section to Spouse \/ Partner › Employer background, Children › Employer background/);

  // The copies are in the draft immediately and editable; only Save changes persists them.
  await harness.button("Save changes").props.onClick();
  const saved = JSON.parse(calls.find(({ options }) => options.method === "PUT").options.body);
  const spouse = saved.pages.find((page) => page.metadata?.profileRole === "spouse" && page.title === "Employer background");
  const child = saved.pages.find((page) => page.metadata?.profileRole === "child" && page.title === "Employer background");
  assert.ok(spouse && child, "a copy is created in each selected dependent group");
  assert.match(spouse.route, /^\/intake\/temporary-work\/spouse-partner\/employer-background/);
  assert.match(child.route, /^\/intake\/temporary-work\/children\/child-profile\/employer-background/);
  assert.equal(spouse.metadata.renderer, "dynamic");
  assert.equal(spouse.metadata.customSection, true);
  assert.deepEqual(spouse.questions.map((question) => question.label), ["First", "Second", "Third"]);
  assert.equal(saved.pages.find((page) => page.id === "custom-main-applicant-employer-background").questions[0].answerKey, "first_q", "the source section is unchanged");
});

test("copying to a dependent group that already has a section calls out the replacement", async (t) => {
  const definition = blankDraft({ navigation: { mode: "definition", groups: ["main-applicant", "spouse-partner"] } });
  definition.pages.push({
    id: "custom-spouse-partner-employer-background",
    title: "Employer background",
    route: "/intake/temporary-work/spouse-partner/employer-background",
    sectionKey: "custom_employer_background",
    completionKey: "temporary-work/spouse-partner/employer-background",
    scope: "profile",
    order: 30,
    introBlocks: [],
    metadata: { renderer: "dynamic", customSection: true, profileRole: "spouse", copiedFrom: { pageId: "custom-main-applicant-employer-background", title: "Employer background", groupKey: "main-applicant" } },
    questions: [{ id: "spouse-old_q", answerKey: "spouse_old_q", label: "Old spouse question", type: "text", required: false }],
  });
  const { harness } = await mountBuilder(t, { embeddedInMatter: false, definition, confirm: () => true });
  await chooseRowAction(harness, /^(Edit|Use template)$/);
  harness.render();

  harness.nodes().find(
    (node) => node.props?.["data-testid"] === "sidebar-copy-section"
      && node.props["aria-label"] === "Copy Employer background to dependents",
  ).props.onClick({ stopPropagation() {} });
  harness.render();

  const dialog = () => harness.nodes().find(
    (node) => typeof node.type === "function" && node.type.name === "CopySectionToDependentsDialog",
  );
  assert.deepEqual(dialog().props.targets.map((target) => target.groupKey), ["spouse-partner"]);
  assert.equal(dialog().props.targets[0].existing.replaceable, true);
  assert.equal(dialog().props.targets[0].existing.title, "Employer background");
});

test("sidebar sections reorder by drag and drop or by the move buttons, and the order is saved", async (t) => {
  const { harness, calls } = await mountBuilder(t, { embeddedInMatter: false, definition: blankDraft() });
  await chooseRowAction(harness, /^(Edit|Use template)$/);
  harness.render();
  assert.deepEqual(sidebarSections(harness).map((section) => section.label), ["Employer background", "Work authorisation"]);

  // Keyboard-accessible fallback.
  harness.control("Move Employer background later").props.onClick();
  harness.render();
  assert.deepEqual(sidebarSections(harness).map((section) => section.label), ["Work authorisation", "Employer background"]);
  assert.deepEqual(sidebarSections(harness).map((section) => section.number), ["1", "2"]);

  // Drag Work authorisation back onto Employer background... then drop it the other way round.
  dragAndDrop(harness, sidebarRow("custom-main-applicant-employer-background"), sidebarRow("custom-main-applicant-work-authorisation"));
  assert.deepEqual(sidebarSections(harness).map((section) => section.label), ["Employer background", "Work authorisation"]);
  dragAndDrop(harness, sidebarRow("custom-main-applicant-employer-background"), sidebarRow("custom-main-applicant-work-authorisation"));
  assert.deepEqual(sidebarSections(harness).map((section) => section.label), ["Work authorisation", "Employer background"]);

  await harness.button("Save changes").props.onClick();
  const saved = JSON.parse(calls.find(({ options }) => options.method === "PUT").options.body);
  const byOrder = [...saved.pages].sort((left, right) => left.order - right.order).map((page) => page.title);
  assert.deepEqual(byOrder, ["Work authorisation", "Employer background"]);
});

test("standard questionnaire sections can be reordered directly and reopen in the saved order", async (t) => {
  const definition = builtIn482();
  const { harness, calls } = await openDefinitionInEditor(t, definition);
  const details = definition.pages.find((page) => page.route.endsWith("/main-applicant/details"));
  const language = definition.pages.find((page) => page.route.endsWith("/main-applicant/language"));
  const before = sidebarSections(harness).map((section) => section.label);
  assert.equal(sidebarRow(details.id)(harness).props.draggable, true);
  dragAndDrop(harness, sidebarRow(language.id), sidebarRow(details.id));
  assert.deepEqual(sidebarSections(harness).slice(2, 7).map((section) => section.label), ["Language", "Details", "Other Names", "Identity", "Other Family"]);
  harness.control("Move Language later").props.onClick();
  harness.render();
  assert.deepEqual(sidebarSections(harness).slice(2, 4).map((section) => section.label), ["Details", "Language"]);
  await harness.button("Save changes").props.onClick();
  const saved = JSON.parse(calls.find(({ options }) => options.method === "PUT").options.body);
  assert.equal(saved.navigation.mode, "ordered");
  assert.equal(saved.pages.length, definition.pages.length);
  const reloaded = await openDefinitionInEditor(t, saved);
  assert.deepEqual(sidebarSections(reloaded.harness).map((section) => section.label), sidebarSections(harness).map((section) => section.label));
  assert.deepEqual(sidebarSections(reloaded.harness).map((section) => section.label).sort(), [...before].sort());
});

test("questions reorder inside a section by drag and drop or by the move buttons, and the order is saved", async (t) => {
  const { harness, calls } = await mountBuilder(t, { embeddedInMatter: false, definition: blankDraft() });
  await chooseRowAction(harness, /^(Edit|Use template)$/);
  harness.render();
  assert.deepEqual(questionRowIds(harness), ["first_q", "second_q", "third_q"]);

  harness.control("Move question “Third” earlier").props.onClick();
  harness.render();
  assert.deepEqual(questionRowIds(harness), ["first_q", "third_q", "second_q"]);

  dragAndDrop(harness, questionHandle("third_q"), questionRow("first_q"));
  assert.deepEqual(questionRowIds(harness), ["third_q", "first_q", "second_q"]);
  dragAndDrop(harness, questionHandle("third_q"), questionRow("second_q"));
  assert.deepEqual(questionRowIds(harness), ["first_q", "second_q", "third_q"]);
  dragAndDrop(harness, questionHandle("first_q"), questionRow("third_q"));
  assert.deepEqual(questionRowIds(harness), ["second_q", "third_q", "first_q"]);

  await harness.button("Save changes").props.onClick();
  const saved = JSON.parse(calls.find(({ options }) => options.method === "PUT").options.body);
  assert.deepEqual(saved.pages[0].questions.map((question) => question.id), ["second_q", "third_q", "first_q"]);
  assert.equal(saved.pages[1].questions[0].id, "only_q", "other sections are untouched");
});

test("repeater popup fields reorder by drag and drop, and the order is saved", async (t) => {
  const field = (id, label, extra = {}) => ({ id, answerKey: id, label, type: "text", required: false, ...extra });
  const definition = blankDraft();
  definition.pages[0].questions = [{
    id: "employers",
    answerKey: "employers",
    label: "Employers",
    type: "repeater",
    required: false,
    metadata: {
      collection: "array",
      fields: [field("employer_name", "Employer name"), field("job_title", "Job title"), field("start_year", "Start year")],
    },
  }];
  const { harness, calls } = await mountBuilder(t, { embeddedInMatter: false, definition });
  await chooseRowAction(harness, /^(Edit|Use template)$/);
  harness.render();
  const card = harness.find((node) => typeof node.type === "function" && node.type.name === "PortalBuilderQuestion");
  card.props.onEdit(definition.pages[0].questions[0]);
  harness.render();

  const ids = () => harness.nodes()
    .filter((node) => node.props?.["data-testid"] === "record-field-row")
    .map((node) => node.props["data-field-id"]);
  assert.deepEqual(ids(), ["employer_name", "job_title", "start_year"]);

  const row = (id) => (h) => h.find((node) => node.props?.["data-testid"] === "record-field-row" && node.props["data-field-id"] === id);
  dragAndDrop(harness, row("start_year"), row("employer_name"));
  assert.deepEqual(ids(), ["start_year", "employer_name", "job_title"]);
  dragAndDrop(harness, row("start_year"), row("job_title"));
  assert.deepEqual(ids(), ["employer_name", "job_title", "start_year"]);
  dragAndDrop(harness, row("employer_name"), row("job_title"));
  assert.deepEqual(ids(), ["job_title", "employer_name", "start_year"]);

  await harness.button("Save changes").props.onClick();
  const saved = JSON.parse(calls.find(({ options }) => options.method === "PUT").options.body);
  assert.deepEqual(saved.pages[0].questions[0].metadata.fields.map((item) => item.id), ["job_title", "employer_name", "start_year"]);
});
