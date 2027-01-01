import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthContext } from "@/lib/auth";
import {
  getMailerConfigStatus,
  sendTransactionalEmail,
  type EmailDeliveryFeedback,
} from "@/lib/mailer";

const testEmailSchema = z.object({
  to: z.string().trim().email("Ingresa un correo destinatario válido."),
});

export async function GET(request: NextRequest) {
  const ctx = await getAuthContext(request);
  const actingAdmin = ctx?.impersonatedBy ?? (ctx?.user.is_superadmin ? ctx.user : null);
  if (!actingAdmin) {
    return NextResponse.json({ error: "Acceso restringido a superadmin." }, { status: 403 });
  }

  return NextResponse.json({
    config: getMailerConfigStatus(),
  });
}

export async function POST(request: NextRequest) {
  const ctx = await getAuthContext(request);
  const actingAdmin = ctx?.impersonatedBy ?? (ctx?.user.is_superadmin ? ctx.user : null);
  if (!actingAdmin) {
    return NextResponse.json({ error: "Acceso restringido a superadmin." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const parsed = testEmailSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Ingresa un correo destinatario válido." },
        { status: 400 }
      );
    }

    const to = parsed.data.to.toLowerCase();
    const now = new Date().toISOString();
    const result = await sendTransactionalEmail({
      to,
      subject: "Prueba de envío Resend · CercaDeTi",
      text: `Hola,\n\nEste es un correo de diagnóstico enviado desde CercaDeTi (${now}) para confirmar que tu API Key y dominio en Resend funcionan correctamente.`,
      html: `
        <div style="font-family: system-ui, sans-serif; max-width: 520px; margin: 0 auto; color: #1c1917;">
          <h2 style="color: #0f766e;">Prueba exitosa de Resend · CercaDeTi</h2>
          <p>Tu integración con <strong>Resend</strong> y el dominio remitente están funcionando correctamente.</p>
          <p style="font-size: 12px; color: #57534e;">Enviado el ${now}</p>
        </div>
      `,
    });

    const emailDelivery: EmailDeliveryFeedback = {
      attempted: true,
      delivered: result.delivered,
      provider: result.provider,
      fromAddress: result.fromAddress,
      recipient: to,
      messageId: result.messageId,
      errorStatus: result.errorStatus,
      errorCode: result.errorCode,
      errorMessage: result.errorMessage,
      diagnosticHint: result.diagnosticHint,
    };

    return NextResponse.json({
      ok: result.delivered,
      config: getMailerConfigStatus(),
      emailDelivery,
    });
  } catch {
    return NextResponse.json(
      { error: "No se pudo ejecutar la prueba de correo." },
      { status: 500 }
    );
  }
}
