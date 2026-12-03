"use client";

// Pestañas por estado de la bandeja /aportes (2026-11-29, a pedido del usuario: "consultas de aportes por estado",
// aprobado, rechazado o en revisión). Todos · En revisión · Aprobados · Rechazados, cada una con cuántos aportes tiene
// con la búsqueda y la campaña elegidas (contarPorEtapa de lib/aportes/bandeja.ts). Reemplazan el select "Estado" de
// la barra (babbff0). Mismo aspecto que Mis aportes y Mis campañas (ui/PestanasDeEstado), pero aquí la lista la arma
// el servidor con paginación: elegir una pestaña navega con ?etapa= (sin ?pagina=) y conserva los demás filtros.
// `children` es la lista del servidor, dentro del panel de la pestaña elegida.

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition, type ReactNode } from "react";

import PestanasDeEstado, { idDePestana, type PestanaDeEstado } from "@/components/ui/PestanasDeEstado";

const ID_DEL_PANEL = "panel-de-aportes";

export default function PestanasDeEtapa({
  pestanas,
  elegida,
  children,
}: {
  /** `clave` es el valor de ?etapa= ("todos" = sin filtro). */
  pestanas: PestanaDeEstado[];
  elegida: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pendiente, iniciar] = useTransition();

  function elegir(clave: string) {
    if (clave === elegida) return;
    const params = new URLSearchParams(searchParams.toString());
    if (clave === "todos") params.delete("etapa");
    else params.set("etapa", clave);
    params.delete("pagina");
    const qs = params.toString();
    iniciar(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  }

  return (
    <>
      <PestanasDeEstado pestanas={pestanas} elegida={elegida} onElegir={elegir} idPanel={ID_DEL_PANEL} etiqueta="Aportes por estado" />
      <div
        id={ID_DEL_PANEL}
        role="tabpanel"
        aria-labelledby={idDePestana(elegida)}
        aria-busy={pendiente}
        className={pendiente ? "opacity-60 transition-opacity" : undefined}
      >
        {children}
      </div>
    </>
  );
}
