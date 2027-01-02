"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export function DemoBanner() {
  const router = useRouter();
  const [demoName, setDemoName] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/v1/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (
          data?.authenticated &&
          (data.isDemoUser || data.user?.auth_provider_id?.startsWith("demo:"))
        ) {
          setDemoName(data.user?.display_name || "Usuario Demo");
        }
      })
      .catch(() => {});
  }, []);

  if (!demoName) return null;

  return (
    <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-950">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
        <span>
          <strong>Modo Demo:</strong> Estás navegando con personajes y datos{" "}
          <strong>100% ficticios</strong> ({demoName}).
        </span>
        <button
          type="button"
          onClick={async () => {
            await fetch("/api/v1/auth/logout", { method: "POST" });
            setDemoName(null);
            router.push("/");
          }}
          className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-950 hover:bg-amber-100"
        >
          Salir de demo
        </button>
      </div>
    </div>
  );
}
