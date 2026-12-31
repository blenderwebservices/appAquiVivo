import Link from "next/link";
import { ArrowLeft, HeartHandshake, FileText, ShieldCheck, Users, AlertCircle } from "lucide-react";

export default function TermsPage() {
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
            <FileText className="h-3.5 w-3.5" /> Términos y Condiciones de Uso
          </span>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl">
            Reglas claras para cuidar en confianza
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-stone-600">
            Al crear una cuenta o unirte a un grupo en CercaDeTi, aceptas utilizar la plataforma de
            forma respetuosa, privada y únicamente con personas de tu confianza.
          </p>

          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-stone-200/80 bg-stone-50/70 p-4">
              <div className="flex items-center gap-2 text-sm font-bold text-stone-900">
                <Users className="h-4 w-4 text-teal-700" />
                Uso para grupos cercanos
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-stone-600">
                CercaDeTi está pensada para familias, vecinos y redes de apoyo mutuo. No debe
                usarse para envío de spam, difusión comercial ni recopilación no autorizada de datos.
              </p>
            </div>

            <div className="rounded-2xl border border-stone-200/80 bg-stone-50/70 p-4">
              <div className="flex items-center gap-2 text-sm font-bold text-stone-900">
                <ShieldCheck className="h-4 w-4 text-emerald-700" />
                Responsabilidad sobre tu cuenta
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-stone-600">
                Eres responsable de resguardar tus enlaces de acceso, contraseña y las invitaciones
                que envías por WhatsApp. Solo comparte información verídica y actualizada.
              </p>
            </div>
          </div>

          <section className="mt-8 space-y-4 border-t border-stone-200 pt-6 text-xs leading-relaxed text-stone-600">
            <div>
              <h2 className="text-sm font-bold text-stone-900">1. Propiedad y respeto de la información</h2>
              <p className="mt-1">
                Los datos de contacto, notas de emergencia, acuerdos y fotografías compartidas
                dentro de un grupo pertenecen a sus respectivos autores. Queda prohibido redistribuir
                capturas o datos privados de otros miembros fuera del grupo sin su consentimiento.
              </p>
            </div>

            <div>
              <h2 className="text-sm font-bold text-stone-900">2. Acuerdos y consensos</h2>
              <p className="mt-1">
                Los acuerdos registrados en la plataforma son herramientas de coordinación entre
                particulares y no constituyen contratos legales vinculantes por sí mismos.
              </p>
            </div>

            <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5 text-amber-950">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <p>
                <strong>Emergencias médicas o de seguridad:</strong> CercaDeTi facilita tener a la
                mano teléfonos y notas de cuidado, pero no sustituye a los servicios oficiales de
                emergencia (911 o equivalentes locales).
              </p>
            </div>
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
