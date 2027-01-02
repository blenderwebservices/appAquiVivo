"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  HeartHandshake,
  ShieldCheck,
  MapPin,
  Handshake,
  EyeOff,
  ArrowRight,
  Sparkles,
  MessageSquareHeart,
  Users,
  LogIn,
  LogOut,
  MailCheck,
  KeyRound,
} from "lucide-react";
import type { Group, User } from "@shared/types";
import type { EmailDeliveryFeedback } from "@/lib/mailer";
import { Avatar } from "@/components/Avatar";
import { EmailDeliveryNotice } from "@/components/EmailDeliveryNotice";
import { useToast } from "@/components/ToastProvider";

interface MeResponse {
  authenticated: boolean;
  user: User | null;
  groups: Group[];
  demoUsers: User[];
}

const DEMO_HINTS: Record<string, string> = {
  usr_elena: "Admin · Comparte todo · 1 acuerdo por aprobar · Subió foto oculta a Carlos",
  usr_carlos: "Bloqueado en foto sorpresa · 1 acuerdo pendiente de su voto",
  usr_sofia: "Permisos parciales · Bloqueó a Mateo en 1 foto",
  usr_mateo: "Privacidad desactivada · Ve a Carlos y Sofía como «Datos privados»",
  usr_carmen: "Comparte notas médicas de emergencia con toda la familia",
};

