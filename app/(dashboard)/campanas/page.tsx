"use client";

// Pantalla /campanas: campañas activas para participar. Componente cliente. Datos: GET /api/campanas y
// GET /api/auth/sesion; arriba, "Campañas para ti" como en /inicio (GET /api/campanas?paraTi=true,
// components/campanas/CampanasParaTi; 2026-10-27). Mientras llegan, tarjetas esqueleto (cards/CampaignCardSkeleton).
// Filtros (2026-10-31, a pedido del usuario): solo la barra de /sistema/campanas (campanas/BarraDeFiltros):
// "Mostrar" (todas, favoritas, tu localidad o cerca de ti), búsqueda, temática (las de tus intereses primero),
// subtemática, tipo de dato y orden; sin vigencia.
// "Campañas para ti" usa la misma barra con filtros independientes y orden inicial por fecha.
// Tres pestañas independientes: favoritas, para ti y todas, con ocho tarjetas por página.
// La sección pide todas las recomendadas (?paraTi=true&todas=true) y muestra todas las coincidencias.
// "Campañas favoritas" (antes "Guardadas"): pestaña sin filtros, con estado vacío si no hay favoritas.
// Aviso de temáticas (2026-11-02, a pedido del usuario): si la persona no tiene temáticas de interés (las
// omitió al crear su cuenta), sale el recuadro campanas/AvisoSinTematicas (mismo estilo que el de ubicación),
// que la lleva a "Mis intereses" de /cuenta; "Ahora no" lo oculta hasta recargar o volver a entrar. Desde el
// 2026-11-10 fue arriba de todo, antes de "Campañas favoritas"; desde el 2026-11-13 (a pedido del usuario) va, junto con
// el de ubicación, justo debajo del título de "Campañas para ti" (prop `avisos` de campanas/CampanasParaTi).
// Ubicación real (2026-10-31; lib/ubicacion/): si la persona activó "Usar mi ubicación"
// (components/campanas/AvisoDeUbicacion), "Tu localidad" pasa a "Cerca de ti": su municipio detectado (GET
// /api/ubicacion), todo su estado y todo el país, y la lista abre así. Sin zona, sigue el estado del perfil.

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import AvisoDeUbicacion from "@/components/campanas/AvisoDeUbicacion";
import { EVENTO_ZONA, type ZonaDetectada } from "@/lib/ubicacion/en-el-navegador";
import CampaignCard from "@/components/cards/CampaignCard";
import CampaignCardSkeleton from "@/components/cards/CampaignCardSkeleton";
import BarraDeFiltros, { type ValoresDeFiltros } from "@/components/campanas/BarraDeFiltros";
import OrdenDeCampanas from "@/components/campanas/OrdenDeCampanas";
import CampanasParaTi from "@/components/campanas/CampanasParaTi";
import type { CampanaParaTi } from "@/lib/usuarios/inicio";
import Button from "@/components/ui/Button";
import AvisoSinTematicas from "@/components/campanas/AvisoSinTematicas";
import type { Campaign } from "@/types";
import { BASE_PATH } from "@/lib/base-path";
import { FILTROS_VACIOS, conFiltro, filtrarCampanas, type FiltrosLocales } from "@/lib/campanas/filtro-local";
import { mensajeSinTiposDeDato } from "@/lib/campanas/sistema-opciones";
import { claveDeTematica } from "@/lib/tematicas/analizar";
import { useRecargaEnVivo } from "@/lib/en-vivo-cliente";
import BotonCrearCampana from "@/components/campanas/BotonCrearCampana";
import Paginacion, { CAMPANAS_POR_PAGINA } from "@/components/campanas/PaginacionDeCampanas";

