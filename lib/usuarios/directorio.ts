// Directorio de usuarios del panel (/usuarios/**): búsqueda, ficha, estado de la cuenta y sanciones.
// Ojo: estas consultas no verifican la sesión raíz; dependen del layout del panel (docs/README.md § 8).

import { AVISOS_PARA_BANEO } from "@/lib/usuarios/escala-de-avisos";
import { pool } from "@/lib/db";
import { columnaDeRoles, condicionDeRol } from "@/lib/usuarios/tabla-roles";
import { datosDeAvatar, type DatosDeAvatar } from "@/lib/usuarios/avatar-opciones";
import {
  CODIGO_DE_ROL,
  ETIQUETA_SIN_PERMISO,
  nombreDeRolPrincipal,
  nombresDeRoles,
  permisosDesde,
  permisosRetiradosDesde,
  rolesVigentesDesde,
  type PermisoDeUsuario,
  type RolAsignable,
} from "@/lib/usuarios/rol-asignable";
import type { TonoDeEtiqueta } from "@/lib/usuarios/supervisores";

export type { PermisoDeUsuario, RolAsignable } from "@/lib/usuarios/rol-asignable";
export { AL_QUITAR, CODIGO_DE_ROL, NOMBRE_DE_ROL, PERMISOS_DE_USUARIO, QUIEN_ASIGNA } from "@/lib/usuarios/rol-asignable";

/**
 * Filtro "sin rol" del directorio (2026-11-22): quienes perdieron un permiso del usuario común. Los demás
 * valores de ?rol= son códigos de usuario_roles (lib/roles.ts).
 */
const FILTRO_SIN_PERMISO: Record<string, PermisoDeUsuario> = {
  sin_creador: "CREADOR_DE_CAMPANAS",
  sin_aportador: "APORTADOR",
};

/**
 * Filtro por organización del directorio (2026-11-22, a pedido del usuario): `?organizacion=<nombre>` compara con
 * usuarios.organizacion (ya viene con el nombre del catálogo, lib/usuarios/organizaciones.ts) sin importar
 * mayúsculas ni espacios de más; este valor pide a quien no tiene ninguna.
 */
export const SIN_ORGANIZACION = "__ninguna";

/** Filtro por especialidad (2026-11-29, a pedido del usuario): igual que el de organización, con usuarios.specialty. */
export const SIN_ESPECIALIDAD = "__ninguna";

/** Opciones de un filtro de texto del perfil: los valores que tiene al menos una cuenta, con cuántas, y cuántas no tienen. */
export type OpcionesDelDirectorio = { opciones: { nombre: string; total: number }[]; sinDato: number };

/* ── modelo ─────────────────────────────────────────────────────────────── */

export type EstadoDeCuenta = "ACTIVA" | "CON_STRIKES" | "SUSPENDIDA" | "BANEADA";

export type FilaDeUsuario = {
  id: string;
  nombre: string;
  correo: string;
  rol: string;
  /** Los mismos roles, uno por etiqueta (la tabla del directorio los pinta como Tag). */
  roles: string[];
  /** Aclaración bajo el rol, p. ej. "(y creador de campañas)". */
  rolDetalle?: string;
  /** Los permisos del usuario común que le quitaron, como etiqueta ("Sin rol de creador"; 2026-11-22). */
  rolesRetirados: string[];
  /** La de su perfil (usuarios.organizacion); null si no tiene (2026-11-22). */
  organizacion: string | null;
  /** La de su perfil (usuarios.specialty); null si no tiene (2026-11-29). */
  especialidad: string | null;
  estado: EstadoDeCuenta;
  strikes: number;
  /**
   * El ícono de su perfil (2026-11-26, a pedido del usuario: el directorio del SuperUsuario lo muestra): iniciales,
   * ícono predefinido o foto, para components/ui/Avatar. Solo lo llena buscarUsuarios(); en las demás, iniciales.
   */
  avatar: DatosDeAvatar;
};

export type Usuario = FilaDeUsuario & {
  ubicacion: string | null;
  especialidad: string | null;
  registradoEn: Date;
  campanasCreadas: number;
  aportesEnviados: number;
  aportesAceptados: number;
  /** Puede tener cero, uno o los dos roles delegados a la vez. */
  rolesVigentes: RolAsignable[];
  /** Creador de campaña y aportador, si los conserva (toda cuenta los tiene hasta que se los quitan). */
  permisos: PermisoDeUsuario[];
  rolDesde: Date | null;
  interesesDeclarados: { tema: string; campanas: number }[];
  historialDeStrikes: { motivo: string; fecha: Date; campana: string }[];
};

