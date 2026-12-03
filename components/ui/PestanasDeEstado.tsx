"use client";

// Pestañas que separan una lista por estado (2026-11-28, a pedido del usuario: "como en Mi progreso"). Las usan
// /mis-aportes (rechazados, en revisión, aceptados) y /mis-campanas (un estado de campaña por pestaña). Mismo aspecto
// que gamificacion/PestanasDeProgreso, pero sin cambiar de ruta: la página guarda la elegida en ?estado= con
// guardarPestanaEnLaUrl() y muestra su lista en el panel (`idPanel`, con role="tabpanel"). Patrón de pestañas de ARIA:
// solo la elegida entra con Tab; flechas, Inicio y Fin mueven y eligen.

import { useRef, type KeyboardEvent } from "react";

export type PestanaDeEstado = {
  /** Valor de ?estado= en la URL; también arma el id de la pestaña (`pestana-<clave>`). */
  clave: string;
  titulo: string;
  cantidad: number;
  /** Punto opcional para las pantallas que distinguen estados con color. */
  punto?: string;
};

/** El id que lleva cada pestaña: el panel lo usa en aria-labelledby. */
export function idDePestana(clave: string): string {
  return `pestana-${clave}`;
}

/** Escribe la pestaña elegida en la URL sin volver a pedir la página. */
export function guardarPestanaEnLaUrl(clave: string): void {
  const url = new URL(window.location.href);
  url.searchParams.set("estado", clave);
  window.history.replaceState(window.history.state, "", url);
}

export default function PestanasDeEstado({
  pestanas,
  elegida,
  onElegir,
  idPanel,
  etiqueta,
}: {
  pestanas: PestanaDeEstado[];
  elegida: string;
  onElegir: (clave: string) => void;
  idPanel: string;
  /** Nombre del grupo para el lector de pantalla. */
  etiqueta: string;
}) {
  const botones = useRef<Record<string, HTMLButtonElement | null>>({});

  function alTeclear(event: KeyboardEvent<HTMLDivElement>) {
    const indice = pestanas.findIndex((p) => p.clave === elegida);
    const ultimo = pestanas.length - 1;
    const destino =
      event.key === "ArrowRight" ? (indice >= ultimo ? 0 : indice + 1)
      : event.key === "ArrowLeft" ? (indice <= 0 ? ultimo : indice - 1)
      : event.key === "Home" ? 0
      : event.key === "End" ? ultimo
      : null;
    if (destino === null || pestanas.length === 0) return;
    event.preventDefault();
    const clave = pestanas[destino].clave;
    onElegir(clave);
    botones.current[clave]?.focus();
  }

  return (
    // La línea de abajo es una sombra interna y no un borde con -mb-px: con overflow-x-auto, el borde que se sale
    // un pixel hacía aparecer una barra de desplazamiento vertical.
    <div
      role="tablist"
      aria-label={etiqueta}
      onKeyDown={alTeclear}
      className="mb-4 flex gap-x-5 overflow-x-auto shadow-[inset_0_-1px_0_var(--color-system-200)]"
    >
      {pestanas.map((p) => {
        const activa = p.clave === elegida;
        return (
          <button
            key={p.clave}
            ref={(boton) => {
              botones.current[p.clave] = boton;
            }}
            type="button"
            role="tab"
            id={idDePestana(p.clave)}
            aria-selected={activa}
            aria-controls={idPanel}
            tabIndex={activa ? 0 : -1}
            onClick={() => onElegir(p.clave)}
            data-sin-respuesta
            className={`inline-flex items-center gap-2 whitespace-nowrap border-b-2 px-0.5 py-1.5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 ${
              activa ? "border-brand-600 text-system-900" : "border-transparent text-system-700 hover:text-system-900"
            }`}
          >
            {p.punto && <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${p.punto}`} />}
            {p.titulo}
            <span className="font-mono text-[12px] text-system-500">({p.cantidad})</span>
          </button>
        );
      })}
    </div>
  );
}
