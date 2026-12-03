// Avisos a los supervisores en la campana de notificaciones (2026-10-15, a pedido del usuario). Antes un
// reporte solo subía un contador junto a "Supervisión" en el menú (ya quitado), sin decir de qué se trataba,
// y una campaña por revisar no avisaba de ninguna forma.
//   - reporte_nuevo: los reportes de campañas se envían a todos los supervisores; los de aportes,
//     solo al supervisor asignado a la campaña (a todos si no tiene uno activo y no la supervisa el
//     SuperUsuario; lib/reportes/alcance.ts). Llevan a /supervision/reportes.
//   - campana_por_revisar: una campaña entra a revisión (el creador la envía desde POST, PUT o PATCH de
//     /api/campanas, o el SuperUsuario revierte una decisión y la regresa a la fila con revertirAccion).
//     Lleva a /supervision/[id], donde se toma. Desde el 2026-11-28 solo a los supervisores que la tienen en su
//     alcance temático (lib/supervision/alcance-tematico.ts: temáticas asignadas a su especialidad).
//   - campana_editada: el creador guardó ajustes en la campaña que pausó la supervisión. Solo a quien la
//     supervisa (si la supervisa el SuperUsuario, queda en la bitácora). Lleva a /supervision/[id].
//     La que pausó el creador vuelve a revisión al editarla y se notifica como campana_por_revisar.
// A cada supervisor elegible según el tipo de aviso, menos las cuentas de `excluir` (quien reportó y la
// persona reportada; el creador de la campaña). Los reportes de aportes se limitan al supervisor asignado.
// El SuperUsuario no tiene cuenta de usuario: ve todo en /supervisar. Se envían en segundo plano, de 10 en 10.

import { pool } from "@/lib/db";
import { condicionDeRol } from "@/lib/usuarios/tabla-roles";
import { SQL_SANCION_BLOQUEANTE } from "@/lib/sanciones";
import { sqlSinResponsableDeReportes } from "@/lib/reportes/alcance";
import { notificar, type NuevaNotificacion } from "./notificaciones";
import { supervisoresParaLaTematica } from "@/lib/supervision/alcance-tematico";

const TAMANO_DE_TANDA = 10;

type Aviso = Omit<NuevaNotificacion, "usuarioId">;

/**
 * Manda `aviso` a los supervisores sin hacer esperar a quien originó el evento. Con `responsablesDe` (id de
 * campaña), solo a quien atiende sus reportes de aportes (lib/reportes/alcance.ts): su supervisor asignado
 * si está activo; si no tiene uno y no la supervisa el SuperUsuario, a todos.
 */
function avisarASupervisores(
  excluir: number[],
  crearAviso: () => Promise<Aviso | null>,
  responsablesDe?: number,
  soloA?: () => Promise<number[]>,
): void {
  void enviar(excluir, crearAviso, responsablesDe, soloA).catch((error) => console.error("Error avisando a los supervisores", error));
}

/** `soloA` (2026-11-28): además, solo a estas cuentas (el alcance temático de campana_por_revisar). */
async function enviar(
  excluir: number[],
  crearAviso: () => Promise<Aviso | null>,
  responsablesDe?: number,
  soloA?: () => Promise<number[]>,
): Promise<void> {
  const filtroDeDestinatario = responsablesDe === undefined
    ? ""
    : `AND EXISTS (
         SELECT 1 FROM campanas c
         WHERE c.id = $2 AND (c.supervisor_id = u.id OR ${sqlSinResponsableDeReportes("c")})
       )`;
  const parametros = responsablesDe === undefined
    ? [excluir.filter((id) => Number.isFinite(id))]
    : [excluir.filter((id) => Number.isFinite(id)), responsablesDe];
  const supervisores = await pool.query<{ id: number }>(
    `SELECT u.id FROM usuarios u
      WHERE ${condicionDeRol("u", "'supervisor'")}
        AND u.id <> ALL($1::int[])
        AND u.email_verificado
        AND u.eliminada_en IS NULL AND u.baja_solicitada_en IS NULL
        AND NOT ${SQL_SANCION_BLOQUEANTE}
        ${filtroDeDestinatario}`,
    parametros,
  );
  const permitidos = soloA ? new Set(await soloA()) : null;
  const ids = supervisores.rows.map((f) => Number(f.id)).filter((id) => !permitidos || permitidos.has(id));
  if (ids.length === 0) return;
  const aviso = await crearAviso();
  if (!aviso) return;

  for (let i = 0; i < ids.length; i += TAMANO_DE_TANDA) {
    await Promise.all(ids.slice(i, i + TAMANO_DE_TANDA).map((usuarioId) => notificar({ ...aviso, usuarioId })));
  }
}

async function nombreDeCampana(campanaId: number): Promise<string | null> {
  const { rows } = await pool.query<{ name: string }>(`SELECT name FROM campanas WHERE id = $1`, [campanaId]);
  return rows[0]?.name ?? null;
}

/** Un reporte nuevo: el de aporte se limita a quien atiende su campaña (lib/reportes/alcance.ts). */
type ReporteAvisado = {
  campanaId: number;
  reportadoId: number;
  reportadoPor: number;
  motivo: string | null;
  /** Otras cuentas que no deben recibirlo (p. ej. el creador de la campaña, si reporta un revisor). */
  excluir?: number[];
} & (
  | { tipo: "campana"; aporteId?: never }
  | { tipo: "aporte"; aporteId: number }
);

