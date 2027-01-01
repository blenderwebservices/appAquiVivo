import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { authRegisterSchema } from "@shared/schemas";
import { describeServerError, getDb } from "@/lib/db";
import { generateOpaqueToken, hashPassword } from "@/lib/passwords";
import {
  buildVerificationEmailContent,
  sendTransactionalEmail,
  type EmailDeliveryFeedback,
} from "@/lib/mailer";
import { getPublicOrigin } from "@/lib/url";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = authRegisterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Revisa los datos ingresados.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const db = getDb();
    const emailNormalized = parsed.data.email.toLowerCase();
    const rawPassword = parsed.data.password?.trim() ? parsed.data.password : null;
    const passwordHash = rawPassword ? hashPassword(rawPassword) : null;

    const existing = db
      .prepare("SELECT id, email_verified FROM users WHERE lower(email) = ?")
      .get(emailNormalized) as { id: string; email_verified: number } | undefined;

    if (existing && existing.email_verified === 1) {
      return NextResponse.json(
        { error: "Ya existe una cuenta confirmada con este correo. Inicia sesión." },
        { status: 409 }
      );
    }

    let userId: string;
    const displayName = parsed.data.displayName.trim();
    const { rawToken, tokenHash } = generateOpaqueToken();
    const tokenId = `evt_${crypto.randomBytes(8).toString("hex")}`;
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    db.exec("BEGIN");
    try {
      if (existing) {
        userId = existing.id;
        db.prepare(
          "UPDATE users SET display_name = ?, phone = COALESCE(?, phone), password_hash = ? WHERE id = ?"
        ).run(displayName, parsed.data.phone ?? null, passwordHash, userId);
        db.prepare(
          "UPDATE contact_profiles SET full_name = ?, phone = COALESCE(?, phone) WHERE user_id = ?"
        ).run(displayName, parsed.data.phone ?? null, userId);
      } else {
        userId = `usr_${crypto.randomBytes(8).toString("hex")}`;
        db.prepare(
          `INSERT INTO users (id, auth_provider_id, display_name, email, phone, password_hash, email_verified, is_superadmin)
           VALUES (?, ?, ?, ?, ?, ?, 0, 0)`
        ).run(
          userId,
          `password:${emailNormalized}`,
          displayName,
          emailNormalized,
          parsed.data.phone ?? null,
          passwordHash
        );

        // Privacy-first: opt-out by default
        db.prepare(
          "INSERT OR IGNORE INTO contact_profiles (user_id, is_sharing_enabled, full_name, email, phone) VALUES (?, 0, ?, ?, ?)"
        ).run(userId, displayName, emailNormalized, parsed.data.phone ?? null);
      }

      if (parsed.data.groupName && !parsed.data.inviteToken) {
        const existingGroup = db
          .prepare("SELECT group_id FROM group_members WHERE user_id = ? LIMIT 1")
          .get(userId) as { group_id: string } | undefined;
        if (!existingGroup) {
          const groupId = `grp_${crypto.randomBytes(6).toString("hex")}`;
          const convId = `conv_${crypto.randomBytes(6).toString("hex")}`;
          db.prepare(
            "INSERT INTO groups (id, name, description, created_by) VALUES (?, ?, ?, ?)"
          ).run(groupId, parsed.data.groupName.trim(), "Grupo privado en CercaDeTi", userId);
          db.prepare(
            "INSERT INTO group_members (group_id, user_id, role) VALUES (?, ?, 'admin')"
          ).run(groupId, userId);
          db.prepare(
            "INSERT INTO conversations (id, group_id, type, title) VALUES (?, ?, 'group', ?)"
          ).run(convId, groupId, `Chat General · ${parsed.data.groupName.trim()}`);
          db.prepare(
            "INSERT INTO conversation_participants (conversation_id, user_id) VALUES (?, ?)"
          ).run(convId, userId);
        }
      }

      db.prepare("DELETE FROM email_verification_tokens WHERE user_id = ? AND used_at IS NULL").run(
        userId
      );
      db.prepare(
        "INSERT INTO email_verification_tokens (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)"
      ).run(tokenId, userId, tokenHash, expiresAt);

      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }

    const origin = getPublicOrigin(request);
    const inviteQuery = parsed.data.inviteToken
      ? `&inviteToken=${encodeURIComponent(parsed.data.inviteToken)}`
      : "";
    const verifyUrl = `${origin}/verify-email?token=${encodeURIComponent(rawToken)}${inviteQuery}`;

    const emailPayload = buildVerificationEmailContent({ displayName, verifyUrl });
    const mailResult = await sendTransactionalEmail({
      to: emailNormalized,
      ...emailPayload,
    });

    const emailDelivery: EmailDeliveryFeedback = {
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

    return NextResponse.json(
      {
        ok: true,
        requiresVerification: true,
        message: mailResult.delivered
          ? "Correo de confirmación enviado con éxito vía Resend."
          : "Tu cuenta quedó creada, pero el envío del correo por Resend falló. Revisa el diagnóstico abajo.",
        emailDelivery,
        devVerificationUrl: mailResult.devPreviewUrl,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[auth/register] Server error:", err);
    return NextResponse.json(
      { error: `No se pudo completar el registro (${describeServerError(err)}).` },
      { status: 500 }
    );
  }
}
