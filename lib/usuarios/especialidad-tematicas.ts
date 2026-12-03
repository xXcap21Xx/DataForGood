// Grupo de temáticas de cada especialidad (2026-11-28, a pedido del usuario; tabla especialidad_tematicas). Lo arma
// el SuperUsuario en Usuarios › Especialidades y decide qué campañas en revisión ve un supervisor con esa
// especialidad (lib/supervision/alcance-tematico.ts). Solo temáticas aprobadas.
//   - gruposDeEspecialidades(): las temáticas de cada especialidad, para la lista del panel.
//   - tematicasParaAsignar(): el catálogo aprobado, para las casillas.
//   - reemplazarTematicas(): guarda el grupo completo de una especialidad (borra y vuelve a insertar).

import { pool } from "@/lib/db";

export type TematicaParaAsignar = { id: number; nombre: string };

/** Por id de especialidad, sus temáticas (de la A a la Z). */
export async function gruposDeEspecialidades(): Promise<Record<number, TematicaParaAsignar[]>> {
  const { rows } = await pool.query<{ especialidad_id: number; id: number; nombre: string }>(
    `SELECT et.especialidad_id, t.id, t.nombre
       FROM especialidad_tematicas et
       JOIN tematicas t ON t.id = et.tematica_id
      WHERE t.aprobada
      ORDER BY t.clave`,
  );
  const grupos: Record<number, TematicaParaAsignar[]> = {};
  for (const r of rows) (grupos[Number(r.especialidad_id)] ??= []).push({ id: Number(r.id), nombre: r.nombre });
  return grupos;
}

export async function tematicasParaAsignar(): Promise<TematicaParaAsignar[]> {
  const { rows } = await pool.query<{ id: number; nombre: string }>(
    `SELECT id, nombre FROM tematicas WHERE aprobada ORDER BY clave`,
  );
  return rows.map((r) => ({ id: Number(r.id), nombre: r.nombre }));
}

export type ResultadoDeGrupo =
  | { ok: true; especialidad: string; antes: string[]; despues: string[] }
  | { ok: false; error: string };

/** Deja a la especialidad exactamente con esas temáticas. Valida que existan y estén aprobadas. */
export async function reemplazarTematicas(especialidadId: number, tematicaIds: number[]): Promise<ResultadoDeGrupo> {
  const ids = [...new Set(tematicaIds)];
  if (!Number.isInteger(especialidadId) || especialidadId <= 0 || ids.some((id) => !Number.isInteger(id) || id <= 0)) {
    return { ok: false, error: "Datos inválidos." };
  }
  const cliente = await pool.connect();
  try {
    await cliente.query("BEGIN");
    const especialidad = await cliente.query<{ nombre: string }>(
      `SELECT nombre FROM especialidades WHERE id = $1 FOR UPDATE`,
      [especialidadId],
    );
    if (!especialidad.rows[0]) {
      await cliente.query("ROLLBACK");
      return { ok: false, error: "Esa especialidad ya no existe." };
    }
    const validas = await cliente.query<{ id: number; nombre: string }>(
      `SELECT id, nombre FROM tematicas WHERE id = ANY($1::int[]) AND aprobada ORDER BY clave`,
      [ids],
    );
    if (validas.rowCount !== ids.length) {
      await cliente.query("ROLLBACK");
      return { ok: false, error: "Alguna temática ya no existe o no está aprobada. Vuelve a cargar la página." };
    }
    const antes = await cliente.query<{ nombre: string }>(
      `SELECT t.nombre FROM especialidad_tematicas et JOIN tematicas t ON t.id = et.tematica_id
        WHERE et.especialidad_id = $1 ORDER BY t.clave`,
      [especialidadId],
    );
    await cliente.query(`DELETE FROM especialidad_tematicas WHERE especialidad_id = $1`, [especialidadId]);
    if (ids.length > 0) {
      await cliente.query(
        `INSERT INTO especialidad_tematicas (especialidad_id, tematica_id) SELECT $1, unnest($2::int[])`,
        [especialidadId, ids],
      );
    }
    await cliente.query("COMMIT");
    return {
      ok: true,
      especialidad: especialidad.rows[0].nombre,
      antes: antes.rows.map((r) => r.nombre),
      despues: validas.rows.map((r) => r.nombre),
    };
  } catch (error) {
    await cliente.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    cliente.release();
  }
}
