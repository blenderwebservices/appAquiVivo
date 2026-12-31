"use client";

import React, { use, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Search,
  ShieldCheck,
  MapPin,
  Phone,
  Mail,
  MessageSquare,
  HeartPulse,
  Lock,
  ExternalLink,
} from "lucide-react";
import type { DirectoryMemberDTO } from "@shared/types";
import { buildGoogleMapsUrl, sanitizePhoneForWhatsApp } from "@shared/whatsapp";
import { Avatar } from "@/components/Avatar";
import { HelpBadge } from "@/components/HelpBadge";

export default function DirectoryPage({
  params,
}: {
  params: Promise<{ groupId: string }>;
}) {
  const { groupId } = use(params);
  const [members, setMembers] = useState<DirectoryMemberDTO[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);

  const loadDirectory = useCallback(async () => {
    const res = await fetch(`/api/v1/groups/${groupId}/directory`, { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { members: DirectoryMemberDTO[] };
      setMembers(data.members);
    }
    setLoading(false);
  }, [groupId]);

  useEffect(() => {
    void loadDirectory();
    const es = new EventSource(`/api/v1/groups/${groupId}/events`);
    es.addEventListener("update", (evt) => {
      const parsed = JSON.parse((evt as MessageEvent).data) as { type: string };
      if (parsed.type === "directory") {
        void loadDirectory();
      }
    });
    return () => es.close();
  }, [groupId, loadDirectory]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return members;
    return members.filter((m) => {
      const hay = [
        m.displayName,
        m.contact?.fullName,
        m.contact?.phone,
        m.contact?.email,
        m.contact?.addressText,
        m.contact?.emergencyNotes,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [members, query]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-stone-900">Directorio Protegido</h1>
            <HelpBadge
              title="Directorio Protegido"
              description="Aquí ves a los miembros de tu grupo. Solo aparecen teléfono, correo o domicilio si esa persona activó su permiso para ti; de lo contrario verás «Datos privados»."
            />
          </div>
          <p className="mt-1 text-sm text-stone-600">
            Solo ves los datos que cada miembro eligió compartir contigo.
          </p>
        </div>

        <Link
          href={`/onboarding/privacy?groupId=${groupId}`}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-800"
        >
          <ShieldCheck className="h-4 w-4" />
          Configurar mi privacidad
        </Link>
      </div>

      {/* Instant Search */}
      <div className="relative">
        <Search className="pointer-events-none absolute top-3.5 left-4 h-4 w-4 text-stone-400" />
        <input
          type="search"
          aria-label="Buscar en el directorio"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar por nombre, calle, teléfono o nota médica..."
          className="w-full rounded-2xl border border-stone-200 bg-white py-3 pr-4 pl-11 text-sm text-stone-900 shadow-xs outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
        />
      </div>

      {/* Directory Grid */}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-48 animate-pulse rounded-2xl bg-stone-200/70" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center text-sm text-stone-500">
          No se encontraron contactos con &ldquo;{query}&rdquo;.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {filtered.map((member) => {
            const mapsUrl = buildGoogleMapsUrl(
              member.contact?.addressText,
              member.contact?.addressLat,
              member.contact?.addressLng
            );
            const waDigits = member.contact?.phone
              ? sanitizePhoneForWhatsApp(member.contact.phone)
              : "";

            return (
              <article
                key={member.userId}
                className="flex flex-col justify-between rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs transition hover:border-stone-300"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <Avatar name={member.displayName} size="md" />
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h2 className="text-base font-bold text-stone-900">
                            {member.contact?.fullName || member.displayName}
                          </h2>
                          {member.isSelf ? (
                            <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800">
                              Tú
                            </span>
                          ) : null}
                          {member.role === "admin" ? (
                            <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-600">
                              Admin
                            </span>
                          ) : null}
                        </div>
                        {member.contact?.fullName &&
                        member.contact.fullName !== member.displayName ? (
                          <p className="text-xs text-stone-500">{member.displayName}</p>
                        ) : null}
                      </div>
                    </div>

                    {member.isPrivate ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-stone-100 px-2.5 py-1 text-xs font-medium text-stone-600">
                        <Lock className="h-3 w-3" /> Datos privados
                      </span>
                    ) : null}
                  </div>

                  {member.isPrivate && !member.isSelf ? (
                    <p className="mt-4 rounded-xl bg-stone-50 px-3.5 py-3 text-xs leading-relaxed text-stone-500">
                      Este integrante mantiene sus datos de contacto en privado. Puedes escribirle
                      en la sección de Mensajes.
                    </p>
                  ) : (
                    <div className="mt-4 space-y-2.5 text-sm">
                      {member.isSelf && member.isPrivate ? (
                        <p className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900">
                          Tu ficha está oculta para el grupo. Activa el interruptor en{" "}
                          <Link
                            href={`/onboarding/privacy?groupId=${groupId}`}
                            className="font-semibold underline"
                          >
                            Configurar mi privacidad
                          </Link>{" "}
                          cuando quieras compartirla.
                        </p>
                      ) : null}

                      {member.contact?.phone ? (
                        <div className="flex items-center justify-between gap-2 rounded-xl bg-stone-50 px-3 py-2">
                          <span className="flex items-center gap-2 text-stone-700">
                            <Phone className="h-4 w-4 shrink-0 text-teal-700" />
                            <span className="font-medium">{member.contact.phone}</span>
                          </span>
                          <div className="flex items-center gap-1.5">
                            <a
                              href={`tel:${member.contact.phone}`}
                              className="rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-stone-700 ring-1 ring-stone-200 hover:bg-stone-100"
                            >
                              Llamar
                            </a>
                            {waDigits ? (
                              <a
                                href={`https://wa.me/${waDigits}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-100"
                              >
                                <MessageSquare className="h-3 w-3" /> WhatsApp
                              </a>
                            ) : null}
                          </div>
                        </div>
                      ) : null}

                      {member.contact?.email ? (
                        <div className="flex items-center gap-2 rounded-xl bg-stone-50 px-3 py-2 text-stone-700">
                          <Mail className="h-4 w-4 shrink-0 text-teal-700" />
                          <a
                            href={`mailto:${member.contact.email}`}
                            className="truncate hover:underline"
                          >
                            {member.contact.email}
                          </a>
                        </div>
                      ) : null}

                      {member.contact?.addressText ? (
                        <div className="rounded-xl bg-stone-50 px-3 py-2.5">
                          <div className="flex items-start gap-2 text-stone-700">
                            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
                            <p className="text-xs leading-relaxed">{member.contact.addressText}</p>
                          </div>
                          {mapsUrl ? (
                            <a
                              href={mapsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline"
                            >
                              Abrir en Google Maps <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : null}
                        </div>
                      ) : null}

                      {member.contact?.emergencyNotes ? (
                        <div className="flex items-start gap-2 rounded-xl border border-rose-200/70 bg-rose-50/50 px-3 py-2.5 text-xs text-rose-950">
                          <HeartPulse className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                          <p className="leading-relaxed">{member.contact.emergencyNotes}</p>
                        </div>
                      ) : null}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
