"use client";
import { useCallback, useSyncExternalStore } from "react";
import Link from "next/link";
import Button from "@/components/ui/Button";
import Tag from "@/components/ui/Tag";
import { MiniaturaDeAporte } from "@/components/ui/ArchivoDelAporte";
import EstrellasDeCalificacion from "@/components/aportes/EstrellasDeCalificacion";
import ExpDelAporte from "@/components/gamificacion/ExpDelAporte";
import { NOMBRE_DE_TIPO } from "@/lib/campanas/sistema-opciones";
import type { Contribution } from "@/types";

const CLAVE_VISTA_MIS_APORTES = "dfg:mis-aportes:vista";
const EVENTO_VISTA_MIS_APORTES = "dfg:mis-aportes:vista-cambio";
const vistasEnMemoria = new Map<string, boolean>();

function leerVistaDeMisAportes(clave: string): boolean {
  try {
    return window.localStorage.getItem(clave) === "cuadricula";
  } catch {
    return vistasEnMemoria.get(clave) ?? false;
  }
}

function suscribirVistaDeMisAportes(clave: string, alCambiar: () => void): () => void {
  const alCambiarVista = () => alCambiar();
  const alCambiarEnOtraPestana = (evento: StorageEvent) => {
    if (evento.key === null || evento.key === clave) alCambiar();
  };
  window.addEventListener("storage", alCambiarEnOtraPestana);
  window.addEventListener(EVENTO_VISTA_MIS_APORTES, alCambiarVista);
  return () => {
    window.removeEventListener("storage", alCambiarEnOtraPestana);
    window.removeEventListener(EVENTO_VISTA_MIS_APORTES, alCambiarVista);
  };
}

function guardarVistaDeMisAportes(clave: string, vistaCuadricula: boolean): void {
  vistasEnMemoria.set(clave, vistaCuadricula);
  try {
    window.localStorage.setItem(clave, vistaCuadricula ? "cuadricula" : "lista");
  } catch {
    // Si el navegador bloquea el almacenamiento, la selección dura mientras la página siga abierta.
  }
  window.dispatchEvent(new Event(EVENTO_VISTA_MIS_APORTES));
}

export function useVistaDeAportes(clave = CLAVE_VISTA_MIS_APORTES) {
  const suscribir = useCallback((alCambiar: () => void) => suscribirVistaDeMisAportes(clave, alCambiar), [clave]);
  const leer = useCallback(() => leerVistaDeMisAportes(clave), [clave]);
  return useSyncExternalStore(suscribir, leer, () => false);
}

export function SelectorDeVistaAportes({ persistKey = CLAVE_VISTA_MIS_APORTES }: { persistKey?: string }) {
  const vistaCuadricula = useVistaDeAportes(persistKey);
  return (
    <div role="group" aria-label="Cambiar vista de aportes" className="relative flex shrink-0 gap-0 overflow-hidden rounded-lg border border-system-300 bg-system-100 p-1">
      <span aria-hidden="true" className={`pointer-events-none absolute left-[3px] top-[3px] z-0 h-8 w-8 rounded-md bg-brand-600 shadow-inner transition-transform duration-200 ease-out motion-reduce:transition-none ${vistaCuadricula ? "translate-x-full" : "translate-x-0"}`} />
      <Button type="button" size="sm" className={`!relative !z-10 !size-8 !rounded-md !border-transparent !bg-transparent !p-0 ${!vistaCuadricula ? "!text-white" : "!text-system-600 hover:!bg-white"}`} onClick={() => guardarVistaDeMisAportes(persistKey, false)} aria-label="Vista de lista" aria-pressed={!vistaCuadricula} title="Vista de lista">
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </Button>
      <Button type="button" size="sm" className={`!relative !z-10 !size-8 !rounded-md !border-transparent !bg-transparent !p-0 ${vistaCuadricula ? "!text-white" : "!text-system-600 hover:!bg-white"}`} onClick={() => guardarVistaDeMisAportes(persistKey, true)} aria-label="Vista cuadriculada" aria-pressed={vistaCuadricula} title="Vista cuadriculada">
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3 w-3" fill="currentColor"><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><rect x="14" y="14" width="6" height="6" rx="1" /></svg>
      </Button>
    </div>
  );

}

export type AporteEnListado = Pick<Contribution, "id" | "campaignId" | "campaignName" | "campaignTematica" | "fileType" | "fileMimeType" | "sinArchivo" | "status" | "calificacion" | "expOtorgada" | "submittedAt"> & Partial<Pick<Contribution, "participantName" | "description">>;