export type ReporteDeSancion = {
  id: string;
  campana: string;
  campanaId: string;
  creadorDeCampana: string;
  reportadoPor: string;
  reportadoEn: Date;
  motivoDelRechazo: string;
  aporte: {
    id: string;
    descripcion: string;
    archivo: string;
    enviadoEn: Date;
    ubicacion: string | null;
  };
};

/** Lo que aplica quien modera: un aviso (STRIKE), una suspensión directa (2026-10-16) o un baneo inmediato. */
export type TipoDeSancion = "STRIKE" | "SUSPENSION_TEMPORAL" | "BANEO_DE_CAMPANA";

/** Una sanción de la lista de sanciones (/supervisar/sanciones y /supervision/sanciones), de la cuenta o de una campaña (ver listarSanciones). */
export type RegistroDeSancion = {
  /** Único en la lista: `s<id>` (tabla sanciones), `b<id>` (bitácora) o `cb<id>` (campana_baneados). */
  id: string;
  /** Id en la tabla `sanciones`, para restaurarla; null en los baneos por campaña. */
  sancionId: string | null;
  usuarioId: string;
  usuario: string;
  tipo: "STRIKE" | "SUSPENSION" | "BANEO" | "BANEO_EN_CAMPANA";
  /** Solo en la suspensión. */
  dias?: number;
  motivo: string;
  /** null: la sanción es de toda la cuenta. */
  campana: { id: string; nombre: string } | null;
  /** Aporte por el que se baneó en la campaña, si se sabe. */
  aporteId: string | null;
  /** Sanción de la cuenta aplicada al resolver reportes de una campaña (bandeja /reportes). */
  porReportes: {
    tipo: "campana" | "aporte";
    campana: { id: string; nombre: string } | null;
    aporteId: string | null;
    reportes: number;
  } | null;
  /** Número del aviso (1, 2, 3...) en los STRIKE; la escala está en lib/usuarios/escala-de-avisos.ts. */
  aviso?: number;
  /** Quién la aplicó: "SuperUsuario", "Escala de avisos" o el creador de la campaña. */
  quien: string;
  fecha: Date;
  /** Texto del estado: "Vigente", "Vigente hasta el…", "Restaurada el…", "Levantado el…". */
  estado: string;
  vigente: boolean;
  restaurable: boolean;
};

/* ── etiquetas de presentación ──────────────────────────────────────────── */

/** Mismos tonos que components/sistema/Tag. */
export const ETIQUETA_DE_ESTADO: Record<
  EstadoDeCuenta,
  { texto: string; tono: TonoDeEtiqueta }
> = {
  ACTIVA: { texto: "Activo", tono: "ok" },
  CON_STRIKES: { texto: "Con avisos", tono: "warn" },
  SUSPENDIDA: { texto: "Suspendida", tono: "danger" },
  BANEADA: { texto: "Baneada", tono: "danger" },
};


/* ── formato ────────────────────────────────────────────────────────────── */

const fechaCorta = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "America/Mazatlan",
});

const fechaConHora = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "America/Mazatlan",
});

export const formatearFecha = (f: Date) => fechaCorta.format(f);
export const formatearFechaYHora = (f: Date) => fechaConHora.format(f);

/*
 * ────────────────────────────────────────────────────────────────────────────
 * ESTADO DE CONEXIÓN
 *
 * buscarUsuarios y obtenerUsuario leen la tabla real `usuarios` (la misma que
 * usan el registro y `/api/usuarios`). Nombre, correo, rol, fecha de registro,
 * campañas creadas y aportes enviados/aceptados son reales. `estado`, `strikes`
 * y `historialDeStrikes` salen de la tabla real `sanciones` (ver
 * ensureSancionesTable en lib/db-schema.ts): un STRIKE nunca se borra (el
 * contador es para siempre, según acciones-usuarios.ts), y SUSPENDIDA/BANEADA
 * dependen de que haya una sanción de tipo SUSPENSION_TEMPORAL (sin vencer) o
 * BANEO_DE_CAMPANA todavía activa (`activa = true`, sin restaurar).
 *
 * Lo que SIGUE siendo de muestra, porque no existe tabla o flujo para eso:
 *   - rolDesde: no se guarda cuándo se asignó el rol, así que va en null.
 *   - interesesDeclarados: la columna `intereses` es una lista de strings, no
 *     tiene el conteo de campañas por tema del mockup, así que ese conteo
 *     queda en 0.
 *   - obtenerReporteDeSancion: no hay flujo de "reportar un aporte para
 *     sanción" en la app y ninguna pantalla la usa; se deja como estaba.
 * ────────────────────────────────────────────────────────────────────────────
 */

