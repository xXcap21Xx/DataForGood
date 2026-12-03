// Campañas destacadas de la portada, ordenadas por participación en app/page.tsx.

import Link from "next/link";
import { BASE_PATH } from "@/lib/base-path";
import { etiquetaDeCierre } from "@/lib/campanas/etiqueta-de-cierre";
import { fechasDeTarjeta } from "@/lib/campanas/fechas-de-tarjeta";
import ProgressBar from "@/components/ui/ProgressBar";
import Tag from "@/components/ui/Tag";

export interface CampanaDePortada {
  id: string;
  name: string;
  hasBanner: boolean;
  bannerVersion?: string;
  bannerScale: number;
  bannerPositionX: number;
  bannerPositionY: number;
  /** Tipos de dato ya con su nombre (Foto, Video...). */
  tipos: string[];
  tematica: string;
  startDate: string | null;
  daysRemaining: number | null;
  pct: number;
  /** "12 dic", o null si no tiene fecha de cierre. */
  cierre: string | null;
}

function TarjetaDeCampana({ campana }: { campana: CampanaDePortada }) {
  return (
    <Link
      href={`/campanas/${campana.id}`}
      className="landing-tarjeta flex h-full flex-col overflow-hidden rounded-[18px] border border-system-200 bg-white hover:border-brand-600"
    >
        <div data-campana-banner className="mx-3 mt-3 aspect-[16/10] overflow-hidden rounded-lg border border-system-300 bg-system-100">
        {campana.hasBanner && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`${BASE_PATH}/api/campanas/${campana.id}/banner?v=${encodeURIComponent(campana.bannerVersion ?? "")}`}
              alt=""
              loading="lazy"
              className="h-full w-full object-cover"
              style={{ objectPosition: `${campana.bannerPositionX}% ${campana.bannerPositionY}%`, transform: `scale(${campana.bannerScale})` }}
            />
          </>
        )}
      </div>

      <div className="flex flex-1 flex-col p-3">
        <h3 className="min-h-[2.75rem] line-clamp-2 text-[16px] font-semibold leading-snug text-system-900">{campana.name}</h3>
        <div className="mt-2 flex h-8 items-start overflow-hidden">
          {campana.tematica && <Tag tone="ok" className="max-w-full truncate whitespace-nowrap">{campana.tematica}</Tag>}
        </div>
        <div className="mt-auto">
          <ProgressBar pct={campana.pct} tone="ok" conPorcentaje />
          <div className="mt-3 flex h-14 flex-wrap content-start gap-1.5 overflow-hidden">
            {campana.tipos.map((tipo) => (
              <Tag key={tipo}>{tipo}</Tag>
            ))}
          </div>
          <div className="mt-2 grid min-h-5 grid-cols-[auto_minmax(0,1fr)] items-start gap-2 border-t border-system-200 pt-2 text-[11px] text-system-600">
            <span className="whitespace-nowrap">{etiquetaDeCierre(campana.daysRemaining)}</span>
            <span className="min-w-0 text-right" title={fechasDeTarjeta(campana)}>{fechasDeTarjeta(campana)}</span>
          </div>
        </div>
      </div>
    </Link>
  );
}

export default function CampanasDestacadas({ campanas }: { campanas: CampanaDePortada[] }) {
  return (
    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {campanas.slice(0, 4).map((c) => (
        <li key={c.id}>
          <TarjetaDeCampana campana={c} />
        </li>
      ))}
    </ul>
  );
}
