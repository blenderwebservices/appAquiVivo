"use client";

import React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  HelpCircle,
  HeartHandshake,
  Users,
  ShieldCheck,
  UserPlus,
  MessageCircle,
  Handshake,
  Images,
  KeyRound,
  ArrowRight,
} from "lucide-react";

export default function GroupHelpPage() {
  const { groupId } = useParams<{ groupId: string }>();

  const features = [
    {
      title: "Directorio Protegido",
      icon: Users,
      href: `/groups/${groupId}/directory`,
      cta: "Ir al Directorio",
      summary:
        "Consulta los datos de contacto de los miembros de tu grupo únicamente cuando ellos te hayan dado permiso explícito.",
      details: [
        "Cada persona decide por separado si comparte su domicilio, teléfono o correo contigo.",
        "Si alguien no comparte sus datos, verás el distintivo neutro «Datos privados» sin generar fricción social.",
        "Cuando un domicilio está autorizado, puedes abrirlo directamente en Google Maps.",
      ],
    },
    {
      title: "Configurar mi privacidad y contraseña",
      icon: ShieldCheck,
      href: `/onboarding/privacy?groupId=${groupId}`,
      cta: "Configurar privacidad",
      summary:
        "Tu centro de control Zero-Trust: decides qué datos existen, si están visibles y quién puede ver cada campo.",
      details: [
        "El interruptor maestro apaga o enciende toda tu visibilidad en el grupo con un solo toque.",
        "En el Paso 2 puedes aplicar permisos rápidos (Todos, Solo teléfono, Ninguno) o ajustar persona por persona.",
        "En la tarjeta «Seguridad de tu cuenta» puedes crear o cambiar tu contraseña en cualquier momento.",
      ],
    },
    {
      title: "Invitar por WhatsApp",
      icon: UserPlus,
      href: `/groups/${groupId}/invites`,
      cta: "Ir a Invitar",
      summary:
        "Suma a familiares o personas de confianza mediante enlaces criptográficos temporales enviados por WhatsApp.",
      details: [
        "Cada enlace expira automáticamente en 7 días y no expone datos personales en la URL.",
        "Quien acepta la invitación entra por defecto en modo privado hasta que configure su perfil.",
      ],
    },
    {
      title: "Mensajes y resúmenes de llamada",
      icon: MessageCircle,
      href: `/groups/${groupId}/messages`,
      cta: "Ir a Mensajes",
      summary:
        "Conversa en el chat general del grupo o en mensajes directos, y convierte cualquier conversación en una propuesta de acuerdo.",
      details: [
        "Los mensajes se actualizan en tiempo real dentro del grupo.",
        "Puedes registrar un resumen de llamada o proponer un acuerdo directamente desde el chat.",
      ],
    },
    {
      title: "Acuerdos Consensuados",
      icon: Handshake,
      href: `/groups/${groupId}/agreements`,
      cta: "Ir a Acuerdos",
      summary:
        "Espacio para coordinar responsabilidades, turnos o compromisos con garantía de consenso total.",
      details: [
        "Ningún acuerdo se publica en el Muro Común hasta que el 100% de las personas involucradas lo aprueba.",
        "Si alguien rechaza una propuesta, permanece privada y nunca se publica.",
      ],
    },
    {
      title: "Fotos privadas y bloqueo selectivo",
      icon: Images,
      href: `/groups/${groupId}/photos`,
      cta: "Ir a Fotos",
      summary:
        "Comparte recuerdos del grupo sin filtrar ubicación GPS ni exponer imágenes fuera del círculo autorizado.",
      details: [
        "Al subir una foto, se eliminan automáticamente los metadatos EXIF y coordenadas GPS en tu dispositivo.",
        "Las imágenes se sirven mediante URLs firmadas temporales.",
        "Como autor, puedes ocultar cualquier foto a miembros específicos (ideal para sorpresas o regalos).",
      ],
    },
  ];

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-teal-200/80 bg-white p-6 shadow-xs sm:p-8">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800">
          <HelpCircle className="h-3.5 w-3.5" /> Centro de Ayuda · CercaDeTi
        </div>

        <h1 className="mt-3 text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl">
          ¿Para qué sirve CercaDeTi y cómo funciona?
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-stone-600">
          <strong>CercaDeTi</strong> es una plataforma privada de cuidado mutuo y coordinación para
          familias, vecinos y grupos cercanos. Su intención es facilitar la organización diaria y el
          apoyo en emergencias sin sacrificar tu privacidad: tú tienes el control exacto de qué
          información compartes y con quién.
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-3 rounded-2xl border border-stone-200 bg-stone-50/80 p-4 text-xs text-stone-700">
          <HeartHandshake className="h-5 w-5 shrink-0 text-teal-700" />
          <p>
            <strong>Tip rápido:</strong> en toda la aplicación verás pequeños botones de{" "}
            <span className="inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800">
              <HelpCircle className="h-3 w-3" /> Ayuda
            </span>{" "}
            junto a las opciones importantes. Tócalos o haz clic para ver un globo explicativo.
          </p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {features.map((feat) => {
          const Icon = feat.icon;
          return (
            <section
              key={feat.title}
              className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-5 shadow-xs"
            >
              <div>
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h2 className="text-base font-bold text-stone-900">{feat.title}</h2>
                </div>
                <p className="mt-2.5 text-xs leading-relaxed text-stone-600">{feat.summary}</p>
                <ul className="mt-3 space-y-1.5 text-xs text-stone-600">
                  {feat.details.map((d) => (
                    <li key={d} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-600" />
                      <span>{d}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-4 pt-3 border-t border-stone-100">
                <Link
                  href={feat.href}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:underline"
                >
                  {feat.cta} <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </section>
          );
        })}
      </div>

      <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-5 w-5 text-teal-700" />
            <div>
              <h2 className="text-sm font-bold text-stone-900">Privacidad y documentos legales</h2>
              <p className="text-xs text-stone-600">
                Consulta en cualquier momento nuestras políticas y reglas de uso.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3 text-xs font-semibold">
            <Link href="/privacy" className="text-teal-700 hover:underline">
              Política de Privacidad
            </Link>
            <Link href="/terms" className="text-teal-700 hover:underline">
              Términos y Condiciones
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
