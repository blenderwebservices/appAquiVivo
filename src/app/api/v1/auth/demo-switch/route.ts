import { NextRequest, NextResponse } from "next/server";
import { demoSwitchSchema } from "@shared/schemas";
import { getSessionCookieConfig, getUserById, signJwt } from "@/lib/auth";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = demoSwitchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Usuario inválido" }, { status: 400 });
    }

    const user = getUserById(parsed.data.userId);
    if (!user) {
      return NextResponse.json({ error: "Usuario no encontrado" }, { status: 404 });
    }
    if (!user.auth_provider_id?.startsWith("demo:")) {
      return NextResponse.json(
        { error: "Solo se permite cambiar entre cuentas de demostración" },
        { status: 403 }
      );
    }

    const token = signJwt(user.id, user.email);
    const response = NextResponse.json({ user, accessToken: token });
    response.cookies.set(getSessionCookieConfig(token));
    return response;
  } catch {
    return NextResponse.json({ error: "Error cambiando usuario demo" }, { status: 500 });
  }
}