export function avisarReporteASupervisores(reporte: ReporteAvisado): void {
  const responsablesDe = reporte.tipo === "aporte" ? reporte.campanaId : undefined;
  avisarASupervisores([reporte.reportadoId, reporte.reportadoPor, ...(reporte.excluir ?? [])], async () => {
    const nombre = (await nombreDeCampana(reporte.campanaId)) ?? "una campaña";
    const motivo = reporte.motivo && reporte.motivo.length > 120 ? `${reporte.motivo.slice(0, 117)}…` : reporte.motivo;
    const porque = motivo ? ` por "${motivo}"` : "";
    return {
      tipo: "reporte_nuevo",
      titulo: reporte.tipo === "campana" ? "Nuevo reporte de una campaña" : "Nuevo reporte de un aporte",
      mensaje:
        reporte.tipo === "campana"
          ? `Reportaron la campaña "${nombre}"${porque}. Revísalo en Reportes de supervisión.`
          : `Reportaron a quien envió un aporte a "${nombre}"${porque}. Revísalo en Reportes de supervisión.`,
      campanaId: reporte.campanaId,
      enlace: "/supervision/reportes",
      metadata: { reporte: reporte.tipo, ...(reporte.aporteId ? { aporteId: reporte.aporteId } : {}) },
    };
  }, responsablesDe);
}

/**
 * Una campaña entró a revisión. `otraVez`: ya había pasado por revisión (la reenvió tras un rechazo o el
 * SuperUsuario revirtió una decisión). `excluir`: además del creador (p. ej. el supervisor revertido, que
 * ya recibe supervision_revertida).
 */
export function avisarCampanaPorRevisar(campana: { id: number; creadorId: number; otraVez?: boolean; excluir?: number[] }): void {
  avisarASupervisores([campana.creadorId, ...(campana.excluir ?? [])], async () => {
    // Sigue en revisión y sin supervisor (si alguien ya la tomó, no hace falta avisar).
    const { rows } = await pool.query<{ name: string }>(
      `SELECT name FROM campanas WHERE id = $1 AND status = 'en_revision' AND supervisor_id IS NULL AND NOT COALESCE(supervisado_por_root, false)`,
      [campana.id],
    );
    if (!rows[0]) return null;
    return {
      tipo: "campana_por_revisar",
      titulo: campana.otraVez ? "Una campaña vuelve a revisión" : "Nueva campaña por revisar",
      mensaje: `"${rows[0].name}" espera a que un supervisor la tome y la revise.`,
      campanaId: campana.id,
      enlace: `/supervision/${campana.id}`,
    };
  }, undefined, async () => {
    const { rows } = await pool.query<{ tematica: string }>(
      `SELECT COALESCE(NULLIF(tematica, ''), tag, '') AS tematica FROM campanas WHERE id = $1`,
      [campana.id],
    );
    return rows[0] ? supervisoresParaLaTematica(rows[0].tematica) : [];
  });
}

const NOMBRES_DE_CAMPOS: Record<string, string> = {
  name: "nombre",
  description: "descripción",
  organizer: "organización",
  tematica: "temática",
  proposito: "propósito",
  proposito_otro: "propósito",
  etiquetas: "etiquetas",
  data_types: "tipos de dato",
  formatos_de_documento: "formatos de archivo",
  checklist_secciones: "características",
  goal_contributions: "meta",
  quota_per_user: "cuota",
  cuota_por_tipo: "máximo por persona de cada tipo",
  limite_por_tipo: "límite por tipo de dato",
  start_date: "inicio",
  start_time: "inicio",
  end_date: "finalización",
  end_time: "finalización",
  location_state: "ubicación",
  location_city: "ubicación",
  location_colonia: "ubicación",
  todo_el_pais: "ubicación",
};

/** El creador guardó ajustes en la campaña que pausó la supervisión: avisa solo a quien la supervisa. */
export function avisarAjustesEnPausa(campana: {
  id: number;
  creadorId: number;
  supervisorId: number | string | null;
  campos: readonly string[];
}): void {
  const supervisorId = Number(campana.supervisorId);
  if (!campana.supervisorId || !Number.isFinite(supervisorId) || supervisorId === campana.creadorId) return;
  void (async () => {
    const nombre = (await nombreDeCampana(campana.id)) ?? "una campaña";
    const cambios = [...new Set(campana.campos.map((c) => NOMBRES_DE_CAMPOS[c] ?? c))];
    const lista = cambios.length > 1 ? `${cambios.slice(0, -1).join(", ")} y ${cambios.at(-1)}` : cambios[0];
    await notificar({
      usuarioId: supervisorId,
      tipo: "campana_editada",
      titulo: "Hicieron ajustes en una campaña pausada",
      mensaje: `Quien organiza "${nombre}" cambió ${lista}. Revisa que atienda el motivo de la pausa y decide si la reanudas.`,
      campanaId: campana.id,
      enlace: `/supervision/${campana.id}`,
      metadata: { campos: cambios },
    });
  })().catch((error) => console.error("Error avisando los ajustes de una campaña pausada", error));
}
