// Pantalla /aportes (SCR-WEB-14): bandeja de aportes de toda la plataforma vista por el SuperUsuario.
// Acceso: sesión raíz (layout de (panel) + exigirSesionRoot()). Server Component.
// Datos: lib/aportes/bandeja.ts. Filtros en la URL (?q=, ?campana=, ?etapa=, ?pagina=).
// Por estado (2026-11-29, a pedido del usuario): pestañas Todos · En revisión · Aprobados · Rechazados con su número
// (pestanas.tsx, contarPorEtapa); escriben ?etapa= y reemplazan el select "Estado" de la barra.
// Solo consulta: origen, etapa y miniaturas de cada aporte, sin la descripción completa.
// Agrupada por persona (2026-10-08): la lista desplegable está en lista.tsx (cliente).
// "Volver a la campaña" (2026-11-23) solo si se llegó desde la ficha de una campaña (components/sistema/Volver).

import type { Metadata } from "next";

import Subtabs from "@/components/sistema/subtabs";
import { Aviso, Encabezado, Paginacion, Volver, formatearNumero } from "@/components/sistema/ui";
import {
  PESTANAS_APORTES,
  POR_PAGINA,
  buscarAportesPorParticipante,
  campanaTieneRevisor,
  contarPorEtapa,
  esFiltroDeEtapa,
  listarCampanasConAportes,
} from "@/lib/aportes/bandeja";
import { exigirSesionRoot } from "@/lib/supervision/root";
import FiltrosEnLaUrl from "@/components/sistema/FiltrosEnLaUrl";
import ListaDeAportes from "./lista";
import PestanasDeEtapa from "./pestanas";

export const metadata: Metadata = { title: "Bandeja de aportes" };
export const dynamic = "force-dynamic";

type Busqueda = { q?: string; campana?: string; etapa?: string; pagina?: string };

const BASE = "/aportes";

export default async function BandejaDeAportesPage({ searchParams }: { searchParams: Promise<Busqueda> }) {
  await exigirSesionRoot();
  const sp = await searchParams;
  const etapa = esFiltroDeEtapa(sp.etapa);
  const pagina = Math.max(1, Number(sp.pagina ?? 1) || 1);
  const filtros = { q: sp.q, campanaId: sp.campana, etapa, pagina };

  const [{ grupos, totalDeGrupos: total }, campanas, cuantos] = await Promise.all([
    buscarAportesPorParticipante(filtros),
    listarCampanasConAportes(),
    // Con la búsqueda y la campaña, sin la etapa: el número de cada pestaña.
    contarPorEtapa({ q: sp.q, campanaId: sp.campana }),
  ]);
  const pestanas = [
    { clave: "todos", titulo: "Todos", cantidad: cuantos.todos },
    // "En revisión" junta la primera instancia y la espera del creador (pendiente y espera_final).
    { clave: "pendientes", titulo: "En revisión", cantidad: cuantos.pendientes, punto: "bg-brand-300" },
    { clave: "aceptado", titulo: "Aprobados", cantidad: cuantos.aceptado, punto: "bg-success-500" },
    { clave: "rechazado", titulo: "Rechazados", cantidad: cuantos.rechazado, punto: "bg-error-500" },
  ];
  const elegida = etapa ?? "todos";
  const nombreDeLaPestana = { todos: "", pendientes: " en revisión", aceptado: " aprobados", rechazado: " rechazados" }[elegida];

  const campana = campanas.find((c) => c.id === sp.campana);
  const conRevisor = campana ? await campanaTieneRevisor(campana.id) : null;

  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const desde = (pagina - 1) * POR_PAGINA + 1;
  const hasta = Math.min(pagina * POR_PAGINA, total);

  function enlaceDePagina(numero: number) {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) {
      if (v && k !== "pagina" && k !== "etapa") params.set(k, v);
    }
    if (etapa) params.set("etapa", etapa);
    if (numero > 1) params.set("pagina", String(numero));
    const qs = params.toString();
    return qs ? `${BASE}?${qs}` : BASE;
  }

  return (
    <div>
      {/* 2026-11-23: abierta desde "Ver aportes recibidos" de una campaña, regresa a ella. Desde el menú no sale. */}
      <Volver href={campana ? `/sistema/campanas/${campana.id}` : "/sistema/campanas"} soloSiVieneDe={"^/sistema/campanas/\\d+$"}>
        Volver a la campaña
      </Volver>
      <Subtabs pestanas={PESTANAS_APORTES} etiquetaAria="Secciones de aportes" distribuidasEnMovil />

      <Encabezado
        titulo="Aportes recibidos"
        descripcion="Los aportes de toda la plataforma agrupados por persona, con su campaña y su etapa de revisión. Con vistas previas de fotos y videos."
        subtitulo={campana ? campana.nombre : "Todas las campañas"}
      />

      <FiltrosEnLaUrl
        tituloPanelMovil="Filtros de aportes"
        busqueda={{ etiqueta: "Buscar aportes", placeholder: "Buscar por participante o campaña" }}
        listas={[
          { clave: "campana", etiqueta: "Filtrar por campaña", todas: "Campaña: todas", opciones: campanas.map((c) => ({ valor: c.id, etiqueta: c.nombre })) },
        ]}
      />

      {conRevisor === true ? (
        <Aviso tono="info" className="mb-4">
          Esta campaña tiene revisor de aportes: los marcados como &quot;Espera final&quot; ya pasaron la primera
          instancia y esperan la decisión del creador.
        </Aviso>
      ) : conRevisor === false ? (
        <Aviso tono="aviso" className="mb-4">
          Esta campaña no tiene revisor de aportes: los envíos llegan al creador sin filtro previo. Asignar uno le toca
          al creador de la campaña.
        </Aviso>
      ) : null}

      <PestanasDeEtapa pestanas={pestanas} elegida={elegida}>
        {grupos.length === 0 ? (
          <p className="py-7 text-[13px] text-system-600">
            {cuantos.todos > 0 && etapa
              ? `No hay aportes${nombreDeLaPestana} con estos filtros.`
              : "Ningún aporte coincide con estos filtros. Prueba quitando alguno o buscando por otro término."}
          </p>
        ) : (
          <>
            <p className="mb-3 text-[12.5px] text-system-600">
              {formatearNumero(total)} {total === 1 ? "participante" : "participantes"}
              {etapa ? ` con aportes${nombreDeLaPestana}` : ""}: haz clic en uno para ver sus aportes.
            </p>
            <ListaDeAportes grupos={grupos} />

            <Paginacion desde={desde} hasta={hasta} total={total} pagina={pagina} paginas={paginas} href={enlaceDePagina} />
          </>
        )}
      </PestanasDeEtapa>

      <Aviso className="mt-5">
        El SuperUsuario ve el registro y las miniaturas de fotos y videos. Los documentos se identifican por su formato.
      </Aviso>
    </div>
  );
}
