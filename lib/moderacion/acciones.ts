"use server";

// Server actions de la moderación (2026-10-13): aplicarSancion (aviso, suspensión o baneo), restaurarAcceso,
// descartarReportes y quitarBloqueoDeDispositivo. Las usa quien modera desde dos zonas con las mismas
// pantallas (components/moderacion): el SuperUsuario en modo supervisor (/supervisar) y un usuario con
// rol de supervisor (/supervision). Antes eran del panel del SuperUsuario (/usuarios/sanciones, /reportes).
// Cada una recibe la zona y comprueba la sesión que le toca (lib/moderacion/moderador.ts); un supervisor
// no se modera a sí mismo. Registran en audit_log a nombre de quien modera y avisan a la persona.
// Desde el 2026-11-24 (a pedido del usuario), la suspensión, el baneo o el aviso que suspende o banea que pide un
// supervisor van como ticket al SuperUsuario (lib/tickets): no se aplican hasta que él los aprueba.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { pool } from "@/lib/db";
import { registrarAuditoria } from "@/lib/auditoria";
import { notificar } from "@/lib/notificaciones/notificaciones";
import { sqlSancionDelSupervisor, type TipoDeSancion } from "@/lib/usuarios/directorio";
import { quitarDeListaNegra } from "@/lib/usuarios/lista-negra";
import {
  avisarSancion,
  detalleDeAuditoria,
  errorDeSancionPedida,
  sancionarEnTransaccion,
  type SancionAplicada,
} from "@/lib/moderacion/sancionar";
import { leerClaveDeReportes } from "@/lib/reportes/motivos";
import { sqlDeClave, supervisorPuedeVerClaveDeReportes } from "@/lib/reportes/reportes";
import { sqlReporteVisibleParaSupervisor } from "@/lib/reportes/alcance";
import { restaurarBloqueoGlobal } from "@/lib/aportes/sanciones-anonimas";
import { recalcularContadores } from "@/lib/aportes/comun";
import { restaurarAportePorReporteDescartado } from "@/lib/gamificacion/recompensas";
import { actualizarMisiones } from "@/lib/gamificacion/misiones";
import { actorDeModerador, cuentaDelModerador, firmaDeModerador, moderadorDe } from "@/lib/moderacion/moderador";
import { rutasDeModeracion, type ZonaDeModeracion } from "@/lib/moderacion/rutas";
import { crearTicketDeSancion, registrarTicketCreado, requiereTicket } from "@/lib/tickets/crear";

export type ResultadoDeAccion = { ok: true } | { ok: false; error: string };

/** Largo máximo de la nota con la que se descartan reportes. */
const MAXIMO_NOTA = 500;

const NO_AUTORIZADO: ResultadoDeAccion = { ok: false, error: "No autorizado." };
const A_SI_MISMO: ResultadoDeAccion = { ok: false, error: "No puedes moderar tu propia cuenta." };

/** Las dos zonas muestran lo mismo, y el directorio del panel muestra el estado de la cuenta. */
function revalidarModeracion() {
  revalidatePath("/supervisar", "layout");
  revalidatePath("/supervision", "layout");
  revalidatePath("/usuarios", "layout");
  revalidatePath("/sanciones", "layout");
}

/**
 * Aviso, suspensión directa (2026-10-16) o baneo inmediato. Las reglas están en
 * lib/moderacion/sancionar.ts (la escala de avisos, los días de la suspensión, la lista negra). Con
 * `reportes` (desde la bandeja de reportes) resuelve en la misma transacción los reportes pendientes de
 * esa clave contra la persona.
 */