export const POR_PAGINA = 20;

type FilaUsuarioDB = {
  id: number;
  nombre: string;
  apellidos: string;
  email: string;
  role: string[] | null;
  organizacion: string | null;
  specialty?: string | null;
  strikes: string | number;
  suspendida: boolean;
  baneada: boolean;
  avatar?: string | null;
  avatar_foto?: string | null;
};

/** Subconsulta agregada: una fila por usuario con sus sanciones resumidas. */
export const RESUMEN_DE_SANCIONES = `
  LEFT JOIN (
    SELECT
      usuario_id,
      COUNT(*) FILTER (WHERE tipo = 'STRIKE' AND anulada_en IS NULL) AS strikes, -- sin los anulados por apelación
      BOOL_OR(
        activa AND tipo = 'SUSPENSION_TEMPORAL'
        AND aplicada_en + (COALESCE(dias, 0) || ' days')::interval > NOW()
      ) AS suspendida,
      BOOL_OR(activa AND tipo = 'BANEO_DE_CAMPANA') AS baneada
    FROM sanciones
    GROUP BY usuario_id
  ) rs ON rs.usuario_id = u.id
`;

export function estadoDesdeSanciones(strikes: number, suspendida: boolean, baneada: boolean): EstadoDeCuenta {
  if (baneada) return "BANEADA";
  if (suspendida) return "SUSPENDIDA";
  if (strikes > 0) return "CON_STRIKES";
  return "ACTIVA";
}

function filaDesdeDB(row: FilaUsuarioDB): FilaDeUsuario {
  const roles = row.role ?? [];
  const strikes = Number(row.strikes ?? 0);
  const nombre = `${row.nombre} ${row.apellidos}`.trim();
  return {
    id: String(row.id),
    nombre,
    correo: row.email,
    rol: nombreDeRolPrincipal(roles),
    roles: nombresDeRoles(roles),
    rolesRetirados: permisosRetiradosDesde(roles).map((p) => ETIQUETA_SIN_PERMISO[p]),
    organizacion: row.organizacion?.trim() || null,
    especialidad: row.specialty?.trim() || null,
    estado: estadoDesdeSanciones(strikes, Boolean(row.suspendida), Boolean(row.baneada)),
    strikes,
    avatar: datosDeAvatar({ id: row.id, nombre, avatar: row.avatar, avatar_foto: row.avatar_foto }),
  };
}

