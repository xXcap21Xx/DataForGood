// "Campañas similares" (2026-11-04): las que se parecen a la campaña en revisión, para decidir si se acepta
// o se rechaza. Los porcentajes de los siete criterios van en una línea, seguidos por una tarjeta enlazada a
// la campaña. Compartido por /supervision/[campaignId] y /supervisar/[campaignId] (`rutaBase`).
// `similarDe` autoriza la consulta de una programada ajena.

import Tag from "@/components/ui/Tag";
import ProgressBar from "@/components/ui/ProgressBar";
import Link from "next/link";
import { BASE_PATH } from "@/lib/base-path";
import { etiquetaDeCierre } from "@/lib/campanas/etiqueta-de-cierre";
import { fechasDeTarjeta } from "@/lib/campanas/fechas-de-tarjeta";
import { porcentajeDeMeta } from "@/lib/campanas/meta";
import { ETIQUETA_DE_CAMPANA, NOMBRE_DE_TIPO } from "@/lib/campanas/sistema-opciones";
import { hoyEnTepic } from "@/lib/fecha-de-tepic";
import {
  NIVELES_DE_SIMILITUD,
  NOMBRE_DE_ASPECTO,
  nivelDeSimilitud,
  type Aspecto,
  type Similitud,
} from "@/lib/supervision/parecido";
import type { CampanasSimilares as Similares } from "@/lib/supervision/similares";
import type { DataType } from "@/types";

function diasRestantes(fecha: string | null): number | null {
  if (!fecha) return null;
  const fin = Date.parse(`${fecha}T12:00:00Z`);
  const hoy = Date.parse(`${hoyEnTepic()}T12:00:00Z`);
  return Number.isNaN(fin) ? null : Math.max(0, Math.round((fin - hoy) / 86_400_000));
}

