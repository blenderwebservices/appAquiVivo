import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { emitGroupEvent } from "@/lib/realtime";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const user = await getSessionUser(request);
  if (!user) {
    return NextResponse.json({ error: "Debes iniciar sesión para aceptar la invitación." }, { status: 401 });
  }

  const { token } = await context.params;
  const db = getDb();

  const inv = db
    .prepare("SELECT id, group_id, status, expires_at FROM invitations WHERE token = ?")
    .get(token) as
    | { id: string; group_id: string; status: string; expires_at: string }
    | undefined;

  if (!inv) {
    return NextResponse.json({ error: "Invitación no encontrada." }, { status: 404 });
  }

  if (inv.status === "expired" || new Date(inv.expires_at).getTime() < Date.now()) {
    db.prepare("UPDATE invitations SET status = 'expired' WHERE id = ?").run(inv.id);
    return NextResponse.json({ error: "Esta invitación ha expirado." }, { status: 410 });
  }

  if (inv.status === "declined") {
    return NextResponse.json({ error: "Esta invitación fue rechazada." }, { status: 410 });
  }

  db.exec("BEGIN");
  try {
    db.prepare(
      "INSERT OR IGNORE INTO group_members (group_id, user_id, role) VALUES (?, ?, 'member')"
    ).run(inv.group_id, user.id);

    // Ensure contact profile exists (opt-out by default until user opts in)
    db.prepare(
      "INSERT OR IGNORE INTO contact_profiles (user_id, is_sharing_enabled, full_name, email, phone) VALUES (?, 0, ?, ?, ?)"
    ).run(user.id, user.display_name, user.email, user.phone);

    // Add member to group's main group conversation(s)
    const groupConvs = db
      .prepare("SELECT id FROM conversations WHERE group_id = ? AND type = 'group'")
      .all(inv.group_id) as Array<{ id: string }>;
    for (const c of groupConvs) {
      db.prepare(
        "INSERT OR IGNORE INTO conversation_participants (conversation_id, user_id) VALUES (?, ?)"
      ).run(c.id, user.id);
    }

    db.prepare("UPDATE invitations SET status = 'accepted' WHERE id = ?").run(inv.id);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  emitGroupEvent(inv.group_id, "invite");
  emitGroupEvent(inv.group_id, "directory");

  return NextResponse.json({
    ok: true,
    groupId: inv.group_id,
    redirectTo: `/onboarding/privacy?groupId=${encodeURIComponent(inv.group_id)}`,
  });
}
