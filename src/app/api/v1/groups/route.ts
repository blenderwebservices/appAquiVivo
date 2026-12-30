import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createGroupSchema } from "@shared/schemas";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function GET(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  const db = getDb();
  const groups = db
    .prepare(
      `
      SELECT
        g.id,
        g.name,
        g.description,
        g.created_by,
        g.created_at,
        gm.role,
        (SELECT COUNT(*) FROM group_members gm2 WHERE gm2.group_id = g.id) AS member_count
      FROM groups g
      JOIN group_members gm ON gm.group_id = g.id
      WHERE gm.user_id = ?
      ORDER BY g.created_at ASC
      `
    )
    .all(user.id);

  return NextResponse.json({ groups });
}

export async function POST(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  const body = await request.json();
  const parsed = createGroupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Datos inválidos", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const db = getDb();
  const groupId = `grp_${crypto.randomBytes(6).toString("hex")}`;
  const convId = `conv_${crypto.randomBytes(6).toString("hex")}`;

  db.exec("BEGIN");
  try {
    db.prepare("INSERT INTO groups (id, name, description, created_by) VALUES (?, ?, ?, ?)").run(
      groupId,
      parsed.data.name,
      parsed.data.description ?? null,
      user.id
    );
    db.prepare("INSERT INTO group_members (group_id, user_id, role) VALUES (?, ?, 'admin')").run(
      groupId,
      user.id
    );
    db.prepare(
      "INSERT INTO conversations (id, group_id, type, title) VALUES (?, ?, 'group', ?)"
    ).run(convId, groupId, `Chat General · ${parsed.data.name}`);
    db.prepare(
      "INSERT INTO conversation_participants (conversation_id, user_id) VALUES (?, ?)"
    ).run(convId, user.id);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  const group = db
    .prepare("SELECT id, name, description, created_by, created_at FROM groups WHERE id = ?")
    .get(groupId);

  return NextResponse.json({ group }, { status: 201 });
}
