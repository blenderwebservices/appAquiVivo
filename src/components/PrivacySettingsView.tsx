"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ShieldCheck,
  ArrowLeft,
  ArrowRight,
  MapPin,
  Phone,
  Mail,
  Check,
  Lock,
  KeyRound,
} from "lucide-react";
import { buildGoogleMapsUrl } from "@shared/whatsapp";
import type { Group } from "@shared/types";
import { Avatar } from "@/components/Avatar";
import { HelpBadge } from "@/components/HelpBadge";
import { useToast } from "@/components/ToastProvider";

interface VisibilityRow {
  viewerUserId: string;
  displayName: string;
  avatarUrl: string | null;
  role: string;
  canViewAddress: boolean;
  canViewPhone: boolean;
  canViewEmail: boolean;
}

export function PrivacySettingsView({
  mode = "settings",
}: {
  mode?: "onboarding" | "settings";
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-3xl px-4 py-12">
          <div className="h-64 animate-pulse rounded-3xl bg-stone-200/70" />
        </div>
      }
    >
      <PrivacyOnboardingContent mode={mode} />
    </Suspense>
  );
}

function PrivacyOnboardingContent({
  mode,
}: {
  mode: "onboarding" | "settings";
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showToast } = useToast();

  const [step, setStep] = useState<1 | 2>(1);
  const [groupId, setGroupId] = useState<string>(searchParams.get("groupId") || "");
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);
  const [authenticated, setAuthenticated] = useState<boolean>(false);
  const [saving, setSaving] = useState(false);

  // Step 1 fields
  const [isSharingEnabled, setIsSharingEnabled] = useState(false);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [addressText, setAddressText] = useState("");
  const [emergencyNotes, setEmergencyNotes] = useState("");

  // Step 2 visibility matrix
  const [rules, setRules] = useState<VisibilityRow[]>([]);

  // Password change state
  const [hasPassword, setHasPassword] = useState(true);
  const [isDemoUser, setIsDemoUser] = useState(false);
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const [meRes, profileRes] = await Promise.all([
          fetch("/api/v1/auth/me", { cache: "no-store" }),
          fetch("/api/v1/me/profile", { cache: "no-store" }),
        ]);
        const me = await meRes.json();
        if (!me.authenticated) {
          router.replace("/");
          return;
        }
        const demoFlag = Boolean(
          me.isDemoUser || me.user?.auth_provider_id?.startsWith("demo:")
        );
        const resolvedGroupId = searchParams.get("groupId") || me.groups?.[0]?.id || "";

        if (profileRes.ok) {
          const pData = await profileRes.json();
          const p = pData.profile;

          // Redirect existing/demo/already-configured accounts from /onboarding/privacy -> /settings/privacy
          const alreadyConfigured =
            demoFlag || Boolean(p.isSharingEnabled) || Boolean(p.addressText) || Boolean(p.emergencyNotes);
          if (mode === "onboarding" && alreadyConfigured) {
            const target = resolvedGroupId
              ? `/settings/privacy?groupId=${encodeURIComponent(resolvedGroupId)}`
              : "/settings/privacy";
            router.replace(target);
            return;
          }

          setIsSharingEnabled(Boolean(p.isSharingEnabled));
          setFullName(p.fullName || "");
          setPhone(p.phone || "");
          setEmail(p.email || "");
          setAddressText(p.addressText || "");
          setEmergencyNotes(p.emergencyNotes || "");
        }

        setAuthenticated(true);
        setGroups(me.groups || []);
        setHasPassword(Boolean(me.hasPassword));
        setIsDemoUser(demoFlag);
        setGroupId(resolvedGroupId);
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, [router, searchParams, mode]);

  useEffect(() => {
    if (!groupId) return;
    fetch(`/api/v1/groups/${groupId}/my-visibility`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { rules: [] }))
      .then((d: { rules: VisibilityRow[] }) => setRules(d.rules || []))
      .catch(() => {});
  }, [groupId]);

  const handleSaveStep1 = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/v1/me/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isSharingEnabled,
          fullName: fullName.trim() || null,
          phone: phone.trim() || null,
          email: email.trim() || null,
          addressText: addressText.trim() || null,
          emergencyNotes: emergencyNotes.trim() || null,
        }),
      });
      if (!res.ok) {
        showToast("No se pudo guardar tu perfil. Revisa el formato del correo.", "error");
        return;
      }
      showToast("Tus datos de contacto se guardaron de forma segura.");
      setStep(2);
    } finally {
      setSaving(false);
    }
  };

  const applyPreset = (mode: "all" | "phone_only" | "none") => {
    setRules((prev) =>
      prev.map((r) => ({
        ...r,
        canViewAddress: mode === "all",
        canViewPhone: mode === "all" || mode === "phone_only",
        canViewEmail: mode === "all",
      }))
    );
  };

  const toggleRule = (
    viewerUserId: string,
    field: "canViewAddress" | "canViewPhone" | "canViewEmail"
  ) => {
    setRules((prev) =>
      prev.map((r) =>
        r.viewerUserId === viewerUserId ? { ...r, [field]: !r[field] } : r
      )
    );
  };

  const handleSaveStep2 = async () => {
    if (!groupId) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/v1/groups/${groupId}/my-visibility`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rules: rules.map((r) => ({
            viewerUserId: r.viewerUserId,
            canViewAddress: r.canViewAddress,
            canViewPhone: r.canViewPhone,
            canViewEmail: r.canViewEmail,
          })),
        }),
      });
      if (!res.ok) {
        showToast("No se pudieron guardar los permisos.", "error");
        return;
      }
      showToast("Permisos de visibilidad actualizados en tiempo real.");
      router.push(`/groups/${groupId}/directory`);
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      showToast("La nueva contraseña debe tener al menos 8 caracteres.", "error");
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast("Las nuevas contraseñas no coinciden.", "error");
      return;
    }
    setChangingPassword(true);
    try {
      const res = await fetch("/api/v1/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: hasPassword ? currentPassword : "",
          newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "No se pudo actualizar la contraseña.", "error");
        return;
      }
      showToast(data.message || "Tu contraseña ha sido actualizada.");
      setHasPassword(true);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setShowPasswordForm(false);
    } catch {
      showToast("Ocurrió un error al actualizar la contraseña.", "error");
    } finally {
      setChangingPassword(false);
    }
  };

  const mapsPreviewUrl = buildGoogleMapsUrl(addressText);

  if (loading || !authenticated) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <div className="h-64 animate-pulse rounded-3xl bg-stone-200/70" />
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[#FAF8F5] px-4 py-8 md:py-12">
      <div className="mx-auto max-w-3xl">
        {isDemoUser ? (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-950">
            <span>
              <strong>Modo Demo (datos 100% ficticios):</strong> algunos personajes de ejemplo ya
              tienen permisos activados para mostrar el directorio; en cuentas reales todo inicia
              apagado por defecto.
            </span>
            <button
              type="button"
              onClick={async () => {
                await fetch("/api/v1/auth/logout", { method: "POST" });
                router.push("/");
              }}
              className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-950 hover:bg-amber-100"
            >
              Salir de demo
            </button>
          </div>
        ) : null}

        <div className="mb-6 flex items-center justify-between gap-4">
          <Link
            href={groupId ? `/groups/${groupId}/directory` : "/"}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 hover:text-stone-900"
          >
            <ArrowLeft className="h-4 w-4" /> Volver al directorio
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800">
            <ShieldCheck className="h-4 w-4" /> Configuración de privacidad
          </span>
        </div>

        <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
          {/* Section tabs */}
          <div className="mb-6 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setStep(1)}
              className={`rounded-2xl border p-3.5 text-left transition ${
                step === 1
                  ? "border-teal-600 bg-teal-50/70"
                  : "border-stone-200 bg-stone-50/50 hover:bg-stone-50"
              }`}
            >
              <p className="text-xs font-bold text-teal-800">Datos de contacto</p>
              <p className="mt-0.5 text-sm font-semibold text-stone-900">
                Tu perfil y visibilidad general
              </p>
            </button>
            <button
              type="button"
              onClick={() => setStep(2)}
              className={`rounded-2xl border p-3.5 text-left transition ${
                step === 2
                  ? "border-teal-600 bg-teal-50/70"
                  : "border-stone-200 bg-stone-50/50 hover:bg-stone-50"
              }`}
            >
              <p className="text-xs font-bold text-teal-800">Permisos por integrante</p>
              <p className="mt-0.5 text-sm font-semibold text-stone-900">
                Quién puede ver tus datos
              </p>
            </button>
          </div>

          {step === 1 ? (
            <form onSubmit={handleSaveStep1} className="space-y-5">
              {/* Master Switch */}
              <div className="flex items-start justify-between gap-4 rounded-2xl border border-teal-200 bg-teal-50/60 p-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label
                      htmlFor="master-sharing-toggle"
                      className="text-base font-bold text-stone-900"
                    >
                      ¿Deseas compartir tus datos de contacto con el grupo?
                    </label>
                    <HelpBadge
                      title="Visibilidad general"
                      description="Actívalo cuando quieras que las personas que autorices en «Permisos por integrante» puedan ver tus datos. Si lo apagas, nadie podrá verlos, aunque los hayas guardado."
                    />
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-stone-600">
                    Si lo dejas apagado, nadie podrá ver tu domicilio, teléfono ni correo — incluso
                    si ya los capturaste aquí.
                  </p>
                  <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-stone-700 ring-1 ring-stone-200/80">
                    {isSharingEnabled
                      ? isDemoUser
                        ? "Estado demo: activado de ejemplo (en cuentas nuevas inicia apagado)."
                        : "Tu elección actual: activado (al crear la cuenta inició apagado por defecto)."
                      : "Privado por defecto (apagado): nadie puede ver tus datos."}
                  </p>
                </div>
                <button
                  id="master-sharing-toggle"
                  type="button"
                  role="switch"
                  aria-checked={isSharingEnabled}
                  onClick={() => setIsSharingEnabled((v) => !v)}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition ${
                    isSharingEnabled ? "bg-teal-700" : "bg-stone-300"
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                      isSharingEnabled ? "translate-x-6" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="profile-fullname" className="block text-sm font-medium text-stone-700">
                    Nombre completo
                  </label>
                  <input
                    id="profile-fullname"
                    name="fullname"
                    type="text"
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Nombre y apellidos"
                    className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
                  />
                </div>

                <div>
                  <label htmlFor="profile-phone" className="block text-sm font-medium text-stone-700">
                    Teléfono de contacto
                  </label>
                  <input
                    id="profile-phone"
                    name="phone"
                    type="tel"
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+52 55 1234 5678"
                    className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
                  />
                </div>

                <div>
                  <label htmlFor="profile-email" className="block text-sm font-medium text-stone-700">
                    Correo electrónico
                  </label>
                  <input
                    id="profile-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nombre@correo.com"
                    className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
                  />
                </div>

                <div className="sm:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <label htmlFor="profile-address" className="block text-sm font-medium text-stone-700">
                        Domicilio (calle, número, colonia, ciudad)
                      </label>
                      <HelpBadge
                        title="Domicilio"
                        description="Solo lo verán las personas a las que les marques «Domicilio» en el Paso 2. Sirve para emergencias o visitas y genera un enlace a Google Maps."
                      />
                    </div>
                    {mapsPreviewUrl ? (
                      <a
                        href={mapsPreviewUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline"
                      >
                        <MapPin className="h-3.5 w-3.5" /> Verificar en Google Maps
                      </a>
                    ) : null}
                  </div>
                  <textarea
                    id="profile-address"
                    name="address"
                    rows={2}
                    autoComplete="street-address"
                    value={addressText}
                    onChange={(e) => setAddressText(e.target.value)}
                    placeholder="Calle, número exterior/interior, colonia y ciudad"
                    className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
                  />
                </div>

                <div className="sm:col-span-2">
                  <div className="flex items-center gap-2">
                    <label htmlFor="profile-emergency" className="block text-sm font-medium text-stone-700">
                      Notas de cuidado o emergencia (opcional)
                    </label>
                    <HelpBadge
                      title="Notas de cuidado"
                      description="Información útil en caso de urgencia (alergias, médico de cabecera o quién tiene llaves). Se muestra únicamente a quien autorices ver tus datos."
                    />
                  </div>
                  <textarea
                    id="profile-emergency"
                    rows={2}
                    maxLength={300}
                    value={emergencyNotes}
                    onChange={(e) => setEmergencyNotes(e.target.value)}
                    placeholder="Ej. Alergias, médico de cabecera, quién tiene llave de repuesto..."
                    className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50"
                >
                  {saving ? "Guardando..." : "Guardar y elegir quién puede verlos"}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-5">
              {!isSharingEnabled ? (
                <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0" />
                  <p>
                    Tu visibilidad general está <strong>apagada</strong> en la pestaña Datos de
                    contacto. Puedes dejar esta lista configurada ahora, pero nadie verá tus datos
                    hasta que actives &ldquo;Compartir mis datos&rdquo;.
                  </p>
                </div>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-stone-900">
                      Elige quién puede ver tus datos
                    </h2>
                    <HelpBadge
                      title="Permisos por persona"
                      description="Activa solo los botones (Domicilio, Teléfono, Correo) que deseas compartir con cada miembro. Si no marcas ninguno, esa persona verá tu ficha como «Datos privados»."
                    />
                  </div>
                  {groups.length > 1 ? (
                    <div className="mt-1 flex items-center gap-2">
                      <label htmlFor="privacy-group-select" className="text-xs text-stone-500">
                        Grupo:
                      </label>
                      <select
                        id="privacy-group-select"
                        value={groupId}
                        onChange={(e) => setGroupId(e.target.value)}
                        className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs font-semibold text-stone-800"
                      >
                        {groups.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => applyPreset("all")}
                    className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                  >
                    Todos
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset("phone_only")}
                    className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                  >
                    Solo teléfono
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset("none")}
                    className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                  >
                    Ninguno
                  </button>
                </div>
              </div>

              {rules.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-stone-300 p-8 text-center text-sm text-stone-500">
                  Aún no hay otros miembros en este grupo. Cuando se unan, aparecerán aquí para que
                  decidas qué compartir con cada uno.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {rules.map((r) => (
                    <div
                      key={r.viewerUserId}
                      className="flex flex-col justify-between gap-3 rounded-2xl border border-stone-200 bg-stone-50/50 p-4 sm:flex-row sm:items-center"
                    >
                      <div className="flex items-center gap-3">
                        <Avatar name={r.displayName} size="sm" />
                        <div>
                          <p className="text-sm font-semibold text-stone-900">{r.displayName}</p>
                          <p className="text-xs text-stone-500">
                            {!r.canViewAddress && !r.canViewPhone && !r.canViewEmail
                              ? "Verá tu ficha como «Datos privados»"
                              : "Autorizado para ver los campos marcados"}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => toggleRule(r.viewerUserId, "canViewAddress")}
                          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                            r.canViewAddress
                              ? "border-teal-600 bg-teal-700 text-white"
                              : "border-stone-200 bg-white text-stone-600 hover:bg-stone-100"
                          }`}
                        >
                          <MapPin className="h-3.5 w-3.5" /> Domicilio
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleRule(r.viewerUserId, "canViewPhone")}
                          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                            r.canViewPhone
                              ? "border-teal-600 bg-teal-700 text-white"
                              : "border-stone-200 bg-white text-stone-600 hover:bg-stone-100"
                          }`}
                        >
                          <Phone className="h-3.5 w-3.5" /> Teléfono
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleRule(r.viewerUserId, "canViewEmail")}
                          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                            r.canViewEmail
                              ? "border-teal-600 bg-teal-700 text-white"
                              : "border-stone-200 bg-white text-stone-600 hover:bg-stone-100"
                          }`}
                        >
                          <Mail className="h-3.5 w-3.5" /> Correo
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 px-4 py-2.5 text-sm font-medium text-stone-700 hover:bg-stone-50"
                >
                  <ArrowLeft className="h-4 w-4" /> Datos de contacto
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveStep2()}
                  className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50"
                >
                  <Check className="h-4 w-4" />
                  {saving ? "Guardando..." : "Guardar permisos y ver Directorio"}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Account Security / Password Change */}
        <div className="mt-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
                <KeyRound className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-bold text-stone-900">
                    Seguridad de tu cuenta
                  </h2>
                  <HelpBadge
                    title="Contraseña de acceso"
                    description="Te permite proteger tu cuenta con una clave personal de al menos 8 caracteres. Si aún no creaste una, puedes definirla aquí."
                  />
                </div>
                <p className="mt-0.5 text-xs text-stone-600">
                  {isDemoUser
                    ? "Las cuentas de demostración no utilizan contraseña."
                    : hasPassword
                      ? "Cambia tu contraseña de acceso cuando lo necesites."
                      : "Aún no tienes una contraseña configurada. Puedes crear una aquí."}
                </p>
              </div>
            </div>

            {!isDemoUser ? (
              <button
                type="button"
                onClick={() => setShowPasswordForm((prev) => !prev)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-stone-200 bg-stone-50 px-4 py-2 text-sm font-semibold text-stone-800 transition hover:bg-stone-100"
              >
                <Lock className="h-4 w-4 text-teal-700" />
                {showPasswordForm
                  ? "Cerrar"
                  : hasPassword
                    ? "Cambiar contraseña"
                    : "Crear contraseña"}
              </button>
            ) : null}
          </div>

          {!isDemoUser && showPasswordForm ? (
            <form onSubmit={handleChangePassword} className="mt-5 space-y-4 border-t border-stone-100 pt-5">
              {hasPassword ? (
                <div>
                  <label
                    htmlFor="privacy-current-password"
                    className="block text-sm font-medium text-stone-700"
                  >
                    Contraseña actual
                  </label>
                  <input
                    id="privacy-current-password"
                    name="currentPassword"
                    type="password"
                    required
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Ingresa tu contraseña actual"
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
                  />
                </div>
              ) : null}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="privacy-new-password"
                    className="block text-sm font-medium text-stone-700"
                  >
                    Nueva contraseña
                  </label>
                  <input
                    id="privacy-new-password"
                    name="newPassword"
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Mínimo 8 caracteres"
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="privacy-confirm-password"
                    className="block text-sm font-medium text-stone-700"
                  >
                    Confirmar nueva contraseña
                  </label>
                  <input
                    id="privacy-confirm-password"
                    name="confirmPassword"
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repite tu nueva contraseña"
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowPasswordForm(false);
                    setCurrentPassword("");
                    setNewPassword("");
                    setConfirmPassword("");
                  }}
                  className="min-h-[44px] rounded-xl border border-stone-200 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={changingPassword}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50"
                >
                  <Check className="h-4 w-4" />
                  {changingPassword
                    ? "Actualizando..."
                    : hasPassword
                      ? "Actualizar contraseña"
                      : "Guardar contraseña"}
                </button>
              </div>
            </form>
          ) : null}
        </div>
      </div>
    </div>
  );
}