export default function HomePage() {
  const router = useRouter();
  const { showToast } = useToast();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [authMode, setAuthMode] = useState<"create" | "login" | "forgot">("create");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [groupName, setGroupName] = useState("");
  const [loading, setLoading] = useState(false);

  // Verification / Reset feedback states
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null);
  const [devPreviewUrl, setDevPreviewUrl] = useState<string | null>(null);
  const [emailDelivery, setEmailDelivery] = useState<EmailDeliveryFeedback | null>(null);
  const [forgotSent, setForgotSent] = useState(false);

  useEffect(() => {
    fetch("/api/v1/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((data: MeResponse) => setMe(data))
      .catch(() => {});
  }, []);

  const isDemoSession = Boolean(
    me?.authenticated && me.user?.auth_provider_id?.startsWith("demo:")
  );
  const isRealSession = Boolean(me?.authenticated && me.user && !isDemoSession);

  const handleLogout = async () => {
    setLoading(true);
    try {
      await fetch("/api/v1/auth/logout", { method: "POST" });
      const meRes = await fetch("/api/v1/auth/me", { cache: "no-store" });
      const meData = (await meRes.json()) as MeResponse;
      setMe(meData);
      showToast("Sesión cerrada.");
    } finally {
      setLoading(false);
    }
  };

  const jumpToStart = (mode: "create" | "login" | "forgot") => {
    setAuthMode(mode);
    setPendingVerificationEmail(null);
    setDevPreviewUrl(null);
    setEmailDelivery(null);
    setForgotSent(false);
    const el = document.getElementById("empezar");
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const enterAsDemo = async (userId: string) => {
    setLoading(true);
    try {
      const res = await fetch("/api/v1/auth/demo-switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      if (res.ok) {
        const meRes = await fetch("/api/v1/auth/me", { cache: "no-store" });
        const meData = (await meRes.json()) as MeResponse;
        const firstGroup = meData.groups[0]?.id ?? "grp_familia";
        router.push(`/groups/${firstGroup}/directory`);
      } else {
        showToast("No se pudo abrir la cuenta de demostración.", "error");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    const targetEmail = pendingVerificationEmail || email.trim();
    if (!targetEmail) return;
    setLoading(true);
    try {
      const res = await fetch("/api/v1/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: targetEmail }),
      });
      const data = await res.json();
      if (res.ok) {
        const delivery = (data.emailDelivery as EmailDeliveryFeedback | undefined) ?? null;
        setEmailDelivery(delivery);
        setDevPreviewUrl(data.devVerificationUrl ?? null);
        if (delivery?.delivered) {
          showToast("Correo de confirmación enviado con éxito vía Resend.");
        } else {
          showToast(
            data.message || "No se pudo enviar el correo con Resend. Revisa el diagnóstico.",
            "error"
          );
        }
      } else {
        showToast(data.error || "No se pudo reenviar el correo.", "error");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setDevPreviewUrl(null);
    setEmailDelivery(null);

    if (authMode === "forgot") {
      setLoading(true);
      try {
        const res = await fetch("/api/v1/auth/forgot-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email.trim() }),
        });
        const data = await res.json();
        if (res.ok) {
          const delivery = (data.emailDelivery as EmailDeliveryFeedback | undefined) ?? null;
          setEmailDelivery(delivery);
          setForgotSent(true);
          if (data.devResetUrl) {
            setDevPreviewUrl(data.devResetUrl);
          }
          if (delivery?.delivered) {
            showToast("Correo de recuperación enviado con éxito vía Resend.");
          } else {
            showToast(
              data.message || "No se envió el correo por Resend. Revisa el diagnóstico.",
              "error"
            );
          }
        } else {
          showToast(data.error || "No se pudo enviar el enlace.", "error");
        }
      } finally {
        setLoading(false);
      }
      return;
    }

    if (authMode === "create") {
      if (!displayName.trim() || !groupName.trim()) {
        showToast("Completa tu nombre y el nombre de tu grupo.", "error");
        return;
      }
      if (password.length < 8) {
        showToast("La contraseña debe tener al menos 8 caracteres.", "error");
        return;
      }
      setLoading(true);
      try {
        const res = await fetch("/api/v1/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            displayName: displayName.trim(),
            email: email.trim(),
            password,
            groupName: groupName.trim(),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          showToast(data.error || "No se pudo completar el registro.", "error");
          return;
        }
        const delivery = (data.emailDelivery as EmailDeliveryFeedback | undefined) ?? null;
        setEmailDelivery(delivery);
        setPendingVerificationEmail(email.trim().toLowerCase());
        if (data.devVerificationUrl) {
          setDevPreviewUrl(data.devVerificationUrl);
        }
        if (delivery?.delivered) {
          showToast("Correo de confirmación enviado con éxito vía Resend.");
        } else {
          showToast(
            data.message || "El correo no se pudo enviar por Resend. Revisa el diagnóstico.",
            "error"
          );
        }
      } finally {
        setLoading(false);
      }
      return;
    }

    // authMode === "login"
    setLoading(true);
    try {
      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          password,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.requiresVerification) {
          setPendingVerificationEmail(email.trim().toLowerCase());
        }
        showToast(data.error || "Correo o contraseña incorrectos.", "error");
        return;
      }

      const meRes = await fetch("/api/v1/auth/me", { cache: "no-store" });
      const meData = (await meRes.json()) as MeResponse;

      if (meData.groups[0]) {
        router.push(`/groups/${meData.groups[0].id}/directory`);
      } else if (meData.user?.is_superadmin) {
        router.push("/admin");
      } else {
        const grpRes = await fetch("/api/v1/groups", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: `Círculo de ${meData.user?.display_name || "Cuidado"}`,
            description: "Grupo privado en CercaDeTi",
          }),
        });
        if (grpRes.ok) {
          const grpData = (await grpRes.json()) as { group: Group };
          router.push(`/onboarding/privacy?groupId=${grpData.group.id}`);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col overflow-x-hidden bg-[#FAF8F5]">
      <header className="border-b border-stone-200/80 bg-white/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 md:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white shadow-sm sm:h-10 sm:w-10">
              <HeartHandshake className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <span className="block truncate text-base font-bold tracking-tight text-stone-900 sm:text-lg">
                CercaDeTi
              </span>
              <p className="truncate text-[11px] text-stone-500 sm:text-xs">
                Cuidado mutuo con privacidad granular
              </p>
            </div>
          </div>

          {isRealSession ? (
            <div className="flex shrink-0 items-center gap-2">
              {me?.user?.is_superadmin ? (
                <Link
                  href="/admin"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-purple-200 bg-purple-50 px-3 py-2 text-xs font-semibold text-purple-800 hover:bg-purple-100"
                >
                  Superadmin
                </Link>
              ) : null}
              {me?.groups[0] ? (
                <button
                  type="button"
                  onClick={() => router.push(`/groups/${me.groups[0].id}/directory`)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-teal-800 sm:px-4 sm:text-sm"
                >
                  Ir a mi grupo <ArrowRight className="h-4 w-4" />
                </button>
              ) : null}
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleLogout()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700 transition hover:bg-stone-50"
              >
                <LogOut className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Salir</span>
              </button>
            </div>
          ) : isDemoSession ? (
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  router.push(`/groups/${me?.groups[0]?.id ?? "grp_familia"}/directory`)
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-amber-700 sm:px-4 sm:text-sm"
              >
                Continuar demo <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleLogout()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700 transition hover:bg-stone-50"
              >
                <LogOut className="h-3.5 w-3.5" /> Salir de demo
              </button>
            </div>
          ) : (
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => jumpToStart("login")}
                className="hidden rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 transition hover:bg-stone-50 sm:inline-flex sm:items-center sm:gap-1.5"
              >
                <LogIn className="h-3.5 w-3.5" /> Iniciar sesión
              </button>
              <button
                type="button"
                onClick={() => jumpToStart("create")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-teal-800 sm:px-4 sm:text-sm"
              >
                Crear mi grupo
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-8 px-4 py-6 md:space-y-10 md:px-8 md:py-10">
        {/* Hero Banner with Friends Image */}
        <section className="relative overflow-hidden rounded-3xl border border-stone-200/90 bg-[#F6F1E7] shadow-sm">
          {/* Mobile / Tablet Image (top) & Desktop Widescreen Background (right) */}
          <div className="relative aspect-16/10 w-full sm:aspect-21/10 lg:absolute lg:inset-y-0 lg:right-0 lg:aspect-auto lg:h-full lg:w-[74%]">
            <Image
              src="/images/hero-cerca-de-ti-amigos.jpg"
              alt="Grupo de amigos riendo y brindando juntos alrededor de una mesa en una terraza soleada"
              width={1920}
              height={1080}
              priority
              className="h-full w-full object-cover object-[70%_center] lg:object-right"
            />
            {/* Smooth bottom fade on mobile/tablet */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-linear-to-t from-[#F6F1E7] to-transparent lg:hidden"
            />
            {/* Smooth horizontal blend on desktop over the sunlit wall */}
            <div
              aria-hidden="true"
              className="pointer-events-none hidden lg:absolute lg:inset-y-0 lg:left-0 lg:block lg:w-[46%] lg:bg-linear-to-r lg:from-[#F6F1E7] lg:via-[#F6F1E7]/90 lg:to-transparent"
            />
          </div>

          {/* Hero Copy */}
          <div className="relative z-10 px-5 pt-2 pb-6 sm:px-8 sm:pb-8 lg:flex lg:min-h-[450px] lg:max-w-[52%] lg:flex-col lg:justify-center lg:py-12 lg:pr-6 lg:pl-10">
            <div className="space-y-4">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-200/90 bg-white/90 px-3 py-1 text-xs font-semibold text-teal-800 shadow-2xs backdrop-blur-xs">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" /> Privacidad Zero-Trust · Consentimiento explícito
              </span>
              <h1 className="text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl lg:text-[2.45rem] lg:leading-[1.15]">
                Coordina planes, guarda recuerdos y comparte{" "}
                <span className="text-teal-700">solo con quienes elijas.</span>
              </h1>
              <p className="max-w-xl text-sm leading-relaxed text-stone-700 sm:text-base">
                Un espacio cálido y privado para tus amigos, familia y grupos cercanos. Acuerda
                planes en consenso, guarda fotos ocultándolas a personas específicas y decide quién
                puede ver tus datos de contacto.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                {isRealSession ? (
                  <button
                    type="button"
                    onClick={() =>
                      router.push(
                        me?.groups[0]
                          ? `/groups/${me.groups[0].id}/directory`
                          : me?.user?.is_superadmin
                            ? "/admin"
                            : "/"
                      )
                    }
                    className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800"
                  >
                    <Users className="h-4 w-4" /> Ir a mi grupo <ArrowRight className="h-4 w-4" />
                  </button>
                ) : isDemoSession ? (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        router.push(`/groups/${me?.groups[0]?.id ?? "grp_familia"}/directory`)
                      }
                      className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-amber-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-amber-700"
                    >
                      <Sparkles className="h-4 w-4" /> Continuar en la demo ({me?.user?.display_name.split(" ")[0]})
                    </button>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => void handleLogout()}
                      className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-stone-300/90 bg-white/95 px-4 py-3 text-sm font-semibold text-stone-800 shadow-2xs transition hover:bg-white"
                    >
                      <LogOut className="h-4 w-4" /> Salir de la demo
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => jumpToStart("create")}
                      className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800"
                    >
                      <Users className="h-4 w-4" /> Crear mi grupo gratis
                    </button>
                    <a
                      href="#demo"
                      className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-stone-300/90 bg-white/95 px-4 py-3 text-sm font-semibold text-stone-800 shadow-2xs transition hover:bg-white"
                    >
                      <Sparkles className="h-4 w-4 text-teal-700" /> Probar demo interactiva
                    </a>
                  </>
                )}
              </div>
            </div>
          </div>
        </section>

        <div className="grid gap-8 md:grid-cols-12 md:items-start md:gap-10">
          {/* Value Props */}
          <section className="min-w-0 space-y-5 md:col-span-7">
            <div className="space-y-1">
              <h2 className="text-lg font-bold tracking-tight text-stone-900 sm:text-xl">
                Estar cerca, sin ceder el control de tu privacidad
              </h2>
              <p className="text-xs leading-relaxed text-stone-600 sm:text-sm">
                Cada integrante elige qué compartir y con quién, con cero fricción social dentro del
                grupo.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <article className="min-w-0 rounded-2xl border border-stone-200/80 bg-white p-5 shadow-xs">
                <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                  <MapPin className="h-5 w-5" />
                </div>
                <h3 className="text-sm font-bold text-stone-900">Directorio con Allowlist</h3>
                <p className="mt-1 text-xs leading-relaxed text-stone-600">
                  Elige por miembro si puede ver tu domicilio, teléfono o correo. Quien no tiene
                  permiso solo ve &ldquo;Datos privados&rdquo;, sin fricción social.
                </p>
              </article>

              <article className="min-w-0 rounded-2xl border border-stone-200/80 bg-white p-5 shadow-xs">
                <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                  <Handshake className="h-5 w-5" />
                </div>
                <h3 className="text-sm font-bold text-stone-900">Muro de Acuerdos Consensuados</h3>
                <p className="mt-1 text-xs leading-relaxed text-stone-600">
                  Convierte un mensaje o resumen de llamada en acuerdo. Solo se publica en el Muro
                  Común cuando el 100% de los involucrados aprueba.
                </p>
              </article>

              <article className="min-w-0 rounded-2xl border border-stone-200/80 bg-white p-5 shadow-xs">
                <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
                  <EyeOff className="h-5 w-5" />
                </div>
                <h3 className="text-sm font-bold text-stone-900">Galería con Bloqueo Selectivo</h3>
                <p className="mt-1 text-xs leading-relaxed text-stone-600">
                  Oculta fotos a personas concretas (ej. una fiesta sorpresa). Servidas desde storage
                  privado mediante URLs firmadas temporales.
                </p>
              </article>

              <article className="min-w-0 rounded-2xl border border-stone-200/80 bg-white p-5 shadow-xs">
                <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <MessageSquareHeart className="h-5 w-5" />
                </div>
                <h3 className="text-sm font-bold text-stone-900">Invitaciones desde WhatsApp</h3>
                <p className="mt-1 text-xs leading-relaxed text-stone-600">
                  Genera enlaces únicos listos para enviar por <code className="text-[11px]">wa.me</code>{" "}
                  y acompaña a cada integrante con un asistente de privacidad en 2 pasos.
                </p>
              </article>
            </div>
          </section>

          {/* Right Column: Active Session OR Primary Funnel + Isolated Demo */}
          <section className="min-w-0 space-y-5 md:col-span-5">
          {isRealSession && me?.user ? (
            <div className="rounded-3xl border border-teal-200/90 bg-white p-6 shadow-md space-y-4">
              <div className="flex items-center gap-3">
                <Avatar name={me.user.display_name} size="md" />
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800">
                    Sesión activa
                  </span>
                  <h2 className="mt-1 truncate text-base font-bold text-stone-900">
                    {me.user.display_name}
                  </h2>
                  <p className="truncate text-xs text-stone-500">{me.user.email}</p>
                </div>
              </div>

              {me.groups.length > 0 ? (
                <div className="space-y-2 pt-1">
                  <p className="text-xs font-semibold tracking-wide text-stone-500 uppercase">
                    Tus grupos
                  </p>
                  {me.groups.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => router.push(`/groups/${g.id}/directory`)}
                      className="flex w-full items-center justify-between rounded-2xl border border-stone-200 bg-stone-50/70 px-4 py-3 text-left transition hover:border-teal-400 hover:bg-teal-50/50"
                    >
                      <span className="truncate text-sm font-semibold text-stone-900">{g.name}</span>
                      <ArrowRight className="h-4 w-4 shrink-0 text-teal-700" />
                    </button>
                  ))}
                </div>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-3">
                {me.user.is_superadmin ? (
                  <Link
                    href="/admin"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-purple-200 bg-purple-50 px-3.5 py-2 text-xs font-semibold text-purple-800 hover:bg-purple-100"
                  >
                    Panel Superadmin
                  </Link>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void handleLogout()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                >
                  <LogOut className="h-3.5 w-3.5" /> Cerrar sesión
                </button>
              </div>
            </div>
          ) : (
          <>
          {isDemoSession && me?.user ? (
            <div className="rounded-3xl border border-amber-300 bg-amber-50/80 p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-bold tracking-wide text-amber-900 uppercase">
                    Modo Demo Activo
                  </p>
                  <p className="truncate text-sm font-semibold text-stone-900">
                    Navegando como {me.user.display_name}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void handleLogout()}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-100"
                >
                  <LogOut className="h-3.5 w-3.5" /> Salir de demo
                </button>
              </div>
              <button
                type="button"
                onClick={() =>
                  router.push(`/groups/${me?.groups[0]?.id ?? "grp_familia"}/directory`)
                }
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-amber-700"
              >
                Continuar en la demo <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          ) : null}

          {/* Primary Funnel: Register / Login / Forgot Password */}
          <div id="empezar" className="rounded-3xl border border-teal-200/90 bg-white p-5 shadow-md sm:p-6">
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-stone-100 p-1">
              <button
                type="button"
                onClick={() => jumpToStart("create")}
                className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                  authMode === "create"
                    ? "bg-white text-teal-800 shadow-xs"
                    : "text-stone-600 hover:text-stone-900"
                }`}
              >
                Crear mi grupo
              </button>
              <button
                type="button"
                onClick={() => jumpToStart("login")}
                className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                  authMode === "login" || authMode === "forgot"
                    ? "bg-white text-teal-800 shadow-xs"
                    : "text-stone-600 hover:text-stone-900"
                }`}
              >
                Iniciar sesión
              </button>
            </div>

            {pendingVerificationEmail ? (
              <div className="mt-5 space-y-3 rounded-2xl border border-teal-200 bg-teal-50/70 p-4">
                <div className="flex items-center gap-2 text-teal-900">
                  <MailCheck className="h-5 w-5 shrink-0" />
                  <h2 className="text-sm font-bold">Confirma tu correo electrónico</h2>
                </div>
                <p className="text-xs leading-relaxed text-teal-900/80">
                  Cuenta pendiente de confirmación para <strong>{pendingVerificationEmail}</strong>.
                  Abre el enlace enviado para activar tu cuenta y acceder a tu grupo.
                </p>
                <EmailDeliveryNotice delivery={emailDelivery} />
                {devPreviewUrl ? (
                  <div className="rounded-xl border border-stone-200 bg-white/90 p-3 text-xs text-stone-800">
                    <p className="font-semibold">Enlace directo de respaldo (entorno local):</p>
                    <Link href={devPreviewUrl} className="mt-1 inline-block break-all font-semibold text-teal-800 underline">
                      Confirmar correo ahora
                    </Link>
                  </div>
                ) : null}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void handleResendVerification()}
                    className="text-xs font-semibold text-teal-800 underline hover:text-teal-950"
                  >
                    {loading ? "Enviando..." : "Reenviar correo de confirmación"}
                  </button>
                  <button
                    type="button"
                    onClick={() => jumpToStart("login")}
                    className="text-xs font-semibold text-stone-600 hover:text-stone-900"
                  >
                    Ir a iniciar sesión
                  </button>
                </div>
              </div>
            ) : forgotSent ? (
              <div className="mt-5 space-y-3 rounded-2xl border border-teal-200 bg-teal-50/70 p-4">
                <div className="flex items-center gap-2 text-teal-900">
                  <KeyRound className="h-5 w-5 shrink-0" />
                  <h2 className="text-sm font-bold">Estado de recuperación de contraseña</h2>
                </div>
                <EmailDeliveryNotice delivery={emailDelivery} />
                {devPreviewUrl ? (
                  <div className="rounded-xl border border-stone-200 bg-white/90 p-3 text-xs text-stone-800">
                    <p className="font-semibold">Enlace directo de respaldo (entorno local):</p>
                    <Link href={devPreviewUrl} className="mt-1 inline-block break-all font-semibold text-teal-800 underline">
                      Restablecer contraseña ahora
                    </Link>
                  </div>
                ) : null}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setForgotSent(false);
                      setEmailDelivery(null);
                      setDevPreviewUrl(null);
                    }}
                    className="text-xs font-semibold text-teal-800 underline"
                  >
                    Intentar con otro correo
                  </button>
                  <button
                    type="button"
                    onClick={() => jumpToStart("login")}
                    className="text-xs font-semibold text-stone-600 hover:text-stone-900"
                  >
                    Volver a iniciar sesión
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="mt-4">
                  <h2 className="text-base font-bold text-stone-900">
                    {authMode === "create"
                      ? "Empieza tu grupo privado"
                      : authMode === "login"
                        ? "Inicia sesión con tu contraseña"
                        : "Recupera tu contraseña"}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-stone-600">
                    {authMode === "create"
                      ? "Crea tu cuenta con contraseña y confirma tu correo antes de invitar por WhatsApp."
                      : authMode === "login"
                        ? "Ingresa tu correo confirmado y tu contraseña."
                        : "Te enviaremos un enlace temporal para crear una nueva contraseña."}
                  </p>
                </div>

                <form onSubmit={handleAuthSubmit} className="mt-4 space-y-3">
                  {authMode === "create" ? (
                    <>
                      <div>
                        <label htmlFor="login-name" className="block text-xs font-medium text-stone-700">
                          Tu nombre
                        </label>
                        <input
                          id="login-name"
                          type="text"
                          required
                          autoComplete="name"
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          placeholder="Ej. Ana López"
                          className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
                        />
                      </div>
                      <div>
                        <label htmlFor="group-name" className="block text-xs font-medium text-stone-700">
                          Nombre de tu grupo
                        </label>
                        <input
                          id="group-name"
                          type="text"
                          required
                          minLength={2}
                          maxLength={80}
                          value={groupName}
                          onChange={(e) => setGroupName(e.target.value)}
                          placeholder="Ej. Familia López o Vecinos Calle Roble"
                          className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
                        />
                      </div>
                    </>
                  ) : null}

                  <div>
                    <label htmlFor="login-email" className="block text-xs font-medium text-stone-700">
                      Correo electrónico
                    </label>
                    <input
                      id="login-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="tu@correo.com"
                      className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
                    />
                  </div>

                  {authMode !== "forgot" ? (
                    <div>
                      <div className="flex items-center justify-between">
                        <label htmlFor="login-password" className="block text-xs font-medium text-stone-700">
                          Contraseña
                        </label>
                        {authMode === "login" ? (
                          <button
                            type="button"
                            onClick={() => jumpToStart("forgot")}
                            className="text-[11px] font-semibold text-teal-700 hover:underline"
                          >
                            ¿Olvidaste tu contraseña?
                          </button>
                        ) : null}
                      </div>
                      <input
                        id="login-password"
                        type="password"
                        required
                        minLength={authMode === "create" ? 8 : 1}
                        autoComplete={authMode === "create" ? "new-password" : "current-password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={authMode === "create" ? "Mínimo 8 caracteres" : "Tu contraseña"}
                        className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
                      />
                    </div>
                  ) : null}

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50"
                  >
                    {loading
                      ? "Procesando..."
                      : authMode === "create"
                        ? "Crear mi grupo"
                        : authMode === "login"
                          ? "Entrar a mi grupo"
                          : "Enviar enlace de recuperación"}
                  </button>

                  {authMode === "forgot" ? (
                    <button
                      type="button"
                      onClick={() => jumpToStart("login")}
                      className="w-full text-center text-xs font-medium text-stone-600 hover:text-stone-900"
                    >
                      Volver a iniciar sesión
                    </button>
                  ) : null}
                </form>
              </>
            )}
          </div>

          {/* Isolated Fictional Demo Switcher */}
          <div id="demo" className="rounded-3xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6">
            <div className="flex items-center gap-2 text-teal-800">
              <Sparkles className="h-4 w-4 shrink-0" />
              <h2 className="text-sm font-bold">Demo interactiva (personajes ficticios)</h2>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-stone-600">
              Explora el grupo de ejemplo <strong>Familia Morales y Cercanos</strong> sin crear
              cuenta (datos 100% ficticios):
            </p>

            <div className="mt-3.5 space-y-2">
              {(me?.demoUsers ?? []).map((u) => {
                const hint = DEMO_HINTS[u.id] ?? "Integrante de prueba en el grupo demo";
                return (
                  <button
                    key={u.id}
                    type="button"
                    disabled={loading}
                    onClick={() => void enterAsDemo(u.id)}
                    className="flex w-full min-w-0 items-center gap-3 rounded-2xl border border-stone-200 bg-stone-50/70 p-2.5 text-left transition hover:border-teal-400 hover:bg-teal-50/50 disabled:opacity-50 sm:p-3"
                  >
                    <Avatar name={u.display_name} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-stone-900">
                        {u.display_name}
                      </p>
                      <p className="truncate text-[11px] text-stone-500">{hint}</p>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-teal-700" />
                  </button>
                );
              })}
            </div>

            <div className="mt-4 rounded-xl bg-amber-50/80 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
              También puedes probar el flujo de invitación de WhatsApp:{" "}
              <button
                type="button"
                onClick={() => router.push("/invite/familia-morales-lucia-demo")}
                className="break-all text-left font-semibold underline hover:text-amber-950"
              >
                /invite/familia-morales-lucia-demo
              </button>
            </div>
          </div>
          </>
          )}
          </section>
        </div>
      </main>

      <footer className="border-t border-stone-200/80 bg-white/80">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-3 px-4 py-6 text-xs text-stone-500 sm:flex-row sm:items-center md:px-8">
          <p>
            <strong className="font-semibold text-stone-700">CercaDeTi</strong> · Privacidad
            Zero-Trust para familias y grupos cercanos.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/terms" className="font-semibold text-teal-700 hover:underline">
              Términos y Condiciones
            </Link>
            <Link href="/privacy" className="font-semibold text-teal-700 hover:underline">
              Política de Privacidad
            </Link>
            <Link
              href="/invite/familia-morales-lucia-demo"
              className="hover:text-stone-800 hover:underline"
            >
              Demo invitación WhatsApp
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