export async function buscarUsuarios(opciones: {
  q?: string;
  rol?: string;
  estado?: string;
  /** Nombre de la organización, o SIN_ORGANIZACION (2026-11-22). */
  organizacion?: string;
  /** Nombre de la especialidad, o SIN_ESPECIALIDAD (2026-11-29). */
  especialidad?: string;
  pagina?: number;
}): Promise<{ filas: FilaDeUsuario[]; total: number; pagina: number }> {
  const pagina = Math.max(1, opciones.pagina ?? 1);
  // Espacios repetidos a uno: "QA   REVISOR" busca lo mismo que "QA REVISOR".
  const q = (opciones.q ?? "").trim().replace(/\s+/g, " ");
  const rol = (opciones.rol ?? "").trim();
  const estado = (opciones.estado ?? "").trim() as EstadoDeCuenta | "";
  const organizacion = (opciones.organizacion ?? "").trim().replace(/\s+/g, " ");
  const especialidad = (opciones.especialidad ?? "").trim().replace(/\s+/g, " ");

  // En una BD recién levantada `usuarios`/`sanciones` todavía no existen (las
  // crea bajo demanda el registro y el panel de sanciones): sin este
  // try/catch, la primera visita al directorio tumba la página con
  // "relation ... does not exist" en vez de mostrar la lista vacía.
  try {
    const condiciones: string[] = [];
    const valores: Array<string | number> = [];

    if (q) {
      valores.push(`%${q}%`);
      const posicion = valores.length;
      // También el nombre completo (2026-11-12): "QA REVISOR" no coincidía porque nombre ("QA") y
      // apellidos ("REVISOR") se comparaban por separado.
      condiciones.push(
        `(u.nombre ILIKE $${posicion} OR u.apellidos ILIKE $${posicion}
          OR concat_ws(' ', NULLIF(btrim(u.nombre), ''), NULLIF(btrim(u.apellidos), '')) ILIKE $${posicion}
          OR u.email ILIKE $${posicion} OR CAST(u.id AS TEXT) = $${posicion + 1})`,
      );
      valores.push(q);
    }

    // Organización y especialidad (2026-11-29): el mismo filtro sobre su columna, sin mayúsculas ni espacios de más.
    const filtrarPorTexto = (columna: "organizacion" | "specialty", valor: string, sinDato: string) => {
      if (valor === sinDato) {
        condiciones.push(`NULLIF(btrim(u.${columna}), '') IS NULL`);
      } else if (valor) {
        valores.push(valor);
        condiciones.push(`lower(regexp_replace(btrim(u.${columna}), '\\s+', ' ', 'g')) = lower($${valores.length})`);
      }
    };
    filtrarPorTexto("organizacion", organizacion, SIN_ORGANIZACION);
    filtrarPorTexto("specialty", especialidad, SIN_ESPECIALIDAD);

    if (rol) {
      const sinPermiso = FILTRO_SIN_PERMISO[rol];
      valores.push(sinPermiso ? CODIGO_DE_ROL[sinPermiso] : rol);
      const condicion = condicionDeRol("u", `$${valores.length}`);
      condiciones.push(sinPermiso ? `NOT ${condicion}` : condicion);
    }

    const condicionDeEstado: Record<EstadoDeCuenta, string> = {
      ACTIVA: "NOT COALESCE(rs.baneada, false) AND NOT COALESCE(rs.suspendida, false) AND COALESCE(rs.strikes, 0) = 0",
      CON_STRIKES: "NOT COALESCE(rs.baneada, false) AND NOT COALESCE(rs.suspendida, false) AND COALESCE(rs.strikes, 0) > 0",
      SUSPENDIDA: "NOT COALESCE(rs.baneada, false) AND COALESCE(rs.suspendida, false)",
      BANEADA: "COALESCE(rs.baneada, false)",
    };
    if (estado) {
      condiciones.push(condicionDeEstado[estado]);
    }

    const where = condiciones.length ? `WHERE ${condiciones.join(" AND ")}` : "";

    const totalResult = await pool.query<{ count: string }>(
      `SELECT COUNT(*)
       FROM usuarios u
       ${RESUMEN_DE_SANCIONES}
       ${where}`,
      valores,
    );
    const total = Number(totalResult.rows[0]?.count ?? 0);

    const offset = (pagina - 1) * POR_PAGINA;
    const valoresConPaginacion = [...valores, POR_PAGINA, offset];
    const posicionLimit = valoresConPaginacion.length - 1;
    const posicionOffset = valoresConPaginacion.length;

    const result = await pool.query<FilaUsuarioDB>(
      `SELECT u.id, u.nombre, u.apellidos, u.email, u.organizacion, u.specialty, u.avatar, u.avatar_foto, ${columnaDeRoles("u")},
              COALESCE(rs.strikes, 0) AS strikes,
              COALESCE(rs.suspendida, false) AS suspendida,
              COALESCE(rs.baneada, false) AS baneada
       FROM usuarios u
       ${RESUMEN_DE_SANCIONES}
       ${where}
       ORDER BY u.id DESC
       LIMIT $${posicionLimit} OFFSET $${posicionOffset}`,
      valoresConPaginacion,
    );

    return { filas: result.rows.map(filaDesdeDB), total, pagina };
  } catch (error) {
    console.error("Error buscando usuarios", error);
    return { filas: [], total: 0, pagina };
  }
}

/**
 * Opciones de un filtro de texto del perfil en el directorio (organización desde el 2026-11-22, especialidad desde el
 * 2026-11-29): los valores que tiene al menos una cuenta, con cuántas, de la A a la Z, y cuántas cuentas no tienen
 * ninguno. Los del catálogo sin nadie no salen. `columna` es una constante del código, nunca del usuario.
 */