export default function CampanasSimilares({
  similares,
  rutaBase,
  origenId,
}: {
  similares: Similares;
  rutaBase: "/supervision" | "/supervisar";
  origenId: string;
}) {
  const { total, campanas } = similares;
  // Vienen de la más parecida a la menos: la primera es la que decide el aviso de arriba.
  const masParecida = campanas[0];
  const nivelMaximo = masParecida ? nivelDeSimilitud(masParecida.similitud.indice) : null;
  const porNivel = NIVELES_DE_SIMILITUD.map((n) => ({
    ...n,
    cantidad: campanas.filter((c) => nivelDeSimilitud(c.similitud.indice)?.nivel === n.nivel).length,
  })).filter((n) => n.cantidad > 0);

  return (
    <section aria-labelledby="campanas-similares" className="mt-5 rounded-lg border border-system-200 bg-white p-5 shadow-sm">
      <h2 id="campanas-similares" className="text-[14px] font-bold text-system-900">
        Campañas similares <span className="font-mono text-system-600">({total})</span>
      </h2>
      <p className="mt-0.5 text-[12.5px] text-system-600">
        {total === 0
          ? "No hay otras campañas parecidas en el sistema."
          : "El porcentaje compara título, descripción, temática, subtemática, propósito, tipos de dato y lugar. En los textos reconoce sinónimos de la temática, algunas palabras equivalentes y objetivos similares. Si ambas no tienen subtemática o ambas abarcan todo el país, esos aspectos coinciden. Se muestran primero las más parecidas. Si rechazas por similitud, explica el motivo."}
      </p>
      {total > campanas.length && (
        <p className="mt-1 text-[12px] text-system-600">Se muestran {campanas.length} de {total}: primero las más parecidas.</p>
      )}

      {porNivel.length > 0 && (
        <ul aria-label="Cuántas hay de cada nivel" className="mt-3 flex flex-wrap gap-2">
          {porNivel.map((n) => (
            <li key={n.nivel}>
              <Tag tone={n.tono}>
                {n.nombre} ({n.desde} % o más): {n.cantidad}
              </Tag>
            </li>
          ))}
        </ul>
      )}

      {masParecida && nivelMaximo?.nivel === "muy_alta" && (
        <div className="mt-3 rounded-lg border border-error-700/30 border-l-4 border-l-error-700 bg-error-50 p-3 text-[13px] text-error-700">
          <p className="font-semibold">
            «{masParecida.name}» tiene una similitud de {masParecida.similitud.indice} % con esta campaña.
          </p>
          <p className="mt-0.5">{nivelMaximo.mensaje}</p>
        </div>
      )}

      {campanas.length > 0 && (
        <ul className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {campanas.map((campana) => {
            const href = `${rutaBase}/${campana.id}?similarDe=${encodeURIComponent(origenId)}`;
            const etiqueta = ETIQUETA_DE_CAMPANA[campana.status as keyof typeof ETIQUETA_DE_CAMPANA];
            const estado = campana.status === "aceptada" ? "Programada" : etiqueta?.texto ?? campana.status;
            const avance = porcentajeDeMeta(campana.approvedContributions, campana.goalContributions);
            const cierre = campana.status === "finalizada" ? "Finalizada" : campana.status === "aceptada" ? "Programada" : etiquetaDeCierre(diasRestantes(campana.endDate));
            return (
              <li key={campana.id} className="flex min-w-0 flex-col rounded-lg border border-system-200 bg-system-50 p-3 sm:p-4">
                <IndiceDeSimilitud similitud={campana.similitud} />
                <Link href={href} className="mt-3 flex min-w-0 flex-1 flex-col overflow-hidden rounded-[18px] border border-system-200 bg-white transition-colors hover:border-brand-600">
                  <div data-campana-banner className="mx-3 mt-3 aspect-[16/10] overflow-hidden rounded-lg border border-system-300 bg-system-100">
                    {/* El banner se sirve por una API y conserva el encuadre de la campaña. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`${BASE_PATH}/api/campanas/${campana.id}/banner?v=${encodeURIComponent(campana.bannerVersion ?? "")}&similarDe=${encodeURIComponent(origenId)}`}
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-cover"
                      style={{ objectPosition: `${campana.bannerPositionX}% ${campana.bannerPositionY}%`, transform: `scale(${campana.bannerScale})` }}
                    />
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
                      <h3 className="min-w-0 flex-1 break-words text-[16px] font-semibold leading-snug text-system-900" title={campana.name}>{campana.name}</h3>
                      <Tag tone={etiqueta?.tono ?? "default"}>{estado}</Tag>
                    </div>
                    <div className="mt-3"><Tag tone="ok">{campana.tematica || "Sin temática"}</Tag></div>
                    <div className="mt-auto pt-4">
                      <ProgressBar pct={avance} tone="ok" conPorcentaje />
                      <div className="mt-3 flex min-h-14 flex-wrap content-start gap-1.5">
                        {campana.dataTypes.map((tipo) => <Tag key={tipo}>{NOMBRE_DE_TIPO[tipo as DataType] ?? tipo}</Tag>)}
                      </div>
                      <div className="mt-2 flex flex-wrap items-start justify-between gap-x-2 gap-y-1 border-t border-system-200 pt-2 text-[11px] text-system-600">
                        <span>{cierre}</span>
                        <span>{fechasDeTarjeta(campana)}</span>
                      </div>
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** El desglose se acomoda dentro de cada columna sin desplazar horizontalmente la página. */
function IndiceDeSimilitud({ similitud }: { similitud: Similitud }) {
  const nivel = nivelDeSimilitud(similitud.indice);
  const aspectos = Object.keys(NOMBRE_DE_ASPECTO) as Aspecto[];
  return (
    <div>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px] sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
          <div className="col-span-full flex items-baseline gap-2 border-b border-system-200 pb-1">
            <dt className="font-semibold text-system-600">Similitud total</dt>
            <dd className="font-mono text-[18px] font-bold text-system-900">{similitud.indice} %</dd>
          </div>
          {aspectos.map((aspecto) => (
            <div key={aspecto} className="flex min-w-0 items-baseline justify-between gap-1">
              <dt className="min-w-0 truncate text-system-600" title={NOMBRE_DE_ASPECTO[aspecto]}>{NOMBRE_DE_ASPECTO[aspecto]}</dt>
              <dd className="shrink-0 font-mono font-semibold text-system-900">{similitud.porAspecto[aspecto]} %</dd>
            </div>
          ))}
      </dl>
      {nivel && <p className="mt-1 text-[12px] text-system-600"><span className="font-semibold">{nivel.nombre}.</span> {nivel.mensaje}</p>}
    </div>
  );
}
