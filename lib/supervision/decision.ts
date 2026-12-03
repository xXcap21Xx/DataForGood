// Reglas de supervisión de campañas, en un solo lugar: tomar una campaña y dictaminarla
// (aceptada o rechazada, con sanción opcional al creador; "reportada" ya no se puede dar desde el
// 2026-10-16, solo queda en el historial). Las usan PATCH /api/campanas/[id] (supervisor) y
// lib/supervision/acciones-root.ts (SuperUsuario). Notifican al creador y escriben en audit_log.

import { revalidatePath } from "next/cache";
import { errorDeAlcance } from "@/lib/supervision/alcance-tematico";
import type { PoolClient } from "pg";

import { pool } from "@/lib/db";
import { registrarAuditoria, type ActorDeAuditoria } from "@/lib/auditoria";
import { notificar } from "@/lib/notificaciones/notificaciones";
import {
  avisarSancion,
  detalleDeAuditoria,
  errorDeSancionPedida,
  sancionarEnTransaccion,
  type SancionAplicada,
  type SancionPedida,
} from "@/lib/moderacion/sancionar";
import { crearTicketDeSancion, registrarTicketCreado, requiereTicket } from "@/lib/tickets/crear";
import {
  MAXIMO_EXPLICACION_DE_RECHAZO,
  MOTIVOS_DE_RECHAZO_DE_CAMPANA,
  MOTIVO_CAMPANA_SIMILAR,
  OTRO_MOTIVO,
  motivoExigeExplicacion,
  textoDelMotivoDeRechazo,
} from "@/lib/reportes/motivos";
import { obtenerCampanasSimilares } from "@/lib/supervision/similares";
import { validarDatosDeAceptacion } from "@/lib/supervision/aceptacion";

export type AccionDeSupervision = "aceptada" | "rechazada";

export const ACCIONES_DE_SUPERVISION = new Set<string>(["aceptada", "rechazada"]);

/**
 * Quién dictamina: un usuario con rol de supervisor (fila de `usuarios`) o el
 * SuperUsuario desde /supervisar, que no tiene fila en `usuarios` (ver
 * lib/rootSession.ts). Por eso lo del SuperUsuario se marca con
 * `campanas.supervisado_por_root` / `campana_supervisores.por_superusuario`
 * en vez de un `supervisor_id`.
 */
export type AutorDeDecision = { tipo: "usuario"; usuarioId: number } | { tipo: "root" };

function actorDeAuditoria(autor: AutorDeDecision): ActorDeAuditoria {
  return autor.tipo === "root" ? { tipo: "superusuario" } : { tipo: "usuario", id: autor.usuarioId };
}

export type ResultadoDeDecision =
  | { ok: true; nextStatus: string; mensaje: string }
  | { ok: false; status: 400 | 403 | 404 | 409 | 500; error: string };

/**
 * Una campaña la supervisa un solo supervisor: quien la toma primero de forma
 * explícita o al emitir un dictamen. El UPDATE es atómico (solo pasa si sigue
 * en revisión y sin supervisor), así que si dos la toman a la vez, gana uno.
 * Una vez tomada se queda con ese supervisor, también si el creador la
 * corrige y la reenvía tras un rechazo.
 */
