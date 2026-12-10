"use client";

import { useEffect, useRef, useState } from "react";
import { CircleAlert, Send, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ChangeList, ChangeSummaryChips } from "@/components/admin/QuestionnaireChangeList";

/**
 * Shown before a draft becomes the live questionnaire. It lists exactly what will change compared
 * with what is live now and asks for a short release note that is kept in Version history.
 *
 * review = { target, live, comparison, audience, reactivating }
 */
export function PublishReviewDialog({ review, onCancel, onConfirm }) {
  const [note, setNote] = useState("");
  const noteRef = useRef(null);
  const { target, live, comparison, audience, reactivating } = review;
  const hasChanges = Boolean(comparison?.hasChanges);
  const needsNote = hasChanges;
  const noteOk = !needsNote || note.trim().length >= 3;
  const risky = (comparison?.changes || []).filter((change) => change.risky);
  const others = (comparison?.changes || []).filter((change) => !change.risky);

  useEffect(() => {
    noteRef.current?.focus();
    function onKeyDown(event) {
      if (event.key === "Escape") onCancel();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onCancel]);

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4" role="presentation">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="publish-review-title"
        className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-2xl bg-white shadow-xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#e1ebe6] px-6 py-4">
          <div className="min-w-0">
            <h2 id="publish-review-title" className="text-lg font-semibold text-[#17372e]">
              {reactivating ? "Review changes before reactivating" : "Review changes before publishing"}
            </h2>
            <p className="mt-1 text-sm text-[#60786f]">
              {live
                ? <>“{target.title || target.id}” will become the live questionnaire for {audience}, replacing “{live.title || live.id}” (revision {live.revision}). The replaced version stays in Version history.</>
                : <>No questionnaire is live for {audience} yet. “{target.title || target.id}” will become the first live version.</>}
            </p>
          </div>
          <button type="button" aria-label="Close" onClick={onCancel} className="rounded p-1 text-[#60786f] hover:bg-[#e8f4ee]">
            <X className="h-5 w-5" />
          </button>
        </div>

        {live ? (
          <div className="space-y-3 border-b border-[#e1ebe6] px-6 py-3">
            <ChangeSummaryChips summary={comparison?.summary} />
            {risky.length ? (
              <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900" role="note">
                <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <p>
                  {risky.length} {risky.length === 1 ? "change needs" : "changes need"} a careful look (shown first). Removing or reshaping a question can affect answers clients have already saved.
                </p>
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto bg-white px-6 py-4">
          {live && hasChanges ? (
            <>
              {risky.length ? (
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-amber-900">Needs a careful look</h3>
                  <ChangeList changes={risky} />
                </div>
              ) : null}
              {others.length ? (
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-[#17372e]">{risky.length ? "Everything else" : "What will change"}</h3>
                  <ChangeList changes={others} />
                </div>
              ) : null}
            </>
          ) : live ? (
            <p className="rounded-lg border border-[#e1ebe6] bg-[#f6faf8] px-3 py-3 text-sm text-[#2f4a41]">
              This version is identical to the live questionnaire. Nothing will change for clients.
            </p>
          ) : null}

          <div>
            <label htmlFor="publish-release-note" className="mb-1 block text-sm font-semibold text-[#17372e]">
              Release note {needsNote ? <span className="text-red-600">*</span> : <span className="font-normal text-[#71857d]">(optional)</span>}
            </label>
            <Textarea
              id="publish-release-note"
              ref={noteRef}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              rows={3}
              maxLength={1000}
              placeholder="In a sentence or two: what changed and why. This is kept in Version history."
            />
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-[#e1ebe6] px-6 py-4 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
          <Button
            type="button"
            className="bg-[#173f35] text-white hover:bg-[#102f28]"
            disabled={!noteOk}
            onClick={() => onConfirm(note.trim())}
          >
            <Send className="h-4 w-4" />
            {reactivating ? "Reactivate" : live ? "Publish new version" : "Make live"}
          </Button>
        </div>
      </div>
    </div>
  );
}