// Qué lista se muestra (select "Mostrar"): todas, las favoritas o las de su localidad / cerca de ti.
const TODAS = "";
const TU_LOCALIDAD = "localidad";
// Tarjetas esqueleto mientras cargan: dos filas en escritorio (hasta 4 columnas), suficientes en móvil.
const TARJETAS_DE_CARGA = 8;
const POR_PAGINA = CAMPANAS_POR_PAGINA;
type Pestana = "favoritas" | "paraTi" | "todas";
// Subtítulo de las secciones (Campañas favoritas y Todas las campañas; 2026-11-13). El de "Campañas para ti" lo pinta
// CampanasParaTi con su prop `descripcion`, con las mismas clases.
const CLASE_DE_SUBTITULO = "mt-1 max-w-2xl text-[13px] text-system-600 max-md:text-[12px] max-md:leading-5";
const CLAVE_VISTA_CAMPANAS = "dfg:campanas:vista";
const EVENTO_VISTA_CAMPANAS = "dfg:campanas:vista-cambio";
let vistaCampanasEnMemoria = true;

function leerVistaDeCampanas(): boolean {
  try {
    return window.localStorage.getItem(CLAVE_VISTA_CAMPANAS) !== "lista";
  } catch {
    return vistaCampanasEnMemoria;
  }
}

function suscribirVistaDeCampanas(alCambiar: () => void): () => void {
  const alCambiarVista = () => alCambiar();
  window.addEventListener("storage", alCambiarVista);
  window.addEventListener(EVENTO_VISTA_CAMPANAS, alCambiarVista);
  return () => {
    window.removeEventListener("storage", alCambiarVista);
    window.removeEventListener(EVENTO_VISTA_CAMPANAS, alCambiarVista);
  };
}

function guardarVistaDeCampanas(vistaCuadricula: boolean): void {
  vistaCampanasEnMemoria = vistaCuadricula;
  try {
    window.localStorage.setItem(CLAVE_VISTA_CAMPANAS, vistaCuadricula ? "cuadricula" : "lista");
  } catch {
    // Si el navegador bloquea el almacenamiento, la selección dura mientras la página siga abierta.
  }
  window.dispatchEvent(new Event(EVENTO_VISTA_CAMPANAS));
}

/**
 * Qué lista quedó vacía, para el aviso de tipo de dato (2026-11-25, a pedido del usuario: antes decía "No hay
 * campañas con ese tipo de dato" aunque sí las hubiera fuera de la temática, las favoritas o la localidad elegidas).
 * P. ej. "campañas favoritas de Tecnología en #Robótica cerca de ti que coincidan con «robot»".
 */
function describirLista(
  base: string,
  d: { favoritas?: boolean; tematica?: string; etiqueta?: string; lugar?: string; q?: string },
): string {
  let texto = d.favoritas ? `${base} favoritas` : base;
  if (d.tematica) texto += ` de ${d.tematica}`;
  if (d.tematica && d.etiqueta) texto += ` en #${d.etiqueta}`;
  if (d.lugar) texto += ` ${d.lugar}`;
  const q = d.q?.trim();
  if (q) texto += ` que coincidan con «${q}»`;
  return texto;
}

/** "Estado de México" y "estado de mexico" cuentan como el mismo estado. */
function normalizarEstado(valor: string | null | undefined): string {
  return (valor ?? "").normalize("NFD").replace(/\p{Diacritic}/gu, "").trim().toLowerCase();
}

function etiquetasAprobadasPorTema(campanas: Campaign[]) {
  const porTema = new Map<string, Set<string>>();
  for (const c of campanas) {
    if (!c.tag) continue;
    const nombres = porTema.get(c.tag) ?? new Set<string>();
    for (const e of c.etiquetas ?? []) if (!e.pendiente) nombres.add(e.nombre);
    porTema.set(c.tag, nombres);
  }
  return Object.fromEntries([...porTema].map(([tema, nombres]) => [tema, [...nombres].sort((a, b) => a.localeCompare(b, "es"))]));
}

