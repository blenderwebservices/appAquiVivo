import Link from "next/link";
import { ArrowLeft, HeartHandshake, ShieldCheck, Lock, EyeOff, Handshake, Mail, UserCheck } from "lucide-react";
import { DemoBanner } from "@/components/DemoBanner";

export default function PrivacyPage() {
  return (
    <div className="min-h-dvh bg-[#FAF8F5]">
      <DemoBanner />
      <header className="border-b border-stone-200/80 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-4 md:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-700 text-white">
              <HeartHandshake className="h-5 w-5" />
            </div>
            <span className="text-base font-bold tracking-tight text-stone-900">CercaDeTi</span>
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Volver al inicio
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-10 md:px-8">
        <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs sm:p-8">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800">
            <ShieldCheck className="h-3.5 w-3.5" /> Aviso de Privacidad y Principios Zero-Trust
          </span>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl">
            Tu información pertenece solo a ti y a quien tú autorices
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-stone-600">
            CercaDeTi está diseñado bajo el principio de mínima exposición: ninguna persona —ni
            siquiera miembros de tu mismo grupo— puede ver tu teléfono, correo o domicilio a menos
            que los habilites explícitamente.
          </p>

          {/* Responsable y Contacto Directo */}
          <div className="mt-6 rounded-2xl border border-teal-200/80 bg-teal-50/60 p-4 sm:p-5">
            <div className="flex items-start gap-3">
              <UserCheck className="mt-0.5 h-5 w-5 shrink-0 text-teal-700" />
              <div className="space-y-1 text-xs leading-relaxed text-teal-950">
                <p className="text-sm font-bold">Responsable del tratamiento de datos personales</p>
                <p>
                  <strong>Responsable:</strong> Francisco Gomez de S.F.S.
                </p>
                <p className="flex flex-wrap items-center gap-1.5">
                  <strong>Contacto directo:</strong>
                  <a
                    href="mailto:contacto@solutions-factory-studio.app"
                    className="inline-flex items-center gap-1 font-semibold text-teal-800 underline hover:text-teal-950"
                  >
                    <Mail className="h-3.5 w-3.5" /> contacto@solutions-factory-studio.app
                  </a>
                </p>
              </div>
            </div>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-stone-200/80 bg-stone-50/70 p-4">
              <div className="flex items-center gap-2 text-sm font-bold text-stone-900">
                <Lock className="h-4 w-4 text-teal-700" />
                Permisos por contacto (Allowlist)
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-stone-600">
                Por defecto, al unirte a un grupo tu perfil inicia en modo privado. Tú decides
                persona por persona si compartes domicilio, teléfono o correo electrónico.
              </p>
            </div>

            <div className="rounded-2xl border border-stone-200/80 bg-stone-50/70 p-4">
              <div className="flex items-center gap-2 text-sm font-bold text-stone-900">
                <EyeOff className="h-4 w-4 text-indigo-700" />
                Fotos sin metadatos GPS y URLs firmadas
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-stone-600">
                Las fotografías se comprimen en tu dispositivo eliminando metadatos EXIF/GPS antes de
                subirse. Se entregan con enlaces temporales firmados y bloqueo selectivo por
                persona.
              </p>
            </div>

            <div className="rounded-2xl border border-stone-200/80 bg-stone-50/70 p-4">
              <div className="flex items-center gap-2 text-sm font-bold text-stone-900">
                <Handshake className="h-4 w-4 text-amber-700" />
                Acuerdos solo por consenso del 100%
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-stone-600">
                Ningún acuerdo propuesto desde un chat o llamada se hace visible en el Muro Común
                hasta que todas las personas involucradas lo aprueban.
              </p>
            </div>

            <div className="rounded-2xl border border-stone-200/80 bg-stone-50/70 p-4">
              <div className="flex items-center gap-2 text-sm font-bold text-stone-900">
                <ShieldCheck className="h-4 w-4 text-emerald-700" />
                Aislamiento de la demo pública
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-stone-600">
                Las cuentas de demostración usan únicamente personajes y datos ficticios. Las
                cuentas personales creadas por usuarios nunca aparecen en el selector de demo.
              </p>
            </div>
          </div>

          {/* Derechos ARCO */}
          <section className="mt-8 space-y-3 border-t border-stone-200 pt-6 text-xs leading-relaxed text-stone-600">
            <h2 className="text-base font-bold text-stone-900">
              Derechos ARCO (Acceso, Rectificación, Cancelación y Oposición)
            </h2>
            <p>
              Como titular de tus datos personales, tienes derecho en todo momento a ejercer tus
              derechos ARCO sobre la información que registras en CercaDeTi:
            </p>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>
                <strong>Acceso:</strong> consultar qué datos personales tuyos están almacenados y qué
                integrantes de tus grupos tienen permiso de verlos.
              </li>
              <li>
                <strong>Rectificación:</strong> corregir o actualizar tu nombre, teléfono, correo,
                domicilio o notas de emergencia desde <strong>Configurar mi privacidad</strong>.
              </li>
              <li>
                <strong>Cancelación:</strong> solicitar la eliminación permanente de tu cuenta,
                perfil de contacto, mensajes y fotografías almacenadas en el servidor.
              </li>
              <li>
                <strong>Oposición:</strong> revocar de inmediato el permiso de visualización a
                cualquier integrante o apagar el switch maestro de compartición en cualquier momento.
              </li>
            </ul>
            <p className="pt-1">
              Para ejercer cualquiera de estos derechos de forma directa (incluida la baja total de
              tu cuenta), envía un correo a{" "}
              <a
                href="mailto:contacto@solutions-factory-studio.app"
                className="font-semibold text-teal-700 underline"
              >
                contacto@solutions-factory-studio.app
              </a>{" "}
              indicando el correo electrónico asociado a tu cuenta y el derecho que deseas ejercer.
              Atenderemos tu solicitud en un plazo máximo de 15 días hábiles.
            </p>
          </section>

          <section className="mt-6 space-y-2 border-t border-stone-200 pt-6 text-xs leading-relaxed text-stone-600">
            <h2 className="text-sm font-bold text-stone-900">Finalidad del tratamiento</h2>
            <p>
              Los datos que registras (nombre, correo, grupo, preferencias de visibilidad y
              fotografías) se utilizan exclusivamente para operar tu espacio privado de
              coordinación. No vendemos ni compartimos información con terceros, ni mostramos
              publicidad.
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
