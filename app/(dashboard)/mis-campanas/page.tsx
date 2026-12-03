"use client";

// Pantalla /mis-campanas: campañas que creaste. Desde el 2026-11-28 (a pedido del usuario, "lo mismo que en Mis
// aportes") van separadas por estado en pestañas (ui/PestanasDeEstado; PESTANAS_DE_CAMPANA): salen las siete siempre,
// también vacías; la elegida va en ?estado= y, sin ella, abre la primera que tiene campañas. Reemplazan los estados del select
// "Mostrar", que queda con "Próximas a finalizar" solo en Activas y Pausadas; búsqueda, temática, subtemática y orden
// se aplican dentro de la pestaña.
// Componente cliente. Datos: GET /api/campanas?mine=true.
// Acciones secundarias en "Más", con PATCH /api/campanas/[id] { status }: "Pausar" (activa → pausada),
// "Reanudar" (pausada → activa; no si la pausó la supervisión, que se muestra con su motivo)
// y "Finalizar" (activa o pausada). Pausar y Finalizar se confirman en una ventana emergente
// (ui/VentanaDeConfirmacion). "Activar campaña" (2026-11-01): una aceptada por la supervisión se activa sola en su inicio y el
// creador puede activarla antes con PATCH { status: "activa" } (su inicio se adelanta a ahora).
// "Eliminar" (canDelete): sin aportes, siempre; con aportes (2026-10-31), en
// cualquier estado menos finalizada, diciendo cuántos se borran; siempre pide escribir el nombre de la campaña;
// llama DELETE /api/campanas/[id] { confirmacion } (lib/campanas/eliminar.ts). "Compartir" (activa, 2026-10-19) abre el mismo cuadro de
// /campanas/[id] (enlace, redes sociales y QR; campanas/[id]/compartir.tsx). Solo el creador las ve:
// la lista viene de mine=true y el servidor revisa creator_id.

import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import Button from "@/components/ui/Button";
import OrdenDeCampanas from "@/components/campanas/OrdenDeCampanas";
import PaginacionDeCampanas from "@/components/campanas/PaginacionDeCampanas";
import PestanasDeEstado, { guardarPestanaEnLaUrl, idDePestana } from "@/components/ui/PestanasDeEstado";
import ButtonLink from "@/components/ui/ButtonLink";
import Tag from "@/components/ui/Tag";
import ProgressBar from "@/components/ui/ProgressBar";
import type { Campaign, CampaignStatus } from "@/types";
import { BASE_PATH } from "@/lib/base-path";
import { EsqueletoDeTarjetas } from "@/components/ui/Esqueletos";
import VentanaDeConfirmacion from "@/components/ui/VentanaDeConfirmacion";
import MenuDeAcciones from "@/components/ui/MenuDeAcciones";
import CompartirCampana from "@/app/(dashboard)/campanas/[id]/compartir";
import { textoDeUbicacion } from "@/lib/campanas/ubicacion";
import { resumenDeIncentivos } from "@/lib/campanas/especial-reglas";
import { porcentajeDeMeta } from "@/lib/campanas/meta";
import { fechaDDMMAAAA, inicioEnElFuturo, ZONA_DE_CAMPANAS } from "@/lib/fecha-de-tepic";
import { ETIQUETA_DE_CAMPANA } from "@/lib/campanas/sistema-opciones";
import { textoDeDatosAbiertos } from "@/lib/campanas/datos-abiertos";
import { MAX_CAMPANAS_EN_REVISION } from "@/lib/campanas/cola-de-revision";
import BotonCrearCampana from "@/components/campanas/BotonCrearCampana";
import BarraDeFiltros, { type ValoresDeFiltros } from "@/components/campanas/BarraDeFiltros";
import { avisoSinResultados, conFiltro, etiquetasPorTematica, FILTROS_VACIOS, filtrarCampanas } from "@/lib/campanas/filtro-local";

const fechaDeRechazo = new Intl.DateTimeFormat("es-MX", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: ZONA_DE_CAMPANAS });
import { useRecargaEnVivo } from "@/lib/en-vivo-cliente";

const CLAVE_VISTA_MIS_CAMPANAS = "dfg:mis-campanas:vista";
const CAMPANAS_POR_PAGINA = 6;
const EVENTO_VISTA_MIS_CAMPANAS = "dfg:mis-campanas:vista-cambio";
let vistaMisCampanasEnMemoria = true;

function leerVistaDeMisCampanas(): boolean {
  try {
    return window.localStorage.getItem(CLAVE_VISTA_MIS_CAMPANAS) !== "lista";
  } catch {
    return vistaMisCampanasEnMemoria;
  }
}

function suscribirVistaDeMisCampanas(alCambiar: () => void): () => void {
  const alCambiarVista = () => alCambiar();
  window.addEventListener("storage", alCambiarVista);
  window.addEventListener(EVENTO_VISTA_MIS_CAMPANAS, alCambiarVista);
  return () => {
    window.removeEventListener("storage", alCambiarVista);
    window.removeEventListener(EVENTO_VISTA_MIS_CAMPANAS, alCambiarVista);
  };
}

function guardarVistaDeMisCampanas(vistaCuadricula: boolean): void {
  vistaMisCampanasEnMemoria = vistaCuadricula;
  try {
    window.localStorage.setItem(CLAVE_VISTA_MIS_CAMPANAS, vistaCuadricula ? "cuadricula" : "lista");
  } catch {
    // Si el navegador bloquea el almacenamiento, la selección dura mientras la página siga abierta.
  }
  window.dispatchEvent(new Event(EVENTO_VISTA_MIS_CAMPANAS));
}

const labels: Record<CampaignStatus, string> = {
  borrador: "Borrador",
  en_revision: "En revisión",
  aceptada: "Aceptada",
  activa: "Activa",
  pausada: "Pausada",
  finalizada: "Finalizada",
  rechazada: "Rechazada",
};

/** "Próximas a finalizar" (activas o pausadas con 0 a 5 días): solo en las pestañas de esos estados. */
const FILTROS_DENTRO_DE_LA_PESTANA = [
  { valor: "todas", etiqueta: "Mostrar: todas" },
  { valor: "proximas", etiqueta: "Próximas a finalizar" },
];

/**
 * Pestañas por estado, del ciclo de vida de una campaña. Un color distinto por estado (2026-11-28, a pedido del usuario:
 * con los de la etiqueta se repetían): verde activa, ámbar pausada, azul fuerte aceptada, azul claro en revisión, rojo
 * rechazada, gris oscuro finalizada y un aro gris (sin relleno) el borrador, que aún no es nada.
 */
