import { headers } from "next/headers";
import { pool } from "@/lib/db";
import { ipDelCliente } from "@/lib/ip";

/*
 * Bitácora de acciones sensibles (tabla audit_log). Se llama DESPUÉS de que
 * la acción se completó. Si el registro falla, se reporta en consola pero no
 * se revierte la acción: perder una fila de bitácora es preferible a dejar
 * a medias un cambio de rol o una sanción.
 */

export type ActorDeAuditoria =
  | { tipo: "usuario"; id: number }
  | { tipo: "superusuario" }
  | { tipo: "anonimo" };

export type AccionAuditada =
  | "rol.asignar"
  | "rol.revocar"
  | "sancion.aplicar"
  | "sancion.restaurar"
  | "supervision.revertir"
  | "supervision.tomar"
  // El SuperUsuario asignó una campaña en revisión libre a un supervisor (lib/supervision/asignacion.ts, 2026-11-30).
  | "supervision.asignar"
  | "supervision.dictaminar"
  // Pausar, reanudar o finalizar una campaña desde la supervisión (lib/supervision/estado-por-supervision.ts).
  | "supervision.pausar"
  | "supervision.reanudar"
  | "supervision.finalizar"
  // Decidió si los datos de una campaña terminada se publican (lib/supervision/datos-abiertos.ts).
  | "supervision.publicar_datos"
  | "supervision.no_publicar_datos"
  | "campana.banear"
  | "campana.eliminar"
  // El creador activó (o programó) su campaña aprobada (2026-10-31).
  | "campana.activar"
  // El creador pausó su campaña activa (PATCH /api/campanas/[id], 2026-10-24; antes no quedaba registro).
  | "campana.pausar"
  // El creador editó su campaña pausada (PATCH /api/campanas/[id]); detalle.campos dice qué cambió.
  | "campana.editar_pausada"
  // El creador editó una programada y volvió a revisión (2026-11-10).
  | "campana.editar_programada"
  // Aceptó los acuerdos al inscribirse para aportar (lib/campanas/inscripciones.ts).
  | "campana.inscribirse"
  // Reportes de campañas y de participantes (lib/reportes/reportes.ts y lib/moderacion/acciones.ts).
  | "campana.reportar"
  // Ya no se escribe (2026-11-07: "Reportar a quien aportó" se unió en aporte.reportar); queda por las filas viejas.
  | "aporte.reportar_participante"
  | "reporte.descartar"
  | "campana.desbanear"
  | "campana.enlace_regenerar"
  | "revisor.invitar"
  | "revisor.aceptar"
  // La persona invitada rechaza ser revisora (app/api/notificaciones/[id]/rechazar, 2026-11-11).
  | "revisor.rechazar"
  // El creador quita a un revisor o cancela su invitación (lib/campanas/revisores.ts, 2026-10-22).
  | "revisor.quitar"
  | "revisor.cancelar_invitacion"
  | "root.acceso"
  | "root.acceso_fallido"
  | "root.token_api"
  // Cierre de sesión del SuperUsuario desde la barra del panel (DELETE /api/auth/root, 2026-11-22).
  | "root.salida"
  // Apelaciones (2026-11-22, lib/apelaciones): la persona apela; el SuperUsuario acepta o rechaza.
  | "apelacion.enviar"
  | "apelacion.aceptar"
  | "apelacion.rechazar"
  // Tickets de supervisión (2026-11-24, lib/tickets): el supervisor pide; el SuperUsuario aprueba o rechaza.
  | "ticket.crear"
  | "ticket.aprobar"
  | "ticket.rechazar"
  | "usuario.contrasena_cambiar"
  // "¿Olvidaste tu contraseña?" (lib/usuarios/recuperacion.ts).
  | "usuario.contrasena_recuperar"
  // Cuenta de Google que crea su contraseña desde /cuenta (lib/usuarios/recuperacion.ts).
  | "usuario.contrasena_crear"
  // Baja voluntaria de cuenta (lib/usuarios/baja.ts).
  | "usuario.baja_solicitar"
  | "usuario.baja_cancelar"
  | "usuario.baja_ejecutar"
  // Aportes sin cuenta y sus sanciones (lib/aportes/sanciones-anonimas.ts).
  | "aporte.anonimo_enviar"
  | "aporte.inapropiado"
  // "Reportar a supervisión" del revisor (lib/aportes/reporte.ts).
  | "aporte.reportar"
  | "aporte.archivo_borrar"
  | "campana.anonimos_cambiar"
  // El creador elige cuántos aportes sin cuenta acepta su campaña (2026-11-13).
  | "campana.anonimos_limite"
  | "campana.bloquear_dispositivo"
  | "campana.desbloquear_dispositivo"
  | "sancion.dispositivo_bloquear"
  | "sancion.dispositivo_restaurar"
  // Catálogo de temáticas (lib/tematicas/acciones-tematicas.ts).
  | "tematica.ocultar"
  | "tematica.mostrar"
  | "tematica.aprobar"
  | "tematica.rechazar"
  | "tematica.crear"
  | "tematica.editar"
  | "tematica.borrar"
  // Etiquetas: subtemáticas de una temática (lib/etiquetas/acciones-etiquetas.ts, 2026-10-27).
  | "etiqueta.crear"
  | "etiqueta.editar"
  | "etiqueta.borrar"
  | "etiqueta.ocultar"
  | "etiqueta.mostrar"
  | "etiqueta.aprobar"
  | "etiqueta.rechazar"
  // Catálogo de especialidades (lib/usuarios/acciones-especialidades.ts).
  | "especialidad.crear"
  | "especialidad.editar"
  | "especialidad.borrar"
  | "especialidad.tematicas"
  // Catálogo de organizaciones (lib/usuarios/acciones-organizaciones.ts).
  | "organizacion.crear"
  | "organizacion.editar"
  | "organizacion.borrar"
  // El SuperUsuario aprueba o rechaza una organización que escribió una persona (2026-11-29).
  | "organizacion.aprobar"
  | "organizacion.rechazar";

export async function registrarAuditoria(entrada: {
  actor: ActorDeAuditoria;
  accion: AccionAuditada;
  objetivo?: { tipo: string; id: string | number };
  detalle?: Record<string, unknown>;
  /** false: no guardar la IP. Lo usa el actor anónimo, cuya IP nunca se guarda en claro. */
  guardarIp?: boolean;
}): Promise<void> {
  try {
    let ip: string | null = null;
    if (entrada.guardarIp !== false) {
      try {
        ip = ipDelCliente(await headers());
      } catch {
        // Fuera de una petición (no debería pasar) no hay encabezados.
      }
    }

    await pool.query(
      `INSERT INTO audit_log (actor_tipo, actor_id, accion, objetivo_tipo, objetivo_id, detalle, ip)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)`,
      [
        entrada.actor.tipo,
        entrada.actor.tipo === "usuario" ? entrada.actor.id : null,
        entrada.accion,
        entrada.objetivo?.tipo ?? null,
        entrada.objetivo ? String(entrada.objetivo.id) : null,
        JSON.stringify(entrada.detalle ?? {}),
        ip,
      ]
    );
  } catch (error) {
    console.error(`No se pudo registrar en audit_log (${entrada.accion}):`, error);
  }
}
