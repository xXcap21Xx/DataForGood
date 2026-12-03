// Métricas de /sistema/organizaciones/dashboard (2026-11-29, a pedido del usuario) y pestañas de la sección
// Organizaciones (Tablero · Catálogo).
// Una "organización" es cada nombre distinto (comparado con claveDeCatalogo: sin acentos, mayúsculas ni signos) que
// aparece en el catálogo (`organizaciones`), en un perfil sin baja (`usuarios.organizacion`) o en una campaña que
// no es borrador (`campanas.organizer`). Muchas campañas y perfiles traen un nombre que no está en el catálogo
// (campañas anteriores al catálogo, datos de prueba): también cuentan, marcadas "Fuera del catálogo".
// Lo de "ahora" (miembros, campañas, bases publicadas) no depende del periodo; los aportes y sus participantes sí
// (por `submitted_at`, hora de Tepic, como /aportes/dashboard).
// Ojo: no verifica la sesión raíz; depende de la página y del layout del panel.

import type { Pestana } from "@/components/sistema/subtabs";
import { pool } from "@/lib/db";
import { sqlDatosPublicados } from "@/lib/campanas/datos-abiertos";
import { claveDeCatalogo } from "@/lib/perfil-opciones";
import type { Periodo } from "@/lib/periodo";
import { condicionDePeriodo, parametrosDelPeriodo, serieDeTiempo, type SerieDeTiempo } from "@/lib/series-de-tiempo";
import type { OrigenDelCatalogo } from "@/lib/catalogos/catalogo-de-perfil";

/** Pestaña de las organizaciones que esperan revisión (2026-11-29). */
export const RUTA_POR_REVISAR = "/sistema/organizaciones/por-revisar";

/** Pestañas de la sección Organizaciones; "Organizaciones" del menú lateral sigue abriendo el catálogo. Las pinta
 * components/sistema/PestanasDeOrganizaciones, con el número de "Por revisar". */
export const PESTANAS_ORGANIZACIONES: Pestana[] = [
  { href: "/sistema/organizaciones/dashboard", etiqueta: "Tablero" },
  { href: "/sistema/organizaciones", etiqueta: "Catálogo" },
  { href: RUTA_POR_REVISAR, etiqueta: "Por revisar" },
];

/** Cuántas organizaciones salen en cada lista del tablero. */
export const ORGANIZACIONES_EN_LISTA = 10;

export type OrganizacionDelTablero = {
  nombre: string;
  /** null: el nombre solo está en perfiles o campañas, no en el catálogo. */
  origen: OrigenDelCatalogo | null;
  /** En el catálogo, pero espera la revisión del SuperUsuario (2026-11-29). */
  enRevision: boolean;
  miembros: number;
  campanas: number;
  activas: number;
  /** Campañas finalizadas cuyos datos publicó la supervisión (sqlDatosPublicados). */
  publicadas: number;
  /** En el periodo: aportes enviados a sus campañas, cuántos se aprobaron y cuántos se rechazaron. */
  recibidos: number;
  aprobados: number;
  rechazados: number;
  /** En el periodo: personas con cuenta y dispositivos sin cuenta distintos que aportaron a sus campañas. */
  participantes: number;
};

export type DashboardDeOrganizaciones = {
  cortadoEn: Date;
  total: number;
  enCatalogo: number;
  conCampanasActivas: number;
  /** Esperan la revisión del SuperUsuario. */
  porRevisar: number;
  /** Aprobadas, sin miembros ni campañas: candidatas a limpiar. */
  sinActividad: number;
  /** Aprobadas en el catálogo (2026-11-30). */
  aprobadas: number;
  /** Organizaciones con al menos una campaña con su base de datos publicada (2026-11-30). */
  conBasesPublicadas: number;
  personasConOrganizacion: number;
  cuentas: number;
  /** En el periodo: aportes a campañas con organización y a todas las campañas. */
  aportesConOrganizacion: number;
  aportesTotales: number;
  porOrigen: { etiqueta: string; valor: number }[];
  /** Ordenadas por aprobados y recibidos en el periodo, luego activas y miembros. */
  masActivas: OrganizacionDelTablero[];
  /** Las que tienen al menos un miembro, de más a menos. */
  porMiembros: OrganizacionDelTablero[];
  aportes: SerieDeTiempo | null;
};

const ETIQUETA_DE_ORIGEN: Record<OrigenDelCatalogo, string> = {
  usuario: "Escritas por usuarios",
  panel: "Creadas en el panel",
  base: "Base",
};

const EN_REVISION = "En revisión";

