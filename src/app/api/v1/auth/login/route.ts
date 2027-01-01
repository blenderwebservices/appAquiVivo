import { NextRequest, NextResponse } from "next/server";
import { authLoginSchema } from "@shared/schemas";
import { describeServerError, getDb } from "@/lib/db";
import { getSessionCookieConfig, getUserById, signJwt } from "@/lib/auth";
import { verifyPassword } from "@/lib/passwords";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = authLoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Ingresa tu correo y contraseña.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const db = getDb();
    const emailNormalized = parsed.data.email.toLowerCase();
    const row = db
      .prepare(
        "SELECT id, password_hash, email_verified, auth_provider_id FROM users WHERE lower(email) = ?"
      )
      .get(emailNormalized) as
      | {
          id: string;
          password_hash: string | null;
          email_verified: number;
          auth_provider_id: string | null;
        }
      | undefined;

    if (!row || row.auth_provider_id?.startsWith("demo:")) {
      return NextResponse.json(
        { error: "Correo o contraseña incorrectos." },
        { status: 401 }
      );
    }

    // If the user has a password set, enforce password + email verification.
    // Users with NULL password_hash (legacy or temporary null-password mode) can sign in without password.
    if (row.password_hash !== null) {
      if (!verifyPassword(parsed.data.password || "", row.password_hash)) {
        return NextResponse.json(
          { error: "Correo o contraseña incorrectos." },
          { status: 401 }
        );
      }
      if (row.email_verified !== 1) {
        return NextResponse.json(
          {
            error: "Debes confirmar tu correo electrónico antes de iniciar sesión.",
            requiresVerification: true,
          },
          { status: 403 }
        );
      }
    }

    const user = getUserById(row.id);
    if (!user) {
      return NextResponse.json({ error: "Usuario no encontrado." }, { status: 404 });
    }

    const token = signJwt(user.id, user.email);
    const response = NextResponse.json({
      user,
      accessToken: token,
    });
    response.cookies.set(getSessionCookieConfig(token));
    return response;
  } catch (err) {
    console.error("[auth/login] Server error:", err);
    return NextResponse.json(
      { error: `No se pudo iniciar sesión (${describeServerError(err)}).` },
      { status: 500 }
    );
  }
}
