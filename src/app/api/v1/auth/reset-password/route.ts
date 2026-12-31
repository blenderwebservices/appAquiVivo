import { NextRequest, NextResponse } from "next/server";
import { authResetPasswordSchema } from "@shared/schemas";
import { getDb } from "@/lib/db";
import { hashPassword, hashToken } from "@/lib/passwords";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = authResetPasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Revisa que la contraseña tenga al menos 8 caracteres." },
        { status: 400 }
      );
    }

    const db = getDb();
    const tokenHash = hashToken(parsed.data.token);
    const row = db
      .prepare(
        "SELECT id, user_id, expires_at, used_at FROM password_reset_tokens WHERE token_hash = ?"
      )
      .get(tokenHash) as
      | { id: string; user_id: string; expires_at: string; used_at: string | null }
      | undefined;

    if (!row) {
      return NextResponse.json(
        { error: "El enlace de recuperación no es válido." },
        { status: 404 }
      );
    }
    if (row.used_at) {
      return NextResponse.json(
        { error: "Este enlace de recuperación ya fue utilizado." },
        { status: 410 }
      );
    }
    if (new Date(row.expires_at).getTime() < Date.now()) {
      return NextResponse.json(
        { error: "El enlace de recuperación ha expirado. Solicita uno nuevo." },
        { status: 410 }
      );
    }

    const newHash = hashPassword(parsed.data.password);
    db.exec("BEGIN");
    try {
      db.prepare("UPDATE users SET password_hash = ?, email_verified = 1 WHERE id = ?").run(
        newHash,
        row.user_id
      );
      db.prepare("UPDATE password_reset_tokens SET used_at = datetime('now') WHERE id = ?").run(
        row.id
      );
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }

    return NextResponse.json({
      ok: true,
      message: "Tu contraseña ha sido actualizada. Ya puedes iniciar sesión.",
    });
  } catch {
    return NextResponse.json(
      { error: "No se pudo restablecer la contraseña." },
      { status: 500 }
    );
  }
}
