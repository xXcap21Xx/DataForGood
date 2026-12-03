"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { ETIQUETA_DE_URGENCIA, type Pendiente, type Urgencia } from "@/lib/pendientes/tipos";

const EVENTO_VISTOS = "dataforgood:pendientes-vistos";
const vistosEnMemoria = new Set<string>();

const CLASE_DE_URGENCIA: Record<Urgencia, string> = {
  urgente: "border-error-700 bg-error-700 text-white",
  pronto: "border-warning-300 bg-warning-50 text-warning-800",
  normal: "",
};

const CLASE_DEL_PUNTO: Record<Urgencia, string> = {
  urgente: "bg-error-700",
  pronto: "bg-warning-500",
  normal: "bg-system-500",
};

function suscribir(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(EVENTO_VISTOS, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(EVENTO_VISTOS, callback);
  };
}

function fueVisto(clave: string) {
  if (!clave) return false;
  try {
    return window.localStorage.getItem(clave) === "1" || vistosEnMemoria.has(clave);
  } catch {
    return vistosEnMemoria.has(clave);
  }
}

function marcarVisto(clave: string) {
  if (!clave) return;
  vistosEnMemoria.add(clave);
  try {
    window.localStorage.setItem(clave, "1");
  } catch {
    // La fila sigue cambiando de color si el navegador impide guardar datos.
  }
  window.dispatchEvent(new Event(EVENTO_VISTOS));
}

/**
 * `vistosDe`: de quién son los renglones vistos (el id de la cuenta en /pendientes, "root" en /sistema/pendientes desde
 * el 2026-12-01). Sin él, el renglón no se marca como visto.
 */
export default function RenglonDePendiente({ p, vistosDe }: { p: Pendiente; vistosDe?: number | string }) {
  // El instante distingue una tarea nueva de otra anterior de la misma campaña.
  const clave = vistosDe == null ? "" : `dataforgood:pendiente-visto:${vistosDe}:${p.clave}:${p.desde ?? ""}`;
  const visto = useSyncExternalStore(suscribir, () => fueVisto(clave), () => false);

  return (
    <li className="first:[&>a]:rounded-t-lg last:[&>a]:rounded-b-lg">
      <Link
        href={p.href}
        onClick={() => marcarVisto(clave)}
        className={`notificacion-hover group flex items-start gap-3 px-4 py-3.5 ${visto ? "bg-white" : "bg-brand-50"}`}
      >
        <span aria-hidden="true" className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${visto ? "border border-system-300 bg-white" : CLASE_DEL_PUNTO[p.urgencia]}`} />
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-semibold text-system-900 group-hover:text-brand-700 group-hover:underline">
            {p.texto}
          </span>
          {p.detalle ? <span className="mt-0.5 block text-[12.5px] text-system-600">{p.detalle}</span> : null}
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {p.urgencia !== "normal" ? (
            <span className={`rounded-pill border px-2 py-0.5 text-[11px] font-bold ${CLASE_DE_URGENCIA[p.urgencia]}`}>
              {ETIQUETA_DE_URGENCIA[p.urgencia]}
            </span>
          ) : null}
          <span aria-hidden="true" className="text-system-500 group-hover:text-brand-700">→</span>
        </span>
      </Link>
    </li>
  );
}
