import test from "node:test";
import assert from "node:assert/strict";
import { describeBuilderError, describeIssue, describeLocation } from "./questionnaireFriendlyErrors.js";

const definition = {
  pages: [
    { title: "Details", questions: [] },
    { title: "Travel History", questions: [
      { label: "Has travel history", type: "yesNo" },
      { label: "Travel records", type: "repeater", metadata: { fields: [{ label: "Country" }] }, followUps: [{ label: "Why?" }] },
    ] },
  ],
};

test("names the section and question", () => {
  assert.equal(describeLocation("pages[1].questions[1].metadata.fields", definition), 'the "Travel History" section, the question "Travel records"');
  assert.equal(describeLocation("pages[1].questions[1].followUps[0].label", definition), 'the "Travel History" section, the question "Why?"');
  assert.equal(describeLocation("pages[1].questions[1].metadata.fields[0].label", definition), 'the "Travel History" section, the question "Country"');
  assert.equal(describeLocation("definition.status", definition), "");
});

test("turns a technical issue into a plain sentence", () => {
  assert.equal(
    describeIssue("pages[1].questions[1].metadata.fields must contain row questions", definition),
    'In the "Travel History" section, the question "Travel records": this is a table with no fields. Add at least one field.',
  );
  assert.match(describeIssue("pages[1].questions[0].options requires options or optionsSource", definition), /needs at least one choice/);
});

test("keeps messages that are already readable", () => {
  const readable = "Details: this page was changed in a way it doesn't support yet.";
  assert.equal(describeIssue(readable, definition), readable);
});

test("unknown problems still name where to look", () => {
  assert.match(describeIssue("pages[0].questions[0].somethingNew is odd", definition), /In the "Details" section/);
});

test("builds one friendly box and keeps the original text for developers", () => {
  const raw = "Invalid questionnaire definition: pages[1].questions[1].metadata.fields must contain row questions; pages[1].questions[1].metadata.fields must contain row questions";
  const text = describeBuilderError(raw, definition);
  assert.match(text, /couldn't be saved yet/);
  assert.equal(text.match(/•/g).length, 1, "duplicates are shown once");
  assert.ok(text.includes("Technical details for your developer: pages[1]"));
});

test("other errors pass through untouched", () => {
  assert.equal(describeBuilderError("Network down", definition), "Network down");
  assert.equal(describeBuilderError(undefined, definition), "");
});

test("many problems are capped", () => {
  const raw = "Invalid questionnaire definition: " + Array.from({ length: 12 }, (_, i) => `pages[0].questions[${i}].label is required`).join("; ");
  const text = describeBuilderError(raw, definition);
  assert.match(text, /and 4 more/);
});