async function opcionesDelDirectorio(columna: "organizacion" | "specialty"): Promise<OpcionesDelDirectorio> {
  try {
    const { rows } = await pool.query<{ nombre: string | null; total: number }>(
      `SELECT NULLIF(regexp_replace(btrim(${columna}), '\\s+', ' ', 'g'), '') AS nombre, COUNT(*)::int AS total
         FROM usuarios
        GROUP BY 1
        ORDER BY lower(NULLIF(regexp_replace(btrim(${columna}), '\\s+', ' ', 'g'), '')) NULLS LAST`,
    );
    // Dos escrituras que solo difieren en mayúsculas cuentan juntas, con la primera que aparece.
    const porClave = new Map<string, { nombre: string; total: number }>();
    let sinDato = 0;
    for (const fila of rows) {
      if (!fila.nombre) {
        sinDato += Number(fila.total);
        continue;
      }
      const clave = fila.nombre.toLowerCase();
      const actual = porClave.get(clave);
      if (actual) actual.total += Number(fila.total);
      else porClave.set(clave, { nombre: fila.nombre, total: Number(fila.total) });
    }
    return { opciones: [...porClave.values()], sinDato };
  } catch (error) {
    console.error(`Error listando ${columna} del directorio`, error);
    return { opciones: [], sinDato: 0 };
  }
}

/** Opciones del filtro por organización del directorio (2026-11-22). */
export function organizacionesDelDirectorio(): Promise<OpcionesDelDirectorio> {
  return opcionesDelDirectorio("organizacion");
}

/** Opciones del filtro por especialidad del directorio (2026-11-29, a pedido del usuario). */
export function especialidadesDelDirectorio(): Promise<OpcionesDelDirectorio> {
  return opcionesDelDirectorio("specialty");
}

export async function obtenerUsuario(id: string): Promise<Usuario | null> {
  const numericId = Number(id);
  if (!Number.isInteger(numericId)) return null;

  try {
    const result = await pool.query<
      FilaUsuarioDB & {
        state: string | null;
        city: string | null;
        specialty: string | null;
        intereses: string[] | null;
        created_at: string;
      }
    >(
      `SELECT u.id, u.nombre, u.apellidos, u.email, u.organizacion, ${columnaDeRoles("u")}, u.state, u.city, u.specialty, u.intereses, u.created_at,
              COALESCE(rs.strikes, 0) AS strikes,
              COALESCE(rs.suspendida, false) AS suspendida,
              COALESCE(rs.baneada, false) AS baneada
       FROM usuarios u
       ${RESUMEN_DE_SANCIONES}
       WHERE u.id = $1
       LIMIT 1`,
      [numericId],
    );
    const row = result.rows[0];
    if (!row) return null;

    let historialDeStrikes: Usuario["historialDeStrikes"] = [];
    try {
      const strikesResult = await pool.query<{ detalle: string; aplicada_en: string }>(
        `SELECT detalle, aplicada_en FROM sanciones
         WHERE usuario_id = $1 AND tipo = 'STRIKE' AND anulada_en IS NULL
         ORDER BY aplicada_en DESC`,
        [numericId],
      );
      historialDeStrikes = strikesResult.rows.map((s) => ({
        motivo: s.detalle,
        fecha: new Date(s.aplicada_en),
        campana: "Sanción general",
      }));
    } catch (error) {
      console.error("Error listando historial de strikes", error);
    }

    // `campanas` y `aportes` las crea bajo demanda su propia ruta API: si
    // nadie las visitó todavía, no existen. Aseguramos ambas antes de
    // consultarlas y, si aun así fallan (conexión caída, etc.), la ficha
    // muestra 0 en vez de tumbar la página.
    let campanasCreadas = 0;
    let aportesEnviados = 0;
    let aportesAceptados = 0;

    try {
      const [campanasResult, aportesResult] = await Promise.all([
        pool.query<{ count: string }>(`SELECT COUNT(*) FROM campanas WHERE creator_id = $1`, [
          numericId,
        ]),
        pool.query<{ total: string; aceptados: string }>(
          `SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE status = 'aceptado') AS aceptados
           FROM aportes WHERE user_id = $1`,
          [numericId],
        ),
      ]);

      campanasCreadas = Number(campanasResult.rows[0]?.count ?? 0);
      aportesEnviados = Number(aportesResult.rows[0]?.total ?? 0);
      aportesAceptados = Number(aportesResult.rows[0]?.aceptados ?? 0);
    } catch (error) {
      console.error("Error contando campañas/aportes del usuario", error);
    }

    return {
      ...filaDesdeDB(row),
      ubicacion: row.city && row.state ? `${row.city}, ${row.state}` : row.city || row.state || null,
      especialidad: row.specialty || null,
      registradoEn: new Date(row.created_at),
      campanasCreadas,
      aportesEnviados,
      aportesAceptados,
      rolesVigentes: rolesVigentesDesde(row.role ?? []),
      permisos: permisosDesde(row.role ?? []),
      rolDesde: null,
      interesesDeclarados: (row.intereses ?? []).map((tema) => ({ tema, campanas: 0 })),
      historialDeStrikes,
    };
  } catch (error) {
    console.error("Error obteniendo usuario", error);
    return null;
  }
}

