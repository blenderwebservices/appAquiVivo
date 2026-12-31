import { NextRequest, NextResponse } from "next/server";
import { authChangePasswordSchema } from "@shared/schemas";
import { getAuthContext } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/passwords";

export async function POST(request: NextRequest) {
  try {
    const ctx = await getAuthContext(request);
    if (!ctx) {
      return NextResponse.json({ error: "No autenticado" }, { status: 401 });
    }
    if (ctx.impersonatedBy) {
      return NextResponse.json(
        { error: "No puedes cambiar la contraseña mientras suplantas otra cuenta." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = authChangePasswordSchema.safeParse(body);
    if (!parsed.success) {
      const firstError =
        parsed.error.issues[0]?.message ||
        "Revisa que la nueva contraseña tenga al menos 8 caracteres.";
      return NextResponse.json({ error: firstError }, { status: 400 });
    }

    const db = getDb();
    const row = db
      .prepare("SELECT id, password_hash, auth_provider_id FROM users WHERE id = ?")
      .get(ctx.user.id) as
      | { id: string; password_hash: string | null; auth_provider_id: string | null }
      | undefined;

    if (!row) {
      return NextResponse.json({ error: "Usuario no encontrado." }, { status: 404 });
    }

    if (row.auth_provider_id?.startsWith("demo:")) {
      return NextResponse.json(
        { error: "Las cuentas de demostración no permiten cambiar la contraseña." },
        { status: 403 }
      );
    }

    if (row.password_hash !== null) {
      if (!verifyPassword(parsed.data.currentPassword || "", row.password_hash)) {
        return NextResponse.json(
          { error: "La contraseña actual es incorrecta." },
          { status: 400 }
        );
      }
    }

    const newHash = hashPassword(parsed.data.newPassword);
    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(newHash, row.id);

    return NextResponse.json({
      ok: true,
      message: "Tu contraseña ha sido actualizada.",
    });
  } catch {
    return NextResponse.json(
      { error: "No se pudo actualizar la contraseña." },
      { status: 500 }
    );
  }
}
