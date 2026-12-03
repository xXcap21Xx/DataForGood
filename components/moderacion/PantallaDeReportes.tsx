// Contenido de la bandeja de reportes (2026-10-12) de la moderación: /supervisar/reportes (SuperUsuario en
// modo supervisor) y /supervision/reportes (usuario con rol de supervisor), desde el 2026-10-13; antes era
// /reportes del panel. Reportes de campañas (contra su creador) y de aportes (contra quien los envió).
// Server Component; la página de cada zona comprueba antes la sesión (exigirModerador).
// Datos: listarReportes() y contarReportesPendientes() (lib/reportes/reportes.ts), sin los reportes contra el
// supervisor que modera; los reportes de aportes solo se muestran a quien supervisa esa campaña.
// ?estado=resueltos muestra los ya resueltos. La lista agrupada por caso está en
// ListaDeReportes (cliente). Acciones: "Elegir sanción para <persona>" lleva a .../sanciones/[usuarioId]?reportes=<clave>
// (aviso, suspensión o baneo, y resuelve los reportes); "Descartar" en BotonDescartar.

import { Aviso, Encabezado, formatearNumero } from "@/components/sistema/ui";
import { contarReportesPendientes, listarReportes, type FiltroDeReportes } from "@/lib/reportes/reportes";
import { cuentaDelModerador, type Moderador } from "@/lib/moderacion/moderador";
import { nombreDeReporte, type ZonaDeModeracion } from "@/lib/moderacion/rutas";
import { formatearFechaYHora } from "@/lib/usuarios/directorio";
import ListaDeReportes, { type GrupoParaLista } from "./ListaDeReportes";
import PestanasDeModeracion from "./PestanasDeModeracion";
import FiltrosEnLaUrl from "@/components/sistema/FiltrosEnLaUrl";
import { busquedaDeLaUrl, coincideConLaBusqueda, cuantosDeCuantos, opcionDeLaUrl } from "@/lib/filtros-en-la-url";

const NOMBRE_DE_SANCION: Record<string, string> = {
  STRIKE: "Aviso",
  SUSPENSION_TEMPORAL: "Suspensión",
  BANEO_DE_CAMPANA: "Baneo",
};

