// Anillo de las fichas del encabezado del Resumen (2026-11-29): el mismo dibujo del anillo del potenciador, pero sobre
// fondo oscuro y con cualquier cosa al centro. El avance usa la paleta «azul a verde» para fondos oscuros. Decorativo:
// la ficha dice su texto al lado.

import type { ReactNode } from "react";
import { colorDeAvance } from "@/lib/gamificacion/color-de-avance";

const RADIO = 20;
const CIRCUNFERENCIA = 2 * Math.PI * RADIO;

export default function AnilloDeFicha({
  fraccion,
  lado = 56,
  children,
}: {
  /** De 0 a 1. */
  fraccion: number;
  lado?: number;
  children: ReactNode;
}) {
  const f = Math.min(1, Math.max(0, Number.isFinite(fraccion) ? fraccion : 0));
  return (
    <span className="relative block shrink-0" style={{ width: lado, height: lado }} aria-hidden="true">
      <svg viewBox="0 0 48 48" width={lado} height={lado} focusable="false" className="absolute inset-0 -rotate-90">
        <circle cx="24" cy="24" r={RADIO} fill="none" strokeWidth="3.5" className="stroke-white/20" />
        {f > 0 && (
          <circle
            cx="24"
            cy="24"
            r={RADIO}
            fill="none"
            strokeWidth="3.5"
            strokeLinecap="round"
            stroke={colorDeAvance(f, "oscuro")}
            strokeDasharray={`${CIRCUNFERENCIA * f} ${CIRCUNFERENCIA}`}
          />
        )}
      </svg>
      <span className="absolute inset-0 grid place-items-center">{children}</span>
    </span>
  );
}
