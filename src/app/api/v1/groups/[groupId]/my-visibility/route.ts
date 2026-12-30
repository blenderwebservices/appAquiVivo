import { NextRequest, NextResponse } from "next/server";
import { updateVisibilitySchema } from "@shared/schemas";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { assertGroupMember } from "@/lib/privacy";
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

  const db = getDb();
  const rows = db
    .prepare(
      `
      SELECT
        u.id AS viewer_user_id,
        u.display_name,
        u.avatar_url,
        gm.role,
        COALESCE(cv.can_view_address, 0) AS can_view_address,
        COALESCE(cv.can_view_phone, 0) AS can_view_phone,
        COALESCE(cv.can_view_email, 0) AS can_view_email
      FROM group_members gm
      JOIN users u ON u.id = gm.user_id
      LEFT JOIN contact_visibility cv
        ON cv.owner_user_id = ?
        AND cv.viewer_user_id = u.id
        AND cv.group_id = gm.group_id
      WHERE gm.group_id = ?
        AND u.id != ?
      ORDER BY u.display_name ASC
      `
    )
    .all(user.id, groupId, user.id) as Array<{
    viewer_user_id: string;
    display_name: string;
    avatar_url: string | null;
    role: string;
    can_view_address: number;
    can_view_phone: number;
    can_view_email: number;
  }>;

  return NextResponse.json({
    rules: rows.map((r) => ({
      viewerUserId: r.viewer_user_id,
      displayName: r.display_name,
      avatarUrl: r.avatar_url,
      role: r.role,
      canViewAddress: r.can_view_address === 1,
      canViewPhone: r.can_view_phone === 1,
      canViewEmail: r.can_view_email === 1,
    })),
  });
}

export async function PUT(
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
  const parsed = updateVisibilitySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Reglas de visibilidad inválidas", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const db = getDb();
  const validMembers = new Set(
    (
      db
        .prepare("SELECT user_id FROM group_members WHERE group_id = ? AND user_id != ?")
        .all(groupId, user.id) as Array<{ user_id: string }>
    ).map((m) => m.user_id)
  );

  db.exec("BEGIN");
  try {
    db.prepare("DELETE FROM contact_visibility WHERE owner_user_id = ? AND group_id = ?").run(
      user.id,
      groupId
    );

    const insert = db.prepare(
      `
      INSERT INTO contact_visibility (
        owner_user_id, viewer_user_id, group_id,
        can_view_address, can_view_phone, can_view_email
      ) VALUES (?, ?, ?, ?, ?, ?)
      `
    );

    for (const rule of parsed.data.rules) {
      if (!validMembers.has(rule.viewerUserId)) continue;
      if (!rule.canViewAddress && !rule.canViewPhone && !rule.canViewEmail) continue;
      insert.run(
        user.id,
        rule.viewerUserId,
        groupId,
        rule.canViewAddress ? 1 : 0,
        rule.canViewPhone ? 1 : 0,
        rule.canViewEmail ? 1 : 0
      );
    }

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  emitGroupEvent(groupId, "directory");
  return NextResponse.json({ ok: true });
}