export function ListadoDeAportes({ items, vistaDelCreador = false, persistKey = CLAVE_VISTA_MIS_APORTES }: { items: AporteEnListado[]; vistaDelCreador?: boolean; persistKey?: string }) {
  const vistaCuadricula = useVistaDeAportes(persistKey);
  return (<div className={vistaCuadricula ? "grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4" : "flex flex-col gap-2 sm:gap-3"}>{items.map((item) => {
        const estadoEtiqueta = item.status === "aceptado" ? "Aceptado" : item.status === "rechazado" ? "Rechazado" : "En revisión";
        const estadoTono = item.status === "aceptado" ? "ok" : item.status === "rechazado" ? "danger" : "warn";
        const nombreDeTipo = NOMBRE_DE_TIPO[item.fileType];
        const href = vistaDelCreador ? `/mis-campanas/${item.campaignId}/aportes/${item.id}` : `/mis-aportes/${item.campaignId}/${item.id}`;
        const titulo = vistaDelCreador ? item.participantName || "Anónimo" : item.campaignName;
        const subtitulo = vistaDelCreador ? item.description || "Sin descripción" : item.campaignTematica || "Sin temática";

        return (
          <Link key={item.id} href={href} className={vistaCuadricula ? "flex h-full min-w-0 flex-col rounded-lg border border-system-200 bg-white p-3 shadow-sm transition-colors hover:border-brand-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600" : "flex items-center gap-3 rounded-lg border border-system-200 bg-white p-2.5 shadow-sm transition-colors hover:border-brand-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 max-md:gap-2 max-md:p-2.5"}>
              {vistaCuadricula ? (
                <>
                  <MiniaturaDeAporte
                    aporteId={item.id}
                    tipo={item.fileType}
                    sinArchivo={item.sinArchivo}
                    mimeType={item.fileMimeType}
                    alt={`Vista previa de ${nombreDeTipo.toLowerCase()} en ${item.campaignName}`}
                    className="mb-2 h-32 w-full object-cover sm:h-28"
                  />
                  <div className="flex flex-1 flex-col text-left">
                    <div className="flex flex-wrap items-start gap-1.5">
                      <h2 className="line-clamp-2 min-w-0 flex-1 text-[13px] leading-5 font-bold text-system-900">{titulo}</h2>
                      <Tag tone={estadoTono} className="shrink-0">{estadoEtiqueta}</Tag>
                    </div>
                    <p className="mt-1.5 line-clamp-1 text-[12px] text-system-600">{subtitulo}</p>
                    <div className="mb-2 mt-1 flex min-h-4 items-center gap-2 whitespace-nowrap text-[11px]">
                      {item.calificacion != null ? (
                        <EstrellasDeCalificacion valor={item.calificacion} className="text-[13px]" />
                      ) : (
                        <span className="text-system-500">Sin calificación</span>
                      )}
                      <ExpDelAporte estado={item.status} expOtorgada={item.expOtorgada} className="ml-auto" />
                    </div>
                    <div className="mt-auto flex items-center justify-between gap-2 border-t border-system-200 pt-2 text-[11px] text-system-600">
                      <span className="font-semibold text-system-900">{nombreDeTipo}</span>
                      <time dateTime={item.submittedAt} className="shrink-0 font-mono">{new Date(item.submittedAt).toLocaleDateString("es-MX", { day: "numeric", month: "short" })}</time>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <MiniaturaDeAporte aporteId={item.id} tipo={item.fileType} sinArchivo={item.sinArchivo} mimeType={item.fileMimeType} alt={`Vista previa de ${nombreDeTipo.toLowerCase()} en ${item.campaignName}`} className="h-12 w-12 shrink-0" />
                  <div className="min-w-0 flex-1 overflow-hidden text-left">
                    <div className="flex min-w-0 items-center gap-2 overflow-hidden text-[12px]">
                      <span className="truncate font-bold text-system-900">{titulo}</span>
                      <span className="shrink-0 text-system-400">•</span>
                      <span className="shrink-0 text-[11px] font-medium uppercase tracking-[0.08em] text-system-500">{nombreDeTipo}</span>
                    </div>
                    <div className="mt-1 flex min-w-0 items-center gap-2 overflow-hidden text-[11px] text-system-600">
                      <span className="truncate">{subtitulo}</span>
                      <span className="h-1 w-1 shrink-0 rounded-full bg-system-300" aria-hidden="true" />
                      <span className="hidden shrink-0 items-center md:inline-flex">
                        {item.calificacion != null ? (
                          <EstrellasDeCalificacion valor={item.calificacion} className="text-[13px]" />
                        ) : (
                          <span className="text-system-500">Sin calificación</span>
                        )}
                      </span>
                      <span className="hidden h-1 w-1 shrink-0 rounded-full bg-system-300 md:inline-block" aria-hidden="true" />
                      <span className="shrink-0">{new Date(item.submittedAt).toLocaleDateString("es-MX", { day: "numeric", month: "short" })}</span>
                      <span className="h-1 w-1 shrink-0 rounded-full bg-system-300" aria-hidden="true" />
                      <span className="shrink-0">{estadoEtiqueta}</span>
                    </div>
                    <span className="mt-1 flex items-center gap-2 md:hidden">
                      {item.calificacion != null ? (
                        <EstrellasDeCalificacion valor={item.calificacion} className="text-[13px]" />
                      ) : (
                        <span className="text-[11px] text-system-500">Sin calificación</span>
                      )}
                      <ExpDelAporte estado={item.status} expOtorgada={item.expOtorgada} />
                    </span>
                  </div>
                  <span className="hidden shrink-0 md:inline-flex">
                    <ExpDelAporte estado={item.status} expOtorgada={item.expOtorgada} />
                  </span>
                  <Tag tone={estadoTono} className="hidden shrink-0 md:inline-flex">{estadoEtiqueta}</Tag>
                </>
              )}
          </Link>
        );
      })}</div>);
}
