import assert from 'node:assert/strict';
import test from 'node:test';
import { questionnaireBuiltInTemplates } from './questionnaireBuiltIns.js';
import { normalizeQuestionnaireDefinition, assertQuestionnaireDefinitionStructureEditable } from './questionnaireDefinitions.js';
import { getLegacyQuestionnairePublishIssues } from './questionnaireLegacyProtection.js';

const SETTINGS = {
  partnerChildren: { enabled: true, heading: 'Spouse, Partner and Children', question: 'Question one?', addLabel: 'Add Family Member' },
  parentsSiblings: { enabled: false, heading: 'Parents and Siblings', question: 'Question two?', addLabel: 'Add Family Member' },
  applicantQuestion: 'Which applicant does this relate to?',
};

for (const template of questionnaireBuiltInTemplates) {
  const otherFamily = template.pages.find(page => /-workflow-other-family$/.test(String(page.metadata?.builtInPageId || '')));
  if (!otherFamily) continue;

  test(`${template.title}: the two-part Other Family setting can be saved and removed`, () => {
    const source = normalizeQuestionnaireDefinition(template);
    const edited = structuredClone(source);
    const page = edited.pages.find(candidate => candidate.id === otherFamily.id);
    page.metadata.otherFamilyParts = SETTINGS;
    assert.deepEqual(getLegacyQuestionnairePublishIssues(edited), []);
    const saved = assertQuestionnaireDefinitionStructureEditable(source, edited);
    const savedPage = saved.pages.find(candidate => candidate.id === otherFamily.id);
    assert.deepEqual(savedPage.metadata.otherFamilyParts, SETTINGS, 'the setting is stored on the page');

    // Turning it off again must also be allowed and must restore the original structure.
    const reverted = structuredClone(saved);
    delete reverted.pages.find(candidate => candidate.id === otherFamily.id).metadata.otherFamilyParts;
    assert.doesNotThrow(() => assertQuestionnaireDefinitionStructureEditable(saved, reverted));
  });

  test(`${template.title}: other structural changes to Other Family are still blocked`, () => {
    const source = normalizeQuestionnaireDefinition(template);
    const changed = structuredClone(source);
    const page = changed.pages.find(candidate => candidate.id === otherFamily.id);
    page.metadata.otherFamilyParts = SETTINGS;
    page.questions[0].answerKey = 'renamed_answer';
    assert.throws(() => assertQuestionnaireDefinitionStructureEditable(source, changed));
  });
}