export async function obtenerReporteDeSancion(
  usuarioId: string,
): Promise<ReporteDeSancion | null> {
  if (usuarioId !== "8412") return null;

  return {
    id: "R-2841",
    campana: "Censo de árboles urbanos",
    campanaId: "17",
    creadorDeCampana: "Ana Ruiz",
    reportadoPor: "Diego Salas · revisor",
    reportadoEn: new Date("2026-08-14T16:48:00Z"),
    motivoDelRechazo: "Contenido fuera de tema",
    aporte: {
      id: "4903",
      descripcion: "Foto de mi perro en el parque, no encontré árboles cerca.",
      archivo: "IMG_2903.jpg",
      enviadoEn: new Date("2026-08-14T16:31:00Z"),
      ubicacion: "21.5041, −104.8946",
    },
  };
}

/**
 * La sanción de cuenta `s` (alias de `sanciones`) le toca al supervisor del parámetro `param` (p. ej. "$1"):
 * está ligada a reportes de una campaña que supervisa, o la aplicó él (audit_log `sancion.aplicar`: al
 * resolver reportes, directo desde "Sancionar a alguien" o al rechazar una campaña). Con el parámetro en
 * NULL (SuperUsuario), todas. La usan listarSanciones (qué ve) y restaurarAcceso (qué puede restaurar).
 */
export function sqlSancionDelSupervisor(s: string, param: string): string {
  return `(${param}::int IS NULL OR EXISTS (
           SELECT 1 FROM reportes r
           JOIN campanas rc ON rc.id = r.campana_id
           WHERE r.sancion_id = ${s}.id AND rc.supervisor_id = ${param}
         ) OR EXISTS (
           SELECT 1 FROM audit_log a
           WHERE a.accion = 'sancion.aplicar' AND a.actor_tipo = 'usuario' AND a.actor_id = ${param}
             AND a.objetivo_tipo = 'usuario' AND a.objetivo_id = ${s}.usuario_id::text
             AND (a.detalle->>'avisoId' = ${s}.id::text OR a.detalle->'bloqueo'->>'sancionId' = ${s}.id::text)
         ))`;
}

/**
 * Sanciones de los usuarios que siguen existiendo (2026-10-08), de la más reciente
 * a la más vieja. Con `supervisorId`, incluye sanciones ligadas a reportes de sus campañas,
 * baneos por campaña dentro de sus campañas supervisadas y todas las sanciones que aplicó ese supervisor
 * (al resolver reportes o directo desde "Sancionar a alguien", 2026-11-12; se buscan en audit_log,
 * `sancion.aplicar`). Vienen de dos lados:
 *   - De la cuenta (tabla `sanciones`): avisos (STRIKE) y baneos que aplica el
 *     moderador (SuperUsuario o supervisor) desde .../sanciones/[usuarioId], y la suspensión o el baneo que
 *     trae cada aviso (escala de avisos). Si se dieron al confirmar reportes,
 *     `porReportes` dice de qué campaña o aporte.
 *   - Por campaña: el creador saca a alguien de su campaña por un aporte. El
 *     historial sale de `campana.banear` en audit_log (la fila de
 *     `campana_baneados` se borra al quitar el baneo); los baneos anteriores a
 *     la bitácora salen de `campana_baneados`.
 * Solo una suspensión o un baneo de cuenta vigentes se pueden restaurar desde
 * aquí (`restaurable`). El baneo por campaña lo quita su creador.
 */