const PESTANAS_DE_CAMPANA: {
  estado: CampaignStatus;
  clave: string;
  titulo: string;
  descripcion: string;
  vacia: string;
  punto: string;
}[] = [
  { estado: "activa", clave: "activas", titulo: "Activas", descripcion: "Reciben aportes ahora.", vacia: "No tienes campañas activas.", punto: "bg-success-500" },
  { estado: "pausada", clave: "pausadas", titulo: "Pausadas", descripcion: "No reciben aportes hasta que se reanuden.", vacia: "No tienes campañas pausadas.", punto: "bg-warning-500" },
  { estado: "aceptada", clave: "aceptadas", titulo: "Aceptadas", descripcion: "La supervisión las aceptó: empiezan en su fecha de inicio o cuando las actives.", vacia: "No tienes campañas aceptadas.", punto: "bg-brand-700" },
  { estado: "en_revision", clave: "en-revision", titulo: "En revisión", descripcion: `Esperan el dictamen de la supervisión (hasta ${MAX_CAMPANAS_EN_REVISION} a la vez).`, vacia: "No tienes campañas en revisión.", punto: "bg-brand-300" },
  { estado: "rechazada", clave: "rechazadas", titulo: "Rechazadas", descripcion: "La supervisión no las aceptó: corrígelas y vuelve a enviarlas.", vacia: "No tienes campañas rechazadas.", punto: "bg-error-500" },
  { estado: "borrador", clave: "borradores", titulo: "Borradores", descripcion: "Todavía no las envías a revisión.", vacia: "No tienes borradores.", punto: "border-[1.5px] border-system-500 bg-white" },
  { estado: "finalizada", clave: "finalizadas", titulo: "Finalizadas", descripcion: "Ya cerraron y no reciben aportes.", vacia: "No tienes campañas finalizadas.", punto: "bg-system-600" },
];

type CampanaDeMisCampanas = Campaign & { canDelete: boolean };

function tematicaDe(campana: Campaign): string {
  return campana.tematica || campana.tag;
}

/** El nombre escrito para confirmar el borrado coincide con el de la campaña (sin mayúsculas ni espacios de más). */
function mismoNombre(escrito: string, nombre: string): boolean {
  const normalizar = (t: string) => t.split(" ").filter(Boolean).join(" ").toLowerCase();
  return normalizar(escrito) === normalizar(nombre);
}

type TipoDeIconoDeAccion = "compartir" | "editar" | "pausar" | "reanudar" | "finalizar" | "eliminar";

function IconoDeAccion({ tipo }: { tipo: TipoDeIconoDeAccion }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {tipo === "compartir" && (
        <>
          <circle cx="18" cy="5" r="2" />
          <circle cx="6" cy="12" r="2" />
          <circle cx="18" cy="19" r="2" />
          <path d="m7.8 11 8.4-5M7.8 13l8.4 5" />
        </>
      )}
      {tipo === "editar" && <path d="m4 16.5-.7 3.7 3.7-.7L18.6 8a2.1 2.1 0 0 0-3-3L4 16.5ZM14.5 6.5l3 3" />}
      {tipo === "pausar" && <path d="M8 5v14M16 5v14" />}
      {tipo === "reanudar" && <path d="m8 5 10 7-10 7V5Z" />}
      {tipo === "finalizar" && <path d="M6 6h12v12H6zM9 12h6" />}
      {tipo === "eliminar" && (
        <>
          <path d="M4 7h16M10 11v6M14 11v6M5 7l1 13h12l1-13M9 7V4h6v3" />
        </>
      )}
    </svg>
  );
}

function estaProximaAFinalizar(campaign: Campaign): boolean {
  return (
    (campaign.status === "activa" || campaign.status === "pausada") &&
    campaign.daysRemaining !== null &&
    campaign.daysRemaining >= 0 &&
    campaign.daysRemaining <= 5
  );
}

function mapCampaign(row: Record<string, unknown>): CampanaDeMisCampanas {
  const status = String(row.status ?? "borrador") as CampaignStatus;
  return {
    id: String(row.id ?? ""),
    creatorId: String(row.creatorId ?? ""),
    creatorName: String(row.creatorName ?? ""),
    name: String(row.name ?? ""),
    description: String(row.description ?? ""),
    hasBanner: row.hasBanner === true,
    bannerVersion: row.bannerVersion ? String(row.bannerVersion) : undefined,
    bannerScale: typeof row.bannerScale === "number" ? row.bannerScale : undefined,
    bannerPositionX: typeof row.bannerPositionX === "number" ? row.bannerPositionX : undefined,
    bannerPositionY: typeof row.bannerPositionY === "number" ? row.bannerPositionY : undefined,
    tag: String(row.tag ?? ""),
    tematica: String(row.tematica ?? ""),
    // Subtemáticas (2026-10-27); las pendientes de aprobar se marcan.
    etiquetas: Array.isArray(row.etiquetas) ? (row.etiquetas as Campaign["etiquetas"]) : [],
    status: labels[status] ? status : "borrador",
    dataTypes: Array.isArray(row.dataTypes) ? (row.dataTypes as Campaign["dataTypes"]) : [],
    goalContributions: Number(row.goalContributions ?? 0),
    quotaPerUser: Number(row.quotaPerUser ?? 1),
    currentContributions: Number(row.currentContributions ?? 0),
    approvedContributions: Number(row.approvedContributions ?? 0),
    pendingContributions: Number(row.pendingContributions ?? 0),
    rejectedContributions: Number(row.rejectedContributions ?? 0),
    participants: Number(row.participants ?? 0),
    startDate: row.startDate as string | null,
    // Horas, checklists, colonia, "todo el país" y organización: el detalle de campaña.
    // startTime también decide entre "Reanudar" y "Activar campaña" (antes no llegaba y se tomaba 00:00).
    startTime: (row.startTime as string | null) ?? null,
    endDate: row.endDate as string | null,
    endTime: (row.endTime as string | null) ?? null,
    checklistSecciones: Array.isArray(row.checklistSecciones) ? (row.checklistSecciones as Campaign["checklistSecciones"]) : [],
    locationCity: String(row.locationCity ?? ""),
    locationState: String(row.locationState ?? ""),
    locationColonia: String(row.locationColonia ?? ""),
    todoElPais: row.todoElPais === true,
    organizer: String(row.organizer ?? ""),
    proposito: row.proposito ? String(row.proposito) : null,
    propositoOtro: row.propositoOtro ? String(row.propositoOtro) : null,
    xpPerContribution: Number(row.xpPerContribution ?? 0),
    daysRemaining: row.daysRemaining as number | null,
    hasReviewerAssigned: Boolean(row.hasReviewerAssigned),
    especial: (row.especial as Campaign["especial"]) ?? null,
    pausa: (row.pausa as Campaign["pausa"]) ?? null,
    datosAbiertos: (row.datosAbiertos as Campaign["datosAbiertos"]) ?? null,
    rechazo: (row.rechazo as Campaign["rechazo"]) ?? null,
    canDelete: row.canDelete === true,
    esperaActivacion: row.esperaActivacion === true,
  };
}

