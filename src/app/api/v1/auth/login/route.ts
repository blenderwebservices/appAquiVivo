import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { authLoginSchema } from "@shared/schemas";
import { getDb } from "@/lib/db";
import { getSessionCookieConfig, signJwt } from "@/lib/auth";
import type { User } from "@shared/types";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = authLoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Datos inválidos", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const db = getDb();
    const emailNormalized = parsed.data.email.toLowerCase();
    let user = db
      .prepare("SELECT id, auth_provider_id, display_name, email, phone, avatar_url, created_at FROM users WHERE lower(email) = ?")
      .get(emailNormalized) as unknown as User | undefined;

    if (!user) {
      const id = `usr_${crypto.randomBytes(8).toString("hex")}`;
      const displayName =
        parsed.data.displayName?.trim() ||
        emailNormalized.split("@")[0].replace(/[._-]+/g, " ");
      db.prepare(
        "INSERT INTO users (id, auth_provider_id, display_name, email, phone) VALUES (?, ?, ?, ?, ?)"
      ).run(id, `magic:${emailNormalized}`, displayName, emailNormalized, parsed.data.phone ?? null);

      // Initialize opt-out contact profile by default (privacy first!)
      db.prepare(
        "INSERT OR IGNORE INTO contact_profiles (user_id, is_sharing_enabled, full_name, email, phone) VALUES (?, 0, ?, ?, ?)"
      ).run(id, displayName, emailNormalized, parsed.data.phone ?? null);

      user = db
        .prepare("SELECT id, auth_provider_id, display_name, email, phone, avatar_url, created_at FROM users WHERE id = ?")
        .get(id) as unknown as User;
    }

    const token = signJwt(user.id, user.email);
    const response = NextResponse.json({
      user,
      accessToken: token,
    });
    response.cookies.set(getSessionCookieConfig(token));
    return response;
  } catch {
    return NextResponse.json({ error: "No se pudo iniciar sesión." }, { status: 500 });
  }
}
