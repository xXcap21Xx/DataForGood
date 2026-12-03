// Secciones de los tableros del panel ordenados de lo general a lo específico (2026-11-30, a pedido del usuario:
// /usuarios/dashboard y /sistema/campanas/dashboard). Cada sección dice de cuándo son sus datos ("hoy" o el periodo
// elegido) y lleva bloques con su subtítulo. Una sola columna, como el resto del panel.

import type { ReactNode } from "react";

import { TituloDeSeccion } from "@/components/sistema/ui";

/** Una sección principal: su título dice si es del periodo o de hoy. */
export function Seccion({ titulo, cuando, children }: { titulo: string; cuando: string; children: ReactNode }) {
  return (
    <section className="mb-10">
      <TituloDeSeccion>
        {titulo} <span className="font-normal text-system-500">· {cuando}</span>
      </TituloDeSeccion>
      <div className="flex flex-col gap-6">{children}</div>
    </section>
  );
}

/** Un bloque dentro de una sección. */
export function Bloque({ titulo, nota, children }: { titulo: string; nota?: ReactNode; children: ReactNode }) {
  return (
    <div>
      <h3 className="mb-2.5 text-[13.5px] font-semibold text-system-800">{titulo}</h3>
      {children}
      {nota ? <p className="mt-2.5 text-[12.5px] text-system-500">{nota}</p> : null}
    </div>
  );
}

export function Vacio({ children }: { children: string }) {
  return <p className="text-[12.5px] text-system-600">{children}</p>;
}

/** Redondeado, pero sin decir 100% si falta alguno ni 0% si hay alguno. */
export function porcentaje(parte: number, total: number): number {
  if (total <= 0 || parte <= 0) return 0;
  return Math.min(parte < total ? 99 : 100, Math.max(1, Math.round((parte / total) * 100)));
}

export const CLASE_ENLACE = "font-semibold text-brand-600 hover:underline";
