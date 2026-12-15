import { questionnaireBuiltInPages } from './questionnaireBuiltInPages.js';
import { temporaryWork482Definition } from './questionnaireStarterTemplates.js';
import { applyQuestionnaireBuiltInDetails } from './questionnaireBuiltInDetails.js';
import { applyQuestionnaireBuiltInIdentity } from './questionnaireBuiltInIdentity.js';
import { applyQuestionnaireBuiltInCharacter } from './questionnaireBuiltInCharacter.js';
import { applyQuestionnaireBuiltInChoices } from './questionnaireBuiltInChoices.js';
import { applyQuestionnaireBuiltInConditionalRules } from './questionnaireBuiltInConditionalRules.js';
import { applyQuestionnaireBuiltInProtectionEnrichment, applyProtectionRepeaterPresentationFallback } from './questionnaireBuiltInProtectionEnrichment.js';
import { mergeDatePartGroups, convertCountrySelects } from './questionnaireBuiltInRecordEnrichment.js';
import { applyQuestionnaireBuiltInTemporaryWork482Enrichment, finalizeTemporaryWork482Enrichment } from './questionnaireBuiltInTemporaryWork482Enrichment.js';
import { applyQuestionnaireBuiltInTemporaryWork186Enrichment, finalizeTemporaryWork186Enrichment } from './questionnaireBuiltInTemporaryWork186Enrichment.js';
import { applyTemporaryWorkRepeaterPresentationFallback } from './questionnaireBuiltInTemporaryWorkEnrichment.js';
import { applyQuestionnaireBuiltInPartnerEnrichment, finalizePartnerEnrichment, applyPartnerRepeaterPresentationFallback } from './questionnaireBuiltInPartnerEnrichment.js';
import { getQuestionnaireWorkflowPages } from './questionnaireWorkflowPages.js';
import { applyDynamicParity } from './questionnaireDynamicParity.js';
import { TEMPORARY_WORK_CERTIFIED_ROUTES, TEMPORARY_WORK_PARITY_RULES } from './questionnaireBuiltInTemporaryWorkDynamic.js';
import { addProtectionSpouseIdentityDocuments } from './questionnaireBuiltInProtectionSpouseIdentity.js';
import { PROTECTION_CERTIFIED_ROUTES, PROTECTION_PARITY_RULES, enrichProtectionDynamicPage } from './questionnaireBuiltInProtectionDynamic.js';
import { PARTNER_CERTIFIED_ROUTES, PARTNER_PARITY_RULES, enrichPartnerDynamicPage } from './questionnaireBuiltInPartnerDynamic.js';

export const QUESTIONNAIRE_LEGACY_CATALOG_VERSION = 7;

const TEMPORARY_WORK_SHARED_ROUTE_ORDER = [
  '/intake/temporary-work/start',
  '/intake/temporary-work/profile',
  '/intake/temporary-work/main-applicant/details',
  '/intake/temporary-work/main-applicant/other',
  '/intake/temporary-work/main-applicant/identity',
  '/intake/temporary-work/main-applicant/contact-details',
  '/intake/temporary-work/non-migrating',
  '/intake/temporary-work/main-applicant/employment',
  '/intake/temporary-work/main-applicant/education',
  '/intake/temporary-work/main-applicant/skills',
  '/intake/temporary-work/main-applicant/language',
  '/intake/temporary-work/spouse-partner/details',
  '/intake/temporary-work/spouse-partner/other-details',
  '/intake/temporary-work/spouse-partner/identity',
  '/intake/temporary-work/children/child-profile/details',
  '/intake/temporary-work/children/child-profile/other',
  '/intake/temporary-work/children/child-profile/identity',
  '/intake/temporary-work/children/child-profile/custody',
  '/intake/temporary-work/non-migrating/member-profile/details',
  '/intake/temporary-work/non-migrating/member-profile/passport',
  '/intake/temporary-work/non-migrating/member-profile/identity',
  '/intake/temporary-work/non-migrating/member-profile/other-names',
  '/intake/temporary-work/non-migrating/member-profile/citizenship',
  '/intake/temporary-work/non-migrating/member-profile/health',
  '/intake/temporary-work/all-applicants/visas',
  '/intake/temporary-work/all-applicants/travel-history',
  '/intake/temporary-work/all-applicants/countries-of-residence',
  '/intake/temporary-work/all-applicants/health',
  '/intake/temporary-work/all-applicants/character',
];