function BotonCambiarVista({ vistaCuadricula, onCambiar, className = "" }: { vistaCuadricula: boolean; onCambiar: (vistaCuadricula: boolean) => void; className?: string }) {
  return (
    <div role="group" aria-label="Cambiar vista de campañas" className={`relative flex shrink-0 gap-0 overflow-hidden rounded-lg border border-system-300 bg-system-100 p-1 ${className}`}>
      <span aria-hidden="true" className={`pointer-events-none absolute left-[3px] top-[3px] z-0 h-8 w-8 rounded-md bg-brand-600 shadow-inner transition-transform duration-200 ease-out motion-reduce:transition-none ${vistaCuadricula ? "translate-x-full" : "translate-x-0"}`} />
      <Button type="button" size="sm" className={`!relative !z-10 !size-8 !rounded-md !border-transparent !bg-transparent !p-0 ${!vistaCuadricula ? "!text-white" : "!text-system-600 hover:!bg-white"}`} onClick={() => onCambiar(false)} aria-label="Vista de lista" aria-pressed={!vistaCuadricula} title="Vista de lista">
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </Button>
      <Button type="button" size="sm" className={`!relative !z-10 !size-8 !rounded-md !border-transparent !bg-transparent !p-0 ${vistaCuadricula ? "!text-white" : "!text-system-600 hover:!bg-white"}`} onClick={() => onCambiar(true)} aria-label="Vista cuadriculada" aria-pressed={vistaCuadricula} title="Vista cuadriculada">
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3 w-3" fill="currentColor"><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><rect x="14" y="14" width="6" height="6" rx="1" /></svg>
      </Button>
    </div>
  );
}

