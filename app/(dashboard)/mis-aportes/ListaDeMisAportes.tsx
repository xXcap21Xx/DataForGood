"use client";

// Listado global de los aportes del usuario común, sin agruparlos por campaña. Lo monta ./page.tsx, que le pasa en
// `resumen` el bloque «Cómo calificaron tus aportes» (2026-11-12), armado en el servidor. Desde el 2026-11-28 (a pedido
// del usuario) los aportes van separados por estado en pestañas (ui/PestanasDeEstado; PESTANAS_DE_ESTADO): se ve una
// a la vez, con su número; la elegida queda en la URL (?estado=) y, sin ella, abre la primera que tiene aportes. Las
// pestañas reemplazan el filtro "Estado"; los demás filtros y el orden se aplican dentro de cada una.

import { ListadoDeAportes, SelectorDeVistaAportes, useVistaDeAportes } from "@/components/aportes/ListadoDeAportes";
import { useEffect, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import Button from "@/components/ui/Button";
import PestanasDeEstado, { guardarPestanaEnLaUrl, idDePestana } from "@/components/ui/PestanasDeEstado";
import SelectorDeOrden from "@/components/ui/SelectorDeOrden";
import PaginacionDeCampanas, { ELEMENTOS_POR_PAGINA } from "@/components/campanas/PaginacionDeCampanas";
import ButtonLink from "@/components/ui/ButtonLink";
import { EsqueletoDeFiltros, EsqueletoDeFilas, EsqueletoDeTarjetas } from "@/components/ui/Esqueletos";
import { BASE_PATH } from "@/lib/base-path";
import { useRecargaEnVivo } from "@/lib/en-vivo-cliente";
import type { Contribution, DataType } from "@/types";

const TIPOS: { value: DataType; label: string }[] = [
  { value: "texto", label: "Texto" }, { value: "foto", label: "Foto" }, { value: "video", label: "Video" },
  { value: "audio", label: "Audio" }, { value: "documento", label: "Archivo" },
];

type EstadoDePestana = "rechazado" | "pendiente" | "aceptado";

/** Pestañas, en el orden que pidió el usuario. "En revisión" junta pendiente y espera_final. */
const PESTANAS_DE_ESTADO: {
  estado: EstadoDePestana;
  /** Valor de ?estado= en la URL. */
  clave: string;
  titulo: string;
  descripcion: string;
  vacia: string;
}[] = [
  {
    estado: "rechazado",
    clave: "rechazados",
    titulo: "Rechazados",
    descripcion: "No se aceptaron. Abre cada uno para ver el motivo.",
    vacia: "No tienes aportes rechazados.",
  },
  {
    estado: "pendiente",
    clave: "en-revision",
    titulo: "En revisión",
    descripcion: "Esperan la decisión de quien creó la campaña o de su revisor.",
    vacia: "No tienes aportes en revisión.",
  },
  {
    estado: "aceptado",
    clave: "aceptados",
    titulo: "Aceptados",
    descripcion: "Ya cuentan para la meta de su campaña.",
    vacia: "Todavía no tienes aportes aceptados.",
  },
];

function pestanaDe(status: Contribution["status"]): EstadoDePestana {
  return status === "aceptado" ? "aceptado" : status === "rechazado" ? "rechazado" : "pendiente";
}

const ORDENES = [
  { value: "recientes", label: "Más recientes" }, { value: "antiguos", label: "Más antiguos" },
];

type CamposDeFiltrosProps = {
  tipo: string; campanaId: string; tematica: string;
  campanas: [string, string][]; tematicas: string[];
  onTipo: (value: string) => void; onCampana: (value: string) => void; onTematica: (value: string) => void;
};

function CamposDeFiltros({
  tipo, campanaId, tematica, campanas, tematicas,
  onTipo, onCampana, onTematica,
}: CamposDeFiltrosProps) {
  const clase = "min-h-[38px] w-full rounded border border-system-300 bg-white px-3 text-sm text-system-900 outline-none transition-colors focus:border-brand-600";
  return <>
    <label className="min-w-0 flex-1"><span className="sr-only">Tipo de dato</span><select aria-label="Tipo de dato" value={tipo} onChange={(event) => onTipo(event.target.value)} className={clase}><option value="">Tipo de dato: todos</option>{TIPOS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
    <label className="min-w-0 flex-1"><span className="sr-only">Campaña participada</span><select aria-label="Campaña participada" value={campanaId} onChange={(event) => onCampana(event.target.value)} className={clase}><option value="">Campaña: todas</option>{campanas.map(([id, nombre]) => <option key={id} value={id}>{nombre}</option>)}</select></label>
    <label className="min-w-0 flex-1"><span className="sr-only">Temática</span><select aria-label="Temática" value={tematica} onChange={(event) => onTematica(event.target.value)} className={clase}><option value="">Temática: todas</option>{tematicas.map((option) => <option key={option} value={option}>{option}</option>)}</select></label>
  </>;
}

export default function ListaDeMisAportes({ resumen }: { resumen?: ReactNode }) {
  const [items, setItems] = useState<Contribution[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const [tipo, setTipo] = useState("");
  const [campanaId, setCampanaId] = useState("");
  const [tematica, setTematica] = useState("");
  const parametros = useSearchParams();
  const [pestanaElegida, setPestanaElegida] = useState<EstadoDePestana | null>(
    () => PESTANAS_DE_ESTADO.find((p) => p.clave === parametros.get("estado"))?.estado ?? null,
  );
  const [orden, setOrden] = useState("recientes");
  const [pagina, setPagina] = useState(1);
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(false);
  const vistaCuadricula = useVistaDeAportes();
  const recarga = useRecargaEnVivo();

  useEffect(() => {
    let activo = true;
    async function cargar() {
      try {
        const response = await fetch(`${BASE_PATH}/api/aportes?mine=true`, { cache: "no-store" });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error ?? "No se pudieron cargar tus aportes");
        if (activo) setItems(Array.isArray(payload.data) ? payload.data as Contribution[] : []);
      } catch (cause) {
        if (activo) setError(cause instanceof Error ? cause.message : "No se pudieron cargar tus aportes");
      } finally {
        if (activo) setCargando(false);
      }
    }
    void cargar();
    return () => { activo = false; };
  }, [recarga]);

  const tematicas = Array.from(new Set(items.map((item) => item.campaignTematica).filter((tema): tema is string => Boolean(tema)))).sort((a, b) => a.localeCompare(b, "es"));
  const campanas = Array.from(new Map(items.map((item) => [item.campaignId, item.campaignName])).entries()).sort((a, b) => a[1].localeCompare(b[1], "es"));
  const filtrados = items.filter((item) => {
    return (!tipo || item.fileType === tipo) && (!campanaId || item.campaignId === campanaId) && (!tematica || item.campaignTematica === tematica);
  }).sort((a, b) => orden === "antiguos" ? new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime() : new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());
  const hayFiltros = Boolean(tipo || campanaId || tematica || orden !== "recientes");
  const porPestana = Object.fromEntries(
    PESTANAS_DE_ESTADO.map((p) => [p.estado, filtrados.filter((item) => pestanaDe(item.status) === p.estado)]),
  ) as Record<EstadoDePestana, Contribution[]>;
  // Sin ?estado=, la primera pestaña que tiene aportes (sin filtros, para que no salte al filtrar).
  const pestana =
    pestanaElegida ??
    PESTANAS_DE_ESTADO.find((p) => items.some((item) => pestanaDe(item.status) === p.estado))?.estado ??
    PESTANAS_DE_ESTADO[0].estado;
  const actual = PESTANAS_DE_ESTADO.find((p) => p.estado === pestana)!;
  const aportesDePestana = porPestana[pestana];
  const paginaActual = Math.min(pagina, Math.max(1, Math.ceil(aportesDePestana.length / ELEMENTOS_POR_PAGINA)));
  const aportesPaginados = aportesDePestana.slice((paginaActual - 1) * ELEMENTOS_POR_PAGINA, paginaActual * ELEMENTOS_POR_PAGINA);

  function cambiarOrden(valor: string) {
    setOrden(valor);
    setPagina(1);
  }

  function limpiarFiltros() {
    setTipo(""); setCampanaId(""); setTematica(""); setOrden("recientes"); setPagina(1);
  }

  function elegirPestana(clave: string) {
    const elegida = PESTANAS_DE_ESTADO.find((p) => p.clave === clave);
    if (!elegida) return;
    setPestanaElegida(elegida.estado);
    setPagina(1);
    guardarPestanaEnLaUrl(clave);
  }

  const propsDeFiltros = {
    tipo, campanaId, tematica, campanas, tematicas,
    onTipo: (valor: string) => { setTipo(valor); setPagina(1); },
    onCampana: (valor: string) => { setCampanaId(valor); setPagina(1); },
    onTematica: (valor: string) => { setTematica(valor); setPagina(1); },
  };


  return <div>
    <div className="mb-6 flex items-start justify-between gap-4 max-md:mb-4 max-md:gap-3">
      <div><h1 className="text-2xl font-extrabold text-system-900 max-md:text-xl">Mis aportes</h1><p className="mt-1 text-[13px] text-system-600">Todos tus aportes, en pestañas por estado (rechazados, en revisión y aceptados), con filtros por tipo de dato, campaña y temática.</p></div>
      <ButtonLink href="/campanas" variant="primary" size="sm" className="whitespace-nowrap max-md:px-2.5 max-md:py-1.5 max-md:text-[11.5px]">Explorar campañas</ButtonLink>
    </div>

    {resumen && <div className="mb-6 max-md:mb-4">{resumen}</div>}

    <h2 className="mb-4 mt-8 text-lg font-extrabold text-system-900 max-md:mt-6">Aportes</h2>

    {error ? <p className="rounded-lg bg-error-50 p-4 text-sm text-error-700">{error}</p> : cargando ? (
      // Esqueleto de filtros y aportes, en la vista elegida (2026-11-13, a pedido del usuario: el 2026-10-31 se había
      // cambiado por el texto "Cargando tus aportes…"). Sin texto, tampoco para el lector de pantalla (decisión del
      // usuario el mismo día, a diferencia de los demás esqueletos): es solo decorativo.
      <div aria-hidden="true">
        <EsqueletoDeFiltros cantidad={3} />
        {vistaCuadricula ? <EsqueletoDeTarjetas cantidad={8} columnas={4} /> : <EsqueletoDeFilas cantidad={8} />}
      </div>
    ) :items.length === 0 ? <p className="rounded-lg border border-dashed border-system-300 p-6 text-sm text-system-600">Todavía no has enviado aportes. Explora una campaña para empezar a participar.</p> : <>
      <PestanasDeEstado
        etiqueta="Estado de tus aportes"
        idPanel="panel-de-mis-aportes"
        elegida={actual.clave}
        onElegir={elegirPestana}
        pestanas={PESTANAS_DE_ESTADO.map((p) => ({ clave: p.clave, titulo: p.titulo, cantidad: porPestana[p.estado].length }))}
      />

      <div className="mb-3 hidden lg:block">
        <div className="mb-2 flex items-center justify-end gap-2"><div className="flex w-40"><SelectorDeOrden valor={orden} onCambiar={cambiarOrden} opciones={ORDENES} /></div><SelectorDeVistaAportes /></div>
        <div className="flex flex-wrap items-center gap-2.5"><CamposDeFiltros {...propsDeFiltros} /></div>
        {hayFiltros && <div className="mt-2 flex items-center justify-between gap-3"><p className="text-[12px] text-system-500">{filtrados.length} de {items.length} aportes</p><Button size="sm" onClick={limpiarFiltros}>Limpiar filtros</Button></div>}
      </div>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 lg:hidden"><Button type="button" size="sm" onClick={() => setFiltrosAbiertos(true)} aria-haspopup="dialog" aria-expanded={filtrosAbiertos}><svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 6h16M7 12h10M10 18h4" strokeLinecap="round" /></svg>Filtros{hayFiltros ? ` (${filtrados.length})` : ""}</Button><div className="flex items-center gap-2"><div className="flex w-36 sm:w-40"><SelectorDeOrden valor={orden} onCambiar={cambiarOrden} opciones={ORDENES} /></div><SelectorDeVistaAportes /></div></div>


      {filtrosAbiertos && <div className="fixed inset-0 z-50 flex items-end bg-system-900/40 p-3 lg:hidden" role="dialog" aria-modal="true" aria-labelledby="titulo-filtros"><div className="max-h-[90vh] w-full overflow-y-auto rounded-xl bg-white p-4 shadow-xl"><div className="mb-4 flex items-center justify-between gap-3"><h2 id="titulo-filtros" className="text-base font-extrabold text-system-900">Filtrar mis aportes</h2><button type="button" onClick={() => setFiltrosAbiertos(false)} className="rounded-full p-2 text-xl leading-none text-system-600 hover:bg-system-100" aria-label="Cerrar filtros">×</button></div><div className="flex flex-col gap-2.5"><CamposDeFiltros {...propsDeFiltros} /></div><div className="mt-5 flex items-center justify-between gap-3 border-t border-system-200 pt-4"><p className="text-[12px] text-system-500">{hayFiltros ? `${filtrados.length} de ${items.length} aportes` : "Sin filtros"}</p><div className="flex gap-2"><Button size="sm" onClick={limpiarFiltros}>Limpiar</Button><Button variant="primary" size="sm" onClick={() => setFiltrosAbiertos(false)}>Aplicar</Button></div></div></div></div>}

      <div role="tabpanel" id="panel-de-mis-aportes" aria-labelledby={idDePestana(actual.clave)}>
        <div className="mb-3">
          <p className="min-w-0 text-[12.5px] text-system-600">{actual.descripcion}</p>
        </div>
        {aportesDePestana.length > 0 ? <><ListadoDeAportes items={aportesPaginados} /><PaginacionDeCampanas pagina={paginaActual} total={aportesDePestana.length} alCambiar={setPagina} nombre="mis aportes" /></> : (
          <p className="rounded-lg border border-dashed border-system-300 p-6 text-sm text-system-600">
            {tipo || campanaId || tematica ? "Ninguno de este estado coincide con los filtros." : actual.vacia}
          </p>
        )}
      </div>
    </>}
  </div>;
}