export async function aplicarSancion(
  zona: ZonaDeModeracion,
  usuarioId: string,
  datos: {
    tipo: TipoDeSancion;
    detalle: string;
    /** Solo con SUSPENSION_TEMPORAL: 2 o 7. */
    dias?: number;
    /** Clave de los reportes que se confirman ("campana-116" o "aporte-55"). */
    reportes?: string;
  },
): Promise<ResultadoDeAccion> {
  const moderador = await moderadorDe(zona);
  if (!moderador) return NO_AUTORIZADO;

  const numericId = Number(usuarioId);
  if (!Number.isInteger(numericId)) {
    return { ok: false, error: "ID de usuario inválido." };
  }
  if (cuentaDelModerador(moderador) === numericId) return A_SI_MISMO;

  // Una server action se puede invocar con cualquier dato: no basta con que
  // el formulario solo ofrezca estas opciones (sancionarEnTransaccion vuelve a validar).
  const detalle = typeof datos.detalle === "string" ? datos.detalle.trim() : "";
  const pedida = { tipo: datos.tipo, dias: datos.dias };
  const errorDePedida = errorDeSancionPedida(pedida, detalle);
  if (errorDePedida) return { ok: false, error: errorDePedida };
  const clave = datos.reportes === undefined ? null : leerClaveDeReportes(datos.reportes);
  if (datos.reportes !== undefined && !clave) {
    return { ok: false, error: "Reportes inválidos." };
  }
  if (clave && !(await supervisorPuedeVerClaveDeReportes(clave, cuentaDelModerador(moderador)))) {
    return NO_AUTORIZADO;
  }

  let reportesResueltos: number[] = [];
  let sancion: SancionAplicada;
  let ticketId: number | null = null;
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Supervisor con una sanción importante (2026-11-24): va como ticket al SuperUsuario y no se aplica todavía.
    if (moderador.tipo === "usuario" && (await requiereTicket(client, numericId, pedida))) {
      const t = await crearTicketDeSancion(client, {
        supervisorId: moderador.usuarioId,
        usuarioId: numericId,
        pedida,
        detalle,
        ...(clave && datos.reportes ? { reportes: { clave, texto: datos.reportes } } : {}),
      });
      if (!t.ok) {
        await client.query("ROLLBACK");
        client.release();
        return { ok: false, error: t.error };
      }
      ticketId = t.ticketId;
      await client.query("COMMIT");
    }
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    client.release();
    console.error("Error creando el ticket de sanción", error);
    return { ok: false, error: "No se pudo enviar la sanción al SuperUsuario." };
  }
  if (ticketId !== null) {
    client.release();
    await registrarTicketCreado(cuentaDelModerador(moderador) ?? 0, ticketId, {
      tipo: "sancion",
      usuario: numericId,
      sancion: pedida.tipo,
      ...(pedida.dias ? { dias: pedida.dias } : {}),
      zona,
      ...(datos.reportes ? { reportes: datos.reportes } : {}),
    });
    revalidarModeracion();
    revalidatePath("/tickets");
    redirect(`${rutasDeModeracion(zona).sanciones}?ticket=enviado`);
  }

  try {
    const r = await sancionarEnTransaccion(client, {
      usuarioId: numericId,
      pedida,
      detalle,
      firma: firmaDeModerador(moderador),
    });
    if (!r.ok) {
      await client.query("ROLLBACK");
      return { ok: false, error: r.error };
    }
    sancion = r.sancion;

    // Confirmar reportes: los pendientes de esa clave contra esta persona quedan resueltos con esta
    // sanción. Si otro moderador ya los resolvió, no se sanciona dos veces por lo mismo.
    if (clave) {
      const resueltos = await client.query<{ id: number }>(
        `UPDATE reportes
         SET estado = 'sancionado', sancion_id = $3, nota_de_resolucion = $4, resuelto_en = NOW()
         WHERE ${sqlDeClave(clave)} AND reportado_id = $2 AND estado = 'pendiente' AND ticket_id IS NULL
           AND EXISTS (
             SELECT 1 FROM campanas c
             WHERE c.id = reportes.campana_id AND ${sqlReporteVisibleParaSupervisor("reportes", "c", "$5")}
           )
         RETURNING id`,
        [clave.id, numericId, sancion.sancionId, detalle, cuentaDelModerador(moderador)],
      );
      if (resueltos.rowCount === 0) {
        await client.query("ROLLBACK");
        return { ok: false, error: "Esos reportes ya se resolvieron o esperan un ticket del SuperUsuario." };
      }
      reportesResueltos = resueltos.rows.map((row) => row.id);
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Error aplicando sanción", error);
    return { ok: false, error: "No se pudo aplicar la sanción." };
  } finally {
    client.release();
  }

  await registrarAuditoria({
    actor: actorDeModerador(moderador),
    accion: "sancion.aplicar",
    objetivo: { tipo: "usuario", id: numericId },
    detalle: {
      ...detalleDeAuditoria(sancion, detalle),
      zona,
      ...(clave ? { reportes: reportesResueltos, clave: datos.reportes } : {}),
    },
  });

  await avisarSancion(numericId, sancion, detalle);

  revalidarModeracion();
  redirect(rutasDeModeracion(zona).sanciones);
}

