"use client";

import React from "react";
import { CheckCircle2, AlertCircle, AlertTriangle, Info } from "lucide-react";
import type { EmailDeliveryFeedback } from "@/lib/mailer";

export function EmailDeliveryNotice({
  delivery,
}: {
  delivery: EmailDeliveryFeedback | null | undefined;
}) {
  if (!delivery) return null;

  // 1. Not attempted (e.g. email not registered yet or already verified)
  if (!delivery.attempted) {
    return (
      <div
        role="status"
        className="space-y-1.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950"
      >
        <div className="flex items-center gap-2 font-bold text-amber-900">
          <Info className="h-4 w-4 shrink-0 text-amber-700" />
          <span>No se realizó ningún envío a Resend</span>
        </div>
        {delivery.skippedReason ? (
          <p className="leading-relaxed text-amber-900/90">{delivery.skippedReason}</p>
        ) : null}
      </div>
    );
  }

  // 2. Successfully delivered via Resend (or Webhook)
  if (delivery.delivered) {
    const providerLabel = delivery.provider === "resend" ? "Resend" : "Webhook";
    return (
      <div
        role="status"
        className="space-y-1.5 rounded-xl border border-emerald-300 bg-emerald-50/90 p-3.5 text-xs text-emerald-950"
      >
        <div className="flex items-center gap-2 font-bold text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
          <span>Correo enviado con éxito a través de {providerLabel}</span>
        </div>
        <div className="space-y-0.5 text-[11px] leading-relaxed text-emerald-900/90">
          {delivery.recipient ? (
            <p>
              <strong>Destinatario:</strong> {delivery.recipient}
            </p>
          ) : null}
          {delivery.fromAddress ? (
            <p className="break-all">
              <strong>Remitente:</strong> {delivery.fromAddress}
            </p>
          ) : null}
          {delivery.messageId ? (
            <p className="break-all">
              <strong>ID de envío Resend:</strong>{" "}
              <code className="rounded bg-emerald-100/80 px-1 py-0.5 font-mono text-[11px]">
                {delivery.messageId}
              </code>
            </p>
          ) : null}
          <p className="pt-1 text-emerald-800">
            Resend aceptó el mensaje. Si no lo ves en tu bandeja principal en unos segundos, revisa
            la carpeta de Spam/Promociones o el estado de entrega en{" "}
            <span className="font-semibold">resend.com/emails</span>.
          </p>
        </div>
      </div>
    );
  }

  // 3. Resend was invoked, but returned an error or network failure
  if (delivery.provider === "resend" || delivery.provider === "webhook") {
    return (
      <div
        role="alert"
        className="space-y-2 rounded-xl border border-rose-300 bg-rose-50 p-3.5 text-xs text-rose-950"
      >
        <div className="flex items-center gap-2 font-bold text-rose-900">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-700" />
          <span>
            Falló el envío por {delivery.provider === "resend" ? "Resend" : "Webhook"}
            {delivery.errorStatus ? ` (HTTP ${delivery.errorStatus})` : ""}
          </span>
        </div>

        <div className="space-y-1 text-[11px] leading-relaxed">
          {delivery.errorCode ? (
            <p>
              <strong>Código:</strong>{" "}
              <code className="rounded bg-rose-100 px-1 py-0.5 font-mono text-[11px] text-rose-900">
                {delivery.errorCode}
              </code>
            </p>
          ) : null}
          {delivery.errorMessage ? (
            <p className="break-words">
              <strong>Respuesta de Resend:</strong> {delivery.errorMessage}
            </p>
          ) : null}
          {delivery.fromAddress ? (
            <p className="break-all">
              <strong>Remitente configurado:</strong> {delivery.fromAddress}
            </p>
          ) : null}
          {delivery.diagnosticHint ? (
            <p className="mt-1.5 rounded-lg border border-rose-200 bg-white/80 p-2 text-rose-900">
              <strong>Cómo resolverlo:</strong> {delivery.diagnosticHint}
            </p>
          ) : null}
        </div>
      </div>
    );
  }

  // 4. Fallback dev-console (RESEND_API_KEY not loaded in server process)
  return (
    <div
      role="alert"
      className="space-y-1.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950"
    >
      <div className="flex items-center gap-2 font-bold text-amber-900">
        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
        <span>Correo NO enviado por Resend (API Key no detectada en el servidor)</span>
      </div>
      {delivery.errorMessage ? (
        <p className="text-[11px] leading-relaxed">{delivery.errorMessage}</p>
      ) : null}
      {delivery.diagnosticHint ? (
        <p className="text-[11px] leading-relaxed font-medium text-amber-900">
          {delivery.diagnosticHint}
        </p>
      ) : null}
    </div>
  );
}
