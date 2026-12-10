import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/adminSession";
import { canAccessQuestionnaireBuilder } from "@/lib/adminRoles";
import {
  QUESTIONNAIRE_PREVIEW_TTL_SECONDS,
  createQuestionnairePreviewToken,
  getPreviewSecret,
} from "@/lib/questionnairePreviewToken.server";

export const dynamic = "force-dynamic";

function json(body, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

/**
 * Authorises a Client Portal preview for a signed-in questionnaire administrator and returns a
 * short-lived, single-purpose token. The questionnaire definition is sent to the iframe over
 * postMessage afterwards; it is never placed in the URL.
 */
export async function POST(request) {
  const session = await getAdminSession();
  if (!session) return json({ success: false, error: "Authentication required" }, 401);
  if (!canAccessQuestionnaireBuilder(session.role)) {
    return json({ success: false, error: "You do not have permission to preview questionnaires" }, 403);
  }
  if (!getPreviewSecret()) {
    return json({
      success: false,
      error: "Client preview is not configured. Set PREVIEW_TOKEN_SECRET in both apps.",
    }, 503);
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return json({ success: false, error: "Invalid request" }, 400);

  const requestOrigin = request.nextUrl?.origin || new URL(request.url).origin;
  const parentOrigin = typeof body.parentOrigin === "string" ? body.parentOrigin : "";
  let parsedParentOrigin = "";
  try {
    parsedParentOrigin = parentOrigin ? new URL(parentOrigin).origin : "";
  } catch {
    parsedParentOrigin = "";
  }
  if (!parsedParentOrigin || parsedParentOrigin !== requestOrigin) {
    return json({ success: false, error: "Preview must be requested from the admin portal origin" }, 403);
  }

  try {
    const token = createQuestionnairePreviewToken({
      visaType: body.visaType,
      visaContext: body.visaContext,
      route: body.route,
      profileId: body.profileId,
      parentOrigin,
    });
    return json({
      success: true,
      token,
      expiresInSeconds: QUESTIONNAIRE_PREVIEW_TTL_SECONDS,
    });
  } catch (error) {
    return json({ success: false, error: error.message || "Could not start preview" }, 400);
  }
}