/** Levanta una suspensión o un baneo (un aviso no se restaura). Restaurar un baneo saca el correo de la lista negra. */
export async function restaurarAcceso(zona: ZonaDeModeracion, sancionId: string): Promise<ResultadoDeAccion> {
  const moderador = await moderadorDe(zona);
  if (!moderador) return NO_AUTORIZADO;

  const numericId = Number(sancionId);
  if (!Number.isInteger(numericId)) {
    return { ok: false, error: "ID de sanción inválido." };
  }

  try {
    // El contador de strikes NO se reinicia: se conserva para la escala de
    // penalización, así que esto solo cambia el estado de la cuenta.
    // $2: la cuenta del supervisor que modera, que no levanta sus propias sanciones y solo restaura las
    // que ve en su lista (2026-11-12, sqlSancionDelSupervisor); el SuperUsuario ($2 NULL), cualquiera.
    const result = await pool.query<{ usuario_id: number; tipo: string }>(
      `UPDATE sanciones SET activa = false, restaurada_en = NOW()
       -- Un aviso (STRIKE) no se restaura: cuenta para la escala para siempre.
       WHERE id = $1 AND activa = true AND tipo <> 'STRIKE'
         AND ($2::int IS NULL OR usuario_id <> $2)
         AND ${sqlSancionDelSupervisor("sanciones", "$2")}
       RETURNING usuario_id, tipo`,
      [numericId, cuentaDelModerador(moderador)],
    );
    if (result.rowCount === 0) {
      return { ok: false, error: "La sanción no existe o ya fue restaurada." };
    }

    // Restaurar un baneo saca su correo de la lista negra.
    if (result.rows[0].tipo === "BANEO_DE_CAMPANA") await quitarDeListaNegra(numericId);

    await registrarAuditoria({
      actor: actorDeModerador(moderador),
      accion: "sancion.restaurar",
      objetivo: { tipo: "usuario", id: result.rows[0].usuario_id },
      detalle: { sancionId: numericId, tipo: result.rows[0].tipo, zona },
    });
    await notificar({
      usuarioId: result.rows[0].usuario_id,
      tipo: "sancion_restaurada",
      titulo: "Recuperaste el acceso a tu cuenta",
      mensaje: "La administración levantó la sanción de tu cuenta. Ya puedes volver a participar.",
      // "Ver" lleva a su cuenta (2026-11-07, a pedido del usuario).
      enlace: "/cuenta",
      metadata: { sancionId: numericId, tipo: result.rows[0].tipo },
    });
  } catch (error) {
    console.error("Error restaurando acceso", error);
    return { ok: false, error: "No se pudo restaurar el acceso." };
  }

  revalidarModeracion();
  return { ok: true };
}

/**
 * Descarta todos los reportes pendientes de una campaña o de un aporte (`clave`: "campana-116" o
 * "aporte-55"): no ameritan aviso. Nota opcional. No cuenta para la escala de avisos. Confirmar un
 * reporte se hace con aplicarSancion desde .../sanciones/[usuarioId]?reportes=<clave>, que da el aviso
 * y marca los reportes como resueltos en la misma transacción.
 */