export default function MisCampanasPage() {
  const router = useRouter();
  const [campaigns, setCampaigns] = useState<CampanaDeMisCampanas[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [cambiandoId, setCambiandoId] = useState<string | null>(null);
  const [cambioError, setCambioError] = useState<Record<string, string>>({});
  // Campaña cuya ventana de "Pausar" está abierta.
  const [porPausar, setPorPausar] = useState<Campaign | null>(null);
  const [porEditar, setPorEditar] = useState<Campaign | null>(null);
  const [porCompartir, setPorCompartir] = useState<Campaign | null>(null);
  // Campaña cuya ventana de "Finalizar" está abierta (2026-10-16; antes window.confirm).
  const [porFinalizar, setPorFinalizar] = useState<Campaign | null>(null);
  const [porActivar, setPorActivar] = useState<Campaign | null>(null);
  const vistaCuadricula = useSyncExternalStore(suscribirVistaDeMisCampanas, leerVistaDeMisCampanas, () => true);
  const [porEliminar, setPorEliminar] = useState<CampanaDeMisCampanas | null>(null);
  // Nombre que escribe para confirmar que borra una campaña con aportes.
  const [nombreParaEliminar, setNombreParaEliminar] = useState("");
  const [cargando, setCargando] = useState(true);
  const [filtros, setFiltros] = useState<ValoresDeFiltros>({ ...FILTROS_VACIOS, vista: "todas" });
  const [pagina, setPagina] = useState(1);
  const parametros = useSearchParams();
  const [pestanaElegida, setPestanaElegida] = useState<string | null>(() => parametros.get("estado"));

  // Vuelve a leer cuando algo cambia en la base (actualización en vivo).
  const recarga = useRecargaEnVivo();
  useEffect(() => {
    void fetch(`${BASE_PATH}/api/campanas?mine=true`, { cache: "no-store" })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error ?? "No se pudieron cargar las campañas");
        setCampaigns(
          (Array.isArray(payload.data) ? payload.data : []).map((item: unknown) =>
            mapCampaign(item as Record<string, unknown>)
          )
        );
      })
      .catch((cause) => setError(cause instanceof Error ? cause.message : "No se pudieron cargar las campañas"))
      .finally(() => setCargando(false));
  }, [recarga]);

  const tematicas = [...new Set(campaigns.map(tematicaDe).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));
  // Las siete siempre (2026-11-28, a pedido del usuario: también las vacías). Sin ?estado=, la primera que tiene campañas.
  const pestanas = PESTANAS_DE_CAMPANA;
  const actual =
    pestanas.find((p) => p.clave === pestanaElegida) ??
    pestanas.find((p) => campaigns.some((c) => c.status === p.estado)) ??
    pestanas[0];
  const conProximas = actual.estado === "activa" || actual.estado === "pausada";
  const delEstado = (estado: CampaignStatus) => {
    const lista = campaigns.filter((c) => c.status === estado);
    return conProximas && filtros.vista === "proximas" && (estado === "activa" || estado === "pausada")
      ? lista.filter(estaProximaAFinalizar)
      : lista;
  };
  const porEstado = delEstado(actual.estado);
  const visibles = filtrarCampanas(porEstado, filtros, tematicaDe);
  if (filtros.orden === "avance" || filtros.orden === "menor_avance") {
    // Las campañas sin barra de avance van al final, manteniendo el orden de cada grupo.
    visibles.sort((a, b) => Number(sinAportesTodavia(a.status)) - Number(sinAportesTodavia(b.status)));
  }
  const paginaActual = Math.min(pagina, Math.max(1, Math.ceil(visibles.length / CAMPANAS_POR_PAGINA)));
  const visiblesPaginadas = visibles.slice((paginaActual - 1) * CAMPANAS_POR_PAGINA, paginaActual * CAMPANAS_POR_PAGINA);

  function cambiarFiltro(clave: keyof ValoresDeFiltros, valor: string) {
    setFiltros((actual) => conFiltro(actual, clave, valor));
    setPagina(1);
  }

  function elegirPestana(clave: string) {
    setPestanaElegida(clave);
    setPagina(1);
    guardarPestanaEnLaUrl(clave);
  }

  // Solo el creador ve esta pantalla (viene de mine=true): no hace falta
  // revisar rol ni dueño aparte, ya está filtrado por sesión.
  async function cambiarEstado(id: string, nuevo: "pausada" | "activa" | "aceptada" | "finalizada"): Promise<boolean> {
    // "Pausar" y "Finalizar" ya se confirmaron en su ventana emergente (VentanaDeConfirmacion).

    const fallo = {
      finalizada: "No se pudo finalizar la campaña",
      pausada: "No se pudo pausar la campaña",
      activa: "No se pudo reanudar la campaña",
      aceptada: "No se pudo programar la campaña", // pausada con inicio futuro que se deja programada
    }[nuevo];
    setCambiandoId(id);
    setCambioError((prev) => ({ ...prev, [id]: "" }));
    try {
      const response = await fetch(`${BASE_PATH}/api/campanas/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nuevo }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error ?? fallo);
      const estadoNuevo: CampaignStatus = payload.data?.status ?? nuevo;
      setCampaigns((prev) => prev.map((c) => (c.id === id ? { ...c, status: estadoNuevo } : c)));
      return true;
    } catch (cause) {
      setCambioError((prev) => ({ ...prev, [id]: cause instanceof Error ? cause.message : fallo }));
      return false;
    } finally {
      setCambiandoId(null);
    }
  }

  // Activa (o programa) la campaña que aprobó la supervisión; el servidor decide según su fecha de inicio.
  async function activarCampana(campaign: Campaign) {
    setCambiandoId(campaign.id);
    setCambioError((prev) => ({ ...prev, [campaign.id]: "" }));
    try {
      const response = await fetch(`${BASE_PATH}/api/campanas/${campaign.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "activa" }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error ?? "No se pudo activar la campaña");
      const status = String(payload.data?.status ?? "aceptada") as CampaignStatus;
      setCampaigns((prev) => prev.map((c) => (c.id === campaign.id ? { ...c, status, esperaActivacion: false, startDate: payload.data?.startDate ?? c.startDate, startTime: payload.data?.startTime ?? c.startTime } : c)));
      setPorActivar(null);
    } catch (cause) {
      setCambioError((prev) => ({ ...prev, [campaign.id]: cause instanceof Error ? cause.message : "No se pudo activar la campaña" }));
    } finally {
      setCambiandoId(null);
    }
  }

  async function eliminarCampana(campaign: CampanaDeMisCampanas) {
    setCambiandoId(campaign.id);
    setCambioError((prev) => ({ ...prev, [campaign.id]: "" }));
    try {
      const response = await fetch(`${BASE_PATH}/api/campanas/${campaign.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmacion: nombreParaEliminar }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error ?? "No se pudo eliminar la campaña");
      setCampaigns((prev) => prev.filter((item) => item.id !== campaign.id));
      setPorEliminar(null);
    } catch (cause) {
      setCambioError((prev) => ({
        ...prev,
        [campaign.id]: cause instanceof Error ? cause.message : "No se pudo eliminar la campaña",
      }));
    } finally {
      setCambiandoId(null);
    }
  }

  // Con la cola de revisión llena no se pausa para editar: no podría enviar los cambios (2026-11-04).
  const colaDeRevisionLlena = campaigns.filter((c) => c.status === "en_revision").length >= MAX_CAMPANAS_EN_REVISION;

  async function pausarYEditar(campaign: Campaign) {
    setCambiandoId(campaign.id);
    setCambioError((prev) => ({ ...prev, [campaign.id]: "" }));
    try {
      const response = await fetch(`${BASE_PATH}/api/campanas/${campaign.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "pausada" }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error ?? "No se pudo pausar la campaña");
      router.push(`/mis-campanas/nueva?edit=${encodeURIComponent(campaign.id)}&restaurar=activa`);
    } catch (cause) {
      setCambioError((prev) => ({
        ...prev,
        [campaign.id]: cause instanceof Error ? cause.message : "No se pudo pausar la campaña",
      }));
    } finally {
      setCambiandoId(null);
    }
  }

  const botonCambiarVista = (className: string) => (
    <div role="group" aria-label="Cambiar vista de campañas" className="relative flex shrink-0 gap-0 overflow-hidden rounded-lg border border-system-300 bg-system-100 p-1">
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute left-[3px] top-[3px] z-0 h-8 w-8 rounded-md bg-brand-600 shadow-inner transition-transform duration-200 ease-out motion-reduce:transition-none ${vistaCuadricula ? "translate-x-full" : "translate-x-0"}`}
      />
      <Button
        type="button"
        size="sm"
        className={`!relative !z-10 !size-8 !rounded-md !border-transparent !bg-transparent !p-0 ${className} ${!vistaCuadricula ? "!text-white" : "!text-system-600 hover:!bg-white"}`}
        onClick={() => guardarVistaDeMisCampanas(false)}
        aria-label="Vista de lista"
        aria-pressed={!vistaCuadricula}
        title="Vista de lista"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M4 6h16M4 12h16M4 18h16" strokeLinecap="round" />
        </svg>
      </Button>
      <Button
        type="button"
        size="sm"
        className={`!relative !z-10 !size-8 !rounded-md !border-transparent !bg-transparent !p-0 ${className} ${vistaCuadricula ? "!text-white" : "!text-system-600 hover:!bg-white"}`}
        onClick={() => guardarVistaDeMisCampanas(true)}
        aria-label="Vista cuadriculada"
        aria-pressed={vistaCuadricula}
        title="Vista cuadriculada"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3 w-3" fill="currentColor">
          <rect x="4" y="4" width="6" height="6" rx="1" />
          <rect x="14" y="4" width="6" height="6" rx="1" />
          <rect x="4" y="14" width="6" height="6" rx="1" />
          <rect x="14" y="14" width="6" height="6" rx="1" />
        </svg>
      </Button>
    </div>
  );

  return (
    <div className="mx-auto max-w-5xl lg:mx-0 lg:max-w-none">
      <div className="mb-2 flex items-start justify-between gap-4 max-md:gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-system-900 max-md:text-xl max-md:leading-tight">Mis campañas</h1>
          <p className="mt-1 text-[13px] text-system-600 max-md:text-[12px] max-md:leading-5">Administra las campañas que has creado.</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <BotonCrearCampana
            variant="primary"
            size="sm"
            className="whitespace-nowrap max-md:max-w-[126px] max-md:px-2.5 max-md:py-1.5 max-md:text-[11.5px] max-md:leading-4"
          >
            Nueva campaña
          </BotonCrearCampana>
        </div>
      </div>

      {campaigns.length > 0 && (
        <div className="mt-4">
          <PestanasDeEstado
            etiqueta="Estado de tus campañas"
            idPanel="panel-de-mis-campanas"
            elegida={actual.clave}
            onElegir={elegirPestana}
            pestanas={pestanas.map((p) => ({
              clave: p.clave,
              titulo: p.titulo,
              cantidad: filtrarCampanas(delEstado(p.estado), filtros, tematicaDe).length,
            }))}
          />
          <div className="mb-2 flex items-center justify-end gap-2">
            <OrdenDeCampanas valor={filtros.orden} onCambiar={(valor) => cambiarFiltro("orden", valor)} />
            {botonCambiarVista("")}
          </div>
          <BarraDeFiltros
            valores={filtros}
            conTipo={false}
            vistas={conProximas ? FILTROS_DENTRO_DE_LA_PESTANA : undefined}
            tematicas={tematicas}
            textoSinTematica="Cualquier temática"
            etiquetasPorTematica={etiquetasPorTematica(campaigns, tematicaDe)}
            onCambiar={cambiarFiltro}
            ordenRedondeado
            ordenFuera
            colapsableEnMovil
          />
        </div>
      )}


      {error ? (
        <p className="rounded-lg bg-error-50 p-4 text-sm text-error-700">{error}</p>
      ) : cargando ? (
        <div role="status" aria-live="polite">
          <span className="sr-only">Cargando tus campañas…</span>
          <EsqueletoDeTarjetas cantidad={6} columnas={3} />
        </div>
      ) : campaigns.length === 0 ? (
        <p className="rounded-lg bg-system-100 p-4 text-sm text-system-600">Todavía no has creado campañas.</p>
      ) : (
        <div role="tabpanel" id="panel-de-mis-campanas" aria-labelledby={idDePestana(actual.clave)}>
        <p className="mb-3 text-[12.5px] text-system-600">{actual.descripcion}</p>
        {visibles.length === 0 ? (
        <p className="rounded-lg bg-system-100 p-4 text-sm text-system-600">
          {avisoSinResultados(
            porEstado.length,
            conProximas && filtros.vista === "proximas" ? `No tienes campañas ${actual.titulo.toLowerCase()} próximas a finalizar.` : actual.vacia,
          )}
        </p>
        ) : (
        <>
        <div className={vistaCuadricula ? "grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-3" : "flex flex-col gap-2.5 sm:gap-3"}>
          {visiblesPaginadas.map((campaign) => {
            const pct = porcentajeDeMeta(campaign.approvedContributions, campaign.goalContributions);
            const puedeFinalizar = campaign.status === "activa" || campaign.status === "pausada";
            const puedeVerAportes = ["activa", "pausada", "finalizada"].includes(campaign.status);
            const cambiando = cambiandoId === campaign.id;

            return (
              // La lista compacta su altura al contenido en escritorio amplio; en móvil las
              // acciones se apilan para conservar el ancho y la cuadrícula mantiene su distribución.
              // Toda la tarjeta abre el detalle y las acciones quedan encima del enlace.
              <div
                key={campaign.id}
                className={
                  vistaCuadricula
                    ? "relative flex h-full min-w-0 cursor-pointer flex-col rounded-lg border border-system-200 bg-white p-3 transition-colors hover:border-brand-600 max-md:p-2.5"
                    : "relative flex min-w-0 cursor-pointer flex-col rounded-lg border border-system-200 bg-white p-4 transition-colors hover:border-brand-600 max-md:p-3 md:min-h-[100px] md:grid md:grid-cols-[96px_minmax(0,1fr)_auto] md:grid-rows-[auto_minmax(0,1fr)] md:items-stretch md:gap-x-4 md:overflow-hidden lg:h-auto lg:min-h-0 lg:grid-rows-[auto_auto] lg:overflow-visible xl:min-h-[100px] xl:grid-cols-[96px_minmax(0,1fr)_auto] xl:grid-rows-[auto_minmax(0,1fr)] xl:gap-x-4"
                }
              >
                <Link
                  href={`/mis-campanas/${campaign.id}`}
                  aria-label={`Ver la información de ${campaign.name}`}
                  className="absolute inset-0 z-10 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
                />
                <div
                  className={vistaCuadricula
                    ? "mb-3 aspect-[16/10] overflow-hidden rounded-md bg-system-100"
                    : "mb-3 aspect-[16/10] overflow-hidden rounded-md bg-system-100 md:col-start-1 md:row-span-2 md:row-start-1 md:mb-0 md:aspect-auto md:h-14 md:w-20 md:self-center"
                  }
                >
                  {campaign.hasBanner ? (
                    // eslint-disable-next-line @next/next/no-img-element -- el banner se sirve por una API autenticada.
                    <img
                      src={`${BASE_PATH}/api/campanas/${campaign.id}/banner?v=${encodeURIComponent(campaign.bannerVersion ?? "")}`}
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-cover"
                      style={{
                        objectPosition: `${campaign.bannerPositionX ?? 50}% ${campaign.bannerPositionY ?? 50}%`,
                        transform: `scale(${campaign.bannerScale ?? 1})`,
                      }}
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-[11px] font-semibold uppercase tracking-[0.08em] text-system-400">
                      Sin imagen
                    </div>
                  )}
                </div>
                <div className={vistaCuadricula ? "mb-1 flex items-start justify-between gap-2 max-md:h-12 max-md:shrink-0 max-md:overflow-hidden" : "relative mb-1 flex min-w-0 items-center justify-between gap-2 max-md:min-h-8 max-md:shrink-0 md:col-start-2 md:row-start-1 md:mb-0 md:min-w-0 md:content-center md:overflow-hidden xl:grid xl:grid-cols-[minmax(0,1fr)_auto] xl:items-center xl:gap-x-3"}>
                  <div className={vistaCuadricula ? "contents" : "flex min-w-0 flex-1 items-center gap-2"}>
                    <p className={`line-clamp-2 min-w-0 break-words font-medium leading-4 text-system-900 ${vistaCuadricula ? "text-[12px] max-md:text-[11.5px]" : "text-[13.5px] max-md:flex-1 max-md:truncate max-md:whitespace-nowrap max-md:text-[13px] md:w-auto md:shrink xl:w-[140px] xl:shrink-0"}`} title={campaign.name}>
                      {campaign.name}
                    </p>
                    {campaign.especial && campaign.especial.etapa !== "terminada" && <Tag tone="warn">Especial ×{campaign.especial.multiplicador}</Tag>}
                  </div>
                  {/* Mismos colores que el panel (ETIQUETA_DE_CAMPANA, 2026-10-22): aceptada y activa en verde, rechazada en rojo, borrador en gris. */}
                  <span className={vistaCuadricula
                    ? "md:flex md:h-full md:w-[160px] md:shrink-0 md:items-center md:justify-center"
                    : "xl:absolute xl:inset-y-0 xl:left-[130px] xl:right-0 xl:flex xl:items-center xl:justify-center"
                  }>
                    <Tag tone={ETIQUETA_DE_CAMPANA[campaign.status]?.tono ?? "default"} className="whitespace-nowrap">
                      {campaign.status === "aceptada" ? "Campaña aceptada" : labels[campaign.status]}
                    </Tag>
                  </span>
                </div>
                <div className={vistaCuadricula ? "flex min-w-0 flex-1 flex-col justify-center" : "min-h-0 min-w-0 md:col-start-2 md:row-start-2 md:translate-y-10 md:max-h-full md:overflow-hidden md:border-l md:border-system-100 md:pl-4"}>
                {campaign.status === "rechazada" ? (
                  // Por qué se rechazó (2026-10-22, a pedido del usuario; antes solo en la notificación).
                  // Ocupa el lugar de fechas, barra y números con la misma altura (65 px + margen = los
                  // 75 px de ese bloque), así la tarjeta no crece ni mueve a la de al lado: una línea con
                  // quién, cuándo y la sanción, y el motivo en 2 (completo en el title y arriba del
                  // formulario al corregirla).
                  <div
                    className="mb-2.5 h-[65px] overflow-hidden rounded-lg border border-error-200 bg-error-50 px-2.5 py-2 text-[11px] leading-[15px] text-system-900"
                    title={campaign.rechazo?.motivo}
                  >
                    <p className="truncate font-semibold text-error-700">
                      {campaign.rechazo?.porSuperUsuario ? "La supervisión" : "Un supervisor"} la rechazó
                      {campaign.rechazo && (
                        <span className="font-normal text-system-600">
                          {" "}el {fechaDeRechazo.format(new Date(campaign.rechazo.fecha))}
                          {campaign.rechazo.sancion && <> · se aplicó {campaign.rechazo.sancion}</>}
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 line-clamp-2 break-words text-system-600">
                      Motivo: {campaign.rechazo?.motivo ?? "sin motivo registrado"}
                    </p>
                  </div>
                ) : (
                  <>
                    {/* En revisión no hay barra ni cifras (2026-11-01, a pedido del usuario): todavía no recibe aportes. */}
                    {!sinAportesTodavia(campaign.status) && (
                      <>
                        <ProgressBar pct={pct} tone={campaign.status === "finalizada" ? "ok" : "accent"} conPorcentaje />
                      </>
                    )}
                    {campaign.especial && (
                      <p className={`${vistaCuadricula ? "-mt-1 mb-2 text-[10px] max-md:text-[9px]" : "-mt-1 mb-2.5 line-clamp-2 text-[12px] max-md:text-[11px]"} text-system-600 max-md:line-clamp-1 max-md:overflow-hidden`}>{resumenDeIncentivos(campaign.especial)}</p>
                    )}
                  </>
                )}
                {campaign.status === "pausada" && campaign.pausa?.por === "supervision" ? (
                  <div className="mb-2.5 rounded-lg border border-warning-200 bg-warning-50 p-2.5 text-[11.5px] text-system-900 max-md:max-h-[76px] max-md:overflow-hidden">
                    <p className="font-semibold">La supervisión pausó esta campaña</p>
                    <p className="mt-0.5 line-clamp-2 whitespace-pre-line break-words text-system-600">Motivo: {campaign.pausa.motivo || "sin motivo registrado"}</p>
                    <p className="mt-0.5 text-system-600">{campaign.pausa.ajustesEn ? "Guardaste ajustes: la supervisión decidirá si la reanuda." : "Haz los ajustes en Editar: solo la supervisión puede reanudarla."}</p>
                  </div>
                ) : campaign.status === "pausada" && (
                  <p className="mb-2.5 line-clamp-2 text-[11.5px] text-system-600">Pausada: no recibe aportes ni aparece en Campañas hasta que la reanudes.</p>
                )}
                {campaign.datosAbiertos && (
                  <p className="mb-2.5 line-clamp-2 text-[11.5px] text-system-600">{textoDeDatosAbiertos(campaign.datosAbiertos)}</p>
                )}
                  {/* La tarjeta abre los detalles; en estos estados también se puede abrir la bandeja de aportes. */}
                </div>
                <div className={vistaCuadricula ? "relative z-10 mt-auto flex flex-nowrap items-center justify-between gap-1 border-t border-system-100 pt-2.5 max-lg:mt-auto max-lg:flex-col max-lg:items-stretch max-lg:gap-2 max-lg:pt-2 lg:flex-row lg:items-center lg:gap-1" : "relative z-10 mt-4 flex flex-nowrap items-center gap-1.5 border-t border-system-100 pt-3 max-md:mt-2 max-md:shrink-0 max-md:flex-col max-md:items-stretch max-md:gap-2 max-md:pt-2 md:col-start-3 md:row-span-2 md:row-start-1 md:my-0 md:flex-col md:items-end md:gap-2 md:self-center md:border-l md:border-t-0 md:pl-4"}>
                  <div className={vistaCuadricula ? "flex min-w-0 flex-nowrap items-center gap-0.5 overflow-visible max-lg:w-full max-lg:flex-col max-lg:items-stretch max-lg:gap-1 lg:w-auto lg:flex-row lg:items-center lg:gap-0.5" : "flex items-center gap-1.5 md:order-2 max-md:w-full max-md:flex-col max-md:items-stretch max-md:gap-2"}>
                  {campaign.status === "rechazada" ? (
                    <ButtonLink href={`/mis-campanas/nueva?edit=${campaign.id}`} variant="primary" size="sm" className={vistaCuadricula ? "whitespace-nowrap max-md:px-1 max-md:py-1 max-md:text-[10px] max-lg:w-full lg:w-auto" : "max-md:w-full max-md:justify-center"}>
                      Corregir y reenviar
                    </ButtonLink>
                  ) : campaign.status === "aceptada" ? (
                    <Button variant="primary" size="sm" className={vistaCuadricula ? "min-w-0 whitespace-nowrap max-md:px-0.5 max-md:py-1 max-md:text-[8px] max-lg:w-full lg:w-auto" : "max-md:w-full max-md:justify-center"} onClick={() => setPorActivar(campaign)} disabled={cambiando}>
                      Activar campaña
                    </Button>
                  ) : puedeVerAportes ? (
                    <ButtonLink href={`/mis-campanas/${campaign.id}/aportes`} variant="primary" size="sm" aria-label={`Aportes de ${campaign.name}`} className={vistaCuadricula ? "min-w-0 whitespace-nowrap max-md:px-0.5 max-md:py-1 max-md:text-[8px] max-lg:w-full lg:w-auto" : "md:w-[190px] md:whitespace-nowrap md:justify-center max-md:w-full max-md:justify-center"}>
                      Aportes
                      {campaign.pendingContributions > 0 && <span className="font-mono">({campaign.pendingContributions})</span>}
                    </ButtonLink>
                  ) : null}
                  </div>
                  <div className={`hidden w-fit items-center gap-1 rounded-lg border border-system-200 bg-system-50 p-1 md:flex ${vistaCuadricula ? "ml-auto md:w-full md:justify-end lg:w-fit lg:justify-start md:order-2" : "md:order-1"}`}>
                  {campaign.status === "activa" && (
                    <Button type="button" variant="secondary" size="sm" className="!size-9 !rounded-md !p-0" aria-label={`Compartir ${campaign.name}`} title="Compartir" onClick={() => setPorCompartir(campaign)}>
                      <IconoDeAccion tipo="compartir" />
                    </Button>
                  )}
                  {campaign.status === "activa" ? (
                    <Button type="button" variant="secondary" size="sm" className="!size-9 !rounded-md !p-0" aria-label={`Editar ${campaign.name}`} title="Editar y enviar a revisión" onClick={() => setPorEditar(campaign)} disabled={cambiando}>
                      <IconoDeAccion tipo="editar" />
                    </Button>
                  ) : (
                    <ButtonLink href={`/mis-campanas/nueva?edit=${campaign.id}`} variant="secondary" size="sm" className="!size-9 !rounded-md !p-0" aria-label={`Editar ${campaign.name}`} title={"Editar"}>
                      <IconoDeAccion tipo="editar" />
                    </ButtonLink>
                  )}
                  {campaign.status === "activa" && (
                    <Button type="button" variant="secondary" size="sm" className="!size-9 !rounded-md !p-0" aria-label={`Pausar ${campaign.name}`} title="Pausar campaña" onClick={() => setPorPausar(campaign)} disabled={cambiando}>
                      <IconoDeAccion tipo="pausar" />
                    </Button>
                  )}
                  {campaign.status === "pausada" && campaign.pausa?.por !== "supervision" && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="!size-9 !rounded-md !p-0"
                      aria-label={inicioEnElFuturo(campaign.startDate, campaign.startTime) ? `Activar ${campaign.name}` : `Reanudar ${campaign.name}`}
                      title={inicioEnElFuturo(campaign.startDate, campaign.startTime) ? "Activar campaña" : "Reanudar campaña"}
                      // Con el inicio movido al futuro (2026-11-01): "Activar campaña" abre la misma ventana que la aceptada.
                      onClick={() => (inicioEnElFuturo(campaign.startDate, campaign.startTime) ? setPorActivar(campaign) : void cambiarEstado(campaign.id, "activa"))}
                      disabled={cambiando}
                    >
                      <IconoDeAccion tipo="reanudar" />
                    </Button>
                  )}
                  {puedeFinalizar && (
                    <Button type="button" variant="danger" size="sm" className="!size-9 !rounded-md !p-0" aria-label={`Finalizar ${campaign.name}`} title="Finalizar campaña" onClick={() => setPorFinalizar(campaign)} disabled={cambiando}>
                      <IconoDeAccion tipo="finalizar" />
                    </Button>
                  )}
                  {campaign.canDelete && (
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      className="!size-9 !rounded-md !p-0"
                      aria-label={`Eliminar campaña ${campaign.name}`}
                      title="Eliminar campaña"
                      onClick={() => {
                        setNombreParaEliminar("");
                        setPorEliminar(campaign);
                      }}
                      disabled={cambiando}
                    >
                      <IconoDeAccion tipo="eliminar" />
                    </Button>
                  )}
                  </div>
                  <div className="flex w-full shrink-0 justify-start md:hidden">
                    <MenuDeAcciones
                      className={`w-full [&>button]:w-full ${vistaCuadricula ? "" : "[&>button]:!px-3.5 [&>button]:!py-2 [&>button]:!text-[12.5px] [&>button]:!justify-center"}`}
                      compacto={vistaCuadricula}
                      texto="Más"
                      etiqueta={`Más acciones de ${campaign.name}`}
                      opciones={[
                        ...(campaign.status === "activa"
                          ? [{ etiqueta: "Compartir", alElegir: () => setPorCompartir(campaign) }]
                          : []),
                        campaign.status === "activa"
                          ? { etiqueta: "Editar", alElegir: () => setPorEditar(campaign), deshabilitado: cambiando }
                          : { etiqueta: "Editar", href: `/mis-campanas/nueva?edit=${campaign.id}` },
                        ...(campaign.status === "activa"
                          ? [{ etiqueta: "Pausar campaña", alElegir: () => setPorPausar(campaign), deshabilitado: cambiando }]
                          : []),
                        ...(campaign.status === "pausada" && campaign.pausa?.por !== "supervision"
                          ? [
                              {
                                etiqueta: inicioEnElFuturo(campaign.startDate, campaign.startTime) ? "Activar campaña" : "Reanudar campaña",
                                alElegir: () => (inicioEnElFuturo(campaign.startDate, campaign.startTime) ? setPorActivar(campaign) : void cambiarEstado(campaign.id, "activa")),
                                deshabilitado: cambiando,
                              },
                            ]
                          : []),
                        ...(puedeFinalizar
                          ? [{ etiqueta: "Finalizar campaña", alElegir: () => setPorFinalizar(campaign), peligro: true, deshabilitado: cambiando }]
                          : []),
                        ...(campaign.canDelete
                          ? [
                              {
                                etiqueta: "Eliminar",
                                alElegir: () => {
                                  setNombreParaEliminar("");
                                  setPorEliminar(campaign);
                                },
                                peligro: true,
                                deshabilitado: cambiando,
                              },
                            ]
                          : []),
                      ]}
                    />
                  </div>
                  {/* <MenuDeAcciones className="hidden"
                    etiqueta={`Más acciones de ${campaign.name}`}
                    opciones={[
                      ...(campaign.status === "activa"
                        ? [{ etiqueta: "Compartir", alElegir: () => setPorCompartir(campaign) }]
                        : []),
                      { etiqueta: "Editar", href: `/mis-campanas/nueva?edit=${campaign.id}` },
                      ...(puedeFinalizar
                        ? [{ etiqueta: campaign.especial ? "Editar incentivos" : "Hacer especial", href: `/mis-campanas/${campaign.id}/especial` }]
                        : []),
                      ...(campaign.status === "activa"
                        ? [{ etiqueta: "Pausar campaña", alElegir: () => setPorPausar(campaign), deshabilitado: cambiando }]
                        : []),
                      // La que pausó la supervisión solo la reanuda la supervisión (2026-10-15).
                      ...(campaign.status === "pausada" && campaign.pausa?.por !== "supervision"
                        ? [
                            // Con el inicio movido al futuro se programa en vez de reanudarse (2026-10-27).
                            inicioEnElFuturo(campaign.startDate, campaign.startTime)
                              ? { etiqueta: "Activar campaña", alElegir: () => setPorActivar(campaign), deshabilitado: cambiando }
                              : { etiqueta: "Reanudar campaña", alElegir: () => void cambiarEstado(campaign.id, "activa"), deshabilitado: cambiando },
                          ]
                        : []),
                      ...(puedeFinalizar
                        ? [
                            {
                              etiqueta: "Finalizar campaña",
                              alElegir: () => setPorFinalizar(campaign),
                              peligro: true,
                              deshabilitado: cambiando,
                            },
                          ]
                        : []),
                    ]}
                  /> */}
                </div>
                {cambioError[campaign.id] && (
                  <p role="alert" className="mt-2 text-[11.5px] text-error-700 max-md:absolute max-md:bottom-1 max-md:left-3 max-md:right-3 max-md:z-20 max-md:line-clamp-1 max-md:bg-white md:absolute md:bottom-1 md:left-4 md:right-4 md:z-20 md:mt-0 md:truncate md:bg-white">{cambioError[campaign.id]}</p>
                )}
              </div>
            );
          })}
        </div>
        <PaginacionDeCampanas pagina={paginaActual} total={visibles.length} porPagina={CAMPANAS_POR_PAGINA} alCambiar={setPagina} nombre="mis campañas" />
        </>
        )}
        </div>
      )}

      {porCompartir && (
        <CompartirCampana
          key={porCompartir.id}
          campanaId={porCompartir.id}
          nombre={porCompartir.name}
          tematica={porCompartir.tematica || porCompartir.tag}
          lugar={textoDeUbicacion({ todoElPais: porCompartir.todoElPais, municipio: porCompartir.locationCity, estado: porCompartir.locationState })}
          fechaFin={porCompartir.endDate}
          banner={porCompartir.hasBanner ? `/api/campanas/${porCompartir.id}/banner/vista-previa?v=${encodeURIComponent(porCompartir.bannerVersion ?? "")}` : null}
          abierto
          onCerrar={() => setPorCompartir(null)}
        />
      )}

      <VentanaDeConfirmacion
        abierto={porEditar !== null}
        titulo="¿Pausar la campaña para editarla?"
        textoConfirmar="Pausar y editar"
        textoOcupado="Pausando…"
        ocupado={porEditar !== null && cambiandoId === porEditar.id}
        confirmarDeshabilitado={colaDeRevisionLlena}
        textoCancelar="Volver"
        onCancelar={() => setPorEditar(null)}
        onConfirmar={() => {
          if (porEditar) void pausarYEditar(porEditar);
        }}
      >
        {porEditar && <p className="mb-3 font-semibold text-system-900">{porEditar.name}</p>}
        {colaDeRevisionLlena ? (
          <p role="alert" className="rounded-lg bg-warning-50 p-3 text-warning-800">
            Ya tienes {MAX_CAMPANAS_EN_REVISION} campañas en revisión: si la pausas ahora no podrás enviar los cambios. Espera a que la supervisión acepte o rechace alguna. Mientras tanto, la campaña sigue activa y recibiendo aportes.
          </p>
        ) : (
          <p>La campaña dejará de recibir aportes mientras haces los cambios. Al guardar, pasará a En revisión para que la supervisión revise la versión actualizada.</p>
        )}
        {porEditar && cambioError[porEditar.id] && <p role="alert" className="mt-3 text-error-700">{cambioError[porEditar.id]}</p>}
      </VentanaDeConfirmacion>

      <VentanaDeConfirmacion
        abierto={porPausar !== null}
        titulo="¿Pausar esta campaña?"
        textoConfirmar="Pausar campaña"
        textoOcupado="Pausando…"
        ocupado={porPausar !== null && cambiandoId === porPausar.id}
        textoCancelar="Volver"
        onCancelar={() => setPorPausar(null)}
        onConfirmar={() => {
          if (!porPausar) return;
          void cambiarEstado(porPausar.id, "pausada").finally(() => setPorPausar(null));
        }}
      >
        {porPausar && <p className="mb-3 font-semibold text-system-900">{porPausar.name}</p>}
        <ul className="flex list-disc flex-col gap-1.5 pl-5">
          <li>No recibirá aportes nuevos, ni de personas con cuenta ni por su enlace público.</li>
          <li>Dejará de aparecer en Campañas y en Explorar.</li>
          <li>Los aportes que ya recibió se conservan y puedes seguir revisándolos.</li>
          <li>No se finaliza sola: si su fecha de cierre pasa mientras está pausada, tendrás que poner una nueva para reanudarla.</li>
        </ul>
        <p className="mt-3">Puedes reanudarla cuando quieras desde el menú «Más».</p>
      </VentanaDeConfirmacion>

      <VentanaDeConfirmacion
        abierto={porActivar !== null}
        titulo="¿Activar esta campaña?"
        textoConfirmar="Activar campaña"
        textoOcupado="Activando…"
        ocupado={porActivar !== null && cambiandoId === porActivar.id}
        onCancelar={() => setPorActivar(null)}
        onConfirmar={() => {
          if (porActivar) void activarCampana(porActivar);
        }}
      >
        {porActivar && <p className="mb-3 font-semibold text-system-900">{porActivar.name}</p>}
        <p>
          {porActivar && inicioEnElFuturo(porActivar.startDate, porActivar.startTime)
            ? `${porActivar.status === "pausada" ? "Está pausada y empieza" : "Iba a empezar"} el ${porActivar.startDate ? fechaDDMMAAAA(porActivar.startDate) : "día de inicio"}${porActivar.startTime ? ` a las ${porActivar.startTime.slice(0, 5)}` : ""}: si la activas ahora, empieza hoy y su fecha de inicio cambia a hoy. ${porActivar.status === "pausada" ? "Si prefieres esperar, déjala programada y se activará sola ese día." : "Si no haces nada, se activará sola ese día."}`
            : "Empezará a recibir aportes en cuanto la actives y aparecerá en Campañas para que la gente participe."}
        </p>
        {/* La pausada no se activa sola: aquí se programa para su fecha de inicio (vuelve a "aceptada"). */}
        {porActivar?.status === "pausada" && inicioEnElFuturo(porActivar.startDate, porActivar.startTime) && (
          <button
            type="button"
            className="mt-3 text-base font-semibold text-brand-600 underline underline-offset-2 hover:text-brand-800 disabled:opacity-50"
            disabled={cambiandoId === porActivar.id}
            onClick={() => {
              const campana = porActivar;
              void cambiarEstado(campana.id, "aceptada").then((ok) => {
                if (ok) setPorActivar((actual) => (actual?.id === campana.id ? null : actual));
              });
            }}
          >
            Dejarla programada para el {porActivar.startDate ? fechaDDMMAAAA(porActivar.startDate) : "día de inicio"}
          </button>
        )}
        {porActivar && cambioError[porActivar.id] && (
          <p role="alert" className="mt-3 text-error-700">{cambioError[porActivar.id]}</p>
        )}
      </VentanaDeConfirmacion>

      <VentanaDeConfirmacion
        abierto={porFinalizar !== null}
        titulo="¿Finalizar esta campaña?"
        textoConfirmar="Finalizar campaña"
        textoOcupado="Finalizando…"
        peligro
        ocupado={porFinalizar !== null && cambiandoId === porFinalizar.id}
        onCancelar={() => setPorFinalizar(null)}
        onConfirmar={() => {
          if (!porFinalizar) return;
          void cambiarEstado(porFinalizar.id, "finalizada").finally(() => setPorFinalizar(null));
        }}
      >
        {porFinalizar && <p className="mb-3 font-semibold text-system-900">{porFinalizar.name}</p>}
        <ul className="flex list-disc flex-col gap-1.5 pl-5">
          <li>Dejará de recibir aportes nuevos, ni de personas con cuenta ni por su enlace público.</li>
          <li>Dejará de aparecer en Campañas y en Explorar.</li>
          <li>La supervisión decidirá si sus aportes aprobados se publican en Datos abiertos.</li>
        </ul>
        <p className="mt-3">Para volver a abrirla tendrás que editarla y ponerle una fecha de cierre nueva.</p>
      </VentanaDeConfirmacion>

      <VentanaDeConfirmacion
        abierto={porEliminar !== null}
        titulo="¿Eliminar esta campaña?"
        textoConfirmar="Eliminar campaña"
        textoOcupado="Eliminando…"
        peligro
        ocupado={porEliminar !== null && cambiandoId === porEliminar.id}
        confirmarDeshabilitado={porEliminar !== null && !mismoNombre(nombreParaEliminar, porEliminar.name)}
        onCancelar={() => setPorEliminar(null)}
        onConfirmar={() => {
          if (!porEliminar) return;
          void eliminarCampana(porEliminar);
        }}
      >
        {porEliminar && <p className="mb-3 font-semibold text-system-900">{porEliminar.name}</p>}
        <p>Advertencia: la campaña se eliminará permanentemente y no se podrá recuperar.</p>
        {porEliminar && porEliminar.currentContributions > 0 && (
          <p className="mt-2 rounded border border-error-700 bg-error-50 p-2.5 text-error-700">
            Tiene {porEliminar.currentContributions} {porEliminar.currentContributions === 1 ? "aporte" : "aportes"} en revisión: se
            borrarán junto con sus archivos y quienes aportaron recibirán un aviso.
          </p>
        )}
        {/* Siempre se escribe el nombre para confirmar, tenga aportes o no (2026-10-31, a pedido del usuario). */}
        <label className="mt-3 block text-[15px] text-system-600">
          Para confirmar, escribe el nombre de la campaña:
          <input
            type="text"
            value={nombreParaEliminar}
            onChange={(e) => setNombreParaEliminar(e.target.value)}
            autoComplete="off"
            className="mt-1.5 w-full rounded border border-system-300 bg-white px-3 py-2 text-[15px] text-system-900 outline-none focus:border-brand-600"
          />
        </label>
        {porEliminar && cambioError[porEliminar.id] && (
          <p role="alert" className="mt-3 text-error-700">{cambioError[porEliminar.id]}</p>
        )}
      </VentanaDeConfirmacion>

    </div>
  );
}

/** En revisión o rechazada todavía no recibe aportes: sin acceso a la bandeja de aportes. */
function sinAportesTodavia(estado: string) {
  return estado === "en_revision" || estado === "rechazada";
}
