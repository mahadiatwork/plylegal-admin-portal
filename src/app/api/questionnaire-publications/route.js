import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/adminSession";
import { canAccessQuestionnaireBuilder } from "@/lib/adminRoles";
import { db, initResult } from "@/lib/firebase-admin";
import { QUESTIONNAIRE_PUBLICATIONS_COLLECTION } from "@/lib/questionnairePublications";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LIST_LIMIT = 300;

function errorResponse(error, status = 500) {
  return NextResponse.json({ success: false, error }, { status });
}

function toIso(value) {
  if (!value) return null;
  if (typeof value?.toDate === "function") return value.toDate().toISOString();
  if (value instanceof Date) return value.toISOString();
  return typeof value === "string" ? value : null;
}

function serialize(doc, { withChanges }) {
  const data = doc.data() || {};
  const { changes, ...rest } = data;
  return {
    id: doc.id,
    ...rest,
    publishedAt: toIso(data.publishedAt),
    ...(withChanges ? { changes: Array.isArray(changes) ? changes : [] } : { changeCount: Array.isArray(changes) ? changes.length : 0 }),
  };
}

/**
 * Read-only version history, super admins only.
 *   GET /api/questionnaire-publications               -> list (no change details)
 *   GET /api/questionnaire-publications?id=<docId>    -> one record with its full change list
 */
export async function GET(request) {
  try {
    const session = await getAdminSession();
    if (!session) return errorResponse("Admin session is required", 401);
    if (!canAccessQuestionnaireBuilder(session.role)) return errorResponse("Super admin access is required", 403);
    if (!db) return errorResponse(initResult?.error || "Database not initialized", 500);

    const collection = db.collection(QUESTIONNAIRE_PUBLICATIONS_COLLECTION);
    const id = new URL(request.url).searchParams.get("id");
    if (id) {
      const snapshot = await collection.doc(id).get();
      if (!snapshot.exists) return errorResponse("Version not found", 404);
      return NextResponse.json({ success: true, publication: serialize(snapshot, { withChanges: true }) });
    }

    const snapshot = await collection.limit(LIST_LIMIT).get();
    const publications = snapshot.docs
      .map((doc) => serialize(doc, { withChanges: false }))
      .sort((left, right) => String(right.publishedAt || "").localeCompare(String(left.publishedAt || "")));
    return NextResponse.json({ success: true, publications });
  } catch (error) {
    console.error("Error loading questionnaire version history:", error);
    return errorResponse("Failed to load version history", 500);
  }
}
