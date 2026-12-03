// Asignar una campaña en revisión a un supervisor (2026-11-30, a pedido del usuario: "el SuperUsuario debe tener el
// poder de asignarle la campaña que no ha tomado nadie, siempre y cuando sea acorde a las preferencias del supervisor").
// Solo una campaña en revisión que nadie ha tomado (ni un supervisor ni el SuperUsuario), y solo a un supervisor activo
// que no sea su creador y que la tenga en su alcance temático (las temáticas del grupo de su especialidad,
// lib/supervision/alcance-tematico.ts): fuera de él no podría abrirla ni dictaminarla. Queda como si él la hubiera
// tomado (campanas.supervisor_id), con bitácora supervision.asignar y aviso campana_asignada al supervisor.
// La usan /supervisar/[campaignId] (lista y botón) y asignarSupervisorComoSuperUsuario (lib/supervision/acciones-root.ts).

import { pool } from "@/lib/db";
import { registrarAuditoria } from "@/lib/auditoria";
import { notificar } from "@/lib/notificaciones/notificaciones";
import {
  alcancesDeSupervisores,
  campanaEnAlcance,
  errorDeAlcance,
  sqlSupervisorActivo,
} from "@/lib/supervision/alcance-tematico";
import { claveDeTematica } from "@/lib/tematicas/analizar";

export type SupervisorElegible = {
  id: number;
  nombre: string;
  especialidad: string | null;
  /** Campañas en revisión que ya tiene a su cargo, para repartir la carga. */
  enRevision: number;
};

export type OpcionesDeAsignacion =
  /** Se puede asignar: los supervisores que la tienen en su alcance (puede estar vacía). */
  | { asignable: true; tematica: string; supervisores: SupervisorElegible[] }
  /** No se puede: ya la tomó alguien o no está en revisión. */
  | { asignable: false };

type CampanaLibre = { tematica: string; creatorId: number | null };

async function campanaLibre(campanaId: string | number): Promise<CampanaLibre | null> {
  const { rows } = await pool.query<{ tematica: string; creator_id: number | null }>(
    `SELECT COALESCE(NULLIF(tematica, ''), tag, '') AS tematica, creator_id FROM campanas
      WHERE id = $1 AND status = 'en_revision' AND supervisor_id IS NULL AND NOT supervisado_por_root`,
    [campanaId],
  );
  const fila = rows[0];
  return fila ? { tematica: fila.tematica, creatorId: fila.creator_id == null ? null : Number(fila.creator_id) } : null;
}

/** A quién se le puede asignar la campaña: supervisores activos con su temática en el alcance, sin el creador. */
export async function opcionesDeAsignacion(campanaId: string | number): Promise<OpcionesDeAsignacion> {
  const campana = await campanaLibre(campanaId);
  if (!campana) return { asignable: false };

  const alcances = await alcancesDeSupervisores();
  const ids = [...alcances.entries()]
    .filter(([id, alcance]) =>
      id !== campana.creatorId && campanaEnAlcance(campana.tematica, { propias: alcance.tematicas.map(claveDeTematica) }),
    )
    .map(([id]) => id);
  if (ids.length === 0) return { asignable: true, tematica: campana.tematica, supervisores: [] };

  const { rows } = await pool.query<{ id: number; nombre: string; apellidos: string | null; specialty: string | null; en_revision: string }>(
    `SELECT u.id, u.nombre, u.apellidos, u.specialty,
            (SELECT COUNT(*) FROM campanas c WHERE c.supervisor_id = u.id AND c.status = 'en_revision') AS en_revision
       FROM usuarios u
      WHERE u.id = ANY($1::int[])`,
    [ids],
  );
  const supervisores = rows
    .map((f) => ({
      id: Number(f.id),
      nombre: `${f.nombre ?? ""} ${f.apellidos ?? ""}`.trim() || "Supervisor",
      especialidad: f.specialty?.trim() || null,
      enRevision: Number(f.en_revision),
    }))
    // Primero quien tiene menos a su cargo; luego por nombre.
    .sort((a, b) => a.enRevision - b.enRevision || a.nombre.localeCompare(b.nombre, "es"));
  return { asignable: true, tematica: campana.tematica, supervisores };
}

export type ResultadoDeAsignacion = { ok: true; mensaje: string } | { ok: false; error: string };

/** Asigna la campaña al supervisor. El SuperUsuario es quien asigna (la guardia está en la server action). */
export async function asignarCampanaASupervisor(
  campanaId: string | number,
  supervisorId: number,
): Promise<ResultadoDeAsignacion> {
  const campana = await campanaLibre(campanaId);
  if (!campana) return { ok: false, error: "Esta campaña ya no está libre: ya la tomó alguien o ya no está en revisión." };
  if (campana.creatorId === supervisorId) return { ok: false, error: "No se le puede asignar a quien la creó." };

  const supervisor = await pool.query<{ nombre: string; apellidos: string | null }>(
    `SELECT u.nombre, u.apellidos FROM usuarios u WHERE u.id = $1 AND ${sqlSupervisorActivo("u")}`,
    [supervisorId],
  );
  if (!supervisor.rows[0]) {
    return { ok: false, error: "Esa persona no es un supervisor activo (sin el rol, suspendida, baneada o con baja)." };
  }
  const fuera = await errorDeAlcance(supervisorId, campana.tematica);
  if (fuera) {
    return { ok: false, error: `No es acorde a sus preferencias: la campaña es de «${campana.tematica || "sin temática"}» y no está entre las temáticas de su especialidad.` };
  }

  // Atómico: si en el mismo momento alguien la tomó, no se pisa.
  const asignada = await pool.query<{ name: string }>(
    `UPDATE campanas SET supervisor_id = $2, updated_at = NOW()
      WHERE id = $1 AND status = 'en_revision' AND supervisor_id IS NULL AND NOT supervisado_por_root
        AND (creator_id IS NULL OR creator_id <> $2)
      RETURNING name`,
    [campanaId, supervisorId],
  );
  const nombreDeCampana = asignada.rows[0]?.name;
  if (!nombreDeCampana) return { ok: false, error: "Esta campaña ya no está libre: alguien la tomó mientras tanto." };

  const fila = supervisor.rows[0];
  const nombreDelSupervisor = `${fila.nombre ?? ""} ${fila.apellidos ?? ""}`.trim() || "el supervisor";
  await registrarAuditoria({
    actor: { tipo: "superusuario" },
    accion: "supervision.asignar",
    objetivo: { tipo: "campana", id: campanaId },
    detalle: { supervisorId, supervisor: nombreDelSupervisor },
  });
  await notificar({
    usuarioId: supervisorId,
    tipo: "campana_asignada",
    titulo: "Te asignaron una campaña para supervisar",
    mensaje: `El SuperUsuario te asignó "${nombreDeCampana}". Revísala y dictamina si se acepta o se rechaza.`,
    campanaId,
    enlace: `/supervision/${campanaId}`,
  });
  return { ok: true, mensaje: `Se asignó a ${nombreDelSupervisor}.` };
}
