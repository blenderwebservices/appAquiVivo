"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, AlertTriangle, HeartHandshake, Loader2 } from "lucide-react";

function VerifyEmailContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";
  const inviteToken = searchParams.get("inviteToken") || "";

  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [message, setMessage] = useState("Confirmando tu correo electrónico...");
  const [nextUrl, setNextUrl] = useState("/");

  useEffect(() => {
    if (!token) {
      setStatus("error");
      setMessage("Falta el token de confirmación en el enlace.");
      return;
    }

    fetch("/api/v1/auth/verify-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          setStatus("error");
          setMessage(data.error || "No se pudo confirmar tu correo.");
          return;
        }

        let target = data.firstGroupId
          ? `/onboarding/privacy?groupId=${encodeURIComponent(data.firstGroupId)}`
          : "/";

        if (inviteToken) {
          const acceptRes = await fetch(
            `/api/v1/invitations/${encodeURIComponent(inviteToken)}/accept`,
            { method: "POST" }
          );
          if (acceptRes.ok) {
            const acceptData = await acceptRes.json();
            target = acceptData.redirectTo || `/invite/${encodeURIComponent(inviteToken)}`;
          } else {
            target = `/invite/${encodeURIComponent(inviteToken)}`;
          }
        }

        setNextUrl(target);
        setStatus("success");
        setMessage("¡Tu correo ha sido confirmado! Tu cuenta ya está activa.");
        setTimeout(() => {
          router.push(target);
        }, 1500);
      })
      .catch(() => {
        setStatus("error");
        setMessage("Ocurrió un error al validar tu enlace.");
      });
  }, [token, inviteToken, router]);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#FAF8F5] px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-stone-200 bg-white p-8 text-center shadow-md">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-teal-700 text-white">
          <HeartHandshake className="h-6 w-6" />
        </div>

        {status === "loading" ? (
          <div className="mt-6 space-y-3">
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-teal-700" />
            <h1 className="text-lg font-bold text-stone-900">Verificando correo</h1>
            <p className="text-sm text-stone-600">{message}</p>
          </div>
        ) : status === "success" ? (
          <div className="mt-6 space-y-4">
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
            <h1 className="text-xl font-bold text-stone-900">¡Cuenta confirmada!</h1>
            <p className="text-sm text-stone-600">{message}</p>
            <Link
              href={nextUrl}
              className="inline-block rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
            >
              Continuar ahora
            </Link>
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            <AlertTriangle className="mx-auto h-10 w-10 text-rose-600" />
            <h1 className="text-xl font-bold text-stone-900">No se pudo confirmar</h1>
            <p className="text-sm text-stone-600">{message}</p>
            <Link
              href="/"
              className="inline-block rounded-xl bg-stone-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-stone-800"
            >
              Volver al inicio
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-[#FAF8F5] text-sm text-stone-500">
          Cargando...
        </div>
      }
    >
      <VerifyEmailContent />
    </Suspense>
  );
}
