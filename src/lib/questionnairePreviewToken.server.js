import { createHmac, randomUUID } from "node:crypto";

/**
 * Mints the short-lived token the Client Portal verifies before activating a preview.
 * Both apps must be configured with the same `PREVIEW_TOKEN_SECRET`.
 */

export const QUESTIONNAIRE_PREVIEW_PURPOSE = "questionnaire-preview";
export const QUESTIONNAIRE_PREVIEW_TTL_SECONDS = 15 * 60;

export function getPreviewSecret(env = process.env) {
  if (env.PREVIEW_TOKEN_SECRET) return env.PREVIEW_TOKEN_SECRET;
  // Local development convenience only. Production must configure a shared secret.
  return env.NODE_ENV === "production" ? "" : "ply-questionnaire-preview-dev-secret";
}

function isHttpOrigin(value) {
  if (typeof value !== "string" || value.length > 300) return false;
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") &&
      url.origin === value.replace(/\/$/, "") &&
      !url.username && !url.password;
  } catch {
    return false;
  }
}

export function createQuestionnairePreviewToken({
  visaType,
  visaContext = null,
  route,
  profileId = null,
  parentOrigin,
  sid,
  now = Date.now(),
  secret = getPreviewSecret(),
} = {}) {
  if (!secret) throw new Error("PREVIEW_TOKEN_SECRET is not configured");
  if (typeof visaType !== "string" || !/^[a-z][a-z0-9-]{1,40}$/.test(visaType)) {
    throw new Error("Invalid visa type");
  }
  if (!isHttpOrigin(parentOrigin)) throw new Error("Invalid parent origin");
  if (typeof route !== "string" || !route.startsWith(`/intake/${visaType}/`)) {
    throw new Error("Invalid preview route");
  }

  const payload = {
    purpose: QUESTIONNAIRE_PREVIEW_PURPOSE,
    sid: sid || randomUUID(),
    visaType,
    visaContext: visaContext === "186" || visaContext === "482" ? visaContext : null,
    route: route.split("?")[0],
    profileId: typeof profileId === "string" && profileId ? profileId.slice(0, 120) : null,
    parentOrigin,
    exp: Math.floor(now / 1000) + QUESTIONNAIRE_PREVIEW_TTL_SECONDS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac("sha256", secret).update(encodedPayload).digest("base64url");
  return `${encodedPayload}.${signature}`;
}