export async function tomarCampanaParaSupervisar(
  campanaId: string | number,
  autor: AutorDeDecision,
): Promise<{ ok: true } | { ok: false; status: 403 | 404 | 409; error: string }> {
  const supervisorId = autor.tipo === "usuario" ? autor.usuarioId : null;
  const porRoot = autor.tipo === "root";

  // Un supervisor solo toma campañas de las temáticas asignadas a su especialidad,
  // incluso si la había tomado antes de un cambio en el grupo.
  if (autor.tipo === "usuario") {
    const revisable = await pool.query<{ tematica: string }>(
      `SELECT COALESCE(NULLIF(tematica, ''), tag, '') AS tematica FROM campanas
        WHERE id = $1 AND status = 'en_revision'
          AND ((supervisor_id IS NULL AND NOT supervisado_por_root) OR supervisor_id = $2)`,
      [campanaId, autor.usuarioId],
    );
    if (revisable.rows[0]) {
      const fuera = await errorDeAlcance(autor.usuarioId, revisable.rows[0].tematica);
      if (fuera) return { ok: false, status: 403, error: fuera };
    }
  }

  const tomada = await pool.query(
    `UPDATE campanas
     SET supervisor_id = $2, supervisado_por_root = $3, updated_at = NOW()
     WHERE id = $1
       AND status = 'en_revision'
       AND supervisor_id IS NULL
       AND NOT supervisado_por_root
       AND ($2::int IS NULL OR creator_id <> $2::int)
     RETURNING id`,
    [campanaId, supervisorId, porRoot],
  );
  if (tomada.rowCount !== 0) {
    await registrarAuditoria({
      actor: actorDeAuditoria(autor),
      accion: "supervision.tomar",
      objetivo: { tipo: "campana", id: campanaId },
    });
    return { ok: true };
  }

  // No se pudo: averiguar por qué para dar un mensaje útil.
  const actual = await pool.query(
    `SELECT status, creator_id, supervisor_id, supervisado_por_root FROM campanas WHERE id = $1 LIMIT 1`,
    [campanaId],
  );
  if (actual.rowCount === 0) return { ok: false, status: 404, error: "Campaña no encontrada" };
  const fila = actual.rows[0];

  if (esSuSupervisor(fila, autor)) return { ok: true };
  if (autor.tipo === "usuario" && Number(fila.creator_id) === autor.usuarioId) {
    return { ok: false, status: 403, error: "No puedes supervisar una campaña que creaste" };
  }
  if (fila.supervisor_id != null || fila.supervisado_por_root) {
    return { ok: false, status: 409, error: "Otro supervisor ya está supervisando esta campaña" };
  }
  return { ok: false, status: 409, error: "Solo se pueden tomar campañas en revisión" };
}

function esSuSupervisor(
  fila: { supervisor_id: unknown; supervisado_por_root: unknown },
  autor: AutorDeDecision,
): boolean {
  return autor.tipo === "root"
    ? Boolean(fila.supervisado_por_root)
    : fila.supervisor_id != null && Number(fila.supervisor_id) === autor.usuarioId;
}

/** Lo que llega con el dictamen. Al aceptar no se usa nada; al rechazar, el motivo y la sanción opcional. */
export type EntradaDeDecision = {
  /** Motivo elegido de MOTIVOS_DE_RECHAZO_DE_CAMPANA (lib/reportes/motivos.ts). */
  motivoDeLista?: unknown;
  /** Explicación con palabras propias (antes era el único motivo). */
  motivo?: unknown;
  /** Sanción al creador al rechazar: { tipo: "STRIKE" | "SUSPENSION_TEMPORAL" | "BANEO_DE_CAMPANA", dias? }. */
  sancion?: unknown;
  /**
   * Con "Ya existe una campaña similar" (2026-11-11, a pedido del usuario): ids de las campañas a las que
   * se parece, de las que muestra la supervisión (obtenerCampanasSimilares). El creador las ve en el rechazo.
   */
  similares?: unknown;
  notaParaCreador?: unknown;
  campanaRelacionadaId?: unknown;
};

type CampanaParecida = { id: number; nombre: string };

/**
 * Las campañas similares que eligió la supervisión, comprobadas contra las que de verdad se le parecen
 * ahora: no se puede nombrar cualquier campaña. Si hay similares, hay que elegir al menos una; si no hay
 * ninguna (se parece a una pausada o en revisión, que no salen en la lista), basta la explicación.
 */
async function elegirCampanasParecidas(
  campanaId: number | string,
  valor: unknown,
): Promise<{ ok: true; campanas: CampanaParecida[] } | { ok: false; error: string }> {
  const pedidas = Array.isArray(valor) ? valor.map((v) => String(v).trim()) : [];
  if (pedidas.some((id) => !/^\d{1,9}$/.test(id))) return { ok: false, error: "Campaña similar inválida" };
  const ids = Array.from(new Set(pedidas));

  const disponibles = (await obtenerCampanasSimilares(campanaId))?.campanas ?? [];
  if (disponibles.length === 0) return { ok: true, campanas: [] };
  if (ids.length === 0) return { ok: false, error: "Elige a qué campaña o campañas se parece" };

  const porId = new Map(disponibles.map((c) => [c.id, c]));
  const campanas: CampanaParecida[] = [];
  for (const id of ids) {
    const encontrada = porId.get(id);
    if (!encontrada) {
      return { ok: false, error: "Una de las campañas elegidas ya no está entre las similares. Vuelve a cargar la página" };
    }
    campanas.push({ id: Number(encontrada.id), nombre: encontrada.name });
  }
  return { ok: true, campanas };
}

