import Link from "next/link";
import { ArrowLeft, HeartHandshake, ShieldCheck, Lock, EyeOff, Handshake } from "lucide-react";

export default function PrivacyPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-[#FAF8F5]">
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

      <main className="mx-auto w-full max-w-4xl flex-1 space-y-6 px-4 py-10 md:px-8">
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

          <section className="mt-8 space-y-3 border-t border-stone-200 pt-6 text-xs leading-relaxed text-stone-600">
            <h2 className="text-sm font-bold text-stone-900">Uso de datos y eliminación</h2>
            <p>
              Los datos que registras (nombre, correo, grupo y preferencias de visibilidad) se
              utilizan exclusivamente para operar tu espacio privado de coordinación. No vendemos ni
              compartimos información con terceros, ni mostramos publicidad.
            </p>
            <p>
              Puedes modificar o desactivar en cualquier momento qué información compartes desde{" "}
              <strong>Configurar mi privacidad</strong> dentro de tu grupo.
            </p>
          </section>
        </div>
      </main>

      <footer className="border-t border-stone-200/80 bg-white/80">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-5 text-xs text-stone-500 md:px-8">
          <p>
            <strong className="font-semibold text-stone-700">CercaDeTi</strong> · Cuidado mutuo privado.
          </p>
          <div className="flex items-center gap-4">
            <Link href="/terms" className="font-semibold text-teal-700 hover:underline">
              Términos y Condiciones
            </Link>
            <Link href="/privacy" className="font-semibold text-teal-700 hover:underline">
              Política de Privacidad
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
