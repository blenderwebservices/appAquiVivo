"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, HeartHandshake, KeyRound } from "lucide-react";
import { useToast } from "@/components/ToastProvider";

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";
  const { showToast } = useToast();

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) {
      showToast("La contraseña debe tener al menos 8 caracteres.", "error");
      return;
    }
    if (password !== confirmPassword) {
      showToast("Las contraseñas no coinciden.", "error");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/v1/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "No se pudo restablecer la contraseña.", "error");
        return;
      }
      setDone(true);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#FAF8F5] px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-stone-200 bg-white p-8 shadow-md">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-700 text-white">
            <HeartHandshake className="h-5 w-5" />
          </div>
          <span className="text-lg font-bold text-stone-900">CercaDeTi</span>
        </div>

        {done ? (
          <div className="mt-6 space-y-4 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
            <h1 className="text-xl font-bold text-stone-900">Contraseña actualizada</h1>
            <p className="text-sm text-stone-600">
              Ya puedes iniciar sesión con tu nueva contraseña.
            </p>
            <Link
              href="/"
              className="inline-block rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
            >
              Ir a iniciar sesión
            </Link>
          </div>
        ) : !token ? (
          <div className="mt-6 space-y-4">
            <h1 className="text-lg font-bold text-stone-900">Enlace incompleto</h1>
            <p className="text-sm text-stone-600">
              Falta el token de recuperación. Solicita un nuevo enlace desde la pantalla de inicio.
            </p>
            <Link
              href="/"
              className="inline-block rounded-xl bg-stone-900 px-4 py-2 text-sm font-semibold text-white"
            >
              Volver al inicio
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div className="flex items-center gap-2 text-teal-800">
              <KeyRound className="h-5 w-5" />
              <h1 className="text-lg font-bold text-stone-900">Crear nueva contraseña</h1>
            </div>
            <div>
              <label htmlFor="new-pwd" className="block text-xs font-medium text-stone-700">
                Nueva contraseña (mínimo 8 caracteres)
              </label>
              <input
                id="new-pwd"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
              />
            </div>
            <div>
              <label htmlFor="confirm-pwd" className="block text-xs font-medium text-stone-700">
                Confirmar nueva contraseña
              </label>
              <input
                id="confirm-pwd"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              {submitting ? "Guardando..." : "Guardar contraseña"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-[#FAF8F5] text-sm text-stone-500">
          Cargando...
        </div>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}
