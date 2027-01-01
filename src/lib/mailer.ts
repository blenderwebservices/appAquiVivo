export interface SendEmailResult {
  delivered: boolean;
  provider: "resend" | "webhook" | "dev-console";
  fromAddress: string;
  messageId?: string;
  errorStatus?: number;
  errorCode?: string;
  errorMessage?: string;
  diagnosticHint?: string;
  devPreviewUrl?: string;
}

export interface EmailDeliveryFeedback {
  attempted: boolean;
  delivered: boolean;
  provider: "resend" | "webhook" | "dev-console" | "none";
  fromAddress?: string;
  recipient?: string;
  messageId?: string;
  errorStatus?: number;
  errorCode?: string;
  errorMessage?: string;
  diagnosticHint?: string;
  skippedReason?: string;
}

interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  previewUrl?: string;
}

function cleanEnvValue(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  const unquoted = trimmed.replace(/^["']|["']$/g, "").trim();
  return unquoted || undefined;
}

function shouldExposeDevPreview(): boolean {
  return (
    process.env.NODE_ENV !== "production" ||
    cleanEnvValue(process.env.CERCADETI_DEV_EMAIL_PREVIEW) === "1"
  );
}

export function getMailerConfigStatus() {
  const resendKey = cleanEnvValue(process.env.RESEND_API_KEY);
  const fromAddress =
    cleanEnvValue(process.env.CERCADETI_EMAIL_FROM) || "CercaDeTi <no-reply@cercadeti.app>";
  const webhookUrl = cleanEnvValue(process.env.CERCADETI_EMAIL_WEBHOOK_URL);

  return {
    resendConfigured: Boolean(resendKey),
    resendKeyPrefix: resendKey ? `${resendKey.slice(0, 6)}••••` : null,
    fromAddress,
    webhookConfigured: Boolean(webhookUrl),
  };
}

function buildResendDiagnosticHint(status: number, code: string, message: string, fromEmail: string): string {
  const lower = `${code} ${message}`.toLowerCase();

  if (status === 401 || lower.includes("invalid_api_key") || lower.includes("api key is invalid")) {
    return "La API Key de Resend es inválida o fue revocada. Revisa RESEND_API_KEY en tu archivo .env y reinicia el servidor.";
  }
  if (lower.includes("restricted_api_key") || lower.includes("restricted to")) {
    return "Tu API Key de Resend no tiene permisos de envío para este dominio. En resend.com/api-keys verifica que tenga «Sending access» habilitado para este dominio.";
  }
  if (lower.includes("domain is not verified") || lower.includes("not verified")) {
    return `El dominio usado en CERCADETI_EMAIL_FROM (${fromEmail}) aún no figura como «Verified» en resend.com/domains, o registraste un subdominio distinto (ej. send.tudominio.app vs tudominio.app). Verifica que el estado DNS esté en verde en Resend.`;
  }
  if (lower.includes("only send testing emails to your own email")) {
    return "Resend está operando en modo de prueba porque el remitente no usa tu dominio verificado. Configura CERCADETI_EMAIL_FROM con un correo de tu dominio verificado y reinicia el servidor.";
  }
  if (lower.includes("invalid_from_address") || lower.includes("from")) {
    return `El formato del remitente (${fromEmail}) fue rechazado por Resend. Usa el formato: CercaDeTi <no-reply@tu-dominio-verificado.app>.`;
  }
  if (status === 429 || lower.includes("rate_limit") || lower.includes("quota")) {
    return "Se alcanzó el límite de envíos o cuota de tu cuenta en Resend.";
  }
  return "Revisa el detalle devuelto por Resend y verifica tu dominio y registros DNS en https://resend.com/domains.";
}

export async function sendTransactionalEmail(msg: EmailMessage): Promise<SendEmailResult> {
  const resendKey = cleanEnvValue(process.env.RESEND_API_KEY);
  const fromEmail =
    cleanEnvValue(process.env.CERCADETI_EMAIL_FROM) || "CercaDeTi <no-reply@cercadeti.app>";

  if (resendKey) {
    try {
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

      const rawText = await res.text().catch(() => "");
      let parsedBody: { id?: string; name?: string; message?: string } | null = null;
      if (rawText) {
        try {
          parsedBody = JSON.parse(rawText) as { id?: string; name?: string; message?: string };
        } catch {
          parsedBody = null;
        }
      }

      if (res.ok) {
        return {
          delivered: true,
          provider: "resend",
          fromAddress: fromEmail,
          messageId: parsedBody?.id,
        };
      }

      const errorCode = parsedBody?.name || `http_${res.status}`;
      const errorMessage =
        parsedBody?.message || rawText || `Resend respondió con estado HTTP ${res.status}.`;
      const diagnosticHint = buildResendDiagnosticHint(
        res.status,
        errorCode,
        errorMessage,
        fromEmail
      );

      console.error("[mailer] Resend error:", res.status, errorCode, errorMessage);

      return {
        delivered: false,
        provider: "resend",
        fromAddress: fromEmail,
        errorStatus: res.status,
        errorCode,
        errorMessage,
        diagnosticHint,
        devPreviewUrl: shouldExposeDevPreview() ? msg.previewUrl : undefined,
      };
    } catch (err) {
      const netMsg =
        err instanceof Error ? err.message : "Error de red al conectar con api.resend.com";
      console.error("[mailer] Resend network error:", netMsg);
      return {
        delivered: false,
        provider: "resend",
        fromAddress: fromEmail,
        errorCode: "network_error",
        errorMessage: netMsg,
        diagnosticHint:
          "El servidor no pudo conectarse con https://api.resend.com. Verifica la conexión a internet, DNS o firewall del entorno donde corre la app.",
        devPreviewUrl: shouldExposeDevPreview() ? msg.previewUrl : undefined,
      };
    }
  }

  const webhookUrl = cleanEnvValue(process.env.CERCADETI_EMAIL_WEBHOOK_URL);
  if (webhookUrl) {
    try {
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
        return {
          delivered: true,
          provider: "webhook",
          fromAddress: fromEmail,
        };
      }
      console.error("[mailer] Webhook error:", res.status);
      return {
        delivered: false,
        provider: "webhook",
        fromAddress: fromEmail,
        errorStatus: res.status,
        errorCode: `webhook_http_${res.status}`,
        errorMessage: `El webhook de correo respondió con HTTP ${res.status}.`,
        devPreviewUrl: shouldExposeDevPreview() ? msg.previewUrl : undefined,
      };
    } catch (err) {
      const netMsg = err instanceof Error ? err.message : "Error de red en webhook de correo";
      return {
        delivered: false,
        provider: "webhook",
        fromAddress: fromEmail,
        errorCode: "webhook_network_error",
        errorMessage: netMsg,
        devPreviewUrl: shouldExposeDevPreview() ? msg.previewUrl : undefined,
      };
    }
  }

  console.info(
    `[CercaDeTi Mailer] Para: ${msg.to} | Asunto: ${msg.subject}\n${msg.text}`
  );

  return {
    delivered: false,
    provider: "dev-console",
    fromAddress: fromEmail,
    errorCode: "missing_resend_api_key",
    errorMessage: "RESEND_API_KEY no está activa en el proceso del servidor.",
    diagnosticHint:
      "Si ya agregaste RESEND_API_KEY y CERCADETI_EMAIL_FROM en .env, reinicia el servidor de Next.js para que cargue las variables de entorno.",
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
