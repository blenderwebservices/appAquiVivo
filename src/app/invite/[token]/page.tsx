"use client";

import React, { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  HeartHandshake,
  ShieldCheck,
  Lock,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
} from "lucide-react";
import type { InvitationPublicDTO, User } from "@shared/types";
import type { EmailDeliveryFeedback } from "@/lib/mailer";
import { EmailDeliveryNotice } from "@/components/EmailDeliveryNotice";
import { useToast } from "@/components/ToastProvider";

export default function InviteLandingPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = use(params);
  const router = useRouter();
  const { showToast } = useToast();

  const [invitation, setInvitation] = useState<InvitationPublicDTO | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authMode, setAuthMode] = useState<"register" | "login">("register");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [pendingVerifyEmail, setPendingVerifyEmail] = useState<string | null>(null);
  const [devVerifyUrl, setDevVerifyUrl] = useState<string | null>(null);
  const [emailDelivery, setEmailDelivery] = useState<EmailDeliveryFeedback | null>(null);

  useEffect(() => {
    Promise.all([
      fetch(`/api/v1/invitations/${encodeURIComponent(token)}`, { cache: "no-store" }).then(
        async (r) => {
          if (!r.ok) {
            setNotFound(true);
            return null;
          }
          const d = (await r.json()) as { invitation: InvitationPublicDTO };
          return d.invitation;
        }
      ),
      fetch("/api/v1/auth/me", { cache: "no-store" }).then((r) => r.json()),
    ]).then(([inv, me]) => {
      if (inv) setInvitation(inv);
      if (me?.authenticated && me.user) setCurrentUser(me.user);
    });
  }, [token]);

  const acceptInvite = async () => {
    setSubmitting(true);
    try {
      const res = await fetch(`/api/v1/invitations/${encodeURIComponent(token)}/accept`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "No se pudo aceptar la invitación.", "error");
        return;
      }
      showToast("¡Te uniste al grupo! Ahora configura tu privacidad.");
      router.push(data.redirectTo);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendInviteVerification = async () => {
    if (!pendingVerifyEmail) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/v1/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: pendingVerifyEmail, inviteToken: token }),
      });
      const data = await res.json();
      if (res.ok) {
        const delivery = (data.emailDelivery as EmailDeliveryFeedback | undefined) ?? null;
        setEmailDelivery(delivery);
        setDevVerifyUrl(data.devVerificationUrl ?? null);
        if (delivery?.delivered) {
          showToast("Correo de confirmación enviado con éxito vía Resend.");
        } else {
          showToast(
            data.message || "No se pudo enviar el correo por Resend. Revisa el diagnóstico.",
            "error"
          );
        }
      } else {
        showToast(data.error || "No se pudo reenviar el correo.", "error");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterAndAccept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    if (authMode === "register" && password.length < 8) {
      showToast("La contraseña debe tener al menos 8 caracteres.", "error");
      return;
    }
    setSubmitting(true);
    setDevVerifyUrl(null);
    setEmailDelivery(null);
    try {
      if (authMode === "register") {
        const regRes = await fetch("/api/v1/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: email.trim(),
            password,
            displayName: displayName.trim(),
            phone: phone.trim() || undefined,
            inviteToken: token,
          }),
        });
        const regData = await regRes.json();
        if (!regRes.ok) {
          showToast(regData.error || "Revisa tus datos de registro.", "error");
          return;
        }
        const delivery = (regData.emailDelivery as EmailDeliveryFeedback | undefined) ?? null;
        setEmailDelivery(delivery);
        setPendingVerifyEmail(email.trim().toLowerCase());
        if (regData.devVerificationUrl) {
          setDevVerifyUrl(regData.devVerificationUrl);
        }
        if (delivery?.delivered) {
          showToast("Correo de confirmación enviado con éxito vía Resend.");
        } else {
          showToast(
            regData.message || "No se pudo enviar el correo por Resend. Revisa el diagnóstico.",
            "error"
          );
        }
        return;
      }

      const loginRes = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          password,
        }),
      });
      const loginData = await loginRes.json();
      if (!loginRes.ok) {
        if (loginData.requiresVerification) {
          setPendingVerifyEmail(email.trim().toLowerCase());
        }
        showToast(loginData.error || "Correo o contraseña incorrectos.", "error");
        return;
      }
      await acceptInvite();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[#FAF8F5] px-4 py-10">
      {currentUser?.auth_provider_id?.startsWith("demo:") ? (
        <div className="mb-4 flex w-full max-w-lg flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-950">
          <span>
            <strong>Modo Demo:</strong> Estás navegando con personajes y datos{" "}
            <strong>100% ficticios</strong> ({currentUser.display_name}).
          </span>
          <button
            type="button"
            onClick={async () => {
              await fetch("/api/v1/auth/logout", { method: "POST" });
              window.location.reload();
            }}
            className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-950 hover:bg-amber-100"
          >
            Salir de demo
          </button>
        </div>
      ) : null}
      <div className="w-full max-w-lg rounded-3xl border border-stone-200 bg-white p-7 shadow-md sm:p-9">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-700 text-white">
            <HeartHandshake className="h-5 w-5" />
          </div>
          <span className="text-lg font-bold text-stone-900">CercaDeTi</span>
        </div>

        {notFound ? (
          <div className="mt-6 space-y-4">
            <div className="flex items-center gap-2 text-rose-700">
              <AlertTriangle className="h-5 w-5" />
              <h1 className="text-xl font-bold">Invitación no encontrada</h1>
            </div>
            <p className="text-sm text-stone-600">
              El enlace que abriste no existe o fue escrito de forma incompleta. Pide un nuevo enlace
              por WhatsApp a quien administra el grupo.
            </p>
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-semibold text-white"
            >
              Volver al inicio
            </Link>
          </div>
        ) : !invitation ? (
          <div className="mt-8 space-y-3">
            <div className="h-6 w-2/3 animate-pulse rounded bg-stone-200" />
            <div className="h-4 w-full animate-pulse rounded bg-stone-100" />
            <div className="h-24 w-full animate-pulse rounded-2xl bg-stone-100" />
          </div>
        ) : invitation.isExpired ? (
          <div className="mt-6 space-y-4">
            <div className="flex items-center gap-2 text-amber-700">
              <AlertTriangle className="h-5 w-5" />
              <h1 className="text-xl font-bold">Esta invitación ha expirado</h1>
            </div>
            <p className="text-sm text-stone-600">
              La invitación a <strong>{invitation.groupName}</strong> ya venció por seguridad.
              Pídele a <strong>{invitation.inviterFirstName}</strong> un nuevo enlace por WhatsApp.
            </p>
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-semibold text-white"
            >
              Ir al inicio
            </Link>
          </div>
        ) : (
          <div className="mt-6 space-y-6">
            {invitation.isDemoInvite ? (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs leading-relaxed text-amber-950">
                <strong>Invitación de demostración:</strong> este flujo pertenece al grupo de
                ejemplo <strong>{invitation.groupName}</strong> y utiliza datos{" "}
                <strong>100% ficticios</strong>.
              </div>
            ) : null}
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800">
                {invitation.targetFirstName
                  ? `Invitación privada para ${invitation.targetFirstName} · de ${invitation.inviterFirstName}`
                  : `Invitación privada de ${invitation.inviterFirstName}`}
              </span>
              <h1 className="mt-3 text-2xl font-bold tracking-tight text-stone-900">
                {invitation.targetFirstName
                  ? `${invitation.targetFirstName}, te invitaron a unirte a "${invitation.groupName}"`
                  : `Te invitaron a unirte a "${invitation.groupName}"`}
              </h1>
              {invitation.groupDescription ? (
                <p className="mt-2 text-sm text-stone-600">{invitation.groupDescription}</p>
              ) : null}
            </div>

            {/* Transparent privacy promise */}
            <div className="space-y-2.5 rounded-2xl border border-teal-200/70 bg-teal-50/60 p-4 text-sm text-teal-950">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-teal-700" />
                <div>
                  <p className="font-semibold">Compartir tus datos es 100% opcional</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-teal-900/80">
                    Al entrar, tus datos empiezan <strong>privados por defecto</strong>. Tú decides
                    si los compartes y exactamente qué miembros pueden ver tu domicilio, teléfono o
                    correo.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
                <p className="text-xs text-teal-900/80">
                  Puedes revocar permisos o pausar tu información en cualquier momento sin avisos ni
                  fricción social.
                </p>
              </div>
            </div>

            {currentUser ? (
              invitation.alreadyMember && invitation.groupId ? (
                <div className="space-y-3">
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-950">
                    <p className="font-bold">
                      Ya eres miembro de &ldquo;{invitation.groupName}&rdquo;
                    </p>
                    <p className="mt-1">
                      Iniciaste sesión como <strong>{currentUser.display_name}</strong> (
                      {currentUser.email}). No necesitas aceptar esta invitación de nuevo.
                    </p>
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Link
                      href={`/groups/${invitation.groupId}/directory`}
                      className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-semibold text-white transition hover:bg-teal-800"
                    >
                      Ir al directorio del grupo
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch("/api/v1/auth/logout", { method: "POST" });
                        window.location.reload();
                      }}
                      className="rounded-xl border border-stone-200 bg-white px-4 py-3 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                    >
                      Entrar con otra cuenta
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-xs text-stone-700">
                    <CheckCircle2 className="h-4 w-4 text-teal-700" />
                    Sesión activa como <strong>{currentUser.display_name}</strong> ({currentUser.email})
                  </div>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void acceptInvite()}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50"
                  >
                    {submitting ? "Uniéndote..." : "Aceptar invitación y configurar mi privacidad"}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              )
            ) : invitation.isDemoInvite ? (
              <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
                <p className="text-xs leading-relaxed text-amber-950">
                  Esta es una <strong>vista previa de invitación de demostración</strong>. Por
                  seguridad, las cuentas reales no se vinculan al grupo demo mediante este enlace
                  público.
                </p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch("/api/v1/auth/demo-switch", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ userId: "usr_elena" }),
                      });
                      router.push("/groups/grp_familia/invites");
                    }}
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-amber-700"
                  >
                    Explorar como Elena (Demo)
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <Link
                    href="/#empezar"
                    className="flex flex-1 items-center justify-center rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-xs font-semibold text-stone-800 hover:bg-stone-50"
                  >
                    Crear mi propio grupo real
                  </Link>
                </div>
              </div>
            ) : pendingVerifyEmail ? (
              <div className="space-y-3 rounded-2xl border border-teal-200 bg-teal-50/70 p-4">
                <p className="text-sm font-bold text-teal-900">Confirma tu correo para unirte</p>
                <p className="text-xs leading-relaxed text-teal-900/80">
                  Cuenta pendiente de confirmación para <strong>{pendingVerifyEmail}</strong>. Al
                  confirmarlo volverás automáticamente para aceptar esta invitación.
                </p>
                <EmailDeliveryNotice delivery={emailDelivery} />
                {devVerifyUrl ? (
                  <div className="rounded-xl border border-stone-200 bg-white/90 p-3 text-xs text-stone-800">
                    <p className="font-semibold">Enlace directo de respaldo (entorno local):</p>
                    <Link href={devVerifyUrl} className="mt-1 inline-block break-all font-semibold text-teal-800 underline">
                      Confirmar correo ahora
                    </Link>
                  </div>
                ) : null}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleResendInviteVerification()}
                    className="text-xs font-semibold text-teal-800 underline"
                  >
                    {submitting ? "Enviando..." : "Reenviar correo de confirmación"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingVerifyEmail(null);
                      setEmailDelivery(null);
                      setAuthMode("login");
                    }}
                    className="text-xs font-semibold text-stone-600 hover:text-stone-900"
                  >
                    Ya confirmé mi correo, iniciar sesión
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-1 rounded-xl bg-stone-100 p-1">
                  <button
                    type="button"
                    onClick={() => setAuthMode("register")}
                    className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                      authMode === "register"
                        ? "bg-white text-teal-800 shadow-xs"
                        : "text-stone-600"
                    }`}
                  >
                    Crear cuenta
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthMode("login")}
                    className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                      authMode === "login"
                        ? "bg-white text-teal-800 shadow-xs"
                        : "text-stone-600"
                    }`}
                  >
                    Ya tengo cuenta
                  </button>
                </div>

                <form onSubmit={handleRegisterAndAccept} className="space-y-3.5">
                  {authMode === "register" ? (
                    <div>
                      <label htmlFor="invite-name" className="block text-xs font-medium text-stone-700">
                        Tu nombre
                      </label>
                      <input
                        id="invite-name"
                        type="text"
                        required
                        autoComplete="name"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Ej. Lucía Morales"
                        className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
                      />
                    </div>
                  ) : null}
                  <div>
                    <label htmlFor="invite-email" className="block text-xs font-medium text-stone-700">
                      Tu correo electrónico
                    </label>
                    <input
                      id="invite-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="lucia@ejemplo.com"
                      className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
                    />
                  </div>
                  <div>
                    <label htmlFor="invite-password" className="block text-xs font-medium text-stone-700">
                      Contraseña
                    </label>
                    <input
                      id="invite-password"
                      type="password"
                      required
                      minLength={authMode === "register" ? 8 : 1}
                      autoComplete={authMode === "register" ? "new-password" : "current-password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={authMode === "register" ? "Mínimo 8 caracteres" : "Tu contraseña"}
                      className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
                    />
                  </div>
                  {authMode === "register" ? (
                    <div>
                      <label htmlFor="invite-phone" className="block text-xs font-medium text-stone-700">
                        Teléfono (opcional)
                      </label>
                      <input
                        id="invite-phone"
                        type="tel"
                        autoComplete="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+52 55 1234 5678"
                        className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
                      />
                    </div>
                  ) : null}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50"
                  >
                    {submitting
                      ? "Procesando..."
                      : authMode === "register"
                        ? "Registrarme y confirmar correo"
                        : "Iniciar sesión y unirme al grupo"}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
