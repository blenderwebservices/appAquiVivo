"use client";

import React, { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  UserPlus,
  Send,
  Copy,
  Check,
  ExternalLink,
  Clock,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import type { InvitationDTO } from "@shared/types";
import { HelpBadge } from "@/components/HelpBadge";
import { useToast } from "@/components/ToastProvider";

export default function InvitesPage({
  params,
}: {
  params: Promise<{ groupId: string }>;
}) {
  const { groupId } = use(params);
  const { showToast } = useToast();

  const [invitations, setInvitations] = useState<InvitationDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [targetName, setTargetName] = useState("");
  const [targetPhone, setTargetPhone] = useState("");
  const [creating, setCreating] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadInvites = useCallback(async () => {
    const res = await fetch(`/api/v1/groups/${groupId}/invitations`, { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { invitations: InvitationDTO[] };
      setInvitations(data.invitations);
    }
    setLoading(false);
  }, [groupId]);

  useEffect(() => {
    void loadInvites();
  }, [loadInvites]);

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetPhone.trim()) return;
    setCreating(true);
    try {
      const res = await fetch(`/api/v1/groups/${groupId}/invitations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetName: targetName.trim() || null,
          targetPhone: targetPhone.trim(),
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        showToast(err.error || "No se pudo crear la invitación.", "error");
        return;
      }
      setTargetName("");
      setTargetPhone("");
      showToast("Enlace único de invitación creado listo para WhatsApp.");
      await loadInvites();
    } finally {
      setCreating(false);
    }
  };

  const handleCopy = async (inv: InvitationDTO) => {
    try {
      await navigator.clipboard.writeText(inv.inviteUrl);
      setCopiedId(inv.id);
      showToast("Enlace de invitación copiado.");
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      showToast("No se pudo copiar al portapapeles.", "error");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-stone-900">
          Invitaciones por WhatsApp
        </h1>
        <p className="mt-1 text-sm text-stone-600">
          Genera enlaces únicos con vencimiento para invitar a miembros de tu grupo de WhatsApp.
          Quien acepte elegirá si comparte sus datos o los mantiene privados.
        </p>
      </div>

      {/* Create Invitation Form */}
      <form
        onSubmit={handleCreateInvite}
        className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs"
      >
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="flex items-center gap-2 text-base font-bold text-stone-900">
            <UserPlus className="h-5 w-5 text-teal-700" /> Crear nueva invitación
          </h2>
          <HelpBadge
            title="Invitaciones por WhatsApp"
            description="Genera un enlace único válido por 7 días sin exponer datos en la URL. Al abrirlo, la persona podrá unirse al grupo y configurar su privacidad."
          />
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-12">
          <div className="sm:col-span-5">
            <label htmlFor="inv-name" className="block text-xs font-medium text-stone-700">
              Nombre del contacto (opcional)
            </label>
            <input
              id="inv-name"
              type="text"
              autoComplete="name"
              value={targetName}
              onChange={(e) => setTargetName(e.target.value)}
              placeholder="Ej. Tía Lucía"
              className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
            />
          </div>
          <div className="sm:col-span-4">
            <label htmlFor="inv-phone" className="block text-xs font-medium text-stone-700">
              Teléfono WhatsApp (con lada)
            </label>
            <input
              id="inv-phone"
              type="tel"
              required
              autoComplete="tel"
              value={targetPhone}
              onChange={(e) => setTargetPhone(e.target.value)}
              placeholder="+52 55 1234 5678"
              className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
            />
          </div>
          <div className="flex items-end sm:col-span-3">
            <button
              type="submit"
              disabled={creating}
              className="w-full rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50"
            >
              {creating ? "Generando..." : "Generar enlace"}
            </button>
          </div>
        </div>
      </form>

      {/* Invitations List */}
      <div className="space-y-3">
        <h2 className="text-sm font-semibold tracking-wide text-stone-500 uppercase">
          Historial de invitaciones ({invitations.length})
        </h2>

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-24 animate-pulse rounded-2xl bg-stone-200/70" />
            ))}
          </div>
        ) : invitations.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center text-sm text-stone-500">
            Aún no has creado invitaciones para este grupo.
          </div>
        ) : (
          invitations.map((inv) => {
            const statusBadge =
              inv.status === "accepted" ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Aceptada
                </span>
              ) : inv.status === "expired" ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-1 text-xs font-semibold text-stone-600">
                  <XCircle className="h-3.5 w-3.5" /> Expirada
                </span>
              ) : inv.status === "declined" ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700">
                  <XCircle className="h-3.5 w-3.5" /> Rechazada
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
                  <Clock className="h-3.5 w-3.5" /> Pendiente
                </span>
              );

            return (
              <div
                key={inv.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-stone-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-base font-bold text-stone-900">
                      {inv.targetName || inv.targetPhone}
                    </p>
                    {statusBadge}
                  </div>
                  <p className="text-xs text-stone-500">
                    {inv.targetPhone} · Invitado por {inv.invitedByName}
                  </p>
                  {inv.status === "pending" && inv.inviteUrl ? (
                    <p className="truncate font-mono text-[11px] text-stone-400">{inv.inviteUrl}</p>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {inv.status === "pending" ? (
                    <>
                      <a
                        href={inv.whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
                      >
                        <Send className="h-3.5 w-3.5" /> Enviar por WhatsApp
                      </a>
                      <button
                        type="button"
                        onClick={() => void handleCopy(inv)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                      >
                        {copiedId === inv.id ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-teal-700" /> Copiado
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" /> Copiar enlace
                          </>
                        )}
                      </button>
                      <Link
                        href={`/invite/${inv.token}`}
                        className="inline-flex items-center gap-1 rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                      >
                        Probar <ExternalLink className="h-3 w-3" />
                      </Link>
                    </>
                  ) : null}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
