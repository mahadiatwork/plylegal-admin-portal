"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ChangeList, ChangeSummaryChips } from "@/components/admin/QuestionnaireChangeList";

function formatWhen(value) {
  if (!value) return "Unknown date";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Unknown date"
    : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

async function getJson(url) {
  const response = await fetch(url, { credentials: "same-origin", cache: "no-store" });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload?.success === false) throw new Error(payload?.error || "Could not load version history.");
  return payload;
}

/**
 * Read-only list of every time a questionnaire was made live: when, by whom, the release note
 * and what changed compared with the version it replaced.
 */
export function QuestionnaireVersionHistory({ activeDefinitions = [], onClose }) {
  const [publications, setPublications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [openId, setOpenId] = useState("");
  const [details, setDetails] = useState({});
  const [detailLoading, setDetailLoading] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const payload = await getJson("/api/questionnaire-publications");
      setPublications(Array.isArray(payload.publications) ? payload.publications : []);
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    function onKeyDown(event) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  async function toggle(publication) {
    if (openId === publication.id) { setOpenId(""); return; }
    setOpenId(publication.id);
    if (details[publication.id]) return;
    setDetailLoading(publication.id);
    try {
      const payload = await getJson(`/api/questionnaire-publications?id=${encodeURIComponent(publication.id)}`);
      setDetails((current) => ({ ...current, [publication.id]: payload.publication }));
    } catch (detailError) {
      setError(detailError.message);
    } finally {
      setDetailLoading("");
    }
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4" role="presentation">
      <div role="dialog" aria-modal="true" aria-labelledby="version-history-title" className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-2xl bg-white shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#e1ebe6] px-6 py-4">
          <div>
            <h2 id="version-history-title" className="text-lg font-semibold text-[#17372e]">Version history</h2>
            <p className="mt-1 text-sm text-[#60786f]">Every time a questionnaire was made live, newest first. This list is read-only.</p>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className="rounded p-1 text-[#60786f] hover:bg-[#e8f4ee]">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-4">
          {activeDefinitions.length ? (
            <section aria-label="Live now">
              <h3 className="mb-2 text-sm font-semibold text-[#17372e]">Live now</h3>
              <ul className="space-y-2">
                {activeDefinitions.map((definition) => (
                  <li key={definition.id} className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                    <p className="font-medium">{definition.title || definition.id}</p>
                    <p className="text-xs">Revision {definition.revision ?? "?"}{definition.publishedAt ? ` · made live ${formatWhen(definition.publishedAt)}` : ""}</p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section aria-label="Past versions">
            <h3 className="mb-2 text-sm font-semibold text-[#17372e]">History</h3>
            {loading ? (
              <p className="flex items-center gap-2 text-sm text-[#60786f]"><Loader2 className="h-4 w-4 animate-spin" />Loading…</p>
            ) : error ? (
              <p className="text-sm text-red-700" role="alert">{error} <button type="button" className="underline" onClick={load}>Try again</button></p>
            ) : publications.length === 0 ? (
              <p className="rounded-lg border border-[#e1ebe6] bg-[#f6faf8] px-3 py-3 text-sm text-[#2f4a41]">
                Nothing recorded yet. Each time you publish a questionnaire from now on, it will appear here with what changed.
              </p>
            ) : (
              <ul className="space-y-2">
                {publications.map((publication) => {
                  const open = openId === publication.id;
                  const detail = details[publication.id];
                  return (
                    <li key={publication.id} className="rounded-lg border border-[#e1ebe6]">
                      <button type="button" className="flex w-full items-start justify-between gap-3 px-3 py-2 text-left" aria-expanded={open} onClick={() => toggle(publication)}>
                        <span className="min-w-0">
                          <span className="block break-words text-sm font-medium text-[#17372e]">{publication.title}</span>
                          <span className="block text-xs text-[#60786f]">
                            {formatWhen(publication.publishedAt)}{publication.publishedBy ? ` · ${publication.publishedBy}` : ""} · revision {publication.revision}
                            {publication.reactivated ? " · reactivated" : ""}
                          </span>
                          {publication.releaseNote ? <span className="mt-1 block break-words text-sm text-[#2f4a41]">{publication.releaseNote}</span> : null}
                        </span>
                        <span className="shrink-0 text-xs text-[#60786f]">{open ? "Hide" : "Details"}</span>
                      </button>
                      {open ? (
                        <div className="space-y-3 border-t border-[#e1ebe6] px-3 py-3">
                          {publication.firstPublication ? (
                            <p className="text-sm text-[#2f4a41]">First live version for this audience.</p>
                          ) : (
                            <p className="text-sm text-[#2f4a41]">
                              Replaced “{publication.replacedTitle || publication.replacedDefinitionId}”{publication.replacedRevision != null ? ` (revision ${publication.replacedRevision})` : ""}.
                            </p>
                          )}
                          <ChangeSummaryChips summary={publication.summary} />
                          {detailLoading === publication.id ? (
                            <p className="flex items-center gap-2 text-sm text-[#60786f]"><Loader2 className="h-4 w-4 animate-spin" />Loading changes…</p>
                          ) : detail ? (
                            <>
                              <ChangeList changes={detail.changes} />
                              {detail.changesTruncated ? <p className="text-xs text-[#71857d]">Only the first part of a very long change list is kept.</p> : null}
                            </>
                          ) : null}
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        <div className="flex justify-end border-t border-[#e1ebe6] px-6 py-4">
          <Button type="button" variant="outline" onClick={onClose}>Close</Button>
        </div>
      </div>
    </div>
  );
}
