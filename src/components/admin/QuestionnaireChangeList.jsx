"use client";

import { CircleAlert } from "lucide-react";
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

/** The grouped, human-readable list of changes: one card per section, thin dividers between rows. */
export function ChangeList({ changes }) {
  const groups = groupChangesBySection(changes || []);
  if (!groups.length) return null;
  return (
    <div className="space-y-3">
      {groups.map((group) => {
        const badge = sectionBadge(group.changes);
        const rows = group.changes.filter((change) => !(change.scope === "section" && (change.kind === "added" || change.kind === "removed")));
        return (
          <section key={group.sectionId || "__questionnaire__"} aria-label={group.sectionTitle} className="overflow-hidden rounded-xl border border-[#e1ebe6] bg-white">
            <header className="flex items-center justify-between gap-3 border-b border-[#e1ebe6] bg-[#f6faf8] px-4 py-2">
              <h4 className="min-w-0 break-words text-sm font-semibold text-[#17372e]">{group.sectionTitle}</h4>
              {badge ? <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badge.className}`}>{badge.label}</span> : null}
            </header>
            {rows.length ? (
              <ul className="divide-y divide-[#eef3f0]">
                {rows.map((change, index) => <ChangeRow key={change.id || `${change.scope}-${index}`} change={change} />)}
              </ul>
            ) : (
              <p className="px-4 py-2.5 text-sm text-[#60786f]">{group.changes[0]?.summary}</p>
            )}
          </section>
        );
      })}
    </div>
  );
}