/** La sanción pedida, o null si no se pidió. Lo inválido lo rechaza errorDeSancionPedida. */
function leerSancionPedida(valor: unknown): SancionPedida | null {
  if (!valor || typeof valor !== "object") return null;
  const v = valor as { tipo?: unknown; dias?: unknown };
  if (typeof v.tipo !== "string" || !v.tipo) return null;
  return { tipo: v.tipo as SancionPedida["tipo"], dias: v.dias === undefined ? undefined : Number(v.dias) };
}

/**
 * Aceptar o rechazar una campaña en revisión. "Reportar" ya no existe (2026-10-16, a pedido del usuario):
 * quien supervisa ya puede sancionar, así que al rechazar puede sancionar al creador ahí mismo con un aviso,
 * una suspensión o el baneo. Esa sanción deja un reporte ya resuelto (`origen = 'rechazo'`) que se ve en
 * reportes y sanciones de la supervisión, la del SuperUsuario y la de los supervisores.
 */
export async function registrarDecisionDeCampana(
  campanaId: string | number,
  accion: AccionDeSupervision,
  entrada: EntradaDeDecision,
  autor: AutorDeDecision,
  /**
   * Si está libre, permitir tomarla al dictaminar. La toma va después de validar todo:
   * un rechazo sin motivo no debe dejar la campaña asignada y bloqueada para otros supervisores.
   */
  opciones: { tomarSiEstaLibre?: boolean } = {},
): Promise<ResultadoDeDecision> {
  const existing = await pool.query(
    `SELECT id, status, creator_id, name, start_date, start_time, end_date, end_time, supervisor_id, supervisado_por_root,
            COALESCE(NULLIF(tematica, ''), tag, '') AS tematica_actual
     FROM campanas WHERE id = $1 LIMIT 1`,
    [campanaId],
  );
  if (existing.rowCount === 0) {
    return { ok: false, status: 404, error: "Campaña no encontrada" };
  }
  const campana = existing.rows[0];

  // Un supervisor puede crear campañas, pero no dictaminar las suyas.
  if (autor.tipo === "usuario" && Number(campana.creator_id) === autor.usuarioId) {
    return { ok: false, status: 403, error: "No puedes supervisar una campaña que creaste" };
  }
  if (!ACCIONES_DE_SUPERVISION.has(accion)) {
    return { ok: false, status: 400, error: "Acción de supervisión inválida" };
  }
  // Aceptar o rechazar solo en revisión (antes no se comprobaba: por la API se podía "rechazar" una activa).
  if (String(campana.status) !== "en_revision") {
    return { ok: false, status: 400, error: "Solo se aceptan o rechazan campañas en revisión" };
  }
  // Solo el supervisor que la tomó dictamina (o quien la toma al decidir, si está libre).
  const tomarAlDecidir =
    opciones.tomarSiEstaLibre === true && campana.supervisor_id == null && !campana.supervisado_por_root;
  // Alcance temático: se exige tanto al tomar como a quien ya tenía asignada la campaña.
  if (autor.tipo === "usuario" && (tomarAlDecidir || esSuSupervisor(campana, autor))) {
    const fuera = await errorDeAlcance(autor.usuarioId, String(campana.tematica_actual ?? ""));
    if (fuera) return { ok: false, status: 403, error: fuera };
  }
  if (!esSuSupervisor(campana, autor) && !tomarAlDecidir) {
    return {
      ok: false,
      status: 403,
      error: campana.supervisor_id != null || campana.supervisado_por_root
        ? "Esta campaña la supervisa otro supervisor"
        : "Primero toma la campaña con \"Supervisar esta campaña\"",
    };
  }

  if (accion === "rechazada") return rechazar(campana, entrada, autor, tomarAlDecidir);

  const disponibles = entrada.campanaRelacionadaId != null && entrada.campanaRelacionadaId !== ""
    ? (await obtenerCampanasSimilares(campana.id))?.campanas ?? []
    : [];
  const datos = validarDatosDeAceptacion(entrada, disponibles);
  if (!datos.ok) return { ok: false, status: 400, error: datos.error };
  const notaParaCreador = datos.nota;
  const relacionada = datos.relacionada;

  // Si el cierre venció mientras esperaba en la cola, al aceptarla se activaría y finalizaría sola
  // (2026-11-04). Va antes de tomarla: rechazarla deja que quien la organiza ponga una fecha nueva.
  // Import dinámico: lib/campaign-date importa notificaciones.
  const { hasCampaignEnded, normalizeCampaignDate, normalizeCampaignTime } = await import("@/lib/campaign-date");
  if (hasCampaignEnded(normalizeCampaignDate(campana.end_date), normalizeCampaignTime(campana.end_time))) {
    return {
      ok: false,
      status: 400,
      error: "La fecha de finalización de esta campaña ya pasó: recházala para que quien la organiza ponga una nueva",
    };
  }

  if (tomarAlDecidir) {
    const tomada = await tomarCampanaParaSupervisar(campanaId, autor);
    if (!tomada.ok) return tomada;
  }

  // Aceptada (2026-11-01, a pedido del usuario): se activa sola al llegar su fecha de inicio
  // (activateScheduledCampaigns, con el enlace público y los avisos de campaña nueva) y su creador puede
  // activarla antes desde /mis-campanas (PATCH { status: "activa" }). Del 2026-10-31 al 2026-11-01
  // esperaba a que el creador la activara (espera_activacion, ya sin uso).
  const nextStatus = "aceptada";
  const supervisorId = autor.tipo === "usuario" ? autor.usuarioId : null;
  const porRoot = autor.tipo === "root";

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const cambiada = await client.query(
      `UPDATE campanas SET status = $2, espera_activacion = false, updated_at = NOW()
       WHERE id = $1 AND status = 'en_revision' RETURNING id`,
      [campanaId, nextStatus],
    );
    if (!cambiada.rowCount) {
      await client.query("ROLLBACK");
      return { ok: false, status: 409, error: "La campaña cambió mientras tanto. Vuelve a cargar la página" };
    }
    await client.query(
      `INSERT INTO campana_supervisores
         (campana_id, supervisor_id, por_superusuario, accion, motivo, nota_para_creador, campana_relacionada_id, created_at)
       VALUES ($1, $2, $3, 'aceptada', NULL, $4, $5, NOW())`,
      [campanaId, supervisorId, porRoot, notaParaCreador || null, relacionada?.id ?? null],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Error aceptando la campaña", error);
    return { ok: false, status: 500, error: "No se pudo aceptar la campaña" };
  } finally {
    client.release();
  }

  await registrarAuditoria({
    actor: actorDeAuditoria(autor),
    accion: "supervision.dictaminar",
    objetivo: { tipo: "campana", id: campanaId },
    detalle: { accion, motivo: null, notaParaCreador: notaParaCreador || null, campanaRelacionadaId: relacionada?.id ?? null, campanaRelacionadaNombre: relacionada?.nombre ?? null, estadoAnterior: "en_revision", estadoNuevo: nextStatus },
  });

  await notificar({
    usuarioId: campana.creator_id,
    campanaId,
    metadata: { ...(relacionada ? { campanaRelacionadaId: relacionada.id } : {}) },
    tipo: "campana_aceptada",
    titulo: "Campaña aceptada",
    mensaje: `Tu campaña "${campana.name}" fue aceptada. Se activará sola en su fecha de inicio; si quieres empezar antes, actívala desde Mis campañas.${notaParaCreador ? ` Mensaje del supervisor: ${notaParaCreador}` : ""}${relacionada ? ` Campaña relacionada: ${relacionada.nombre}.` : ""}`,
    enlace: `/mis-campanas/${campanaId}`,
  });

  // Si su inicio ya llegó, se activa ahora. Import dinámico: lib/campaign-date importa notificaciones.
  const { activateScheduledCampaigns } = await import("@/lib/campaign-date");
  await activateScheduledCampaigns();

  return {
    ok: true,
    nextStatus,
    mensaje: "Campaña aceptada; se activará sola en su fecha de inicio",
  };
}

