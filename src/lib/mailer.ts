export interface SendEmailResult {
  delivered: boolean;
  provider: "resend" | "webhook" | "dev-console";
  devPreviewUrl?: string;
}

interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  previewUrl?: string;
}

function shouldExposeDevPreview(): boolean {
  return (
    process.env.NODE_ENV !== "production" ||
    process.env.CERCADETI_DEV_EMAIL_PREVIEW === "1"
  );
}

export async function sendTransactionalEmail(msg: EmailMessage): Promise<SendEmailResult> {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const fromEmail = process.env.CERCADETI_EMAIL_FROM?.trim() || "CercaDeTi <no-reply@cercadeti.app>";

  if (resendKey) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [msg.to],
        subject: msg.subject,
        html: msg.html,
        text: msg.text,
      }),
    });
    if (res.ok) {
      return { delivered: true, provider: "resend" };
    }
    console.error("[mailer] Resend error:", res.status, await res.text().catch(() => ""));
  }

  const webhookUrl = process.env.CERCADETI_EMAIL_WEBHOOK_URL?.trim();
  if (webhookUrl) {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        from: fromEmail,
        to: msg.to,
        subject: msg.subject,
        html: msg.html,
        text: msg.text,
      }),
    });
    if (res.ok) {
      return { delivered: true, provider: "webhook" };
    }
    console.error("[mailer] Webhook error:", res.status);
  }

  console.info(
    `[CercaDeTi Mailer] Para: ${msg.to} | Asunto: ${msg.subject}\n${msg.text}`
  );

  return {
    delivered: false,
    provider: "dev-console",
    devPreviewUrl: shouldExposeDevPreview() ? msg.previewUrl : undefined,
  };
}

export function buildVerificationEmailContent(params: {
  displayName: string;
  verifyUrl: string;
}) {
  const safeName = params.displayName.replace(/[<>]/g, "");
  return {
    subject: "Confirma tu correo en CercaDeTi",
    text: `Hola ${safeName},\n\nConfirma tu cuenta en CercaDeTi abriendo este enlace (válido por 24 horas):\n${params.verifyUrl}\n\nSi no creaste esta cuenta, puedes ignorar este mensaje.`,
    html: `
      <div style="font-family: system-ui, sans-serif; max-width: 520px; margin: 0 auto; color: #1c1917;">
        <h2 style="color: #0f766e;">Bienvenido a CercaDeTi, ${safeName}</h2>
        <p>Para activar tu cuenta y proteger tu grupo privado, confirma tu correo electrónico:</p>
        <p style="margin: 24px 0;">
          <a href="${params.verifyUrl}" style="background: #0f766e; color: #ffffff; padding: 12px 20px; border-radius: 10px; text-decoration: none; font-weight: 600;">
            Confirmar mi correo
          </a>
        </p>
        <p style="font-size: 12px; color: #57534e;">Este enlace expira en 24 horas. Si no solicitaste esta cuenta, ignora este mensaje.</p>
      </div>
    `,
    previewUrl: params.verifyUrl,
  };
}

export function buildPasswordResetEmailContent(params: {
  displayName: string;
  resetUrl: string;
}) {
  const safeName = params.displayName.replace(/[<>]/g, "");
  return {
    subject: "Recupera tu contraseña en CercaDeTi",
    text: `Hola ${safeName},\n\nRecibimos una solicitud para restablecer tu contraseña. Abre este enlace (válido por 1 hora):\n${params.resetUrl}\n\nSi no solicitaste este cambio, puedes ignorar este mensaje.`,
    html: `
      <div style="font-family: system-ui, sans-serif; max-width: 520px; margin: 0 auto; color: #1c1917;">
        <h2 style="color: #0f766e;">Recuperación de contraseña</h2>
        <p>Hola ${safeName}, haz clic en el siguiente botón para elegir una nueva contraseña:</p>
        <p style="margin: 24px 0;">
          <a href="${params.resetUrl}" style="background: #0f766e; color: #ffffff; padding: 12px 20px; border-radius: 10px; text-decoration: none; font-weight: 600;">
            Restablecer contraseña
          </a>
        </p>
        <p style="font-size: 12px; color: #57534e;">Este enlace expira en 1 hora y es de un solo uso.</p>
      </div>
    `,
    previewUrl: params.resetUrl,
  };
}
