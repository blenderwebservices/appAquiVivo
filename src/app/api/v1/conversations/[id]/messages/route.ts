import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createMessageSchema } from "@shared/schemas";
import type { MessageDTO, MessageKind } from "@shared/types";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { emitGroupEvent } from "@/lib/realtime";

function assertConversationParticipant(conversationId: string, userId: string): { groupId: string } | null {
  const db = getDb();
  const row = db
    .prepare(
      `
      SELECT c.group_id
      FROM conversations c
      JOIN conversation_participants cp ON cp.conversation_id = c.id
      WHERE c.id = ? AND cp.user_id = ?
      `
    )
    .get(conversationId, userId) as { group_id: string } | undefined;
  return row ? { groupId: row.group_id } : null;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  const { id: conversationId } = await context.params;
  if (!assertConversationParticipant(conversationId, user.id)) {
    return NextResponse.json({ error: "Sin acceso a esta conversación" }, { status: 403 });
  }

  const db = getDb();
  const rows = db
    .prepare(
      `
      SELECT
        m.id,
        m.conversation_id,
        m.sender_id,
        u.display_name AS sender_name,
        u.avatar_url AS sender_avatar,
        m.kind,
        m.content,
        m.created_at
      FROM messages m
      JOIN users u ON u.id = m.sender_id
      WHERE m.conversation_id = ?
      ORDER BY m.created_at ASC
      `
    )
    .all(conversationId) as Array<{
    id: string;
    conversation_id: string;
    sender_id: string;
    sender_name: string;
    sender_avatar: string | null;
    kind: MessageKind;
    content: string;
    created_at: string;
  }>;

  const messages: MessageDTO[] = rows.map((r) => ({
    id: r.id,
    conversationId: r.conversation_id,
    senderId: r.sender_id,
    senderName: r.sender_name,
    senderAvatar: r.sender_avatar,
    kind: r.kind,
    content: r.content,
    createdAt: r.created_at,
  }));

  return NextResponse.json({ messages });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "No autenticado" }, { status: 401 });

  const { id: conversationId } = await context.params;
  const membership = assertConversationParticipant(conversationId, user.id);
  if (!membership) {
    return NextResponse.json({ error: "Sin acceso a esta conversación" }, { status: 403 });
  }

  const body = await request.json();
  const parsed = createMessageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Mensaje inválido", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const db = getDb();
  const id = `msg_${crypto.randomBytes(6).toString("hex")}`;
  const createdAt = new Date().toISOString();

  db.prepare(
    "INSERT INTO messages (id, conversation_id, sender_id, kind, content, created_at) VALUES (?, ?, ?, ?, ?, ?)"
  ).run(id, conversationId, user.id, parsed.data.kind, parsed.data.content, createdAt);

  emitGroupEvent(membership.groupId, "message");

  const message: MessageDTO = {
    id,
    conversationId,
    senderId: user.id,
    senderName: user.display_name,
    senderAvatar: user.avatar_url,
    kind: parsed.data.kind,
    content: parsed.data.content,
    createdAt,
  };

  return NextResponse.json({ message }, { status: 201 });
}
