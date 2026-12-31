import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { authResendVerificationSchema } from "@shared/schemas";
import { getDb } from "@/lib/db";
import { generateOpaqueToken } from "@/lib/passwords";
import { buildVerificationEmailContent, sendTransactionalEmail } from "@/lib/mailer";
import { getPublicOrigin } from "@/lib/url";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = authResendVerificationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Ingresa un correo válido." }, { status: 400 });
    }

    const db = getDb();
    const emailNormalized = parsed.data.email.toLowerCase();
    const user = db
      .prepare("SELECT id, display_name, email_verified FROM users WHERE lower(email) = ?")
      .get(emailNormalized) as
      | { id: string; display_name: string; email_verified: number }
      | undefined;

    let devVerificationUrl: string | undefined;

    if (user && user.email_verified === 0) {
      const { rawToken, tokenHash } = generateOpaqueToken();
      const tokenId = `evt_${crypto.randomBytes(8).toString("hex")}`;
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

      db.prepare("DELETE FROM email_verification_tokens WHERE user_id = ? AND used_at IS NULL").run(
        user.id
      );
      db.prepare(
        "INSERT INTO email_verification_tokens (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)"
      ).run(tokenId, user.id, tokenHash, expiresAt);

      const origin = getPublicOrigin(request);
      const inviteQuery = parsed.data.inviteToken
        ? `&inviteToken=${encodeURIComponent(parsed.data.inviteToken)}`
        : "";
      const verifyUrl = `${origin}/verify-email?token=${encodeURIComponent(rawToken)}${inviteQuery}`;
      const emailPayload = buildVerificationEmailContent({
        displayName: user.display_name,
        verifyUrl,
      });
      const mailResult = await sendTransactionalEmail({
        to: emailNormalized,
        ...emailPayload,
      });
      devVerificationUrl = mailResult.devPreviewUrl;
    }

    return NextResponse.json({
      ok: true,
      message:
        "Si la cuenta existe y está pendiente de confirmar, enviamos un nuevo correo de verificación.",
      devVerificationUrl,
    });
  } catch {
    return NextResponse.json(
      { error: "No se pudo reenviar el correo de verificación." },
      { status: 500 }
    );
  }
}
