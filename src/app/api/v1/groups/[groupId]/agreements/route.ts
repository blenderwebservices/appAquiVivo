import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createAgreementSchema } from "@shared/schemas";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { assertGroupMember, getVisibleAgreements } from "@/lib/privacy";
import { emitGroupEvent } from "@/lib/realtime";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ groupId: string }> }
) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  const { groupId } = await context.params;
  if (!assertGroupMember(groupId, user.id)) {
    return NextResponse.json({ error: "Sin acceso a este grupo" }, { status: 403 });
  }

  const agreements = getVisibleAgreements(groupId, user.id);
  return NextResponse.json({ agreements });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ groupId: string }> }
) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  const { groupId } = await context.params;
  if (!assertGroupMember(groupId, user.id)) {
    return NextResponse.json({ error: "Sin acceso a este grupo" }, { status: 403 });
  }

  const body = await request.json();
  const parsed = createAgreementSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Datos del acuerdo inválidos", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const db = getDb();
  // Verify user belongs to source conversation inside this group
  const conv = db
    .prepare(
      `
      SELECT c.id
      FROM conversations c
      JOIN conversation_participants cp ON cp.conversation_id = c.id
      WHERE c.id = ? AND c.group_id = ? AND cp.user_id = ?
      `
    )
    .get(parsed.data.sourceConversationId, groupId, user.id) as { id: string } | undefined;

  if (!conv) {
    return NextResponse.json(
      { error: "No tienes acceso a la conversación de origen." },
      { status: 403 }
    );
  }

  // Determine required approvers: all conversation participants (or validated subset including proposer)
  const convParticipants = (
    db
      .prepare("SELECT user_id FROM conversation_participants WHERE conversation_id = ?")
      .all(conv.id) as Array<{ user_id: string }>
  ).map((p) => p.user_id);

  let approverIds = convParticipants;
  if (parsed.data.participantUserIds && parsed.data.participantUserIds.length > 0) {
    const allowed = new Set(convParticipants);
    approverIds = Array.from(
      new Set([
        user.id,
        ...parsed.data.participantUserIds.filter((uid) => allowed.has(uid)),
      ])
    );
  }

  if (approverIds.length < 2) {
    return NextResponse.json(
      { error: "Un acuerdo requiere al menos 2 participantes para consensuar." },
      { status: 400 }
    );
  }

  const agreementId = `agr_${crypto.randomBytes(6).toString("hex")}`;
  const now = new Date().toISOString();

  db.exec("BEGIN");
  try {
    db.prepare(
      `
      INSERT INTO agreements (
        id, group_id, source_conversation_id, source_message_id,
        proposed_by, title, summary, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending_consent', ?)
      `
    ).run(
      agreementId,
      groupId,
      conv.id,
      parsed.data.sourceMessageId ?? null,
      user.id,
      parsed.data.title,
      parsed.data.summary,
      now
    );

    const insertApproval = db.prepare(
      "INSERT INTO agreement_approvals (agreement_id, user_id, decision, decided_at) VALUES (?, ?, ?, ?)"
    );

    for (const uid of approverIds) {
      const isProposer = uid === user.id;
      insertApproval.run(
        agreementId,
        uid,
        isProposer ? "approved" : "pending",
        isProposer ? now : null
      );
    }

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  emitGroupEvent(groupId, "agreement");
  return NextResponse.json({ agreementId, status: "pending_consent" }, { status: 201 });
}
