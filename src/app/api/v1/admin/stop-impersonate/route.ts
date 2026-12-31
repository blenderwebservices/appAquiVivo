import { NextRequest, NextResponse } from "next/server";
import { getAuthContext, getSessionCookieConfig, signJwt } from "@/lib/auth";

export async function POST(request: NextRequest) {
  const ctx = await getAuthContext(request);
  if (!ctx?.impersonatedBy || !ctx.impersonatedBy.is_superadmin) {
    return NextResponse.json(
      { error: "No hay una sesión de soporte activa." },
      { status: 400 }
    );
  }

  const admin = ctx.impersonatedBy;
  const token = signJwt(admin.id, admin.email);
  const response = NextResponse.json({ ok: true, user: admin, redirectTo: "/admin" });
  response.cookies.set(getSessionCookieConfig(token));
  return response;
}
