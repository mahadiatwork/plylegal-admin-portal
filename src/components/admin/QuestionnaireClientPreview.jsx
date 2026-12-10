"use client";
/* eslint-disable react-hooks/set-state-in-effect -- the session start effect performs an async token request and owns its state transitions */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Eye, Loader2, Maximize2, Minimize2, Monitor, RefreshCw, Smartphone, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  PREVIEW_MESSAGE,
  createDefinitionPreviewMessage,
  createNavigatePreviewMessage,
  createResetPreviewMessage,
  getDefinitionPreviewAudience,
  isTrustedPreviewEvent,
  preparePreviewDefinition,
  resolvePreviewNavigation,
} from "@/lib/questionnairePreviewAdmin";

const DEFAULT_CLIENT_URL = "http://localhost:5000";

function getClientUrl() {
  return process.env.NEXT_PUBLIC_CLIENT_PORTAL_URL || DEFAULT_CLIENT_URL;
}

/**
 * Embedded Client Portal preview.
 *
 * The iframe runs the real client questionnaire. The builder streams its current (unsaved)
 * definition over postMessage; the client validates the origin/source and renders it inside an
 * isolated, in-memory preview runtime.
 */
export function QuestionnaireClientPreview({
  open,
  onClose,
  expanded,
  onToggleExpanded,
  definition,
  activePage,
  previewPersonId,
  onPreviewPersonChange,
  people: providedPeople,
}) {
  const iframeRef = useRef(null);
  const definitionRef = useRef(definition);
  const activePageRef = useRef(activePage);
  const previewPersonIdRef = useRef(previewPersonId);
  const revisionRef = useRef(1);
  const readyRef = useRef(false);
  const [session, setSession] = useState({ key: null, token: null, error: "", starting: false });
  const [invalidMessage, setInvalidMessage] = useState("");
  const [awaitingValid, setAwaitingValid] = useState(false);
  const [viewport, setViewport] = useState("desktop");
  const [people, setPeople] = useState([]);
  const [location, setLocation] = useState(null);

  useEffect(() => { definitionRef.current = definition; }, [definition]);
  useEffect(() => { activePageRef.current = activePage; }, [activePage]);
  useEffect(() => { previewPersonIdRef.current = previewPersonId; }, [previewPersonId]);

  const audience = useMemo(() => getDefinitionPreviewAudience(definition), [definition]);
  const clientUrl = getClientUrl();
  const clientOrigin = useMemo(() => {
    try {
      return new URL(clientUrl).origin;
    } catch {
      return "";
    }
  }, [clientUrl]);

  const effectivePeople = providedPeople?.length ? providedPeople : people;
  const navigation = useMemo(() => resolvePreviewNavigation({
    pageRoute: activePage?.route,
    people: effectivePeople,
    preferredPersonId: previewPersonId,
  }), [activePage?.route, effectivePeople, previewPersonId]);

  // A new iframe session is only needed when the audience changes, not when the builder's
  // selected section changes (that is a navigation message inside the running preview).
  const audienceKey = `${audience.visaType}|${audience.visaContext}`;

  const sendToFrame = useCallback((message) => {
    const frame = iframeRef.current?.contentWindow;
    if (!frame || !clientOrigin) return false;
    frame.postMessage(message, clientOrigin);
    return true;
  }, [clientOrigin]);

  const sendDefinition = useCallback(({ force = false } = {}) => {
    const prepared = preparePreviewDefinition(definitionRef.current, revisionRef.current + 1);
    if (!prepared.ok) {
      setAwaitingValid(true);
      setInvalidMessage(prepared.errors[0] || "The questionnaire is not valid yet.");
      return false;
    }
    if (!readyRef.current && !force) return false;
    revisionRef.current += 1;
    const sent = sendToFrame(createDefinitionPreviewMessage(prepared.definition, revisionRef.current));
    if (sent) {
      setAwaitingValid(false);
      setInvalidMessage("");
    }
    return sent;
  }, [sendToFrame]);

  const sendNavigate = useCallback(() => {
    if (!readyRef.current) return;
    const current = resolvePreviewNavigation({
      pageRoute: activePageRef.current?.route,
      people: effectivePeople,
      preferredPersonId: previewPersonIdRef.current,
    });
    sendToFrame(createNavigatePreviewMessage(current.route, current.profileId));
  }, [effectivePeople, sendToFrame]);

  // Start (or restart) the iframe session when the preview opens or the audience changes.
  useEffect(() => {
    if (!open) return undefined;
    if (!audience.visaType || !navigation.route) {
      setSession({ key: null, token: null, starting: false, error: "Select a section before opening the preview." });
      return undefined;
    }
    if (session.key === audienceKey && session.token) return undefined;

    let cancelled = false;
    setSession({ key: audienceKey, token: null, starting: true, error: "" });
    readyRef.current = false;

    (async () => {
      try {
        const response = await fetch("/api/questionnaire-definitions/preview-session", {
          method: "POST",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            visaType: audience.visaType,
            visaContext: audience.visaContext,
            route: navigation.route,
            profileId: navigation.profileId,
            parentOrigin: window.location.origin,
          }),
        });
        const payload = await response.json().catch(() => ({}));
        if (cancelled) return;
        if (!response.ok || !payload?.success || !payload.token) {
          setSession({ key: audienceKey, token: null, starting: false, error: payload?.error || "Could not start the Client Portal preview." });
          return;
        }
        setSession({ key: audienceKey, token: payload.token, starting: false, error: "" });
      } catch {
        if (!cancelled) {
          setSession({ key: audienceKey, token: null, starting: false, error: "Could not reach the preview service." });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  // `navigation` is intentionally read through refs after the session starts.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audienceKey, open, session.key, session.token]);

  // Accept messages from the iframe only when origin and window match.
  useEffect(() => {
    if (!open || typeof window === "undefined") return undefined;
    const handleMessage = (event) => {
      const trusted = isTrustedPreviewEvent(event, {
        expectedOrigin: clientOrigin,
        expectedSource: iframeRef.current?.contentWindow,
      });
      if (!trusted) return;
      const message = event.data;
      if (message.type === PREVIEW_MESSAGE.READY) {
        readyRef.current = true;
        if (Array.isArray(message.people) && message.people.length) setPeople(message.people);
        sendDefinition({ force: true });
        sendNavigate();
        return;
      }
      if (message.type === PREVIEW_MESSAGE.PEOPLE) {
        if (Array.isArray(message.people)) setPeople(message.people);
        return;
      }
      if (message.type === PREVIEW_MESSAGE.INVALID) {
        setInvalidMessage(message.reason || "The Client Portal rejected the questionnaire definition.");
        setAwaitingValid(true);
        return;
      }
      if (message.type === PREVIEW_MESSAGE.LOCATION) {
        setLocation({ route: message.route, profileId: message.profileId || null });
      }
    };
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [clientOrigin, open, sendDefinition, sendNavigate]);

  // Debounced definition updates. Invalid edits keep the last valid preview and say so.
  useEffect(() => {
    if (!open || !session.token) return undefined;
    const timer = setTimeout(() => { sendDefinition(); }, 450);
    return () => clearTimeout(timer);
  }, [definition, open, sendDefinition, session.token]);

  // Follow the builder's selected section / applicant.
  useEffect(() => {
    if (!open || !session.token) return undefined;
    const timer = setTimeout(() => { sendNavigate(); }, 200);
    return () => clearTimeout(timer);
  }, [navigation.profileId, navigation.route, open, sendNavigate, session.token]);

  const resetAnswers = () => {
    sendToFrame(createResetPreviewMessage(navigation.route));
  };

  const frameSrc = session.token
    ? `${clientUrl.replace(/\/$/, "")}/preview/bootstrap?token=${encodeURIComponent(session.token)}`
    : "";

  if (!open) return null;

  return (
    <aside
      data-testid="client-preview-panel"
      className={`flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[#dbe4e0] bg-white shadow-md ${expanded ? "lg:w-[64%]" : "lg:w-[46%]"} w-full`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e4ece8] bg-[#f6faf8] px-4 py-3">
        <div className="flex items-center gap-2">
          <Eye className="h-4 w-4 text-[#4F726B]" />
          <div>
            <p className="text-sm font-semibold text-[#17372e]">Client preview</p>
            <p className="text-[11px] text-[#71857d]">Real Client Portal · unsaved draft · sample answers</p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <div role="group" aria-label="Preview viewport" className="mr-1 flex rounded-lg border border-[#d2dfd8] bg-white p-0.5">
            <button
              type="button"
              aria-pressed={viewport === "desktop"}
              data-testid="preview-viewport-desktop"
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium ${viewport === "desktop" ? "bg-[#244D42] text-white" : "text-[#45685d]"}`}
              onClick={() => setViewport("desktop")}
            >
              <Monitor className="h-3.5 w-3.5" />Desktop
            </button>
            <button
              type="button"
              aria-pressed={viewport === "mobile"}
              data-testid="preview-viewport-mobile"
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium ${viewport === "mobile" ? "bg-[#244D42] text-white" : "text-[#45685d]"}`}
              onClick={() => setViewport("mobile")}
            >
              <Smartphone className="h-3.5 w-3.5" />Mobile
            </button>
          </div>
          <Button type="button" variant="ghost" size="icon" aria-label="Reset preview answers" title="Reset preview answers" onClick={resetAnswers}>
            <RefreshCw className="h-4 w-4" />
          </Button>
          <Button type="button" variant="ghost" size="icon" aria-label={expanded ? "Shrink preview" : "Expand preview"} title={expanded ? "Shrink preview" : "Expand preview"} onClick={onToggleExpanded}>
            {expanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </Button>
          <Button type="button" variant="ghost" size="icon" aria-label="Close client preview" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {effectivePeople.length ? (
        <div className="flex flex-wrap items-center gap-2 border-b border-[#eef2f0] px-4 py-2">
          <label htmlFor="preview-as-person" className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#71857d]">Preview as</label>
          <select
            id="preview-as-person"
            data-testid="preview-as-person"
            className="rounded-lg border border-[#d2dfd8] bg-white px-2 py-1 text-xs text-[#24453b]"
            value={previewPersonId || ""}
            onChange={(event) => onPreviewPersonChange?.(event.target.value)}
          >
            {effectivePeople.map((person) => (
              <option key={person.id} value={person.id}>{person.label}</option>
            ))}
          </select>
          {location?.route ? <span className="ml-auto truncate font-mono text-[10px] text-[#8a9b95]">{location.route}{location.profileId ? ` · ${location.profileId}` : ""}</span> : null}
        </div>
      ) : null}

      {session.error ? (
        <div role="alert" className="m-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{session.error}</span>
        </div>
      ) : null}

      {awaitingValid ? (
        <div role="status" data-testid="client-preview-awaiting-valid" className="m-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>Awaiting a valid update. The preview is still showing your last valid questionnaire; make the highlighted change valid to see it here.{invalidMessage ? ` (${invalidMessage})` : ""}</span>
        </div>
      ) : null}

      <div className={`flex-1 overflow-hidden bg-[#E5EAFF] p-3 ${viewport === "mobile" ? "flex justify-center" : ""}`}>
        {!session.token ? (
          <div className="flex h-full min-h-[420px] items-center justify-center rounded-xl border border-dashed border-[#cbdad3] bg-white/70 text-center">
            {session.starting ? (
              <p role="status" className="flex items-center gap-2 text-sm text-[#60786f]"><Loader2 className="h-4 w-4 animate-spin" />Starting Client Portal preview…</p>
            ) : (
              <p className="max-w-xs px-4 text-sm text-[#71857d]">Choose a section to preview the Client Portal experience.</p>
            )}
          </div>
        ) : (
          <div
            className={`relative h-full overflow-hidden rounded-xl border border-[#cbdad3] bg-white shadow-sm ${viewport === "mobile" ? "mx-auto max-w-[390px]" : ""}`}
            style={viewport === "mobile" ? { width: 390, maxWidth: "100%" } : undefined}
          >
            <iframe
              ref={iframeRef}
              key={session.token}
              title="Client Portal preview"
              src={frameSrc}
              data-testid="client-preview-frame"
              className="h-[min(78vh,900px)] w-full border-0 bg-white"
              onLoad={() => {
                // The admin may load before the child attaches its listener; REQUEST_DEFINITION
                // makes the child re-announce readiness.
                sendToFrame({ channel: "ply-questionnaire-preview", type: PREVIEW_MESSAGE.REQUEST_DEFINITION });
              }}
            />
          </div>
        )}
      </div>
    </aside>
  );
}