/**
 * El reporte que deja el rechazo con sanción, ya resuelto con ella: así se ve en reportes (resueltos) y en sanciones
 * de las dos zonas de moderación. Si ese supervisor ya la había reportado, se reutiliza su reporte. Lo usan el
 * rechazo de abajo y la aprobación de un ticket de sanción pedido al rechazar (lib/tickets/resolver.ts, 2026-11-24).
 */
export async function guardarReporteDeRechazo(
  client: PoolClient,
  r: {
    campanaId: number;
    creadorId: number;
    supervisorId: number | null;
    porRoot: boolean;
    lista: string | null;
    explicacion: string | null;
    motivo: string;
    sancionId: number;
  },
): Promise<void> {
  await client.query(
    `INSERT INTO reportes (tipo, campana_id, reportado_id, reportado_por, por_superusuario, origen,
                           motivo, descripcion, estado, nota_de_resolucion, sancion_id, resuelto_en)
     VALUES ('campana', $1, $2, $3, $4, 'rechazo', $5, $6, 'sancionado', $7, $8, NOW())
     ON CONFLICT (campana_id, reportado_por) WHERE tipo = 'campana'
     DO UPDATE SET estado = 'sancionado', origen = 'rechazo', nota_de_resolucion = EXCLUDED.nota_de_resolucion,
                   sancion_id = EXCLUDED.sancion_id, resuelto_en = NOW()`,
    [
      r.campanaId,
      r.creadorId,
      r.supervisorId,
      r.porRoot,
      r.lista && r.lista !== OTRO_MOTIVO ? r.lista : null,
      r.explicacion,
      `Campaña rechazada con sanción. ${r.motivo}`,
      r.sancionId,
    ],
  );
}

