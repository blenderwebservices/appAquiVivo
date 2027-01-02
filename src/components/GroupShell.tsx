"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Users,
  UserPlus,
  MessageCircle,
  Handshake,
  Images,
  ShieldCheck,
  HeartHandshake,
  ChevronDown,
  LogOut,
  Plus,
  HelpCircle,
} from "lucide-react";
import type { Group, User, AgreementDTO } from "@shared/types";
import { Avatar } from "./Avatar";
import { ModalDialog } from "./ModalDialog";
import { useToast } from "./ToastProvider";

interface SessionState {
  authenticated: boolean;
  user: User | null;
  impersonatedBy: User | null;
  groups: Group[];
  demoUsers: User[];
}

export function GroupShell({
  groupId,
  children,
}: {
  groupId: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { showToast } = useToast();

  const [session, setSession] = useState<SessionState | null>(null);
  const [pendingApprovalsCount, setPendingApprovalsCount] = useState(0);
  const [switchingUser, setSwitchingUser] = useState(false);
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupDesc, setNewGroupDesc] = useState("");
  const [creatingGroup, setCreatingGroup] = useState(false);

  const loadSessionAndBadges = useCallback(
    async (signal?: AbortSignal) => {
      const res = await fetch("/api/v1/auth/me", { cache: "no-store", signal });
      const data = (await res.json()) as SessionState;
      if (signal?.aborted) return;
      setSession(data);
      if (!data.authenticated) {
        router.replace("/");
        return;
      }
      const agrRes = await fetch(`/api/v1/groups/${groupId}/agreements`, {
        cache: "no-store",
        signal,
      });
      if (agrRes.ok && !signal?.aborted) {
        const agrData = (await agrRes.json()) as { agreements: AgreementDTO[] };
        const pendingMine = agrData.agreements.filter(
          (a) => a.status === "pending_consent" && a.myDecision === "pending"
        ).length;
        setPendingApprovalsCount(pendingMine);
      }
    },
    [groupId, router]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadSessionAndBadges(controller.signal).catch(() => {});
    return () => controller.abort();
  }, [loadSessionAndBadges]);

  // Listen to SSE realtime updates to keep badge count fresh
  useEffect(() => {
    const es = new EventSource(`/api/v1/groups/${groupId}/events`);
    es.addEventListener("update", () => {
      void loadSessionAndBadges();
    });
    return () => es.close();
  }, [groupId, loadSessionAndBadges]);

  const handleSwitchDemoUser = async (userId: string) => {
    setSwitchingUser(true);
    try {
      const res = await fetch("/api/v1/auth/demo-switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      if (res.ok) {
        const data = (await res.json()) as { user: User };
        showToast(`Viendo la app como ${data.user.display_name}`, "info");
        // Check if switched user belongs to current group, else go to their first group
        const meRes = await fetch("/api/v1/auth/me", { cache: "no-store" });
        const meData = (await meRes.json()) as SessionState;
        const belongs = meData.groups.some((g) => g.id === groupId);
        if (!belongs && meData.groups[0]) {
          window.location.href = `/groups/${meData.groups[0].id}/directory`;
        } else {
          window.location.reload();
        }
      }
    } finally {
      setSwitchingUser(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/v1/auth/logout", { method: "POST" });
    router.push("/");
  };

  const handleStopImpersonate = async () => {
    const res = await fetch("/api/v1/admin/stop-impersonate", { method: "POST" });
    if (res.ok) {
      showToast("Regresaste a tu sesión de Superadmin");
      router.push("/admin");
    }
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim()) return;
    setCreatingGroup(true);
    try {
      const res = await fetch("/api/v1/groups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newGroupName.trim(),
          description: newGroupDesc.trim() || null,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { group: Group };
        setCreateGroupOpen(false);
        setNewGroupName("");
        setNewGroupDesc("");
        showToast(`Grupo "${data.group.name}" creado`);
        router.push(`/groups/${data.group.id}/directory`);
      } else {
        showToast("No se pudo crear el grupo", "error");
      }
    } finally {
      setCreatingGroup(false);
    }
  };

  const currentGroup = session?.groups.find((g) => g.id === groupId);

  const navItems = [
    {
      label: "Directorio",
      href: `/groups/${groupId}/directory`,
      icon: Users,
      badge: 0,
    },
    {
      label: "Invitar",
      href: `/groups/${groupId}/invites`,
      icon: UserPlus,
      badge: 0,
    },
    {
      label: "Mensajes",
      href: `/groups/${groupId}/messages`,
      icon: MessageCircle,
      badge: 0,
    },
    {
      label: "Acuerdos",
      href: `/groups/${groupId}/agreements`,
      icon: Handshake,
      badge: pendingApprovalsCount,
    },
    {
      label: "Fotos",
      href: `/groups/${groupId}/photos`,
      icon: Images,
      badge: 0,
    },
  ];

  return (
    <div className="min-h-dvh overflow-x-hidden bg-[#FAF8F5] pb-20 md:flex md:pb-0">
      {/* Desktop Sidebar */}
      <aside className="hidden w-72 shrink-0 flex-col border-r border-stone-200/80 bg-white md:flex">
        <div className="flex items-center gap-2.5 border-b border-stone-100 px-5 py-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-700 text-white shadow-sm">
            <HeartHandshake className="h-5 w-5" />
          </div>
          <div>
            <Link href="/" className="text-base font-bold tracking-tight text-stone-900">
              CercaDeTi
            </Link>
            <p className="text-xs text-stone-500">Cuidado mutuo privado</p>
          </div>
        </div>

        {/* Group selector */}
        <div className="border-b border-stone-100 px-4 py-3.5">
          <div className="flex items-center justify-between">
            <label htmlFor="desktop-group-select" className="text-[11px] font-semibold tracking-wider text-stone-500 uppercase">
              Grupo activo
            </label>
            <button
              type="button"
              onClick={() => setCreateGroupOpen(true)}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-teal-700 hover:bg-teal-50"
            >
              <Plus className="h-3.5 w-3.5" /> Nuevo
            </button>
          </div>
          <div className="relative mt-1.5">
            <select
              id="desktop-group-select"
              value={groupId}
              onChange={(e) => router.push(`/groups/${e.target.value}/directory`)}
              className="w-full appearance-none rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5 pr-9 text-sm font-semibold text-stone-800 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
            >
              {session?.groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} ({g.member_count ?? 1})
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute top-3 right-3 h-4 w-4 text-stone-500" />
          </div>
          {currentGroup?.description ? (
            <p className="mt-2 line-clamp-2 text-xs text-stone-500">{currentGroup.description}</p>
          ) : null}
        </div>

        {/* Primary 5-section navigation */}
        <nav aria-label="Navegación principal" className="flex-1 space-y-1 px-3 py-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? "bg-teal-50 text-teal-800 shadow-xs ring-1 ring-teal-200/70"
                    : "text-stone-600 hover:bg-stone-100/80 hover:text-stone-900"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className={`h-5 w-5 ${active ? "text-teal-700" : "text-stone-400"}`} />
                  {item.label}
                </span>
                {item.badge > 0 ? (
                  <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-amber-500 px-1.5 py-0.5 text-[11px] font-bold text-white">
                    {item.badge}
                  </span>
                ) : null}
              </Link>
            );
          })}

          <div className="space-y-2 pt-4">
            <Link
              href={`/settings/privacy?groupId=${groupId}`}
              className="flex items-center gap-2.5 rounded-xl border border-teal-200 bg-teal-50/60 px-3.5 py-2.5 text-sm font-semibold text-teal-800 transition hover:bg-teal-100/80"
            >
              <ShieldCheck className="h-5 w-5 text-teal-700" />
              Configurar mi privacidad
            </Link>
            <Link
              href={`/groups/${groupId}/help`}
              className={`flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                pathname.startsWith(`/groups/${groupId}/help`)
                  ? "bg-teal-50 text-teal-800 shadow-xs ring-1 ring-teal-200/70"
                  : "text-stone-600 hover:bg-stone-100/80 hover:text-stone-900"
              }`}
            >
              <HelpCircle
                className={`h-5 w-5 ${
                  pathname.startsWith(`/groups/${groupId}/help`) ? "text-teal-700" : "text-stone-400"
                }`}
              />
              Ayuda
            </Link>
            {session?.user?.is_superadmin ? (
              <Link
                href="/admin"
                className="flex items-center gap-2.5 rounded-xl border border-purple-200 bg-purple-50/70 px-3.5 py-2.5 text-sm font-semibold text-purple-800 transition hover:bg-purple-100/80"
              >
                <ShieldCheck className="h-5 w-5 text-purple-700" />
                Panel Superadmin
              </Link>
            ) : null}
          </div>
        </nav>

        {/* Demo user switcher + profile footer */}
        <div className="border-t border-stone-200 bg-stone-50/70 p-4">
          {session?.user ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <Avatar name={session.user.display_name} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-stone-900">
                      {session.user.display_name}
                    </p>
                    <p className="truncate text-[11px] text-stone-500">{session.user.email}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Cerrar sesión"
                  aria-label="Cerrar sesión"
                  className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-200/70 hover:text-stone-700"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>

              {session.demoUsers.length > 0 ? (
                <div className="mt-3">
                  <label
                    htmlFor="demo-user-switcher-desktop"
                    className="block text-[11px] font-semibold text-stone-500"
                  >
                    Probar privacidad como otro miembro:
                  </label>
                  <select
                    id="demo-user-switcher-desktop"
                    disabled={switchingUser}
                    value={session.user.id}
                    onChange={(e) => void handleSwitchDemoUser(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 outline-none focus:border-teal-600"
                  >
                    {session.demoUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.display_name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
            </>
          ) : null}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {session?.user?.auth_provider_id?.startsWith("demo:") ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-950">
            <span>
              <strong>Modo Demo:</strong> Estás navegando con personajes y datos{" "}
              <strong>100% ficticios</strong> ({session.user.display_name}).
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-950 hover:bg-amber-100"
            >
              Salir de demo
            </button>
          </div>
        ) : null}
        {session?.impersonatedBy ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-300 bg-amber-100 px-4 py-2 text-xs text-amber-950">
            <span>
              <strong>Modo soporte (Superadmin):</strong> viendo la cuenta de{" "}
              <strong>{session.user?.display_name}</strong>
            </span>
            <button
              type="button"
              onClick={() => void handleStopImpersonate()}
              className="rounded-lg bg-amber-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-950"
            >
              Volver a Superadmin
            </button>
          </div>
        ) : null}
        {/* Mobile Header */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-stone-200 bg-white/95 px-4 py-3 backdrop-blur md:hidden">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-700 text-white">
              <HeartHandshake className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              {session?.groups && session.groups.length > 0 ? (
                <div className="relative inline-flex max-w-full items-center">
                  <select
                    aria-label="Cambiar grupo activo"
                    value={groupId}
                    onChange={(e) => router.push(`/groups/${e.target.value}/directory`)}
                    className="w-full appearance-none truncate rounded-lg bg-stone-100/80 py-1 pr-6 pl-2 text-sm font-bold text-stone-900 outline-none focus:ring-2 focus:ring-teal-600/30"
                  >
                    {session.groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name} ({g.member_count ?? 1})
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-1.5 h-3.5 w-3.5 text-stone-600" />
                </div>
              ) : (
                <p className="truncate text-sm font-bold text-stone-900">
                  {currentGroup?.name ?? "CercaDeTi"}
                </p>
              )}
              <p className="truncate pl-0.5 text-[11px] text-stone-500">
                {session?.user?.display_name ?? ""}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {session?.user && session.demoUsers.length > 0 ? (
              <select
                aria-label="Cambiar usuario demo"
                disabled={switchingUser}
                value={session.user.id}
                onChange={(e) => void handleSwitchDemoUser(e.target.value)}
                className="max-w-28 rounded-lg border border-stone-200 bg-stone-50 px-2 py-1.5 text-xs font-medium text-stone-700"
              >
                {session.demoUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.display_name.split(" ")[0]}
                  </option>
                ))}
              </select>
            ) : null}
            <button
              type="button"
              onClick={() => setCreateGroupOpen(true)}
              aria-label="Crear nuevo grupo"
              title="Crear nuevo grupo"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-700"
            >
              <Plus className="h-4 w-4" />
            </button>
            <Link
              href={`/settings/privacy?groupId=${groupId}`}
              aria-label="Configurar mi privacidad"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-teal-700"
            >
              <ShieldCheck className="h-5 w-5" />
            </Link>
            <Link
              href={`/groups/${groupId}/help`}
              aria-label="Ayuda"
              title="Ayuda"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
            >
              <HelpCircle className="h-4 w-4" />
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Cerrar sesión"
              title="Cerrar sesión"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        <main className="mx-auto w-full min-w-0 max-w-5xl flex-1 px-4 py-6 md:px-8 md:py-8">
          {children}
        </main>

        <footer className="border-t border-stone-200/80 bg-white/70 px-4 py-4 text-xs text-stone-500 md:px-8">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2">
            <span>
              <strong className="font-semibold text-stone-700">CercaDeTi</strong> · Cuidado mutuo privado
            </span>
            <div className="flex flex-wrap items-center gap-4">
              <Link href="/terms" className="font-medium text-teal-700 hover:underline">
                Términos y Condiciones
              </Link>
              <Link href="/privacy" className="font-medium text-teal-700 hover:underline">
                Política de Privacidad
              </Link>
              <Link href={`/groups/${groupId}/help`} className="font-medium text-stone-600 hover:text-stone-900 hover:underline">
                Ayuda
              </Link>
            </div>
          </div>
        </footer>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Navegación móvil"
        className="fixed right-0 bottom-0 left-0 z-40 grid grid-cols-5 border-t border-stone-200 bg-white/95 backdrop-blur md:hidden"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`relative flex flex-col items-center justify-center gap-0.5 py-2.5 text-[11px] font-medium ${
                active ? "text-teal-700" : "text-stone-500"
              }`}
            >
              <div className="relative">
                <Icon className="h-5 w-5" />
                {item.badge > 0 ? (
                  <span className="absolute -top-1.5 -right-2.5 inline-flex min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white">
                    {item.badge}
                  </span>
                ) : null}
              </div>
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Create New Group Modal */}
      <ModalDialog
        open={createGroupOpen}
        onClose={() => setCreateGroupOpen(false)}
        title="Crear un nuevo grupo"
        subtitle="Después podrás invitar contactos desde WhatsApp con un enlace seguro."
      >
        <form onSubmit={handleCreateGroup} className="space-y-4">
          <div>
            <label htmlFor="new-group-name" className="block text-sm font-medium text-stone-700">
              Nombre del grupo
            </label>
            <input
              id="new-group-name"
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              placeholder="Ej. Familia García, Amigos del club..."
              className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
            />
          </div>
          <div>
            <label htmlFor="new-group-desc" className="block text-sm font-medium text-stone-700">
              Descripción (opcional)
            </label>
            <textarea
              id="new-group-desc"
              rows={3}
              maxLength={240}
              value={newGroupDesc}
              onChange={(e) => setNewGroupDesc(e.target.value)}
              placeholder="¿Para qué se coordinarán en este espacio?"
              className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setCreateGroupOpen(false)}
              className="rounded-xl border border-stone-200 px-4 py-2 text-sm font-medium text-stone-600 hover:bg-stone-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={creatingGroup}
              className="rounded-xl bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              {creatingGroup ? "Creando..." : "Crear grupo"}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
