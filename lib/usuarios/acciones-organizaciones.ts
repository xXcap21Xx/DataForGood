"use server";

// Server actions de /sistema/organizaciones (2026-10-26): el SuperUsuario crea organizaciones y
// edita o borra las demás (no hay base). Renombrar cambia el nombre también en los perfiles y en las
// campañas (campanas.organizer); borrar la quita de los perfiles, las campañas conservan su texto.
// Desde el 2026-11-29 (a pedido del usuario) también aprueba o rechaza las que escribieron las personas, después de
// investigarlas: aprobar la sugiere a todos; rechazar exige un motivo, la quita de perfiles y campañas y avisa a
// cada persona y a cada creador con ese motivo. Queda en audit_log. Pasos comunes en lib/catalogos/acciones-de-catalogo.ts.

import { revalidatePath } from "next/cache";

import { accionesDeCatalogo, type ResultadoDeAccion } from "@/lib/catalogos/acciones-de-catalogo";
import type { Afectados } from "@/lib/catalogos/catalogo-de-perfil";
import { registrarAuditoria } from "@/lib/auditoria";
import { notificar } from "@/lib/notificaciones/notificaciones";
import { hasRootSession } from "@/lib/rootSession";
import { validarOrganizacion } from "@/lib/perfil-opciones";
import { organizacionesDelPanel } from "@/lib/usuarios/organizaciones";
import { LARGO_MAXIMO_MOTIVO_DE_RECHAZO, LARGO_MINIMO_MOTIVO_DE_RECHAZO } from "@/lib/usuarios/organizaciones-reglas";

const RUTA = "/sistema/organizaciones";

const acciones = accionesDeCatalogo({
  catalogo: organizacionesDelPanel,
  validar: validarOrganizacion,
  tipo: "organizacion",
  ruta: RUTA,
  invalido: "Organización inválida.",
});

/** Crea una organización: se sugiere a todos desde ya. */
export async function crearOrganizacionDelPanel(nombre: string): Promise<ResultadoDeAccion> {
  return acciones.crear(nombre);
}

/** Cambia el nombre de una organización; también en los perfiles y las campañas que la tienen. */
export async function editarOrganizacion(id: number, nombre: string): Promise<ResultadoDeAccion> {
  return acciones.editar(id, nombre);
}

/** Borra una organización; los perfiles que la tenían quedan sin organización. */
export async function borrarOrganizacionDelPanel(id: number): Promise<ResultadoDeAccion> {
  return acciones.borrar(id);
}

function revalidar() {
  revalidatePath(RUTA);
  revalidatePath(`${RUTA}/dashboard`);
  revalidatePath(`${RUTA}/por-revisar`);
  revalidatePath("/sistema/pendientes");
}

/** Un aviso por persona: si la tiene en el perfil y además organiza campañas con ella, le llega uno por cada cosa. */
async function avisar(afectados: Afectados, aviso: (destino: "perfil" | { id: number; nombre: string }) => {
  titulo: string;
  mensaje: string;
}, tipo: "organizacion_aprobada" | "organizacion_rechazada") {
  const envios = [
    ...afectados.perfiles.map((usuarioId) => ({ usuarioId, campanaId: null, enlace: "/cuenta", ...aviso("perfil") })),
    ...afectados.campanas.map((c) => ({
      usuarioId: c.creadorId,
      campanaId: c.id,
      enlace: `/mis-campanas/${c.id}`,
      ...aviso({ id: c.id, nombre: c.nombre }),
    })),
  ];
  // notificar() nunca lanza: un aviso que falla no deshace la decisión.
  await Promise.all(envios.map((e) => notificar({ ...e, tipo, metadata: { organizacion: afectados.nombre } })));
}

/** Aprueba una organización que espera revisión: desde ya se sugiere a todos. Avisa a quien la tiene o la usa. */
export async function aprobarOrganizacion(id: number): Promise<ResultadoDeAccion> {
  if (!(await hasRootSession())) throw new Error("No autorizado");
  if (!Number.isInteger(id) || id <= 0) return { ok: false, error: "Organización inválida." };
  const resultado = await organizacionesDelPanel.aprobar(id);
  if (!resultado.ok) return resultado;
  await registrarAuditoria({
    actor: { tipo: "superusuario" },
    accion: "organizacion.aprobar",
    objetivo: { tipo: "organizacion", id },
    detalle: { nombre: resultado.nombre, perfiles: resultado.perfiles.length, campanas: resultado.campanas.length },
  });
  await avisar(
    resultado,
    (destino) => ({
      titulo: `Se aprobó la organización «${resultado.nombre}»`,
      mensaje:
        destino === "perfil"
          ? `El SuperUsuario revisó «${resultado.nombre}» y la aprobó: ya aparece en tu perfil y se sugiere a otras personas.`
          : `El SuperUsuario revisó «${resultado.nombre}» y la aprobó: tu campaña «${destino.nombre}» la conserva.`,
    }),
    "organizacion_aprobada",
  );
  revalidar();
  return { ok: true };
}

/**
 * Rechaza una organización que espera revisión: sale del catálogo, de los perfiles y de las campañas (quedan sin
 * organización). Exige un motivo, que reciben en su aviso todas las personas afectadas.
 */
export async function rechazarOrganizacion(id: number, motivoEscrito: string): Promise<ResultadoDeAccion> {
  if (!(await hasRootSession())) throw new Error("No autorizado");
  if (!Number.isInteger(id) || id <= 0) return { ok: false, error: "Organización inválida." };
  const motivo = String(motivoEscrito ?? "").trim().replace(/\s+/g, " ");
  if (motivo.length < LARGO_MINIMO_MOTIVO_DE_RECHAZO) {
    return { ok: false, error: `Escribe el motivo del rechazo (al menos ${LARGO_MINIMO_MOTIVO_DE_RECHAZO} caracteres): lo recibirán las personas afectadas.` };
  }
  if (motivo.length > LARGO_MAXIMO_MOTIVO_DE_RECHAZO) {
    return { ok: false, error: `El motivo no puede pasar de ${LARGO_MAXIMO_MOTIVO_DE_RECHAZO} caracteres.` };
  }
  const resultado = await organizacionesDelPanel.rechazar(id);
  if (!resultado.ok) return resultado;
  await registrarAuditoria({
    actor: { tipo: "superusuario" },
    accion: "organizacion.rechazar",
    objetivo: { tipo: "organizacion", id },
    detalle: {
      nombre: resultado.nombre,
      motivo,
      perfiles: resultado.perfiles.length,
      campanas: resultado.campanas.map((c) => c.id),
    },
  });
  await avisar(
    resultado,
    (destino) => ({
      titulo: `No se aprobó la organización «${resultado.nombre}»`,
      mensaje:
        destino === "perfil"
          ? `El SuperUsuario revisó «${resultado.nombre}» y no la aprobó, así que tu perfil quedó sin organización. Motivo: ${motivo}`
          : `El SuperUsuario revisó «${resultado.nombre}» y no la aprobó, así que tu campaña «${destino.nombre}» quedó sin organización. Motivo: ${motivo}`,
    }),
    "organizacion_rechazada",
  );
  revalidar();
  return { ok: true };
}