/**
 * Rechazo, con sanción opcional al creador, en una sola transacción: estado, historial de dictámenes,
 * la sanción (lib/moderacion/sancionar.ts) y su reporte ya resuelto. Si algo falla, no queda nada a medias.
 */
async function rechazar(
  campana: { id: number; creator_id: number; name: string },
  entrada: EntradaDeDecision,
  autor: AutorDeDecision,
  tomarAlDecidir: boolean,
): Promise<ResultadoDeDecision> {
  const lista =String(entrada.motivoDeLista ?? "").trim() || null;
  const explicacion = String(entrada.motivo ?? "").trim() || null;
  if (lista && !MOTIVOS_DE_RECHAZO_DE_CAMPANA.includes(lista)) {
    return { ok: false, status: 400, error: "Motivo de rechazo inválido" };
  }
  if (!lista && !explicacion) {
    return { ok: false, status: 400, error: "El motivo es obligatorio al rechazar una campaña" };
  }
  if (motivoExigeExplicacion(lista) && !explicacion) {
    return { ok: false, status: 400, error: `Con «${lista}», explica el motivo del rechazo` };
  }
  if (explicacion && explicacion.length > MAXIMO_EXPLICACION_DE_RECHAZO) {
    return { ok: false, status: 400, error: `La explicación no puede pasar de ${MAXIMO_EXPLICACION_DE_RECHAZO} caracteres` };
  }
  let parecidas: CampanaParecida[] = [];
  if (lista === MOTIVO_CAMPANA_SIMILAR) {
    const elegidas = await elegirCampanasParecidas(campana.id, entrada.similares);
    if (!elegidas.ok) return { ok: false, status: 400, error: elegidas.error };
    parecidas = elegidas.campanas;
  }
  const motivo = textoDelMotivoDeRechazo(lista, explicacion, parecidas.map((c) => c.nombre));

  const pedida = leerSancionPedida(entrada.sancion);
  const detalleDeSancion = `Campaña "${campana.name}" rechazada por la supervisión. Motivo: ${motivo}`;
  if (pedida) {
    const error = errorDeSancionPedida(pedida, detalleDeSancion);
    if (error) return { ok: false, status: 400, error };
  }

  // Ya validado todo: si se toma al decidir, ahora.
  if (tomarAlDecidir) {
    const tomada = await tomarCampanaParaSupervisar(campana.id, autor);
    if (!tomada.ok) return tomada;
  }

  const supervisorId = autor.tipo === "usuario" ? autor.usuarioId : null;
  const porRoot = autor.tipo === "root";
  let sancion: SancionAplicada | null = null;
  // Ticket de la sanción (2026-11-24): la que pide un supervisor y suspende o banea espera al SuperUsuario.
  let ticketId: number | null = null;
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Condicional al estado: si otro la cambió mientras tanto, no se rechaza encima.
    const cambiada = await client.query(
      `UPDATE campanas SET status = 'rechazada', updated_at = NOW() WHERE id = $1 AND status = 'en_revision' RETURNING id`,
      [campana.id],
    );
    if (cambiada.rowCount === 0) {
      await client.query("ROLLBACK");
      return { ok: false, status: 409, error: "La campaña cambió mientras tanto. Vuelve a cargar la página" };
    }

    const dictamen = await client.query<{ id: number }>(
      `INSERT INTO campana_supervisores (campana_id, supervisor_id, por_superusuario, accion, motivo, created_at)
       VALUES ($1, $2, $3, 'rechazada', $4, NOW())
       RETURNING id`,
      [campana.id, supervisorId, porRoot, motivo],
    );
    if (parecidas.length > 0) {
      await client.query(
        `INSERT INTO rechazo_campanas_similares (dictamen_id, campana_id, orden)
         SELECT $1, ids.id, ids.orden - 1 FROM unnest($2::int[]) WITH ORDINALITY AS ids(id, orden)`,
        [dictamen.rows[0].id, parecidas.map((c) => c.id)],
      );
    }

    if (pedida && autor.tipo === "usuario" && (await requiereTicket(client, Number(campana.creator_id), pedida))) {
      const t = await crearTicketDeSancion(client, {
        supervisorId: autor.usuarioId,
        usuarioId: Number(campana.creator_id),
        pedida,
        detalle: detalleDeSancion,
        rechazo: { campanaId: campana.id, lista, explicacion, motivo },
      });
      if (!t.ok) {
        await client.query("ROLLBACK");
        return { ok: false, status: 409, error: t.error };
      }
      ticketId = t.ticketId;
    } else if (pedida) {
      let firma = "SuperUsuario";
      if (autor.tipo === "usuario") {
        const { rows } = await client.query<{ nombre: string }>(
          `SELECT TRIM(nombre || ' ' || apellidos) AS nombre FROM usuarios WHERE id = $1`,
          [autor.usuarioId],
        );
        firma = `Supervisor: ${rows[0]?.nombre || "Supervisor"}`.slice(0, 120);
      }
      const r = await sancionarEnTransaccion(client, {
        usuarioId: Number(campana.creator_id),
        pedida,
        detalle: detalleDeSancion,
        firma,
      });
      if (!r.ok) {
        await client.query("ROLLBACK");
        return { ok: false, status: 400, error: r.error };
      }
      sancion = r.sancion;

      await guardarReporteDeRechazo(client, {
        campanaId: campana.id,
        creadorId: Number(campana.creator_id),
        supervisorId,
        porRoot,
        lista,
        explicacion,
        motivo,
        sancionId: sancion.sancionId,
      });
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Error rechazando la campaña", error);
    return { ok: false, status: 500, error: "No se pudo rechazar la campaña" };
  } finally {
    client.release();
  }

  await registrarAuditoria({
    actor: actorDeAuditoria(autor),
    accion: "supervision.dictaminar",
    objetivo: { tipo: "campana", id: campana.id },
    detalle: {
      accion: "rechazada",
      motivo,
      ...(parecidas.length > 0 ? { similares: parecidas.map((c) => c.id) } : {}),
      estadoAnterior: "en_revision",
      estadoNuevo: "rechazada",
      ...(sancion ? { sancion: { tipo: sancion.tipo, sancionId: sancion.sancionId } } : {}),
      ...(ticketId ? { ticket: ticketId } : {}),
    },
  });

  if (ticketId && autor.tipo === "usuario") {
    await registrarTicketCreado(autor.usuarioId, ticketId, {
      tipo: "sancion",
      usuario: Number(campana.creator_id),
      sancion: pedida?.tipo,
      ...(pedida?.dias ? { dias: pedida.dias } : {}),
      origen: "rechazo",
      campana: campana.id,
    });
    revalidatePath("/tickets");
  }

  await notificar({
    usuarioId: campana.creator_id,
    campanaId: campana.id,
    metadata: { motivo, ...(parecidas.length > 0 ? { similares: parecidas } : {}) },
    tipo: "campana_rechazada",
    titulo: "Campaña rechazada",
    mensaje: `Tu campaña "${campana.name}" fue rechazada. Motivo: ${motivo}`,
    enlace: "/mis-campanas",
  });

  if (sancion) {
    await registrarAuditoria({
      actor: actorDeAuditoria(autor),
      accion: "sancion.aplicar",
      objetivo: { tipo: "usuario", id: Number(campana.creator_id) },
      detalle: { ...detalleDeAuditoria(sancion, detalleDeSancion), campana: Number(campana.id), origen: "rechazo" },
    });
    await avisarSancion(Number(campana.creator_id), sancion, detalleDeSancion);
    // Reportes y sanciones de las dos zonas, y el estado de la cuenta en el directorio del panel.
    revalidatePath("/supervisar", "layout");
    revalidatePath("/supervision", "layout");
    revalidatePath("/usuarios", "layout");
  }

  return {
    ok: true,
    nextStatus: "rechazada",
    mensaje: sancion
      ? "Campaña rechazada y creador sancionado"
      : ticketId
        ? "Campaña rechazada. La sanción al creador se envió al SuperUsuario: se aplica solo si la aprueba"
        : "Campaña rechazada",
  };
}