export async function descartarReportes(zona: ZonaDeModeracion, claveTexto: string, nota: string): Promise<ResultadoDeAccion> {
  const moderador = await moderadorDe(zona);
  if (!moderador) return NO_AUTORIZADO;

  const clave = leerClaveDeReportes(claveTexto);
  if (!clave) return { ok: false, error: "Reportes inválidos." };
  if (!(await supervisorPuedeVerClaveDeReportes(clave, cuentaDelModerador(moderador)))) {
    return NO_AUTORIZADO;
  }
  const texto = typeof nota === "string" ? nota.trim() : "";
  if (texto.length > MAXIMO_NOTA) return { ok: false, error: `La nota no puede pasar de ${MAXIMO_NOTA} caracteres.` };

  const client = await pool.connect();
  let misionRestaurada: { usuarioId: number; enviadoEn: string } | null = null;
  const aportesRestaurados: { usuarioId: number; campanaId: number; aporteId: number; estado: string }[] = [];
  try {
    await client.query("BEGIN");
    const caso = await client.query<{ campana_id: number }>(
      `SELECT campana_id FROM reportes WHERE ${sqlDeClave(clave)} LIMIT 1`, [clave.id],
    );
    if (caso.rows[0]) await client.query(`SELECT 1 FROM campanas WHERE id = $1 FOR NO KEY UPDATE`, [caso.rows[0].campana_id]);
    // $3: un supervisor no descarta los reportes contra él mismo (tampoco los ve en la bandeja).
    const { rows } = await client.query<{ id: number; tipo: string; origen: string; aporte_id: number | null; aporte_estado_anterior: Record<string, unknown> | null; campana_id: number }>(
      `UPDATE reportes
       SET estado = 'descartado', nota_de_resolucion = $2, resuelto_en = NOW()
       WHERE ${sqlDeClave(clave)} AND estado = 'pendiente' AND ticket_id IS NULL
         AND ($3::int IS NULL OR reportado_id IS DISTINCT FROM $3)
         AND EXISTS (
           SELECT 1 FROM campanas c
           WHERE c.id = reportes.campana_id AND ${sqlReporteVisibleParaSupervisor("reportes", "c", "$4")}
         )
       RETURNING id, tipo, origen, aporte_id, aporte_estado_anterior, campana_id`,
      [clave.id, texto || null, cuentaDelModerador(moderador), cuentaDelModerador(moderador)],
    );
    if (rows.length === 0) {
      await client.query("ROLLBACK");
      return { ok: false, error: "Ya no hay reportes pendientes aquí (o esperan un ticket del SuperUsuario)." };
    }

    for (const reporte of rows) {
      const anterior = reporte.aporte_estado_anterior;
      if (reporte.tipo !== "aporte" || reporte.origen !== "supervision" || !reporte.aporte_id || !anterior) continue;
      if (!["pendiente", "espera_final", "aceptado"].includes(String(anterior.status))) continue;
      // En una campaña finalizada el reporte ocultó la calificación sin cambiar el estado aceptado.
      if (anterior.status === "aceptado") {
        const vigente = await client.query(`UPDATE aportes SET calificacion = $2 WHERE id = $1 AND status = 'aceptado' RETURNING id`,
          [reporte.aporte_id, anterior.calificacion ?? null]);
        if (vigente.rowCount) continue;
      }
      const restaurado = await client.query<{ user_id: number | null; campaign_id: number }>(
        `UPDATE aportes SET status = $2, rejection_reason = $3, calificacion = $4,
           first_pass_by = $5, first_pass_by_user_id = $6, reviewed_at = $7,
           updated_at = NOW()
         WHERE id = $1 AND status = 'rechazado' AND rejection_reason LIKE 'Reportado:%'
         RETURNING user_id, campaign_id`,
        [reporte.aporte_id, anterior.status, anterior.rejection_reason ?? null, anterior.calificacion ?? null,
          anterior.first_pass_by ?? null, anterior.first_pass_by_user_id ?? null, anterior.reviewed_at ?? null],
      );
      if (!restaurado.rowCount) continue;
      if (restaurado.rows[0].user_id != null) aportesRestaurados.push({
        usuarioId: Number(restaurado.rows[0].user_id), campanaId: Number(restaurado.rows[0].campaign_id),
        aporteId: reporte.aporte_id, estado: String(anterior.status),
      });
      await recalcularContadores(reporte.campana_id, client);
      if (anterior.status === "aceptado") {
        misionRestaurada = await restaurarAportePorReporteDescartado(client, reporte.aporte_id);
      }
    }
    await client.query("COMMIT");

    await registrarAuditoria({
      actor: actorDeModerador(moderador),
      accion: "reporte.descartar",
      objetivo: { tipo: clave.tipo, id: clave.id },
      detalle: { reportes: rows.map((r) => r.id), nota: texto || null, zona },
    });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Error descartando reportes", error);
    return { ok: false, error: "No se pudieron descartar los reportes." };
  } finally {
    client.release();
  }

  if (misionRestaurada) await actualizarMisiones(misionRestaurada.usuarioId, [misionRestaurada.enviadoEn]);
  for (const aporte of aportesRestaurados) {
    await notificar({
      usuarioId: aporte.usuarioId,
      tipo: "aporte_restituido",
      titulo: "Reporte descartado: aporte restituido",
      mensaje: aporte.estado === "aceptado"
        ? "Supervisión descartó el reporte y tu aporte volvió a estar aceptado."
        : "Supervisión descartó el reporte y tu aporte volvió a revisión.",
      campanaId: aporte.campanaId,
      enlace: `/mis-aportes/${aporte.campanaId}/${aporte.aporteId}`,
      metadata: { aporteId: String(aporte.aporteId) },
    }).catch((error) => console.error("No se pudo avisar la restitución del aporte", error));
  }
  revalidarModeracion();
  return { ok: true };
}

/** Quita el bloqueo global de un dispositivo anónimo antes de que venza (lib/aportes/sanciones-anonimas.ts). */
export async function quitarBloqueoDeDispositivo(zona: ZonaDeModeracion, bloqueoId: string): Promise<ResultadoDeAccion> {
  const moderador = await moderadorDe(zona);
  if (!moderador) return NO_AUTORIZADO;

  const id = Number(bloqueoId);
  if (!Number.isInteger(id) || id <= 0) return { ok: false, error: "ID de bloqueo inválido." };

  try {
    if (!(await restaurarBloqueoGlobal(id, actorDeModerador(moderador)))) {
      return { ok: false, error: "El bloqueo no existe o ya se quitó." };
    }
  } catch (error) {
    console.error("Error quitando bloqueo de dispositivo", error);
    return { ok: false, error: "No se pudo quitar el bloqueo." };
  }

  revalidarModeracion();
  return { ok: true };
}
