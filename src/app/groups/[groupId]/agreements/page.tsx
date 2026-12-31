"use client";

import React, { use, useCallback, useEffect, useState } from "react";
import {
  Handshake,
  CheckCircle2,
  Clock,
  XCircle,
  ShieldCheck,
  ThumbsUp,
  ThumbsDown,
} from "lucide-react";
import type { AgreementDTO } from "@shared/types";
import { Avatar } from "@/components/Avatar";
import { HelpBadge } from "@/components/HelpBadge";
import { useToast } from "@/components/ToastProvider";

export default function AgreementsPage({
  params,
}: {
  params: Promise<{ groupId: string }>;
}) {
  const { groupId } = use(params);
  const { showToast } = useToast();

  const [agreements, setAgreements] = useState<AgreementDTO[]>([]);
  const [tab, setTab] = useState<"published" | "pending">("published");
  const [loading, setLoading] = useState(true);
  const [votingId, setVotingId] = useState<string | null>(null);

  const loadAgreements = useCallback(async () => {
    const res = await fetch(`/api/v1/groups/${groupId}/agreements`, { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { agreements: AgreementDTO[] };
      setAgreements(data.agreements);
    }
    setLoading(false);
  }, [groupId]);

  useEffect(() => {
    void loadAgreements();
    const es = new EventSource(`/api/v1/groups/${groupId}/events`);
    es.addEventListener("update", (evt) => {
      const parsed = JSON.parse((evt as MessageEvent).data) as { type: string };
      if (parsed.type === "agreement") {
        void loadAgreements();
      }
    });
    return () => es.close();
  }, [groupId, loadAgreements]);

  const published = agreements.filter((a) => a.status === "published");
  const pendingOrRejected = agreements.filter((a) => a.status !== "published");
  const awaitingMyVoteCount = agreements.filter(
    (a) => a.status === "pending_consent" && a.myDecision === "pending"
  ).length;

  const handleVote = async (agreementId: string, decision: "approved" | "rejected") => {
    setVotingId(agreementId);
    try {
      const res = await fetch(`/api/v1/agreements/${agreementId}/vote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "No se pudo registrar tu decisión.", "error");
        return;
      }
      if (data.status === "published") {
        showToast("¡Consenso alcanzado! El acuerdo se publicó en el Muro Común.");
        setTab("published");
      } else if (data.status === "rejected") {
        showToast("Acuerdo rechazado: se mantendrá privado y no se publicará en el Muro.", "info");
      } else {
        showToast("Tu aprobación fue registrada. Falta el visto bueno de otros participantes.");
      }
      await loadAgreements();
    } finally {
      setVotingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">Muro de Acuerdos</h1>
          <HelpBadge
            title="Acuerdos por consenso"
            description="Propón acuerdos desde Mensajes. Permanecen en «Pendientes» hasta que el 100% de los involucrados los apruebe; si alguien rechaza, nunca se publican."
          />
        </div>
        <p className="mt-1 text-sm text-stone-600">
          Los acuerdos derivados de chats y llamadas solo aparecen en el Muro Común cuando todos los
          participantes involucrados otorgan su aprobación explícita.
        </p>
      </div>

      {/* Tabs */}
      <div className="inline-flex rounded-2xl border border-stone-200 bg-white p-1 shadow-xs">
        <button
          type="button"
          onClick={() => setTab("published")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
            tab === "published"
              ? "bg-teal-700 text-white shadow-xs"
              : "text-stone-600 hover:text-stone-900"
          }`}
        >
          <Handshake className="h-4 w-4" />
          Muro Común ({published.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("pending")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
            tab === "pending"
              ? "bg-teal-700 text-white shadow-xs"
              : "text-stone-600 hover:text-stone-900"
          }`}
        >
          <Clock className="h-4 w-4" />
          Pendientes de aprobación
          {awaitingMyVoteCount > 0 ? (
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                tab === "pending" ? "bg-amber-400 text-stone-950" : "bg-amber-500 text-white"
              }`}
            >
              {awaitingMyVoteCount}
            </span>
          ) : null}
        </button>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <div key={i} className="h-36 animate-pulse rounded-2xl bg-stone-200/70" />
          ))}
        </div>
      ) : tab === "published" ? (
        published.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center text-sm text-stone-500">
            Todavía no hay acuerdos publicados en el Muro Común. Propón uno desde Mensajes.
          </div>
        ) : (
          <div className="space-y-4">
            {published.map((agr) => (
              <article
                key={agr.id}
                className="rounded-2xl border border-teal-200/80 bg-white p-5 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-800">
                      <ShieldCheck className="h-3.5 w-3.5" /> Consensuado y publicado
                    </span>
                    <h2 className="mt-2 text-lg font-bold text-stone-900">{agr.title}</h2>
                  </div>
                  {agr.publishedAt ? (
                    <time className="text-xs text-stone-500">
                      {new Date(agr.publishedAt).toLocaleDateString("es-MX", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </time>
                  ) : null}
                </div>

                <p className="mt-3 text-sm leading-relaxed text-stone-700">{agr.summary}</p>

                <div className="mt-4 border-t border-stone-100 pt-3.5">
                  <p className="text-xs font-medium text-stone-500">Aprobado por:</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {agr.approvals.map((ap) => (
                      <span
                        key={ap.userId}
                        className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-900"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        {ap.displayName}
                      </span>
                    ))}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )
      ) : pendingOrRejected.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center text-sm text-stone-500">
          No tienes acuerdos pendientes de revisión.
        </div>
      ) : (
        <div className="space-y-4">
          {pendingOrRejected.map((agr) => {
            const isRejected = agr.status === "rejected";
            const canVoteNow = agr.status === "pending_consent" && agr.myDecision === "pending";

            return (
              <article
                key={agr.id}
                className={`rounded-2xl border bg-white p-5 shadow-xs ${
                  isRejected ? "border-rose-200/80 opacity-85" : "border-amber-200"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    {isRejected ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                        <XCircle className="h-3.5 w-3.5" /> Rechazado (se mantiene privado)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                        <Clock className="h-3.5 w-3.5" /> Esperando consenso (solo visible para
                        participantes)
                      </span>
                    )}
                    <h2 className="mt-2 text-lg font-bold text-stone-900">{agr.title}</h2>
                    <p className="text-xs text-stone-500">Propuesto por {agr.proposedByName}</p>
                  </div>
                </div>

                <p className="mt-3 text-sm leading-relaxed text-stone-700">{agr.summary}</p>

                <div className="mt-4 flex flex-wrap gap-2">
                  {agr.approvals.map((ap) => (
                    <span
                      key={ap.userId}
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
                        ap.decision === "approved"
                          ? "bg-emerald-50 text-emerald-800"
                          : ap.decision === "rejected"
                            ? "bg-rose-50 text-rose-800"
                            : "bg-stone-100 text-stone-600"
                      }`}
                    >
                      <Avatar name={ap.displayName} size="xs" />
                      {ap.displayName} ·{" "}
                      {ap.decision === "approved"
                        ? "Aprobó"
                        : ap.decision === "rejected"
                          ? "Rechazó"
                          : "Pendiente"}
                    </span>
                  ))}
                </div>

                {canVoteNow ? (
                  <div className="mt-5 flex flex-wrap gap-2.5 border-t border-stone-100 pt-4">
                    <button
                      type="button"
                      disabled={votingId === agr.id}
                      onClick={() => void handleVote(agr.id, "approved")}
                      className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50"
                    >
                      <ThumbsUp className="h-4 w-4" /> Aprobar publicación
                    </button>
                    <button
                      type="button"
                      disabled={votingId === agr.id}
                      onClick={() => void handleVote(agr.id, "rejected")}
                      className="inline-flex items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-700 transition hover:bg-rose-50 hover:text-rose-800 disabled:opacity-50"
                    >
                      <ThumbsDown className="h-4 w-4" /> Rechazar (mantener privado)
                    </button>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
