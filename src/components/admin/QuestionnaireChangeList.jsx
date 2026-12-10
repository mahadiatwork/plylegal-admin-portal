"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, CircleAlert } from "lucide-react";
import { groupChangesBySection } from "@/lib/questionnaireChangeSummary";

const KIND_STYLES = {
  added: { label: "New", className: "border-emerald-200 bg-emerald-50 text-emerald-800" },
  removed: { label: "Removed", className: "border-red-200 bg-red-50 text-red-700" },
  changed: { label: "Changed", className: "border-sky-200 bg-sky-50 text-sky-800" },
  moved: { label: "Moved", className: "border-gray-200 bg-gray-50 text-gray-700" },
};

/** Small count chips, e.g. "3 new questions". `summary` comes from compareQuestionnaires. */
export function ChangeSummaryChips({ summary }) {
  if (!summary) return null;
  const chips = [
    [summary.questionsAdded, "new question", "new questions", "added"],
    [summary.questionsRemoved, "question removed", "questions removed", "removed"],
    [summary.questionsChanged, "question changed", "questions changed", "changed"],
    [summary.questionsMoved, "question moved", "questions moved", "moved"],
    [summary.sectionsAdded, "new section", "new sections", "added"],
    [summary.sectionsRemoved, "section removed", "sections removed", "removed"],
    [summary.sectionsChanged, "section updated", "sections updated", "changed"],
  ].filter(([count]) => count > 0);
  if (!chips.length) return <span className="text-sm text-[#60786f]">No changes</span>;
  return (
    <div className="flex flex-wrap gap-2">
      {chips.map(([count, one, many, kind]) => (
        <span key={`${kind}-${one}`} className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${KIND_STYLES[kind].className}`}>
          {count} {count === 1 ? one : many}
        </span>
      ))}
    </div>
  );
}

const KIND_DOT = {
  added: "bg-emerald-500",
  removed: "bg-red-500",
  changed: "bg-sky-500",
  moved: "bg-gray-400",
};

function sectionBadge(changes) {
  const own = changes.find((change) => change.scope === "section" && (change.kind === "added" || change.kind === "removed"));
  if (!own) return null;
  return own.kind === "added"
    ? { label: "New section", className: "bg-emerald-50 text-emerald-800 border-emerald-200" }
    : { label: "Section removed", className: "bg-red-50 text-red-700 border-red-200" };
}

function ChangeRow({ change }) {
  const isWholeQuestion = change.scope === "question" && (change.kind === "added" || change.kind === "removed");
  const title = change.questionLabel || change.summary;
  // For added/removed questions the summary only repeats the question text, so it is left out.
  const detail = isWholeQuestion ? "" : change.questionLabel ? change.summary : "";
  const hasDetail = change.kind === "changed" && (change.before || change.after);
  return (
    <li className="flex items-start gap-3 px-4 py-2.5">
      <span className={`mt-2 h-2 w-2 shrink-0 rounded-full ${KIND_DOT[change.kind] || KIND_DOT.changed}`} aria-hidden="true" />
      <div className="min-w-0 flex-1 text-sm leading-snug">
        <p className="break-words text-[#17372e]">
          <span className="mr-1.5 text-xs font-semibold uppercase tracking-wide text-[#71857d]">{(KIND_STYLES[change.kind] || KIND_STYLES.changed).label}</span>
          {title}
        </p>
        {detail ? <p className="mt-0.5 break-words text-[#60786f]">{detail}</p> : null}
        {change.note ? <p className="mt-0.5 text-xs text-[#71857d]">{change.note}</p> : null}
        {hasDetail ? (
          <details className="mt-1 text-xs text-[#60786f]">
            <summary className="cursor-pointer select-none text-[#4F726B]">Before and after</summary>
            <div className="mt-1 space-y-1 rounded-md bg-[#f6faf8] p-2">
              <p className="break-words"><span className="font-semibold">Before:</span> {change.before}</p>
              <p className="break-words"><span className="font-semibold">After:</span> {change.after}</p>
            </div>
          </details>
        ) : null}
      </div>
      {change.risky ? (
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800" title="May affect answers clients have already saved">
          <CircleAlert className="h-3 w-3" />Check
        </span>
      ) : null}
    </li>
  );
}

const groupKey = (group) => group.sectionId || "__questionnaire__";

/**
 * The grouped list of changes. A tab row at the top filters it: All, only the changes that need
 * a careful look, or one section. In "All" every section can be collapsed or expanded.
 */
export function ChangeList({ changes }) {
  const groups = useMemo(() => groupChangesBySection(changes || []), [changes]);
  const riskyCount = useMemo(() => (changes || []).filter((change) => change.risky).length, [changes]);
  const [filter, setFilter] = useState("all");
  const [openKeys, setOpenKeys] = useState(() => new Set(groups.length <= 3 ? groups.map(groupKey) : []));

  if (!groups.length) return null;

  const activeFilter = filter === "all" || filter === "risky" || groups.some((group) => groupKey(group) === filter) ? filter : "all";
  const showAll = activeFilter === "all";

  let visible = groups;
  if (activeFilter === "risky") {
    visible = groups
      .map((group) => ({ ...group, changes: group.changes.filter((change) => change.risky) }))
      .filter((group) => group.changes.length);
  } else if (!showAll) {
    visible = groups.filter((group) => groupKey(group) === activeFilter);
  } else {
    // Sections that contain something risky come first, and risky rows lead inside each section.
    const hasRisk = (group) => group.changes.some((change) => change.risky);
    visible = [...groups]
      .map((group) => ({ ...group, changes: [...group.changes].sort((a, b) => Number(Boolean(b.risky)) - Number(Boolean(a.risky))) }))
      .sort((a, b) => Number(hasRisk(b)) - Number(hasRisk(a)));
  }

  const tabs = [
    { key: "all", label: "All", count: (changes || []).length },
    ...(riskyCount ? [{ key: "risky", label: "Needs a look", count: riskyCount, risky: true }] : []),
    ...groups.map((group) => ({ key: groupKey(group), label: group.sectionTitle, count: group.changes.length })),
  ];

  function toggle(key) {
    setOpenKeys((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  }

  return (
    <div>
      <div className="sticky top-0 z-10 -mx-1 mb-3 bg-white/95 px-1 pb-2 pt-1 backdrop-blur">
        <div role="tablist" aria-label="Show changes for" className="flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">
          {tabs.map((tab) => {
            const selected = activeFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setFilter(tab.key)}
                className={`max-w-[16rem] truncate rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  selected
                    ? "border-[#4F726B] bg-[#4F726B] text-white"
                    : tab.risky
                      ? "border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100"
                      : "border-[#d7e4de] bg-white text-[#38564b] hover:bg-[#e8f4ee]"
                }`}
                title={tab.label}
              >
                {tab.label} <span className={selected ? "text-white/80" : "text-[#71857d]"}>{tab.count}</span>
              </button>
            );
          })}
        </div>
        {showAll && groups.length > 1 ? (
          <div className="mt-2 flex gap-3 text-xs">
            <button type="button" className="text-[#4F726B] underline-offset-2 hover:underline" onClick={() => setOpenKeys(new Set(groups.map(groupKey)))}>Expand all</button>
            <button type="button" className="text-[#4F726B] underline-offset-2 hover:underline" onClick={() => setOpenKeys(new Set())}>Collapse all</button>
          </div>
        ) : null}
      </div>

      <div className="space-y-3">
        {visible.map((group) => {
          const key = groupKey(group);
          const badge = sectionBadge(group.changes);
          const rows = group.changes.filter((change) => !(change.scope === "section" && (change.kind === "added" || change.kind === "removed")));
          const open = !showAll || openKeys.has(key);
          const riskInGroup = group.changes.filter((change) => change.risky).length;
          const Chevron = open ? ChevronDown : ChevronRight;
          return (
            <section key={key} aria-label={group.sectionTitle} className="overflow-hidden rounded-xl border border-[#e1ebe6] bg-white">
              <button
                type="button"
                aria-expanded={open}
                disabled={!showAll}
                onClick={() => toggle(key)}
                className="flex w-full items-center gap-2 border-b border-[#e1ebe6] bg-[#f6faf8] px-4 py-2 text-left disabled:cursor-default"
              >
                <Chevron className={`h-4 w-4 shrink-0 text-[#60786f] ${showAll ? "" : "opacity-0"}`} aria-hidden="true" />
                <h4 className="min-w-0 flex-1 break-words text-sm font-semibold text-[#17372e]">{group.sectionTitle}</h4>
                {riskInGroup ? <span className="shrink-0 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">{riskInGroup} to check</span> : null}
                {badge ? <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badge.className}`}>{badge.label}</span> : null}
                <span className="shrink-0 text-xs text-[#71857d]">{group.changes.length} {group.changes.length === 1 ? "change" : "changes"}</span>
              </button>
              {open ? (
                rows.length ? (
                  <ul className="divide-y divide-[#eef3f0]">
                    {rows.map((change, index) => <ChangeRow key={change.id || `${change.scope}-${index}`} change={change} />)}
                  </ul>
                ) : (
                  <p className="px-4 py-2.5 text-sm text-[#60786f]">{group.changes[0]?.summary}</p>
                )
              ) : null}
            </section>
          );
        })}
      </div>
    </div>
  );
}
