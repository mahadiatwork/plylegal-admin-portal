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

/** The grouped, human-readable list of changes. */
export function ChangeList({ changes }) {
  const groups = groupChangesBySection(changes || []);
  if (!groups.length) return null;
  return (
    <div className="space-y-4">
      {groups.map((group) => (
        <section key={group.sectionId || "__questionnaire__"} aria-label={group.sectionTitle}>
          <h4 className="mb-1.5 text-sm font-semibold text-[#17372e]">{group.sectionTitle}</h4>
          <ul className="space-y-1.5">
            {group.changes.map((change) => {
              const style = KIND_STYLES[change.kind] || KIND_STYLES.changed;
              const hasDetail = change.kind === "changed" && (change.before || change.after);
              return (
                <li key={change.id || `${change.scope}-${change.summary}`} className="rounded-lg border border-[#e1ebe6] bg-white px-3 py-2 text-sm text-[#2f4a41]">
                  <div className="flex items-start gap-2">
                    <span className={`mt-0.5 shrink-0 rounded border px-1.5 text-[11px] font-semibold ${style.className}`}>{style.label}</span>
                    <div className="min-w-0 flex-1">
                      {change.questionLabel ? <p className="break-words font-medium text-[#17372e]">{change.questionLabel}</p> : null}
                      <p className="break-words">{change.summary}</p>
                      {change.note ? <p className="mt-0.5 text-xs text-[#71857d]">{change.note}</p> : null}
                      {hasDetail ? (
                        <details className="mt-1 text-xs text-[#60786f]">
                          <summary className="cursor-pointer select-none">Before and after</summary>
                          <p className="mt-1 break-words"><span className="font-semibold">Before:</span> {change.before}</p>
                          <p className="break-words"><span className="font-semibold">After:</span> {change.after}</p>
                        </details>
                      ) : null}
                    </div>
                    {change.risky ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded border border-amber-200 bg-amber-50 px-1.5 text-[11px] font-semibold text-amber-800" title="May affect answers clients have already saved">
                        <CircleAlert className="h-3 w-3" />Check
                      </span>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