/** Orden de "Por origen": las aprobadas (escritas por usuarios, del panel, base), las que esperan revisión y las que no están en el catálogo. */
const ORDEN_DE_ORIGENES = [ETIQUETA_DE_ORIGEN.usuario, ETIQUETA_DE_ORIGEN.panel, ETIQUETA_DE_ORIGEN.base, EN_REVISION, "Fuera del catálogo"];

/** Campañas que cuentan para una organización: todas menos los borradores (aún no se envían a revisión). */
const CAMPANA_CON_ORGANIZACION = `c.status <> 'borrador' AND COALESCE(TRIM(c.organizer), '') <> ''`;

export async function obtenerDashboardDeOrganizaciones(periodo: Periodo): Promise<DashboardDeOrganizaciones> {
  const [desde, hasta] = parametrosDelPeriodo(periodo);
  const enElPeriodo = condicionDePeriodo("a.submitted_at", "$3", "$4");

  // 1. Todos los nombres, con su fuente, para agruparlos por clave en JavaScript (claveDeCatalogo no existe en SQL).
  const nombres = await pool.query<{
    fuente: "catalogo" | "perfil" | "campana"; texto: string; origen: OrigenDelCatalogo | null; aprobada: boolean | null; usos: number;
  }>(
    `SELECT 'catalogo' AS fuente, nombre AS texto, origen, aprobada, 0 AS usos FROM organizaciones
     UNION ALL
     SELECT 'perfil', u.organizacion, NULL, NULL, COUNT(*)::int FROM usuarios u
      WHERE u.eliminada_en IS NULL AND COALESCE(TRIM(u.organizacion), '') <> '' GROUP BY u.organizacion
     UNION ALL
     SELECT 'campana', c.organizer, NULL, NULL, COUNT(*)::int FROM campanas c
      WHERE ${CAMPANA_CON_ORGANIZACION} GROUP BY c.organizer`,
  );

  type Acumulado = OrganizacionDelTablero & { usosDelNombre: number };
  const porClave = new Map<string, Acumulado>();
  const textos: string[] = [];
  const claves: string[] = [];
  for (const fila of nombres.rows) {
    const clave = claveDeCatalogo(fila.texto);
    if (!clave) continue;
    textos.push(fila.texto);
    claves.push(clave);
    const actual = porClave.get(clave);
    if (!actual) {
      porClave.set(clave, {
        nombre: fila.texto.trim(),
        origen: fila.fuente === "catalogo" ? fila.origen : null,
        enRevision: fila.fuente === "catalogo" && fila.aprobada === false,
        usosDelNombre: fila.fuente === "catalogo" ? Number.POSITIVE_INFINITY : fila.usos,
        miembros: 0, campanas: 0, activas: 0, publicadas: 0, recibidos: 0, aprobados: 0, rechazados: 0, participantes: 0,
      });
    } else if (fila.fuente === "catalogo") {
      // El nombre del catálogo manda sobre cómo lo escribieron en perfiles o campañas.
      actual.nombre = fila.texto.trim();
      actual.origen = fila.origen;
      actual.enRevision = fila.aprobada === false;
      actual.usosDelNombre = Number.POSITIVE_INFINITY;
    } else if (fila.usos > actual.usosDelNombre) {
      actual.nombre = fila.texto.trim();
      actual.usosDelNombre = fila.usos;
    }
  }

  // 2. Cifras por clave. `m` traduce cada texto escrito a su clave; los textos se comparan tal cual.
  const mapa = `m AS (SELECT DISTINCT texto, clave FROM unnest($1::text[], $2::text[]) AS t(texto, clave))`;
  const deTextos = [textos, claves];
  const [miembros, campanas, aportes, cuentas, totales, serie] = await Promise.all([
    pool.query<{ clave: string; miembros: number }>(
      `WITH ${mapa}
       SELECT m.clave, COUNT(*)::int AS miembros
         FROM usuarios u JOIN m ON m.texto = u.organizacion
        WHERE u.eliminada_en IS NULL
        GROUP BY m.clave`,
      deTextos,
    ),
    pool.query<{ clave: string; campanas: number; activas: number; publicadas: number }>(
      `WITH ${mapa}
       SELECT m.clave, COUNT(*)::int AS campanas,
              COUNT(*) FILTER (WHERE c.status = 'activa')::int AS activas,
              COUNT(*) FILTER (WHERE ${sqlDatosPublicados("c")})::int AS publicadas
         FROM campanas c JOIN m ON m.texto = c.organizer
        WHERE ${CAMPANA_CON_ORGANIZACION}
        GROUP BY m.clave`,
      deTextos,
    ),
    pool.query<{ clave: string; recibidos: number; aprobados: number; rechazados: number; participantes: number }>(
      `WITH ${mapa}
       SELECT m.clave, COUNT(*)::int AS recibidos,
              COUNT(*) FILTER (WHERE a.status = 'aceptado')::int AS aprobados,
              COUNT(*) FILTER (WHERE a.status = 'rechazado')::int AS rechazados,
              COUNT(DISTINCT COALESCE('u' || a.user_id::text, 'a' || a.anonimo_id))::int AS participantes
         FROM aportes a
         JOIN campanas c ON c.id = a.campaign_id
         JOIN m ON m.texto = c.organizer
        WHERE ${CAMPANA_CON_ORGANIZACION} AND ${enElPeriodo}
        GROUP BY m.clave`,
      [...deTextos, desde, hasta],
    ),
    pool.query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM usuarios WHERE eliminada_en IS NULL`),
    pool.query<{ todos: number; con: number }>(
      `SELECT COUNT(*)::int AS todos, COUNT(*) FILTER (WHERE ${CAMPANA_CON_ORGANIZACION})::int AS con
         FROM aportes a JOIN campanas c ON c.id = a.campaign_id
        WHERE ${condicionDePeriodo("a.submitted_at", "$1", "$2")}`,
      [desde, hasta],
    ),
    serieDeTiempo({
      fuente: `SELECT a.submitted_at AS t, 'recibidos' AS s
                 FROM aportes a JOIN campanas c ON c.id = a.campaign_id
                WHERE ${CAMPANA_CON_ORGANIZACION}`,
      series: ["recibidos"],
      periodo,
    }).catch((error) => {
      console.error("No se pudo armar la gráfica de aportes de organizaciones", error);
      return null;
    }),
  ]);

  for (const f of miembros.rows) {
    const o = porClave.get(f.clave);
    if (o) o.miembros = f.miembros;
  }
  for (const f of campanas.rows) {
    const o = porClave.get(f.clave);
    if (o) Object.assign(o, { campanas: f.campanas, activas: f.activas, publicadas: f.publicadas });
  }
  for (const f of aportes.rows) {
    const o = porClave.get(f.clave);
    if (o) Object.assign(o, { recibidos: f.recibidos, aprobados: f.aprobados, rechazados: f.rechazados, participantes: f.participantes });
  }

  const lista: OrganizacionDelTablero[] = [...porClave.values()].map((o) => ({
    nombre: o.nombre, origen: o.origen, enRevision: o.enRevision, miembros: o.miembros, campanas: o.campanas, activas: o.activas,
    publicadas: o.publicadas, recibidos: o.recibidos, aprobados: o.aprobados, rechazados: o.rechazados,
    participantes: o.participantes,
  }));
  const porNombre = (a: OrganizacionDelTablero, b: OrganizacionDelTablero) => a.nombre.localeCompare(b.nombre, "es");

  const conteoDeOrigen = new Map<string, number>();
  for (const o of lista) {
    const etiqueta = o.enRevision ? EN_REVISION : o.origen ? ETIQUETA_DE_ORIGEN[o.origen] : "Fuera del catálogo";
    conteoDeOrigen.set(etiqueta, (conteoDeOrigen.get(etiqueta) ?? 0) + 1);
  }

  return {
    cortadoEn: new Date(),
    total: lista.length,
    enCatalogo: lista.filter((o) => o.origen !== null).length,
    conCampanasActivas: lista.filter((o) => o.activas > 0).length,
    porRevisar: lista.filter((o) => o.enRevision).length,
    sinActividad: lista.filter((o) => o.origen !== null && !o.enRevision && o.miembros === 0 && o.campanas === 0).length,
    aprobadas: lista.filter((o) => o.origen !== null && !o.enRevision).length,
    conBasesPublicadas: lista.filter((o) => o.publicadas > 0).length,
    personasConOrganizacion: lista.reduce((suma, o) => suma + o.miembros, 0),
    cuentas: cuentas.rows[0]?.n ?? 0,
    aportesConOrganizacion: totales.rows[0]?.con ?? 0,
    aportesTotales: totales.rows[0]?.todos ?? 0,
    porOrigen: ORDEN_DE_ORIGENES
      .map((etiqueta) => ({ etiqueta, valor: conteoDeOrigen.get(etiqueta) ?? 0 }))
      .filter((f) => f.valor > 0),
    masActivas: lista
      .filter((o) => o.campanas > 0)
      .sort((a, b) => b.aprobados - a.aprobados || b.recibidos - a.recibidos || b.activas - a.activas || b.miembros - a.miembros || porNombre(a, b))
      .slice(0, ORGANIZACIONES_EN_LISTA),
    porMiembros: lista
      .filter((o) => o.miembros > 0)
      .sort((a, b) => b.miembros - a.miembros || porNombre(a, b))
      .slice(0, ORGANIZACIONES_EN_LISTA),
    aportes: serie,
  };
}