export async function listarSanciones(supervisorId?: number): Promise<RegistroDeSancion[]> {
  try {
    const [cuenta, campana] = await Promise.all([
      pool.query<{
        id: number;
        tipo: string;
        detalle: string;
        dias: number | null;
        aplicada_en: Date;
        aplicada_por: string;
        activa: boolean;
        restaurada_en: Date | null;
        anulada_en: Date | null;
        usuario_id: number;
        nombre: string;
        apellidos: string;
        aviso: number | null;
        rep_tipo: "campana" | "aporte" | null;
        rep_campana_id: number | null;
        rep_campana: string | null;
        rep_aporte_id: number | null;
        reportes: number;
      }>(
        `SELECT s.id, s.tipo, s.detalle, s.dias, s.aplicada_en, s.aplicada_por, s.activa, s.restaurada_en, s.anulada_en,
                u.id AS usuario_id, u.nombre, u.apellidos,
                -- Los avisos anulados por una apelación no tienen número: la escala no los cuenta.
                CASE WHEN s.tipo = 'STRIKE' AND s.anulada_en IS NULL
                     THEN ROW_NUMBER() OVER (PARTITION BY s.usuario_id, s.tipo, (s.anulada_en IS NULL) ORDER BY s.aplicada_en, s.id)
                END::int AS aviso,
                rep.tipo AS rep_tipo, rep.campana_id AS rep_campana_id, c.name AS rep_campana,
                rep.aporte_id AS rep_aporte_id, COALESCE(rep.n, 0)::int AS reportes
         FROM sanciones s
         JOIN usuarios u ON u.id = s.usuario_id
         -- Los reportes que se confirmaron con esta sanción (bandeja /reportes): todos son del mismo caso.
         LEFT JOIN LATERAL (
           SELECT MIN(r.tipo) AS tipo, MIN(r.campana_id) AS campana_id, MIN(r.aporte_id) AS aporte_id, COUNT(*) AS n
           FROM reportes r WHERE r.sancion_id = s.id
           HAVING COUNT(*) > 0
         ) rep ON true
         LEFT JOIN campanas c ON c.id = rep.campana_id
         WHERE ${sqlSancionDelSupervisor("s", "$1")}`,
        [supervisorId ?? null],
      ),
      pool.query<{
        clave: string;
        fecha: Date;
        motivo: string;
        campana_id: number | null;
        campana: string | null;
        aporte_id: number | null;
        quien: string | null;
        levantado_en: Date | null;
        usuario_id: number;
        nombre: string;
        apellidos: string;
      }>(
        `SELECT 'b' || a.id AS clave, a.created_at AS fecha, a.detalle->>'motivo' AS motivo,
                c.id AS campana_id, c.name AS campana, (a.detalle->>'aporteId')::int AS aporte_id,
                COALESCE(NULLIF(TRIM(q.nombre || ' ' || q.apellidos), ''), c.creator_name) AS quien,
                (SELECT MIN(d.created_at) FROM audit_log d
                  WHERE d.accion = 'campana.desbanear' AND d.objetivo_tipo = 'usuario'
                    AND d.objetivo_id = a.objetivo_id AND d.detalle->>'campanaId' = a.detalle->>'campanaId'
                    AND d.id > a.id) AS levantado_en,
                u.id AS usuario_id, u.nombre, u.apellidos
         FROM audit_log a
         JOIN usuarios u ON a.objetivo_tipo = 'usuario' AND u.id::text = a.objetivo_id
         LEFT JOIN campanas c ON c.id::text = a.detalle->>'campanaId'
         LEFT JOIN usuarios q ON q.id = a.actor_id
         WHERE a.accion = 'campana.banear'
           AND ($1::int IS NULL OR c.supervisor_id = $1)
         UNION ALL
         SELECT 'cb' || b.id, b.created_at, b.motivo, c.id, c.name, NULL,
                COALESCE(NULLIF(TRIM(q.nombre || ' ' || q.apellidos), ''), c.creator_name), NULL,
                u.id, u.nombre, u.apellidos
         FROM campana_baneados b
         JOIN usuarios u ON u.id = b.usuario_id
         JOIN campanas c ON c.id = b.campana_id
         LEFT JOIN usuarios q ON q.id = b.baneado_por
         WHERE ($1::int IS NULL OR c.supervisor_id = $1)
           AND NOT EXISTS (
           SELECT 1 FROM audit_log a
           WHERE a.accion = 'campana.banear' AND a.objetivo_tipo = 'usuario'
             AND a.objetivo_id = b.usuario_id::text AND a.detalle->>'campanaId' = b.campana_id::text
         )`,
        [supervisorId ?? null],
      ),
    ]);

    const ahora = Date.now();
    const registros: RegistroDeSancion[] = [
      ...cuenta.rows.map((s): RegistroDeSancion => {
        const usuario = `${s.nombre} ${s.apellidos}`.trim();
        const base = {
          id: `s${s.id}`,
          sancionId: String(s.id),
          usuarioId: String(s.usuario_id),
          usuario,
          motivo: s.detalle,
          campana: null,
          aporteId: null,
          porReportes:
            s.reportes > 0 && s.rep_tipo
              ? {
                  tipo: s.rep_tipo,
                  campana:
                    s.rep_campana_id && s.rep_campana ? { id: String(s.rep_campana_id), nombre: s.rep_campana } : null,
                  aporteId: s.rep_aporte_id ? String(s.rep_aporte_id) : null,
                  reportes: s.reportes,
                }
              : null,
          // "Automático": la suspensión o el baneo que trajo un aviso (o el baneo de los 3 strikes de antes).
          quien: s.aplicada_por === "Automático" ? "Escala de avisos" : s.aplicada_por,
          fecha: s.aplicada_en,
        };
        // Anulada por una apelación aceptada (2026-11-22, lib/apelaciones): ya no cuenta ni se restaura.
        if (s.anulada_en) {
          return {
            ...base,
            tipo: s.tipo === "STRIKE" ? "STRIKE" : s.tipo === "SUSPENSION_TEMPORAL" ? "SUSPENSION" : "BANEO",
            ...(s.tipo === "SUSPENSION_TEMPORAL" ? { dias: s.dias ?? 0 } : {}),
            estado: `Anulada por apelación el ${formatearFecha(s.anulada_en)}`,
            vigente: false,
            restaurable: false,
          };
        }
        if (s.tipo === "STRIKE") {
          return {
            ...base,
            tipo: "STRIKE",
            aviso: s.aviso ?? undefined,
            estado: `Aviso ${s.aviso} de ${AVISOS_PARA_BANEO}`,
            // Un aviso no bloquea por sí mismo: no cuenta entre las vigentes (lo que bloquea la cuenta).
            vigente: false,
            restaurable: false,
          };
        }
        if (s.tipo === "SUSPENSION_TEMPORAL") {
          const vence = new Date(s.aplicada_en.getTime() + (s.dias ?? 0) * 86_400_000);
          const vigente = s.activa && vence.getTime() > ahora;
          return {
            ...base,
            tipo: "SUSPENSION",
            dias: s.dias ?? 0,
            estado: !s.activa
              ? `Restaurada${s.restaurada_en ? ` el ${formatearFecha(s.restaurada_en)}` : ""}`
              : vigente
                ? `Vigente hasta el ${formatearFecha(vence)}`
                : `Venció el ${formatearFecha(vence)}`,
            vigente,
            restaurable: vigente,
          };
        }
        return {
          ...base,
          tipo: "BANEO",
          estado: s.activa
            ? "Vigente"
            : `Restaurado${s.restaurada_en ? ` el ${formatearFecha(s.restaurada_en)}` : ""}`,
          vigente: s.activa,
          restaurable: s.activa,
        };
      }),
      ...campana.rows.map((b): RegistroDeSancion => {
        const vigente = !b.levantado_en;
        return {
          id: b.clave,
          sancionId: null,
          usuarioId: String(b.usuario_id),
          usuario: `${b.nombre} ${b.apellidos}`.trim(),
          tipo: "BANEO_EN_CAMPANA",
          motivo: b.motivo,
          campana: b.campana_id && b.campana ? { id: String(b.campana_id), nombre: b.campana } : null,
          aporteId: b.aporte_id ? String(b.aporte_id) : null,
          porReportes: null,
          quien: b.quien ? `${b.quien} (creador)` : "Creador de la campaña",
          fecha: b.fecha,
          estado: vigente ? "Vigente" : `Levantado el ${formatearFecha(b.levantado_en as Date)}`,
          vigente,
          restaurable: false,
        };
      }),
    ];

    return registros.sort((a, b) => b.fecha.getTime() - a.fecha.getTime());
  } catch (error) {
    console.error("Error listando sanciones", error);
    return [];
  }
}
