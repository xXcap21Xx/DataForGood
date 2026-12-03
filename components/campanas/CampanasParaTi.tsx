// "Campañas para ti": campañas activas para la persona (de sus intereses, de su estado o las
// más concurridas), con por qué se le recomiendan. Sin estado ni efectos: lo usan /inicio (Server
// Component) y /campanas ("Explorar campañas" del menú, componente cliente; 2026-10-27). Los datos salen de
// campanasParaTi() de lib/usuarios/inicio.ts (en /campanas, vía GET /api/campanas?paraTi=true).

import Link from "next/link";
import { Fragment, type ReactNode } from "react";

import Card from "@/components/ui/Card";
import ProgressBar from "@/components/ui/ProgressBar";
import Tag from "@/components/ui/Tag";
import { porcentajeDeMeta } from "@/lib/campanas/meta";
import type { CampanaParaTi } from "@/lib/usuarios/inicio";

const nf = new Intl.NumberFormat("es-MX");

const MOTIVO: Record<CampanaParaTi["motivo"], string> = {
  interes: "De tus intereses",
  estado: "En tu estado",
  popular: "Popular",
};

export default function CampanasParaTi({
  id,
  campanas,
  descripcion,
  accion,
  avisos,
  filtros,
  paginacion,
  vacio,
  vistaCuadricula = true,
  cuatroColumnas = false,
  renderTarjeta,
  className = "",
}: {
  /** id del título (aria-labelledby): cada pantalla usa el suyo. */
  id: string;
  campanas: CampanaParaTi[];
  /** Subtítulo debajo del título (2026-11-13, a pedido del usuario: solo en /campanas; /inicio no lo lleva). */
  descripcion?: ReactNode;
  /** Enlace a la derecha del título (en /inicio, "Ver todas →"). */
  accion?: ReactNode;
  /**
   * Avisos justo debajo del título, antes de los filtros (2026-11-13, a pedido del usuario): "Aún no eliges temáticas
   * de interés" y, en /campanas, el de ubicación. Antes iban arriba de la pantalla o después de la sección.
   */
  avisos?: ReactNode;
  /** Filtros de la sección, debajo del título (en /campanas, las filas de botones; 2026-11-10). */
  filtros?: ReactNode;
  /** Controles de página cuando hay más campañas que las visibles. */
  paginacion?: ReactNode;
  /** Qué mostrar sin campañas; sin él, no se dibuja la sección. */
  vacio?: ReactNode;
  /** En /campanas, sigue la preferencia compartida de lista o cuadrícula. */
  vistaCuadricula?: boolean;
  /** Cuatro tarjetas por fila en pantallas amplias. */
  cuatroColumnas?: boolean;
  /** Permite que /campanas reutilice sus Campaign completos para mostrar el diseño de portada. */
  renderTarjeta?: (campana: CampanaParaTi) => ReactNode;
  className?: string;
}) {
  if (campanas.length === 0 && !vacio && !avisos) return null;
  return (
    <section aria-labelledby={id} className={className}>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id={id} className="text-lg font-extrabold text-system-900">
            Campañas para ti
          </h2>
          {descripcion && (
            <p className="mt-1 max-w-2xl text-[13px] text-system-600 max-md:text-[12px] max-md:leading-5">{descripcion}</p>
          )}
        </div>
        {accion}
      </div>
      {avisos}
      {filtros}
      {campanas.length === 0 ? (
        (vacio ?? null)
      ) : (
        <div
          className={
            vistaCuadricula
              ? cuatroColumnas
                ? "grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4"
                : "grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-3"
              : "grid grid-cols-1 auto-rows-fr gap-3"
          }
        >
          {renderTarjeta
            ? campanas.map((c) => <Fragment key={c.id}>{renderTarjeta(c)}</Fragment>)
            : campanas.map((c) => {
                const pct = porcentajeDeMeta(c.aprobados, c.meta);
                return (
                  <Link key={c.id} href={`/campanas/${c.id}`} className="block rounded-lg">
                    <Card className="flex h-full min-w-0 flex-col hover:border-brand-600">
                      <div className="mb-2 flex flex-wrap items-center gap-1.5">
                        {c.tematica && <Tag>{c.tematica}</Tag>}
                        <Tag tone={c.motivo === "popular" ? "default" : "ok"}>{MOTIVO[c.motivo]}</Tag>
                      </div>
                      <p className="line-clamp-2 break-words text-[15px] font-bold text-system-900" title={c.nombre}>
                        {c.nombre}
                      </p>
                      <div className="mt-auto pt-3">
                        <ProgressBar pct={pct} tone="ok" />
                        <p className="mt-2 font-mono text-[11px] text-system-500">
                          {nf.format(c.participantes)} {c.participantes === 1 ? "participante" : "participantes"} · {pct}% de la meta
                        </p>
                      </div>
                    </Card>
                  </Link>
                );
              })}
        </div>
      )}
      {paginacion}
    </section>
  );
}
