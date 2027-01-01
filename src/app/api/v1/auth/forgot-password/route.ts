import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { authForgotPasswordSchema } from "@shared/schemas";
import { describeServerError, getDb } from "@/lib/db";
import { generateOpaqueToken } from "@/lib/passwords";
import {
  buildPasswordResetEmailContent,
  sendTransactionalEmail,
  type EmailDeliveryFeedback,
} from "@/lib/mailer";
import { getPublicOrigin } from "@/lib/url";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = authForgotPasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Ingresa un correo válido." }, { status: 400 });
    }

    const db = getDb();
    const emailNormalized = parsed.data.email.toLowerCase();
    const user = db
      .prepare("SELECT id, display_name, auth_provider_id FROM users WHERE lower(email) = ?")
      .get(emailNormalized) as
      | { id: string; display_name: string; auth_provider_id: string | null }
      | undefined;

    let devResetUrl: string | undefined;
    let emailDelivery: EmailDeliveryFeedback;

    if (!user) {
      emailDelivery = {
        attempted: false,
        delivered: false,
        provider: "none",
        recipient: emailNormalized,
        skippedReason: `No existe ninguna cuenta registrada con ${emailNormalized} en CercaDeTi, por lo que no se realizó ningún envío a Resend.`,
      };
    } else if (user.auth_provider_id?.startsWith("demo:")) {
      emailDelivery = {
        attempted: false,
        delivered: false,
        provider: "none",
        recipient: emailNormalized,
        skippedReason:
          "Este correo pertenece a un personaje ficticio de la demo interactiva y no utiliza envío de correos por Resend.",
      };
    } else {
      const { rawToken, tokenHash } = generateOpaqueToken();
      const tokenId = `prt_${crypto.randomBytes(8).toString("hex")}`;
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString(); // 1 hour

      db.prepare("DELETE FROM password_reset_tokens WHERE user_id = ? AND used_at IS NULL").run(
        user.id
      );
      db.prepare(
        "INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)"
      ).run(tokenId, user.id, tokenHash, expiresAt);

      const origin = getPublicOrigin(request);
      const resetUrl = `${origin}/reset-password?token=${encodeURIComponent(rawToken)}`;
      const emailPayload = buildPasswordResetEmailContent({
        displayName: user.display_name,
        resetUrl,
      });
      const mailResult = await sendTransactionalEmail({
        to: emailNormalized,
        ...emailPayload,
      });
      devResetUrl = mailResult.devPreviewUrl;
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
        ? "Enlace de recuperación enviado con éxito vía Resend."
        : emailDelivery.skippedReason ||
          "No se pudo enviar el correo de recuperación por Resend.",
      emailDelivery,
      devResetUrl,
    });
  } catch (err) {
    console.error("[auth/forgot-password] Server error:", err);
    return NextResponse.json(
      { error: `No se pudo procesar la solicitud de recuperación (${describeServerError(err)}).` },
      { status: 500 }
    );
  }
}
