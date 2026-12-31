"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { HelpCircle, X } from "lucide-react";

interface HelpBadgeProps {
  title?: string;
  description: string;
  label?: string;
  align?: "left" | "right";
}

export function HelpBadge({
  title,
  description,
  label = "Ayuda",
  align = "left",
}: HelpBadgeProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLSpanElement | null>(null);
  const popoverId = useId();

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <span ref={containerRef} className="relative inline-flex items-center align-middle">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={popoverId}
        aria-label={title ? `Ayuda sobre ${title}` : "Mostrar ayuda"}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className="inline-flex min-h-[28px] items-center gap-1 rounded-full border border-teal-200 bg-teal-50/90 px-2 py-0.5 text-[11px] font-semibold text-teal-800 transition hover:bg-teal-100 focus:outline-none focus:ring-2 focus:ring-teal-600/30"
      >
        <HelpCircle className="h-3.5 w-3.5 shrink-0 text-teal-700" />
        <span>{label}</span>
      </button>

      {open ? (
        <span
          id={popoverId}
          role="dialog"
          aria-label={title || "Información de ayuda"}
          className={`absolute top-full z-50 mt-2 block w-64 rounded-2xl border border-stone-200 bg-white p-3.5 text-left text-xs leading-relaxed text-stone-700 shadow-xl sm:w-72 ${
            align === "right" ? "right-0" : "left-0"
          }`}
        >
          <span className="mb-1.5 flex items-start justify-between gap-2">
            <span className="font-bold text-stone-900">
              {title || "Cómo funciona"}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setOpen(false);
              }}
              aria-label="Cerrar ayuda"
              className="rounded-md p-0.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </span>
          <span className="block font-normal text-stone-600">{description}</span>
        </span>
      ) : null}
    </span>
  );
}
