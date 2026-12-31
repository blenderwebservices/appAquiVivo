import { NextRequest, NextResponse } from "next/server";
import { adminUpdatePermissionsSchema } from "@shared/schemas";
import { getAuthContext, getUserById } from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ userId: string }> }
) {
  const ctx = await getAuthContext(request);
  const superadmin = ctx?.impersonatedBy ?? (ctx?.user.is_superadmin ? ctx.user : null);
  if (!superadmin) {
    return NextResponse.json({ error: "Acceso restringido a superadmin." }, { status: 403 });
  }

  const { userId } = await context.params;
  const target = getUserById(userId);
  if (!target) {
    return NextResponse.json({ error: "Usuario no encontrado." }, { status: 404 });
  }

  const db = getDb();
  const profile = db
    .prepare(
      "SELECT is_sharing_enabled, full_name, phone, email, address_text FROM contact_profiles WHERE user_id = ?"
    )
    .get(userId) as
    | {
        is_sharing_enabled: number;
        full_name: string | null;
        phone: string | null;
        email: string | null;
        address_text: string | null;
      }
    | undefined;

  const memberships = db
    .prepare(
      `
      SELECT gm.group_id, g.name AS group_name, gm.role
      FROM group_members gm
      JOIN groups g ON g.id = gm.group_id
      WHERE gm.user_id = ?
      ORDER BY g.created_at ASC
      `
    )
    .all(userId) as Array<{ group_id: string; group_name: string; role: "admin" | "member" }>;

  const groupsWithRules = memberships.map((m) => {
    const members = db
      .prepare(
        `
        SELECT
          u.id AS viewer_user_id,
          u.display_name,
          COALESCE(cv.can_view_address, 0) AS can_view_address,
          COALESCE(cv.can_view_phone, 0) AS can_view_phone,
          COALESCE(cv.can_view_email, 0) AS can_view_email
        FROM group_members gm
        JOIN users u ON u.id = gm.user_id
        LEFT JOIN contact_visibility cv
          ON cv.group_id = gm.group_id
         AND cv.owner_user_id = ?
         AND cv.viewer_user_id = gm.user_id
        WHERE gm.group_id = ? AND gm.user_id != ?
        ORDER BY u.display_name ASC
        `
      )
      .all(userId, m.group_id, userId) as Array<{
      viewer_user_id: string;
      display_name: string;
      can_view_address: number;
      can_view_phone: number;
      can_view_email: number;
    }>;

    return {
      groupId: m.group_id,
      groupName: m.group_name,
      role: m.role,
      visibilityRules: members.map((r) => ({
        viewerUserId: r.viewer_user_id,
        displayName: r.display_name,
        canViewAddress: Boolean(r.can_view_address),
        canViewPhone: Boolean(r.can_view_phone),
        canViewEmail: Boolean(r.can_view_email),
      })),
    };
  });

  return NextResponse.json({
    user: target,
    isSharingEnabled: Boolean(profile?.is_sharing_enabled),
    groups: groupsWithRules,
  });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ userId: string }> }
) {
  const ctx = await getAuthContext(request);
  const superadmin = ctx?.impersonatedBy ?? (ctx?.user.is_superadmin ? ctx.user : null);
  if (!superadmin) {
    return NextResponse.json({ error: "Acceso restringido a superadmin." }, { status: 403 });
  }

  const { userId } = await context.params;
  const target = getUserById(userId);
  if (!target) {
    return NextResponse.json({ error: "Usuario no encontrado." }, { status: 404 });
  }

  try {
    const body = await request.json();
    const parsed = adminUpdatePermissionsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Datos inválidos.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const db = getDb();
    db.exec("BEGIN");
    try {
      if (typeof parsed.data.emailVerified === "boolean") {
        db.prepare("UPDATE users SET email_verified = ? WHERE id = ?").run(
          parsed.data.emailVerified ? 1 : 0,
          userId
        );
      }

      if (typeof parsed.data.isSharingEnabled === "boolean") {
        db.prepare(
          `INSERT INTO contact_profiles (user_id, is_sharing_enabled, full_name, email, phone)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(user_id) DO UPDATE SET is_sharing_enabled = excluded.is_sharing_enabled, updated_at = datetime('now')`
        ).run(
          userId,
          parsed.data.isSharingEnabled ? 1 : 0,
          target.display_name,
          target.email,
          target.phone
        );
      }

      if (parsed.data.groupRoles) {
        const updateRole = db.prepare(
          "UPDATE group_members SET role = ? WHERE group_id = ? AND user_id = ?"
        );
        for (const gr of parsed.data.groupRoles) {
          updateRole.run(gr.role, gr.groupId, userId);
        }
      }

      if (parsed.data.visibilityRules) {
        const upsertRule = db.prepare(`
          INSERT INTO contact_visibility (
            owner_user_id, viewer_user_id, group_id,
            can_view_address, can_view_phone, can_view_email, granted_at
          ) VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
          ON CONFLICT(owner_user_id, viewer_user_id, group_id)
          DO UPDATE SET
            can_view_address = excluded.can_view_address,
            can_view_phone = excluded.can_view_phone,
            can_view_email = excluded.can_view_email,
            granted_at = datetime('now')
        `);
        for (const r of parsed.data.visibilityRules) {
          upsertRule.run(
            userId,
            r.viewerUserId,
            r.groupId,
            r.canViewAddress ? 1 : 0,
            r.canViewPhone ? 1 : 0,
            r.canViewEmail ? 1 : 0
          );
        }
      }

      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "No se pudieron actualizar los permisos." },
      { status: 500 }
    );
  }
}