function orderTemporaryWorkPages(pages, visaContext) {
  const spouseInsertIndex = TEMPORARY_WORK_SHARED_ROUTE_ORDER.indexOf('/intake/temporary-work/main-applicant/language') + 1;
  const order = visaContext === '186'
    ? [
        ...TEMPORARY_WORK_SHARED_ROUTE_ORDER.slice(0, spouseInsertIndex),
        '/intake/temporary-work/spouse-partner/education',
        '/intake/temporary-work/spouse-partner/language',
        ...TEMPORARY_WORK_SHARED_ROUTE_ORDER.slice(spouseInsertIndex),
      ]
    : TEMPORARY_WORK_SHARED_ROUTE_ORDER;
  const routeOrder = new Map(order.map((route, index) => [route, index]));
  return [...pages].sort((left, right) => (routeOrder.get(left.route) ?? Number.MAX_SAFE_INTEGER) - (routeOrder.get(right.route) ?? Number.MAX_SAFE_INTEGER));
}

// Protection and Partner pages whose Client Portal code is the same as the 482 page (apart from a link,
// debug logging or button text). The admin copies of these pages were wrong or incomplete, so the
// rebuilt page is the 482 page itself, with this visa's ids, route and storage section.
const SAME_AS_482_CHILD_PAGES = ['children/child-profile/other', 'children/child-profile/custody'];
const KEEP_FROM_TARGET_METADATA = [
  'builtInPageId', 'storagePath', 'originalTitle', 'titleIncludesPerson', 'titleTemplate',
  'originalDisplayTitle', 'profileSection', 'profileRole', 'originalIntroBlocks', 'legacyCatalogVersion',
];

function adoptTemporaryWorkPages(pages, visaType) {
  let source = null;
  return pages.map((page) => {
    const suffix = SAME_AS_482_CHILD_PAGES.find((item) => page.route.endsWith(`/${item}`));
    if (!suffix) return page;
    source ||= builtInDefinition('temporary-work', '482', 'Skills in Demand Visa (482)');
    const from = source.pages.find((item) => item.route.endsWith(`/${suffix}`));
    if (!from) return page;
    const renamed = JSON.parse(
      JSON.stringify(from).replaceAll('temporary-work-', `${visaType}-`).replaceAll('temporary_work_', `${visaType}_`),
    );
    const metadata = { ...renamed.metadata };
    for (const key of KEEP_FROM_TARGET_METADATA) {
      if (page.metadata?.[key] !== undefined) metadata[key] = page.metadata[key];
      else delete metadata[key];
    }
    return {
      ...renamed,
      id: page.id, route: page.route, title: page.title, sectionKey: page.sectionKey,
      completionKey: page.completionKey, scope: page.scope, order: page.order, metadata,
    };
  });
}

