import { NextRequest, NextResponse } from "next/server";
import { authVerifyEmailSchema } from "@shared/schemas";
import { getDb } from "@/lib/db";
import { hashToken } from "@/lib/passwords";
import { getSessionCookieConfig, getUserById, signJwt } from "@/lib/auth";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = authVerifyEmailSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Token inválido." }, { status: 400 });
    }

    const db = getDb();
    const tokenHash = hashToken(parsed.data.token);
    const row = db
      .prepare(
        "SELECT id, user_id, expires_at, used_at FROM email_verification_tokens WHERE token_hash = ?"
      )
      .get(tokenHash) as
      | { id: string; user_id: string; expires_at: string; used_at: string | null }
      | undefined;

    if (!row) {
      return NextResponse.json(
        { error: "El enlace de confirmación no es válido." },
        { status: 404 }
      );
    }

    if (row.used_at) {
      return NextResponse.json(
        { error: "Este enlace de confirmación ya fue utilizado." },
        { status: 410 }
      );
    }

    if (new Date(row.expires_at).getTime() < Date.now()) {
      return NextResponse.json(
        { error: "El enlace de confirmación ha expirado. Solicita uno nuevo." },
        { status: 410 }
      );
    }

    db.exec("BEGIN");
    try {
      db.prepare("UPDATE users SET email_verified = 1 WHERE id = ?").run(row.user_id);
      db.prepare("UPDATE email_verification_tokens SET used_at = datetime('now') WHERE id = ?").run(
        row.id
      );
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }

    const user = getUserById(row.user_id);
    if (!user) {
      return NextResponse.json({ error: "Usuario no encontrado." }, { status: 404 });
    }

    const firstGroup = db
      .prepare("SELECT group_id FROM group_members WHERE user_id = ? ORDER BY joined_at ASC LIMIT 1")
      .get(user.id) as { group_id: string } | undefined;

    const jwt = signJwt(user.id, user.email);
    const response = NextResponse.json({
      ok: true,
      user,
      firstGroupId: firstGroup?.group_id ?? null,
    });
    response.cookies.set(getSessionCookieConfig(jwt));
    return response;
  } catch {
    return NextResponse.json(
      { error: "No se pudo confirmar el correo." },
      { status: 500 }
    );
  }
}
