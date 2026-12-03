// Una sección del Resumen (2026-11-29; lienzo «Resumen con mejoras»): a la izquierda su cifra y su enlace, a la derecha
// sus tarjetas. Cada tarjeta de meta (TarjetaDeMeta) lleva su barra con la parte rayada y, si está cerca, «a N aportes».
// Sin estado: Server Component.

import Link from "next/link";
import type { ReactNode } from "react";
import { TEXTOS } from "@/lib/gamificacion/textos";
import BarraConRayado from "./BarraConRayado";

const T = TEXTOS.resumen;

/** Columnas de las tarjetas: tres iguales, o dos (la ancha y la angosta, como en EXP). */
export const COLUMNAS_DE_TRES = "sm:grid-cols-3";
export const COLUMNAS_DE_DOS = "lg:grid-cols-[2fr_1fr]";

export function FilaDelResumen({
  id,
  etiqueta,
  cifra,
  cifraExtra,
  detalle,
  enlace,
  ayuda,
  columnas = COLUMNAS_DE_TRES,
  children,
}: {
  id: string;
  etiqueta: string;
  cifra: ReactNode;
  /** Va pegada a la cifra y más chica: «de 16». */
  cifraExtra?: ReactNode;
  detalle?: ReactNode;
  enlace?: { texto: string; href: string } | null;
  ayuda?: ReactNode;
  columnas?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className="grid min-w-0 gap-4 rounded-lg border border-system-200 bg-white p-4 shadow-sm md:p-5 lg:grid-cols-[minmax(150px,190px)_1fr] lg:items-center lg:gap-5"
    >
      <div className="flex min-w-0 flex-col gap-0.5">
        <h2 id={id} className="flex items-center gap-1 text-[13px] font-bold text-system-900">
          {etiqueta}
          {ayuda}
        </h2>
        <p className="flex items-baseline gap-2 text-[30px] font-extrabold leading-tight text-system-900">
          {cifra}
          {cifraExtra && <span className="font-mono text-sm font-bold text-system-600">{cifraExtra}</span>}
        </p>
        {detalle && <p className="text-[12.5px] text-system-600">{detalle}</p>}
        {enlace && (
          <Link href={enlace.href} className="mt-0.5 py-1 text-[13px] font-semibold text-brand-700 hover:underline">
            {enlace.texto}
          </Link>
        )}
      </div>
      <div className={`grid min-w-0 gap-3 ${columnas}`}>{children}</div>
    </section>
  );
}

/** Lo que dice la marca de una meta cercana, «a 1 aporte». */
export function MarcaDeAportes({ aportes }: { aportes: number }) {
  return (
    <span className="shrink-0 rounded-pill bg-success-50 px-2 py-0.5 text-[11.5px] font-bold text-success-800">{T.aUnAporte(aportes)}</span>
  );
}

export function TarjetaDeMeta({
  titulo,
  etiquetaDeTitulo,
  avance,
  hecho,
  rayado,
  aportes,
  detalle,
  textoDeLaBarra,
}: {
  titulo: ReactNode;
  etiquetaDeTitulo?: ReactNode;
  /** «1/2». */
  avance: string;
  /** 0 a 1. */
  hecho: number;
  /** Lo que suma el próximo aporte, 0 a 1; solo con `aportes`. */
  rayado: number;
  /** Aportes que faltan, solo si la meta está cerca; null: sin marca ni rayas. */
  aportes: number | null;
  detalle: ReactNode;
  /** El lector de pantalla: «1 de 2…». */
  textoDeLaBarra: string;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 rounded-lg border border-system-200 bg-white px-3.5 py-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="min-w-0 text-[13.5px] font-bold text-system-900">
          {titulo}
          {etiquetaDeTitulo}
        </span>
        <span className="shrink-0 font-mono text-[12.5px] font-bold text-system-700">{avance}</span>
      </div>
      <BarraConRayado hecho={hecho} rayado={aportes === null ? 0 : rayado} etiqueta={textoDeLaBarra} />
      <div className="flex min-w-0 items-center justify-between gap-2 text-[12px] text-system-600">
        <span className="min-w-0 truncate">{detalle}</span>
        {aportes !== null && <MarcaDeAportes aportes={aportes} />}
      </div>
    </div>
  );
}