function builtInDefinition(visaType, visaContext, title) {
  let sourcePages = [
    ...getQuestionnaireWorkflowPages(visaType),
    ...structuredClone(questionnaireBuiltInPages.filter(page =>
      page.route.startsWith(`/intake/${visaType}/`) &&
      !(visaContext === '482' && /\/spouse-partner\/(education|language)$/.test(page.route))
    )),
  ];
  if (visaType === 'protection') {
    sourcePages = applyQuestionnaireBuiltInProtectionEnrichment(sourcePages);
    sourcePages = addProtectionSpouseIdentityDocuments(sourcePages);
  }
  if (visaType === 'temporary-work' && visaContext === '482') {
    sourcePages = applyQuestionnaireBuiltInTemporaryWork482Enrichment(sourcePages);
  }
  if (visaType === 'temporary-work' && visaContext === '186') {
    sourcePages = applyQuestionnaireBuiltInTemporaryWork186Enrichment(sourcePages);
  }
  if (visaType === 'partner') {
    sourcePages = applyQuestionnaireBuiltInPartnerEnrichment(sourcePages);
  }
  let pages = applyQuestionnaireBuiltInConditionalRules(
    applyQuestionnaireBuiltInChoices(
      applyQuestionnaireBuiltInCharacter(
        applyQuestionnaireBuiltInIdentity(
          applyQuestionnaireBuiltInDetails(sourcePages)
        )
      )
    )
  );
  if (visaType === 'protection') {
    pages = pages.map((page) => ({ ...page, questions: mergeDatePartGroups(page.questions) }));
    pages = pages.map((page) => ({ ...page, questions: convertCountrySelects(page.questions) }));
    pages = applyProtectionRepeaterPresentationFallback(pages);
  }
  if (visaType === 'temporary-work' && visaContext === '482') {
    pages = finalizeTemporaryWork482Enrichment(pages);
    pages = applyTemporaryWorkRepeaterPresentationFallback(pages);
  }
  if (visaType === 'temporary-work' && visaContext === '186') {
    pages = finalizeTemporaryWork186Enrichment(pages);
    pages = applyTemporaryWorkRepeaterPresentationFallback(pages);
  }
  if (visaType === 'partner') {
    pages = finalizePartnerEnrichment(pages);
    pages = applyPartnerRepeaterPresentationFallback(pages);
  }
  if (visaType === 'temporary-work') {
    const character = structuredClone(temporaryWork482Definition.pages[0]);
    character.id = 'temporary-work-all-applicants-character';
    pages.push(character);
    pages = orderTemporaryWorkPages(pages, visaContext);
  }
  const preserveDisplayBaseline = question => {
    if (question.metadata?.originalLabel && question.metadata.originalLabel !== question.label) {
      question.metadata.originalDisplayLabel = question.label;
    }
    question.metadata?.fields?.forEach(preserveDisplayBaseline);
    question.followUps?.forEach(preserveDisplayBaseline);
  };
  pages.filter(page => page.metadata?.renderer === 'legacy').forEach(page => {
    page.metadata.originalDisplayTitle = page.title;
    if (page.route.includes('/non-migrating/member-profile/')) {
      page.metadata.titleIncludesPerson = true;
      page.metadata.titleTemplate = `${page.title} — {profileName}`;
      page.metadata.adminHiddenInProposed = true;
    }
    if (/\/(?:main-applicant|spouse-partner|children\/[^/]+)\/details$/.test(page.route)) page.metadata.titleIncludesPerson = true;
    page.questions.forEach(preserveDisplayBaseline);
  });
  if (visaType === 'protection') {
    pages = applyDynamicParity(pages.map(enrichProtectionDynamicPage), {
      rulesByRoute: PROTECTION_PARITY_RULES,
      certifiedRoutes: PROTECTION_CERTIFIED_ROUTES,
    });
    pages = adoptTemporaryWorkPages(pages, visaType);
  }
  if (visaType === 'partner') {
    pages = applyDynamicParity(pages.map(enrichPartnerDynamicPage), {
      rulesByRoute: PARTNER_PARITY_RULES,
      certifiedRoutes: PARTNER_CERTIFIED_ROUTES,
    });
    pages = adoptTemporaryWorkPages(pages, visaType);
  }
  if (visaType === 'temporary-work') {
    pages = applyDynamicParity(pages, {
      rulesByRoute: TEMPORARY_WORK_PARITY_RULES,
      certifiedRoutes: TEMPORARY_WORK_CERTIFIED_ROUTES[visaContext] || [],
    });
  }
  return {
    id: `built-in-${visaType}${visaContext ? `-${visaContext}` : ''}`,
    title,
    visaType,
    ...(visaContext ? { visaContext, visaContexts: [visaContext] } : { visaContexts: [] }),
    version: '1.0.0', status: 'active', schemaVersion: 1, revision: 0,
    pages: pages.map((page, index) => ({
      ...page,
      order: (index + 1) * 10,
      metadata: {
        ...page.metadata,
        legacyCatalogVersion: QUESTIONNAIRE_LEGACY_CATALOG_VERSION,
      },
    })),
  };
}

// These immutable source templates remain bundled even when Firebase is unavailable.
// Administrators create independent drafts; saving templates never writes client answers.
export const questionnaireBuiltInTemplates = [
  builtInDefinition('temporary-work', '482', 'Skills in Demand Visa (482)'),
  builtInDefinition('temporary-work', '186', 'Employer Nomination Visa (186)'),
  builtInDefinition('partner', null, 'Partner Visa Questionnaire (Subclasses 820/801/309/100)'),
  builtInDefinition('protection', null, 'Protection Visa (Subclass 866)'),
];

export function getBuiltInQuestionnaireDefinition({ visaType = 'temporary-work', visaContext } = {}) {
  const context = visaType === 'temporary-work' ? String(visaContext || '482') : null;
  return questionnaireBuiltInTemplates.find(definition =>
    definition.visaType === visaType && (!context || definition.visaContext === context)
  ) || null;
}

export function getBuiltInQuestionnairePage(id) {
  return questionnaireBuiltInTemplates.flatMap(definition => definition.pages)
    .find(page => page.metadata?.builtInPageId === id) || null;
}
