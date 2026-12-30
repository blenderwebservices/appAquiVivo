"use client";

import React, { useEffect, useState } from "react";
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
} from "lucide-react";
import type { Group, User } from "@shared/types";
import { Avatar } from "@/components/Avatar";
import { useToast } from "@/components/ToastProvider";

interface MeResponse {
  authenticated: boolean;
  user: User | null;
  groups: Group[];
  demoUsers: User[];
}

export default function HomePage() {
  const router = useRouter();
  const { showToast } = useToast();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch("/api/v1/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((data: MeResponse) => setMe(data))
      .catch(() => {});
  }, []);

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
      }
    } finally {
      setLoading(false);
    }
  };

  const handleMagicLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setLoading(true);
    try {
      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          displayName: displayName.trim() || undefined,
        }),
      });
      if (!res.ok) {
        showToast("Verifica tu correo e inténtalo de nuevo.", "error");
        return;
      }
      const meRes = await fetch("/api/v1/auth/me", { cache: "no-store" });
      const meData = (await meRes.json()) as MeResponse;
      if (meData.groups[0]) {
        router.push(`/groups/${meData.groups[0].id}/directory`);
      } else {
        // Create a first personal group for brand new users
        const grpRes = await fetch("/api/v1/groups", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: `Círculo de ${meData.user?.display_name || "Cuidado"}`,
            description: "Mi primer grupo privado en CercaDeTi",
          }),
        });
        const grpData = (await grpRes.json()) as { group: Group };
        router.push(`/onboarding/privacy?groupId=${grpData.group.id}`);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#FAF8F5]">
      <header className="border-b border-stone-200/80 bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 md:px-8">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-700 text-white shadow-sm">
              <HeartHandshake className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-stone-900">CercaDeTi</span>
              <p className="text-xs text-stone-500">Cuidado mutuo con privacidad granular</p>
            </div>
          </div>

          {me?.authenticated && me.groups[0] ? (
            <button
              type="button"
              onClick={() => router.push(`/groups/${me.groups[0].id}/directory`)}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800"
            >
              Ir a mi grupo <ArrowRight className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-10 px-4 py-10 md:grid-cols-12 md:items-start md:px-8 md:py-14">
        {/* Hero & Value Props */}
        <section className="space-y-8 md:col-span-7">
          <div className="space-y-4">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800">
              <ShieldCheck className="h-3.5 w-3.5" /> Privacidad Zero-Trust · Consentimiento explícito
            </span>
            <h1 className="text-3xl font-bold tracking-tight text-stone-900 sm:text-4xl lg:text-[2.6rem] lg:leading-tight">
              Estar cerca de quienes quieres,{" "}
              <span className="text-teal-700">sin ceder el control de tu privacidad.</span>
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-stone-600">
              Diseñado para familias, vecinos y grupos cercanos de WhatsApp. Comparte tu domicilio,
              teléfono y notas de emergencia <strong>solo con quien tú elijas</strong>, consensúa
              acuerdos antes de publicarlos y comparte fotos ocultándolas a personas específicas.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <article className="rounded-2xl border border-stone-200/80 bg-white p-5 shadow-xs">
              <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                <MapPin className="h-5 w-5" />
              </div>
              <h2 className="text-sm font-bold text-stone-900">Directorio con Allowlist</h2>
              <p className="mt-1 text-xs leading-relaxed text-stone-600">
                Elige por miembro si puede ver tu domicilio, teléfono o correo. Quien no tiene
                permiso solo ve &ldquo;Datos privados&rdquo;, sin fricción social.
              </p>
            </article>

            <article className="rounded-2xl border border-stone-200/80 bg-white p-5 shadow-xs">
              <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                <Handshake className="h-5 w-5" />
              </div>
              <h2 className="text-sm font-bold text-stone-900">Muro de Acuerdos Consensuados</h2>
              <p className="mt-1 text-xs leading-relaxed text-stone-600">
                Convierte un mensaje o resumen de llamada en acuerdo. Solo se publica en el Muro
                Común cuando el 100% de los involucrados aprueba.
              </p>
            </article>

            <article className="rounded-2xl border border-stone-200/80 bg-white p-5 shadow-xs">
              <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
                <EyeOff className="h-5 w-5" />
              </div>
              <h2 className="text-sm font-bold text-stone-900">Galería con Bloqueo Selectivo</h2>
              <p className="mt-1 text-xs leading-relaxed text-stone-600">
                Oculta fotos a personas concretas (ej. una fiesta sorpresa). Servidas desde storage
                privado mediante URLs firmadas temporales.
              </p>
            </article>

            <article className="rounded-2xl border border-stone-200/80 bg-white p-5 shadow-xs">
              <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <MessageSquareHeart className="h-5 w-5" />
              </div>
              <h2 className="text-sm font-bold text-stone-900">Invitaciones desde WhatsApp</h2>
              <p className="mt-1 text-xs leading-relaxed text-stone-600">
                Genera enlaces únicos listos para enviar por <code className="text-[11px]">wa.me</code>{" "}
                y acompaña a cada integrante con un asistente de privacidad en 2 pasos.
              </p>
            </article>
          </div>
        </section>

        {/* Access Card: Instant Demo Switcher + Magic Login */}
        <section className="space-y-5 md:col-span-5">
          <div className="rounded-3xl border border-teal-200/90 bg-white p-6 shadow-md">
            <div className="flex items-center gap-2 text-teal-800">
              <Sparkles className="h-5 w-5" />
              <h2 className="text-base font-bold">Prueba instantánea con datos demo</h2>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-stone-600">
              Elige cualquier miembro de <strong>Familia Morales y Cercanos</strong> para comprobar
              en vivo el directorio protegido, acuerdos pendientes y fotos bloqueadas:
            </p>

            <div className="mt-4 space-y-2">
              {(me?.demoUsers ?? []).map((u) => {
                const hint =
                  u.id === "usr_elena"
                    ? "Admin · Comparte todo · 1 acuerdo por aprobar · Subió foto oculta a Carlos"
                    : u.id === "usr_carlos"
                      ? "Bloqueado en foto sorpresa · 1 acuerdo pendiente de su voto"
                      : u.id === "usr_mateo"
                        ? "Privacidad desactivada · Ve a Carlos y Sofía como «Datos privados»"
                        : u.id === "usr_sofia"
                          ? "Permisos parciales · Bloqueó a Mateo en 1 foto"
                          : "Comparte notas médicas de emergencia con toda la familia";
                return (
                  <button
                    key={u.id}
                    type="button"
                    disabled={loading}
                    onClick={() => void enterAsDemo(u.id)}
                    className="flex w-full items-center gap-3 rounded-2xl border border-stone-200 bg-stone-50/70 p-3 text-left transition hover:border-teal-400 hover:bg-teal-50/50 disabled:opacity-50"
                  >
                    <Avatar name={u.display_name} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-stone-900">{u.display_name}</p>
                      <p className="truncate text-[11px] text-stone-500">{hint}</p>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-teal-700" />
                  </button>
                );
              })}
            </div>

            <div className="mt-4 rounded-xl bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-900">
              También puedes probar el flujo de invitación de WhatsApp abriendo{" "}
              <button
                type="button"
                onClick={() => router.push("/invite/familia-morales-lucia-demo")}
                className="font-semibold underline hover:text-amber-950"
              >
                /invite/familia-morales-lucia-demo
              </button>
              .
            </div>
          </div>

          <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
            <h2 className="text-sm font-bold text-stone-900">O accede con tu correo (Magic Link local)</h2>
            <form onSubmit={handleMagicLogin} className="mt-3 space-y-3">
              <div>
                <label htmlFor="login-name" className="block text-xs font-medium text-stone-700">
                  Nombre (si eres nuevo)
                </label>
                <input
                  id="login-name"
                  type="text"
                  autoComplete="name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Ej. Ana López"
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
                />
              </div>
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
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-stone-800 disabled:opacity-50"
              >
                {loading ? "Entrando..." : "Entrar a CercaDeTi"}
              </button>
            </form>
          </div>
        </section>
      </main>
    </div>
  );
}