export default function CampanasPage() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  // "Campañas para ti" (2026-10-27): las mismas de /inicio, arriba de los filtros.
  const [paraTi, setParaTi] = useState<CampanaParaTi[]>([]);
  const [pestanaActiva, setPestanaActiva] = useState<Pestana>("todas");
  const [paginas, setPaginas] = useState<Record<Pestana, number>>({ favoritas: 1, paraTi: 1, todas: 1 });
  const cambiarPagina = (pestana: Pestana, pagina: number) => setPaginas((actual) => ({ ...actual, [pestana]: pagina }));
  const [seleccionParaTi, setFiltrosParaTi] = useState<ValoresDeFiltros>({
    ...FILTROS_VACIOS, vista: TODAS,
  });
  const vistaCuadricula = useSyncExternalStore(suscribirVistaDeCampanas, leerVistaDeCampanas, () => true);
  const [vista, setVista] = useState(TODAS);
  // Temática elegida ("" = todas) y su subtemática (2026-10-27; "" = todas). Otra temática quita la subtemática.
  const [temaActivo, setTemaActivo] = useState("");
  const [etiquetaActiva, setEtiquetaActiva] = useState("");
  // Zona detectada por GPS (null: no la compartió). Al conocerla, la lista abre en "Cerca de ti" si la
  // persona todavía no eligió qué mostrar.
  const [zona, setZona] = useState<ZonaDetectada | null>(null);
  const eligioVista = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  // Estado declarado en el perfil (Mi cuenta); vacío si no lo ha indicado.
  const [miEstado, setMiEstado] = useState("");
  // Intereses del perfil (por clave, sin acentos): sus temáticas van primero en el select.
  const [misIntereses, setMisIntereses] = useState<Set<string>>(new Set());
  const [busqueda, setBusqueda] = useState<FiltrosLocales>(FILTROS_VACIOS);
  // Tipos de dato elegidos, separados por comas (2026-11-03: uno o varios); "" = todos. Se conserva al cambiar de temática.
  const [tipoActivo, setTipoActivo] = useState("");
  // Aviso "Agrega tus temáticas" (2026-11-02): sin temáticas de interés en el perfil.
  const [sinTematicas, setSinTematicas] = useState(false);
  // Vuelve a leer cuando algo cambia en la base (actualización en vivo).
  const recarga = useRecargaEnVivo();
  useEffect(() => {
    async function cargarCampanas() {
      try {
        const [response, sesionRes, paraTiRes, zonaRes] = await Promise.all([
          fetch(`${BASE_PATH}/api/campanas`, { cache: "no-store" }),
          fetch(`${BASE_PATH}/api/auth/sesion`, { cache: "no-store" }),
          fetch(`${BASE_PATH}/api/campanas?paraTi=true&todas=true`, { cache: "no-store" }),
          fetch(`${BASE_PATH}/api/ubicacion`, { cache: "no-store" }),
        ]);
        const zonaBody = await zonaRes.json().catch(() => ({}));
        const zonaGuardada = zonaRes.ok && zonaBody.zona ? (zonaBody.zona as ZonaDetectada) : null;
        setZona(zonaGuardada);
        if (zonaGuardada && !eligioVista.current) setVista(TU_LOCALIDAD);
        // Si falla, la sección no sale; la lista sigue.
        const paraTiBody = await paraTiRes.json().catch(() => ({}));
        setParaTi(paraTiRes.ok && Array.isArray(paraTiBody.data) ? (paraTiBody.data as CampanaParaTi[]) : []);
        const sesion = await sesionRes.json().catch(() => ({}));
        if (sesionRes.ok) {
          setMiEstado(String(sesion.data?.state ?? "").trim());
          const intereses: unknown = sesion.data?.intereses;
          if (Array.isArray(intereses)) setMisIntereses(new Set(intereses.map((t) => claveDeTematica(String(t)))));
          setSinTematicas(Array.isArray(intereses) && intereses.length === 0);
        }
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error ?? "No se pudieron cargar las campañas");
        const todas = Array.isArray(payload.data) ? (payload.data as Campaign[]) : [];
        // Solo activas: las pausadas salieron de 2026-10-24 a 2026-11-03 y se quitaron a pedido del usuario.
        setCampaigns(todas.filter((campaign) => campaign.status === "activa"));
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "No se pudieron cargar las campañas");
      } finally {
        setCargando(false);
      }
    }
    void cargarCampanas();
  }, [recarga]);

  // La zona cambia sola (DetectorDeUbicacion) o con el aviso: se pone al día sin recargar.
  useEffect(() => {
    const alCambiar = (evento: Event) => {
      const nueva = (evento as CustomEvent<ZonaDetectada | null>).detail ?? null;
      setZona(nueva);
      // Si la lista la puso la zona (la persona no eligió otra), sigue a la zona: con ella "Cerca de ti",
      // sin ella "Todas".
      if (!eligioVista.current) setVista(nueva ? TU_LOCALIDAD : TODAS);
    };
    window.addEventListener(EVENTO_ZONA, alCambiar);
    return () => window.removeEventListener(EVENTO_ZONA, alCambiar);
  }, []);

  // Con zona detectada: su municipio, todo su estado y todo el país. Sin ella: el estado del perfil.
  const deMiLocalidad = (lista: Campaign[]) =>
    zona
      ? lista.filter(
          (c) =>
            c.todoElPais ||
            (normalizarEstado(c.locationState) === normalizarEstado(zona.estado) &&
              (!c.locationCity || normalizarEstado(c.locationCity) === normalizarEstado(zona.municipio)))
        )
      : miEstado
        ? lista.filter((c) => c.todoElPais || normalizarEstado(c.locationState) === normalizarEstado(miEstado))
        : [];
  const enMiEstado = deMiLocalidad(campaigns);
  const lugarDelFiltro = zona ? `${zona.municipio}, ${zona.estado}` : miEstado;
  // Cómo se nombra la localidad en el aviso de tipo de dato.
  const lugarDelAviso = zona ? "cerca de ti" : miEstado ? `en ${miEstado}` : "";
  const favoritas = campaigns.filter((c) => c.isSaved);

  const vistas = [
    { valor: TODAS, etiqueta: "Mostrar: todas" },
    {
      valor: TU_LOCALIDAD,
      etiqueta: zona
        ? `Cerca de ti: ${zona.municipio}`
        : miEstado
          ? `Tu localidad: ${miEstado}`
          : "Tu localidad",
    },
  ];

  const porVista = vista === TU_LOCALIDAD ? enMiEstado : campaigns;

  const esDeMisIntereses = (tema: string) => misIntereses.has(claveDeTematica(tema));

  // Temáticas de las campañas (así nunca aparece una opción sin resultados): primero las de los
  // intereses de la persona, luego de la más frecuente a la menos.
  const temasConCampanas = Array.from(
    campaigns.reduce((conteo, c) => (c.tag ? conteo.set(c.tag, (conteo.get(c.tag) ?? 0) + 1) : conteo), new Map<string, number>())
  ).sort(
    (a, b) =>
      Number(esDeMisIntereses(b[0])) - Number(esDeMisIntereses(a[0])) || b[1] - a[1] || a[0].localeCompare(b[0], "es")
  );

  const porTema = temaActivo ? porVista.filter((c) => c.tag === temaActivo) : porVista;
  const porEtiqueta =
    temaActivo && etiquetaActiva ? porTema.filter((c) => (c.etiquetas ?? []).some((e) => e.nombre === etiquetaActiva)) : porTema;

  const buscando = tipoActivo !== "" || busqueda.q.trim() !== "" || busqueda.orden !== "";
  const filtered = filtrarCampanas(porEtiqueta, { ...busqueda, tipo: tipoActivo }, (c) => c.tag, "alguno");
  // Las que quedarían sin el filtro de tipo: si hay y con él no, el aviso dice que es por el tipo (2026-11-24).
  const sinFiltroDeTipo = filtered.length === 0 && tipoActivo ? filtrarCampanas(porEtiqueta, { ...busqueda, tipo: "" }, (c) => c.tag) : [];
  const porId = new Map(campaigns.map((c) => [String(c.id), c]));
  const recomendacionPorId = new Map(paraTi.map((p) => [p.id, p]));
  const idsDeMiLocalidad = new Set(enMiEstado.map((c) => String(c.id)));
  // /api/campanas ya viene por fecha de creación descendente para el orden "Más recientes".
  const recomendadas = campaigns.filter((c) =>
    recomendacionPorId.has(c.id) && (esDeMisIntereses(c.tag) || idsDeMiLocalidad.has(c.id))
  );
  const recomendadasLocales = recomendadas.filter((c) => idsDeMiLocalidad.has(c.id));
  const filtrosParaTi = lugarDelFiltro ? seleccionParaTi : { ...seleccionParaTi, vista: TODAS };
  const deLaVistaParaTi = filtrosParaTi.vista === TU_LOCALIDAD ? recomendadasLocales : recomendadas;
  const coincidencias = filtrarCampanas(deLaVistaParaTi, filtrosParaTi, (c) => c.tag, "alguno");
  const paraTiVisibles = coincidencias.map((c) => recomendacionPorId.get(c.id)!);
  const paginaDe = (pestana: Pestana, total: number) => Math.min(paginas[pestana], Math.max(1, Math.ceil(total / POR_PAGINA)));
  const paginaFavoritas = paginaDe("favoritas", favoritas.length);
  const paginaParaTi = paginaDe("paraTi", paraTiVisibles.length);
  const paginaTodas = paginaDe("todas", filtered.length);
  const favoritasPaginadas = favoritas.slice((paginaFavoritas - 1) * POR_PAGINA, paginaFavoritas * POR_PAGINA);
  const paraTiPaginadas = paraTiVisibles.slice((paginaParaTi - 1) * POR_PAGINA, paginaParaTi * POR_PAGINA);
  const todasPaginadas = filtered.slice((paginaTodas - 1) * POR_PAGINA, paginaTodas * POR_PAGINA);
  const sinResultadosPorTipo = coincidencias.length === 0 && filtrosParaTi.tipo &&
    filtrarCampanas(deLaVistaParaTi, { ...filtrosParaTi, tipo: "" }, (c) => c.tag).length > 0;
  // Ofrecer todas las temáticas de las recomendaciones, también las que llegan por ubicación.
  // Las elegidas en el perfil aparecen primero.
  const temasParaTi = [...new Set(recomendadas.map((c) => c.tag).filter(Boolean))].sort(
    (a, b) => Number(esDeMisIntereses(b)) - Number(esDeMisIntereses(a)) || a.localeCompare(b, "es")
  );
  const vistasParaTi = [
    { valor: TODAS, etiqueta: "Mostrar: todas" },
    ...(lugarDelFiltro ? [{ valor: TU_LOCALIDAD, etiqueta: `${zona ? "Cerca de ti" : "Tu localidad"}: ${lugarDelFiltro}` }] : []),
  ];
  const conParaTi = misIntereses.size > 0 || Boolean(lugarDelFiltro);
  // Los dos avisos van juntos justo debajo del título de "Campañas para ti" (2026-11-13, a pedido del usuario).
  // Antes: el de temáticas arriba de todo, antes de "Campañas favoritas" (2026-11-10), y el de ubicación debajo del
  // título solo si la sección no tenía qué mostrar; si no, después de ella.
  const avisoSinTematicas = (
    <AvisoSinTematicas sinTematicas={sinTematicas}>
      <p>
        Aún no eliges temáticas de interés. Agrégalas para mostrarte primero las campañas que te interesan y
        avisarte cuando se abra una nueva.
      </p>
    </AvisoSinTematicas>
  );
  const avisoDeUbicacion = <AvisoDeUbicacion zona={zona} />;

  function cambiarBusqueda(clave: keyof ValoresDeFiltros, valor: string) {
    cambiarPagina("todas", 1);
    if (clave === "q" || clave === "orden") setBusqueda((actual) => ({ ...actual, [clave]: valor }));
    else if (clave === "vista") {
      eligioVista.current = true;
      setVista(valor);
    } else if (clave === "tematica") {
      setTemaActivo(valor);
      setEtiquetaActiva("");
    } else if (clave === "etiqueta") setEtiquetaActiva(valor);
    else if (clave === "tipo") setTipoActivo(valor);
  }

  return (
    <div>
      <div className="mb-6 flex items-start justify-between gap-4 max-md:mb-4 max-md:gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-system-900 max-md:text-xl max-md:leading-tight">Campañas disponibles</h1>
          {/* Descripción (2026-11-13, a pedido del usuario; antes "Descubre proyectos con impacto social cerca de ti.").
              max-w-2xl: en escritorio no se estira de lado a lado; el ancho de móvil quedó como estaba (Gerard). */}
          <p className="mt-1 max-w-2xl text-[13px] text-system-600 max-md:max-w-[220px] max-md:text-[12px] max-md:leading-5">
            Explora las campañas activas y elige en cuáles participar con fotos, videos, audios, archivos o texto.
          </p>
        </div>
        <div className="shrink-0">
          <BotonCrearCampana variant="primary" size="sm" className="whitespace-nowrap max-md:max-w-[126px] max-md:px-2.5 max-md:py-1.5 max-md:text-[11.5px] max-md:leading-4">
            Crear campaña
          </BotonCrearCampana>
        </div>
      </div>

      <div role="tablist" aria-label="Secciones de campañas" className="mb-6 flex gap-5 overflow-x-auto border-b border-system-200">
        {([
          ["favoritas", "Campañas favoritas", favoritas.length],
          ["paraTi", "Campañas para ti", paraTiVisibles.length],
          ["todas", "Todas las campañas", filtered.length],
        ] as const).map(([clave, titulo, cantidad]) => (
          <button key={clave} id={`pestana-${clave}`} type="button" role="tab" aria-selected={pestanaActiva === clave} aria-controls={`panel-${clave}`} disabled={(cargando || Boolean(error)) && clave !== "todas"} onClick={() => setPestanaActiva(clave)} className={`shrink-0 border-b-2 px-1 pb-3 text-[14px] font-semibold disabled:opacity-50 ${pestanaActiva === clave ? "border-brand-600 text-brand-700" : "border-transparent text-system-600 hover:text-system-900"}`}>
            {titulo} <span className="ml-1 text-[12px]">({cantidad})</span>
          </button>
        ))}
      </div>

      {pestanaActiva === "favoritas" && (
        <div id="panel-favoritas" role="tabpanel" aria-labelledby="pestana-favoritas">
          <section aria-labelledby="campanas-favoritas" className="mb-6 max-md:mb-5">
            <div className="mb-3">
              <h2 id="campanas-favoritas" className="text-lg font-extrabold text-system-900">
                Campañas favoritas
              </h2>
              {/* Subtítulos de las secciones (2026-11-13, a pedido del usuario), como el de "Campañas disponibles". */}
              <p className={CLASE_DE_SUBTITULO}>
                Las campañas activas que marcaste con la estrella, para tenerlas a la mano y volver a participar.
              </p>
            </div>
            <div className="mb-2 flex justify-end">
              <BotonCambiarVista vistaCuadricula={vistaCuadricula} onCambiar={guardarVistaDeCampanas} />
            </div>
            {favoritas.length === 0 && !cargando ? <p className="text-sm text-system-600">Aún no tienes campañas favoritas.</p> : null}
            <div className={vistaCuadricula ? "grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4" : "grid grid-cols-1 auto-rows-fr gap-3"}>
              {favoritasPaginadas.map((campaign) => (
                <CampaignCard key={campaign.id} campaign={campaign} compact={!vistaCuadricula} mobileCompact={vistaCuadricula} hrefAlAbrir={`/campanas/${campaign.id}`} />
              ))}
            </div>
            <Paginacion pagina={paginaFavoritas} total={favoritas.length} alCambiar={(pagina) => cambiarPagina("favoritas", pagina)} nombre="campañas favoritas" />
          </section>
        </div>
      )}

      {pestanaActiva === "paraTi" && !cargando && !error && (
        <div id="panel-paraTi" role="tabpanel" aria-labelledby="pestana-paraTi">
        <CampanasParaTi
          id="campanas-para-ti"
          campanas={conParaTi ? paraTiPaginadas : []}
          descripcion="Campañas activas de tus temáticas de interés o de tu zona."
          avisos={
            <>
              {avisoSinTematicas}
              {avisoDeUbicacion}
            </>
          }
          filtros={
            <>
              <div className="mb-2 flex items-center justify-end gap-2">
                {conParaTi && recomendadas.length > 0 && <OrdenDeCampanas valor={filtrosParaTi.orden} onCambiar={(valor) => { setFiltrosParaTi((actual) => conFiltro(actual, "orden", valor)); cambiarPagina("paraTi", 1); }} />}
                <BotonCambiarVista vistaCuadricula={vistaCuadricula} onCambiar={guardarVistaDeCampanas} />
              </div>
              {conParaTi && recomendadas.length > 0 ? (
              <BarraDeFiltros
                valores={filtrosParaTi}
                vistas={vistasParaTi}
                tematicas={temasParaTi}
                textoSinTematica="Cualquier temática"
                etiquetasPorTematica={etiquetasAprobadasPorTema(recomendadas)}
                onCambiar={(clave, valor) => { setFiltrosParaTi((actual) => conFiltro(actual, clave, valor)); cambiarPagina("paraTi", 1); }}
                ordenRedondeado
                ordenFuera
                colapsableEnMovil
              />
              ) : null}
            </>
          }
          vacio={
            !conParaTi ? (
              // Sin temáticas ni ubicación: el título sigue y debajo quedan solo los avisos (2026-11-04; desde el
              // 2026-11-13 los dos van en `avisos`).
              null
            ) : recomendadas.length > 0 ? (
              <p className="text-sm text-system-600">
                {sinResultadosPorTipo
                  ? mensajeSinTiposDeDato(
                      filtrosParaTi.tipo,
                      describirLista("campañas para ti", {
                        tematica: filtrosParaTi.tematica,
                        etiqueta: filtrosParaTi.etiqueta,
                        lugar: filtrosParaTi.vista === TU_LOCALIDAD ? lugarDelAviso : "",
                        q: filtrosParaTi.q,
                      }),
                      "alguno",
                    )
                  : "Ninguna campaña recomendada para ti coincide con estos filtros."}
              </p>
            ) : (
              <p className="text-sm text-system-600">Por ahora no hay campañas activas de tus temáticas de interés ni de tu zona.</p>
            )
          }
          vistaCuadricula={vistaCuadricula}
          cuatroColumnas
          renderTarjeta={(c) => {
            const campaign = porId.get(String(c.id));
            return campaign ? (
              <CampaignCard
                campaign={campaign}
                mostrarCierre={filtrosParaTi.orden === "vence"}
                compact={!vistaCuadricula}
                mobileCompact={vistaCuadricula}
                hrefAlAbrir={`/campanas/${campaign.id}`}
              />
            ) : null;
          }}
          paginacion={<Paginacion pagina={paginaParaTi} total={paraTiVisibles.length} alCambiar={(pagina) => cambiarPagina("paraTi", pagina)} nombre="campañas para ti" />}
        />
        </div>
      )}

      {pestanaActiva === "todas" && <div id="panel-todas" role="tabpanel" aria-labelledby="pestana-todas">
      <div className="mb-3">
        <h2 id="todas-las-campanas" className="text-lg font-extrabold text-system-900">
          Todas las campañas
        </h2>
        <p className={CLASE_DE_SUBTITULO}>
          Todas las campañas activas de la plataforma. Con la barra de abajo puedes buscarlas, mostrar las de tu localidad,
          filtrarlas por temática, subtemática o tipo de dato y ordenarlas.
        </p>
      </div>

      <div className="mb-2 flex items-center justify-end gap-2">
        <OrdenDeCampanas valor={busqueda.orden} onCambiar={(valor) => cambiarBusqueda("orden", valor)} />
        <BotonCambiarVista vistaCuadricula={vistaCuadricula} onCambiar={guardarVistaDeCampanas} />
      </div>
      {!cargando && !error && (
        <BarraDeFiltros
          ordenRedondeado
          ordenFuera
          valores={{ vista, q: busqueda.q, orden: busqueda.orden, tematica: temaActivo, etiqueta: etiquetaActiva, tipo: tipoActivo }}
          vistas={vistas}
          tematicas={temasConCampanas.map(([tema]) => tema)}
          etiquetasPorTematica={etiquetasAprobadasPorTema(campaigns)}
          onCambiar={cambiarBusqueda}
          colapsableEnMovil
        />
      )}

      {error ? (
        <p className="rounded-lg bg-error-50 p-4 text-sm text-error-700">{error}</p>
      ) : cargando ? (
        <div role="status" aria-live="polite" className="grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
          <span className="sr-only">Cargando campañas…</span>
          {Array.from({ length: TARJETAS_DE_CARGA }, (_, i) => (
            <CampaignCardSkeleton key={i} />
          ))}
        </div>
      ) : vista === TU_LOCALIDAD && !lugarDelFiltro ? (
        <p className="text-sm text-system-600">
          Aún no indicas en qué estado vives.{" "}
          <Link href="/cuenta" className="font-semibold text-brand-600 hover:underline">
            Agrégalo en Mi cuenta
          </Link>{" "}
          o usa tu ubicación para ver las campañas de tu localidad.
        </p>
      ) : filtered.length === 0 ? (
        <p className="text-sm text-system-600">
          {buscando && porEtiqueta.length > 0
            ? sinFiltroDeTipo.length > 0 && tipoActivo
              ? mensajeSinTiposDeDato(
                  tipoActivo,
                  describirLista("campañas", {
                    tematica: temaActivo,
                    etiqueta: etiquetaActiva,
                    lugar: vista === TU_LOCALIDAD ? lugarDelAviso : "",
                    q: busqueda.q,
                  }),
                  "alguno",
                )
              : "Ninguna campaña coincide con la búsqueda."
            : temaActivo
              ? "No hay campañas de esta temática en esta lista."
              : vista === TU_LOCALIDAD
                  ? `Por ahora no hay campañas activas en ${lugarDelFiltro}.`
                  : "Todavía no hay campañas activas."}
        </p>
      ) : (
        <div className={vistaCuadricula ? "grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4" : "grid grid-cols-1 auto-rows-fr gap-3"}>
          {todasPaginadas.map((campaign) => (
            <CampaignCard key={campaign.id} campaign={campaign} compact={!vistaCuadricula} mobileCompact={vistaCuadricula} mostrarCierre={busqueda.orden === "vence"} hrefAlAbrir={`/campanas/${campaign.id}`} />
          ))}
        </div>
      )}
      <Paginacion pagina={paginaTodas} total={filtered.length} alCambiar={(pagina) => cambiarPagina("todas", pagina)} nombre="todas las campañas" />
      </div>}
    </div>
  );
}