export default async function PantallaDeReportes({
  zona,
  moderador,
  estado,
  filtros = {},
}: {
  zona: ZonaDeModeracion;
  moderador: Moderador;
  /** ?estado= de la URL: "resueltos" o nada (pendientes). */
  estado?: string;
  /** Filtros de la lista (2026-11-22): ?q= (campaña, persona reportada, motivo o quién reportó) y ?tipo=. */
  filtros?: { q?: string; tipo?: string };
}) {
  const filtro: FiltroDeReportes = estado === "resueltos" ? "resueltos" : "pendientes";
  const singular = nombreDeReporte(zona, 1);
  const plural = nombreDeReporte(zona, 2);
  const esAmonestacion = zona === "supervision";
  const propia = cuentaDelModerador(moderador);
  const supervisorId = zona === "supervision" && moderador.tipo === "usuario" ? moderador.usuarioId : null;

  const [grupos, pendientes] = await Promise.all([
    listarReportes(filtro, propia, supervisorId),
    contarReportesPendientes(propia, supervisorId),
  ]);

  const q = busquedaDeLaUrl(filtros.q);
  const tipo = opcionDeLaUrl(filtros.tipo, ["campana", "aporte"] as const);
  const filtrados = grupos.filter(
    (g) =>
      (!tipo || g.tipo === tipo) &&
      coincideConLaBusqueda(
        q,
        g.campana.nombre,
        g.reportado?.nombre,
        g.aporteId,
        ...g.reportes.flatMap((r) => [r.motivo, r.descripcion, r.quien]),
      ),
  );

  const paraLista: GrupoParaLista[] = filtrados.map((g) => ({
    clave: g.clave,
    tipo: g.tipo,
    campana: g.campana,
    aporteId: g.aporteId,
    reportado: g.reportado,
    enTicket: g.enTicket ?? false,
    reportes: g.reportes.map((r) => ({
      id: r.id,
      quien: r.quien,
      motivo: r.motivo,
      descripcion: r.descripcion,
      fechaTexto: formatearFechaYHora(r.fecha),
      estado: r.estado,
      resueltoTexto: r.resueltoEn ? formatearFechaYHora(r.resueltoEn) : null,
      nota: r.nota,
      sancion: r.sancion ? (NOMBRE_DE_SANCION[r.sancion.tipo] ?? r.sancion.tipo) : null,
    })),
  }));

  return (
    <div>
      <PestanasDeModeracion zona={zona} />

      <Encabezado
        titulo={zona === "supervision" ? "Amonestaciones" : "Reportes"}
        descripcion={`Lo que reportaron las personas sobre campañas y aportes, agrupado por caso. Elige una sanción para la persona reportada o descarta ${esAmonestacion ? "la" : "el"} ${singular}.`}
        subtitulo={
          pendientes.reportes === 0
            ? `Sin ${plural} pendientes`
            : `${formatearNumero(pendientes.reportes)} ${nombreDeReporte(zona, pendientes.reportes)} ${pendientes.reportes === 1 ? "pendiente" : "pendientes"} en ${formatearNumero(pendientes.casos)} ${pendientes.casos === 1 ? "caso" : "casos"}`
        }
      />

      <FiltrosEnLaUrl
        // El acomodo en dos filas es del panel del SuperUsuario (2026-11-29); el supervisor con cuenta sigue con el de antes.
        acomodo={zona === "supervisar" ? "dos-filas" : "fila"}
        tituloPanelMovil={`Filtros de ${plural}`}
        busqueda={{ etiqueta: `Buscar ${plural}`, placeholder: "Buscar por campaña, persona o motivo" }}
        listas={[
          {
            clave: "estado",
            etiqueta: `Estado ${esAmonestacion ? "de la" : "del"} ${singular}`,
            todas: "Estado: pendientes",
            opciones: [{ valor: "resueltos", etiqueta: esAmonestacion ? "Resueltas" : "Resueltos" }],
          },
          {
            clave: "tipo",
            etiqueta: "Filtrar por qué se reportó",
            todas: "Campañas y aportes",
            opciones: [
              { valor: "campana", etiqueta: "Solo campañas" },
              { valor: "aporte", etiqueta: "Solo aportes" },
            ],
          },
        ]}
        className="mb-4"
      />

      {grupos.length === 0 ? (
        <p className="py-7 text-[13px] text-system-600">
          {filtro === "pendientes" ? `No hay ${plural} por revisar.` : `Todavía no se ha resuelto ${esAmonestacion ? "ninguna" : "ningún"} ${singular}.`}
        </p>
      ) : paraLista.length === 0 ? (
        <p className="py-7 text-[13px] text-system-600">{esAmonestacion ? "Ninguna" : "Ningún"} {singular} coincide con los filtros.</p>
      ) : (
        <>
          {paraLista.length < grupos.length && (
            <p className="mb-3 text-[12.5px] text-system-500">{cuantosDeCuantos(paraLista.length, grupos.length)} casos</p>
          )}
          <ListaDeReportes zona={zona} grupos={paraLista} />
        </>
      )}

      <Aviso tono="neutro" className="mt-5">
        Una campaña la reporta cualquier persona con cuenta que no la creó (va contra su creador); un aporte, quien
        creó la campaña o un revisor (va contra quien lo envió). La persona reportada no se entera ni sabe quién
        la reportó: si das el aviso, recibe solo el aviso, que queda en el registro de sanciones. Escala de
        avisos: 1.º mensaje, 2.º suspensión de 2 días, 3.º de 7 días, 4.º baneo y correo a la lista negra.
        Se muestran los últimos 300 casos resueltos.{propia ? ` ${esAmonestacion ? "Las" : "Los"} ${plural} contra ti no aparecen aquí: ${esAmonestacion ? "las" : "los"} resuelve otro supervisor.` : ""}
      </Aviso>
    </div>
  );
}
