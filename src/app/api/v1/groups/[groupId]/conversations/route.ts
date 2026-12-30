import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createConversationSchema } from "@shared/schemas";
import type { ConversationDTO, ConversationType, MessageKind } from "@shared/types";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { assertGroupMember } from "@/lib/privacy";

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

  const db = getDb();
  const rows = db
    .prepare(
      `
      SELECT c.id, c.group_id, c.type, c.title, c.created_at
      FROM conversations c
      JOIN conversation_participants cp ON cp.conversation_id = c.id
      WHERE c.group_id = ? AND cp.user_id = ?
      ORDER BY CASE c.type WHEN 'group' THEN 0 ELSE 1 END, c.created_at DESC
      `
    )
    .all(groupId, user.id) as Array<{
    id: string;
    group_id: string;
    type: ConversationType;
    title: string | null;
    created_at: string;
  }>;

  const partStmt = db.prepare(
    `
    SELECT u.id AS user_id, u.display_name, u.avatar_url
    FROM conversation_participants cp
    JOIN users u ON u.id = cp.user_id
    WHERE cp.conversation_id = ?
    ORDER BY u.display_name ASC
    `
  );

  const lastMsgStmt = db.prepare(
    `
    SELECT m.id, m.kind, m.content, u.display_name AS sender_name, m.created_at
    FROM messages m
    JOIN users u ON u.id = m.sender_id
    WHERE m.conversation_id = ?
    ORDER BY m.created_at DESC
    LIMIT 1
    `
  );

  const conversations: ConversationDTO[] = rows.map((row) => {
    const participants = (
      partStmt.all(row.id) as Array<{
        user_id: string;
        display_name: string;
        avatar_url: string | null;
      }>
    ).map((p) => ({
      userId: p.user_id,
      displayName: p.display_name,
      avatarUrl: p.avatar_url,
    }));

    const last = lastMsgStmt.get(row.id) as
      | {
          id: string;
          kind: MessageKind;
          content: string;
          sender_name: string;
          created_at: string;
        }
      | undefined;

    const otherParticipant = participants.find((p) => p.userId !== user.id);
    const resolvedTitle =
      row.type === "group"
        ? row.title || "Chat Grupal"
        : otherParticipant?.displayName || "Conversación 1:1";

    return {
      id: row.id,
      groupId: row.group_id,
      type: row.type,
      title: resolvedTitle,
      createdAt: row.created_at,
      participants,
      lastMessage: last
        ? {
            id: last.id,
            kind: last.kind,
            content: last.content,
            senderName: last.sender_name,
            createdAt: last.created_at,
          }
        : null,
    };
  });

  return NextResponse.json({ conversations });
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
  const parsed = createConversationSchema.safeParse(body);
  if (!parsed.success || parsed.data.type !== "direct" || !parsed.data.participantUserId) {
    return NextResponse.json({ error: "Selecciona un contacto del grupo." }, { status: 400 });
  }

  const targetUserId = parsed.data.participantUserId;
  if (targetUserId === user.id || !assertGroupMember(groupId, targetUserId)) {
    return NextResponse.json({ error: "El contacto no pertenece al grupo." }, { status: 400 });
  }

  const db = getDb();
  // Reuse existing direct conversation if present
  const existing = db
    .prepare(
      `
      SELECT c.id
      FROM conversations c
      JOIN conversation_participants p1 ON p1.conversation_id = c.id AND p1.user_id = ?
      JOIN conversation_participants p2 ON p2.conversation_id = c.id AND p2.user_id = ?
      WHERE c.group_id = ? AND c.type = 'direct'
      LIMIT 1
      `
    )
    .get(user.id, targetUserId, groupId) as { id: string } | undefined;

  if (existing) {
    return NextResponse.json({ conversationId: existing.id, created: false });
  }

  const convId = `conv_${crypto.randomBytes(6).toString("hex")}`;
  db.exec("BEGIN");
  try {
    db.prepare(
      "INSERT INTO conversations (id, group_id, type, title) VALUES (?, ?, 'direct', NULL)"
    ).run(convId, groupId);
    db.prepare(
      "INSERT INTO conversation_participants (conversation_id, user_id) VALUES (?, ?)"
    ).run(convId, user.id);
    db.prepare(
      "INSERT INTO conversation_participants (conversation_id, user_id) VALUES (?, ?)"
    ).run(convId, targetUserId);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  return NextResponse.json({ conversationId: convId, created: true }, { status: 201 });
}
