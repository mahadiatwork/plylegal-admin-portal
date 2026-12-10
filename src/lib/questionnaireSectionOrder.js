/**
 * Order overrides for the standard questionnaire sidebar. Unlike definition navigation, this
 * changes only section order: the standard groups, fallback pages and completion rules remain.
 * Keep admin questionnaireSectionOrder.js and client questionnaires/sectionOrder.js in sync.
 */
export const NAVIGATION_MODE_ORDERED = "ordered";

export function isOrderedNavigation(definition) {
  return definition?.navigation?.mode === NAVIGATION_MODE_ORDERED;
}

export function sectionOrderRoute(href) {
  return String(href || "").split("?")[0].replace(/\/+$/, "")
    .replace(/(\/children\/)[^/]+(\/[^/]+)$/, "$1child-profile$2")
    .replace(/(\/non-migrating\/)[^/]+(\/[^/]+)$/, "$1member-profile$2");
}

/** Workflow screens stay in their standard positions. Sections stay in their own group. */
export function isOrderableSectionRoute(route) {
  if (typeof route !== "string" || /[?#]/.test(route)) return false;
  return /^\/intake\/[^/]+\/(?:main-applicant|spouse-partner|family-sponsor|relationships|all-applicants)\/[^/]+$/.test(route)
    || /^\/intake\/[^/]+\/(?:children\/child-profile|non-migrating\/member-profile)\/[^/]+$/.test(route);
}

/**
 * Sort only slots named in the override, separately for each group and person. Unknown/fallback
 * sections and workflow screens keep their positions. Accepts sidebar objects or route strings.
 */
export function orderQuestionnaireSections(items, definition, hrefOf = (item) => item.href) {
  if (!isOrderedNavigation(definition) || !Array.isArray(definition.navigation.sectionOrder)) return items;
  const ranks = new Map(definition.navigation.sectionOrder.map((route, index) => [route, index]));
  const buckets = new Map();
  items.forEach((item, index) => {
    const href = String(hrefOf(item) || "");
    const route = sectionOrderRoute(href);
    if (!isOrderableSectionRoute(route) || !ranks.has(route)) return;
    const [pathname, query = ""] = href.split("?", 2);
    const group = `${pathname.replace(/\/[^/]+\/?$/, "")}?${new URLSearchParams(query).get("profileId") || ""}`;
    if (!buckets.has(group)) buckets.set(group, []);
    buckets.get(group).push({ item, index, rank: ranks.get(route) });
  });
  const ordered = [...items];
  buckets.forEach((bucket) => {
    const sorted = [...bucket].sort((left, right) => left.rank - right.rank || left.index - right.index);
    bucket.forEach(({ index }, position) => { ordered[index] = sorted[position].item; });
  });
  return ordered;
}

export function getSectionOrderIssues(definition) {
  const { navigation } = definition;
  const issues = Object.keys(navigation)
    .filter((key) => !["mode", "sectionOrder"].includes(key))
    .map((key) => `definition.navigation.${key} is not supported`);
  if (!Array.isArray(navigation.sectionOrder)) return [...issues, "definition.navigation.sectionOrder must be an array"];
  const seen = new Set();
  navigation.sectionOrder.forEach((route, index) => {
    if (typeof route !== "string" || !isOrderableSectionRoute(route) || !route.startsWith(`/intake/${definition.visaType}/`)) {
      issues.push(`definition.navigation.sectionOrder[${index}] must be a section route for this visa`);
    } else if (seen.has(route)) {
      issues.push(`definition.navigation.sectionOrder[${index}] is duplicated`);
    }
    seen.add(route);
  });
  return issues;
}
