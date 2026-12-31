import { NextRequest, NextResponse } from "next/server";
import { adminImpersonateSchema } from "@shared/schemas";
import { getAuthContext, getSessionCookieConfig, getUserById, signJwt } from "@/lib/auth";
import { getDb } from "@/lib/db";

export async function POST(request: NextRequest) {
  const ctx = await getAuthContext(request);
  const superadmin = ctx?.impersonatedBy ?? (ctx?.user.is_superadmin ? ctx.user : null);

  if (!superadmin) {
    return NextResponse.json({ error: "Acceso restringido a superadmin." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const parsed = adminImpersonateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Usuario inválido." }, { status: 400 });
    }

    const target = getUserById(parsed.data.userId);
    if (!target) {
      return NextResponse.json({ error: "Usuario no encontrado." }, { status: 404 });
    }

    const db = getDb();
    const firstGroup = db
      .prepare("SELECT group_id FROM group_members WHERE user_id = ? ORDER BY joined_at ASC LIMIT 1")
      .get(target.id) as { group_id: string } | undefined;

    const token =
      target.id === superadmin.id
        ? signJwt(superadmin.id, superadmin.email)
        : signJwt(target.id, target.email, undefined, superadmin.id);

    const response = NextResponse.json({
      ok: true,
      user: target,
      redirectTo: firstGroup ? `/groups/${firstGroup.group_id}/directory` : "/",
    });
    response.cookies.set(getSessionCookieConfig(token));
    return response;
  } catch {
    return NextResponse.json({ error: "No se pudo cambiar de usuario." }, { status: 500 });
  }
}
