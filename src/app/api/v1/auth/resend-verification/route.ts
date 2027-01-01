import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { authResendVerificationSchema } from "@shared/schemas";
import { describeServerError, getDb } from "@/lib/db";
import { generateOpaqueToken } from "@/lib/passwords";
import {
  buildVerificationEmailContent,
  sendTransactionalEmail,
  type EmailDeliveryFeedback,
} from "@/lib/mailer";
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
    let emailDelivery: EmailDeliveryFeedback;

    if (!user) {
      emailDelivery = {
        attempted: false,
        delivered: false,
        provider: "none",
        recipient: emailNormalized,
        skippedReason:
          "No existe ninguna cuenta registrada con ese correo todavía. Primero crea tu cuenta en «Crear mi grupo».",
      };
    } else if (user.email_verified === 1) {
      emailDelivery = {
        attempted: false,
        delivered: false,
        provider: "none",
        recipient: emailNormalized,
        skippedReason:
          "Este correo ya fue confirmado anteriormente. Puedes iniciar sesión directamente.",
      };
    } else {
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
      emailDelivery = {
        attempted: true,
        delivered: mailResult.delivered,
        provider: mailResult.provider,
        fromAddress: mailResult.fromAddress,
        recipient: emailNormalized,
        messageId: mailResult.messageId,
        errorStatus: mailResult.errorStatus,
        errorCode: mailResult.errorCode,
        errorMessage: mailResult.errorMessage,
        diagnosticHint: mailResult.diagnosticHint,
      };
    }

    return NextResponse.json({
      ok: true,
      message: emailDelivery.delivered
        ? "Correo de confirmación enviado con éxito vía Resend."
        : emailDelivery.skippedReason ||
          "No se pudo enviar el correo por Resend. Revisa el diagnóstico.",
      emailDelivery,
      devVerificationUrl,
    });
  } catch (err) {
    console.error("[auth/resend-verification] Server error:", err);
    return NextResponse.json(
      { error: `No se pudo reenviar el correo de verificación (${describeServerError(err)}).` },
      { status: 500 }
    );
  }
}
