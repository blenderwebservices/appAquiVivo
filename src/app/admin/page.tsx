"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ShieldAlert,
  UserCheck,
  Search,
  Settings2,
  LogIn,
  ArrowLeft,
  CheckCircle2,
  Clock,
  HeartHandshake,
  Send,
  Mail,
} from "lucide-react";
import type { EmailDeliveryFeedback } from "@/lib/mailer";
import { Avatar } from "@/components/Avatar";
import { EmailDeliveryNotice } from "@/components/EmailDeliveryNotice";
import { ModalDialog } from "@/components/ModalDialog";
import { useToast } from "@/components/ToastProvider";

interface AdminUserRow {
  id: string;
  display_name: string;
  email: string;
  phone: string | null;
  email_verified: boolean;
  is_superadmin: boolean;
  is_sharing_enabled: boolean;
  is_demo: boolean;
  group_count: number;
  created_at: string;
}

interface PermissionGroup {
  groupId: string;
  groupName: string;
  role: "admin" | "member";
  visibilityRules: Array<{
    viewerUserId: string;
    displayName: string;
    canViewAddress: boolean;
    canViewPhone: boolean;
    canViewEmail: boolean;
  }>;
}

export default function SuperadminPage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [query, setQuery] = useState("");
  const [acting, setActing] = useState(false);

  // Resend Diagnostic Panel
  const [mailerConfig, setMailerConfig] = useState<{
    resendConfigured: boolean;
    resendKeyPrefix: string | null;
    fromAddress: string;
    webhookConfigured: boolean;
  } | null>(null);
  const [testEmailTo, setTestEmailTo] = useState("");
  const [testingEmail, setTestingEmail] = useState(false);
  const [testDelivery, setTestDelivery] = useState<EmailDeliveryFeedback | null>(null);

  // Permissions Modal
  const [permOpen, setPermOpen] = useState(false);
  const [permUser, setPermUser] = useState<AdminUserRow | null>(null);
  const [permEmailVerified, setPermEmailVerified] = useState(false);
  const [permSharingEnabled, setPermSharingEnabled] = useState(false);
  const [permGroups, setPermGroups] = useState<PermissionGroup[]>([]);
  const [loadingPerms, setLoadingPerms] = useState(false);
  const [savingPerms, setSavingPerms] = useState(false);

  const loadUsers = useCallback(async () => {
    const res = await fetch("/api/v1/admin/users", { cache: "no-store" });
    if (res.status === 403 || res.status === 401) {
      setAuthorized(false);
      return;
    }
    if (res.ok) {
      const data = (await res.json()) as { users: AdminUserRow[] };
      setUsers(data.users);
      setAuthorized(true);
      fetch("/api/v1/admin/test-email", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((cfg) => {
          if (cfg?.config) setMailerConfig(cfg.config);
        })
        .catch(() => {});
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleSendTestEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testEmailTo.trim()) return;
    setTestingEmail(true);
    setTestDelivery(null);
    try {
      const res = await fetch("/api/v1/admin/test-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: testEmailTo.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "No se pudo ejecutar la prueba.", "error");
        return;
      }
      if (data.config) setMailerConfig(data.config);
      const delivery = (data.emailDelivery as EmailDeliveryFeedback | undefined) ?? null;
      setTestDelivery(delivery);
      if (delivery?.delivered) {
        showToast("Correo de prueba enviado con éxito vía Resend.");
      } else {
        showToast("Falló el envío de prueba por Resend. Revisa el diagnóstico.", "error");
      }
    } finally {
      setTestingEmail(false);
    }
  };

  const handleImpersonate = async (userId: string) => {
    setActing(true);
    try {
      const res = await fetch("/api/v1/admin/impersonate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "No se pudo entrar como este usuario.", "error");
        return;
      }
      showToast(`Modo soporte activo como ${data.user.display_name}`, "info");
      router.push(data.redirectTo || "/");
    } finally {
      setActing(false);
    }
  };

  const openPermissionsModal = async (u: AdminUserRow) => {
    setPermUser(u);
    setPermOpen(true);
    setLoadingPerms(true);
    try {
      const res = await fetch(`/api/v1/admin/users/${u.id}/permissions`, { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as {
          user: { email_verified?: boolean };
          isSharingEnabled: boolean;
          groups: PermissionGroup[];
        };
        setPermEmailVerified(Boolean(data.user.email_verified));
        setPermSharingEnabled(data.isSharingEnabled);
        setPermGroups(data.groups);
      }
    } finally {
      setLoadingPerms(false);
    }
  };

  const toggleRule = (
    groupId: string,
    viewerUserId: string,
    field: "canViewAddress" | "canViewPhone" | "canViewEmail"
  ) => {
    setPermGroups((prev) =>
      prev.map((g) => {
        if (g.groupId !== groupId) return g;
        return {
          ...g,
          visibilityRules: g.visibilityRules.map((r) =>
            r.viewerUserId === viewerUserId ? { ...r, [field]: !r[field] } : r
          ),
        };
      })
    );
  };

  const updateGroupRole = (groupId: string, role: "admin" | "member") => {
    setPermGroups((prev) =>
      prev.map((g) => (g.groupId === groupId ? { ...g, role } : g))
    );
  };

  const handleSavePermissions = async () => {
    if (!permUser) return;
    setSavingPerms(true);
    try {
      const res = await fetch(`/api/v1/admin/users/${permUser.id}/permissions`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          emailVerified: permEmailVerified,
          isSharingEnabled: permSharingEnabled,
          groupRoles: permGroups.map((g) => ({ groupId: g.groupId, role: g.role })),
          visibilityRules: permGroups.flatMap((g) =>
            g.visibilityRules.map((r) => ({
              groupId: g.groupId,
              viewerUserId: r.viewerUserId,
              canViewAddress: r.canViewAddress,
              canViewPhone: r.canViewPhone,
              canViewEmail: r.canViewEmail,
            }))
          ),
        }),
      });
      if (!res.ok) {
        showToast("No se pudieron guardar los permisos.", "error");
        return;
      }
      showToast(`Permisos actualizados para ${permUser.display_name}`);
      setPermOpen(false);
      await loadUsers();
    } finally {
      setSavingPerms(false);
    }
  };

  const filtered = users.filter((u) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      u.display_name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q)
    );
  });

  if (authorized === false) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-[#FAF8F5] px-4">
        <div className="w-full max-w-md rounded-3xl border border-stone-200 bg-white p-8 text-center shadow-sm">
          <ShieldAlert className="mx-auto h-10 w-10 text-rose-600" />
          <h1 className="mt-3 text-xl font-bold text-stone-900">Acceso restringido</h1>
          <p className="mt-2 text-sm text-stone-600">
            Esta consola está reservada para la cuenta Superadmin de CercaDeTi.
          </p>
          <Link
            href="/"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
          >
            <ArrowLeft className="h-4 w-4" /> Volver al inicio
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[#FAF8F5]">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 md:px-8">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-700 text-white">
              <HeartHandshake className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-stone-900 sm:text-lg">
                Consola Superadmin · CercaDeTi
              </h1>
              <p className="text-xs text-stone-500">
                Soporte de cuentas, verificación y corrección de permisos
              </p>
            </div>
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Inicio
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 md:px-8">
        {/* Resend Live Diagnostic Card */}
        {authorized ? (
          <section className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                  <Mail className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-stone-900">
                    Diagnóstico y prueba de envío Resend
                  </h2>
                  <p className="text-xs text-stone-600">
                    Verifica en tiempo real si el servidor detecta <code className="text-[11px]">RESEND_API_KEY</code>{" "}
                    y si tu dominio remitente está autorizado por Resend.
                  </p>
                </div>
              </div>

              {mailerConfig ? (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold ${
                      mailerConfig.resendConfigured
                        ? "bg-emerald-50 text-emerald-800"
                        : "bg-amber-100 text-amber-900"
                    }`}
                  >
                    {mailerConfig.resendConfigured
                      ? `API Key activa (${mailerConfig.resendKeyPrefix})`
                      : "RESEND_API_KEY no detectada"}
                  </span>
                  <span className="rounded-full border border-stone-200 bg-stone-50 px-2.5 py-1 font-mono text-[11px] text-stone-700">
                    {mailerConfig.fromAddress}
                  </span>
                </div>
              ) : null}
            </div>

            <form onSubmit={handleSendTestEmail} className="flex flex-col gap-2.5 sm:flex-row">
              <label htmlFor="admin-test-email" className="sr-only">
                Correo destinatario de prueba
              </label>
              <input
                id="admin-test-email"
                type="email"
                required
                value={testEmailTo}
                onChange={(e) => setTestEmailTo(e.target.value)}
                placeholder="Escribe tu correo real para probar Resend..."
                className="min-h-10 flex-1 rounded-xl border border-stone-300 px-3.5 py-2 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
              />
              <button
                type="submit"
                disabled={testingEmail}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {testingEmail ? "Enviando prueba..." : "Enviar prueba por Resend"}
              </button>
            </form>

            <EmailDeliveryNotice delivery={testDelivery} />
          </section>
        ) : null}

        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-xl font-bold text-stone-900">Usuarios registrados ({users.length})</h2>
            <p className="text-xs text-stone-600">
              Puedes entrar en la sesión de cualquier usuario o corregir omisiones de permisos directamente.
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-stone-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por nombre o correo..."
              className="w-full rounded-xl border border-stone-300 bg-white py-2 pr-3 pl-9 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
            />
          </div>
        </div>

        {authorized === null ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-20 animate-pulse rounded-2xl bg-stone-200/70" />
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((u) => (
              <div
                key={u.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-stone-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={u.display_name} size="sm" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-bold text-stone-900">{u.display_name}</p>
                      {u.is_superadmin ? (
                        <span className="rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-semibold text-purple-800">
                          Superadmin
                        </span>
                      ) : null}
                      {u.is_demo ? (
                        <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-semibold text-stone-600">
                          Demo
                        </span>
                      ) : null}
                      {u.email_verified ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3 w-3" /> Verificado
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                          <Clock className="h-3 w-3" /> Pendiente correo
                        </span>
                      )}
                    </div>
                    <p className="truncate text-xs text-stone-500">
                      {u.email} · {u.group_count} {u.group_count === 1 ? "grupo" : "grupos"} ·{" "}
                      {u.is_sharing_enabled ? "Compartiendo datos" : "Opt-out (privado)"}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void openPermissionsModal(u)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-100"
                  >
                    <Settings2 className="h-3.5 w-3.5" /> Corregir permisos
                  </button>
                  <button
                    type="button"
                    disabled={acting}
                    onClick={() => void handleImpersonate(u.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                  >
                    <LogIn className="h-3.5 w-3.5" /> Entrar como usuario
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      <ModalDialog
        open={permOpen}
        onClose={() => setPermOpen(false)}
        title={`Permisos de ${permUser?.display_name ?? ""}`}
        subtitle="Corrige verificación de correo, estado de compartición, rol en grupos o visibilidad por miembro."
        wide
      >
        {loadingPerms ? (
          <div className="py-8 text-center text-sm text-stone-500">Cargando permisos...</div>
        ) : (
          <div className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 p-3">
                <div>
                  <p className="text-xs font-bold text-stone-900">Correo confirmado</p>
                  <p className="text-[11px] text-stone-500">Permite iniciar sesión sin esperar enlace</p>
                </div>
                <input
                  type="checkbox"
                  checked={permEmailVerified}
                  onChange={(e) => setPermEmailVerified(e.target.checked)}
                  className="h-4 w-4 accent-teal-700"
                />
              </label>

              <label className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 p-3">
                <div>
                  <p className="text-xs font-bold text-stone-900">Switch maestro de directorio</p>
                  <p className="text-[11px] text-stone-500">Habilita compartir datos con autorizados</p>
                </div>
                <input
                  type="checkbox"
                  checked={permSharingEnabled}
                  onChange={(e) => setPermSharingEnabled(e.target.checked)}
                  className="h-4 w-4 accent-teal-700"
                />
              </label>
            </div>

            {permGroups.length === 0 ? (
              <p className="rounded-xl bg-stone-50 p-4 text-xs text-stone-500">
                Este usuario aún no pertenece a ningún grupo.
              </p>
            ) : (
              permGroups.map((g) => (
                <div key={g.groupId} className="space-y-3 rounded-2xl border border-stone-200 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-stone-900">{g.groupName}</h3>
                    <select
                      value={g.role}
                      onChange={(e) =>
                        updateGroupRole(g.groupId, e.target.value as "admin" | "member")
                      }
                      className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs font-semibold text-stone-700"
                    >
                      <option value="member">Miembro</option>
                      <option value="admin">Administrador</option>
                    </select>
                  </div>

                  {g.visibilityRules.length === 0 ? (
                    <p className="text-xs text-stone-500">No hay otros integrantes en este grupo.</p>
                  ) : (
                    <div className="space-y-2">
                      {g.visibilityRules.map((r) => (
                        <div
                          key={r.viewerUserId}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-stone-50 px-3 py-2"
                        >
                          <span className="text-xs font-semibold text-stone-800">
                            Quién ve sus datos: {r.displayName}
                          </span>
                          <div className="flex flex-wrap items-center gap-3 text-xs">
                            <label className="inline-flex items-center gap-1">
                              <input
                                type="checkbox"
                                checked={r.canViewAddress}
                                onChange={() =>
                                  toggleRule(g.groupId, r.viewerUserId, "canViewAddress")
                                }
                                className="accent-teal-700"
                              />
                              Domicilio
                            </label>
                            <label className="inline-flex items-center gap-1">
                              <input
                                type="checkbox"
                                checked={r.canViewPhone}
                                onChange={() =>
                                  toggleRule(g.groupId, r.viewerUserId, "canViewPhone")
                                }
                                className="accent-teal-700"
                              />
                              Teléfono
                            </label>
                            <label className="inline-flex items-center gap-1">
                              <input
                                type="checkbox"
                                checked={r.canViewEmail}
                                onChange={() =>
                                  toggleRule(g.groupId, r.viewerUserId, "canViewEmail")
                                }
                                className="accent-teal-700"
                              />
                              Correo
                            </label>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPermOpen(false)}
                className="rounded-xl border border-stone-200 px-4 py-2 text-xs font-semibold text-stone-600"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={savingPerms}
                onClick={() => void handleSavePermissions()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                <UserCheck className="h-3.5 w-3.5" />
                {savingPerms ? "Guardando..." : "Guardar correcciones"}
              </button>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
