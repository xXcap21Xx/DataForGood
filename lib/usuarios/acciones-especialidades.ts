"use server";

// Server actions de /sistema/especialidades (2026-10-26): el SuperUsuario crea especialidades y
// edita o borra las que no son base. Renombrar cambia el nombre también en los perfiles; borrar la
// quita de ellos. Queda en audit_log. Pasos comunes en lib/catalogos/acciones-de-catalogo.ts.
// Desde el 2026-11-28 también el grupo de temáticas de cada especialidad (asignarTematicasAEspecialidad), que decide
// qué campañas supervisa quien la tiene (lib/supervision/alcance-tematico.ts).

import { accionesDeCatalogo, type ResultadoDeAccion } from "@/lib/catalogos/acciones-de-catalogo";
import { validarEspecialidad } from "@/lib/perfil-opciones";
import { especialidadesDelPanel } from "@/lib/usuarios/especialidades";
import { reemplazarTematicas } from "@/lib/usuarios/especialidad-tematicas";
import { hasRootSession } from "@/lib/rootSession";
import { registrarAuditoria } from "@/lib/auditoria";
import { revalidatePath } from "next/cache";

const acciones = accionesDeCatalogo({
  catalogo: especialidadesDelPanel,
  validar: validarEspecialidad,
  tipo: "especialidad",
  ruta: "/sistema/especialidades",
  invalido: "Especialidad inválida.",
});

/** Crea una especialidad: se sugiere a todos desde ya en /bienvenida y /cuenta. */
export async function crearEspecialidadDelPanel(nombre: string): Promise<ResultadoDeAccion> {
  return acciones.crear(nombre);
}

/** Cambia el nombre de una especialidad que no es base; también en los perfiles que la tienen. */
export async function editarEspecialidad(id: number, nombre: string): Promise<ResultadoDeAccion> {
  return acciones.editar(id, nombre);
}

/** Borra una especialidad que no es base; los perfiles que la tenían quedan sin especialidad. */
export async function borrarEspecialidadDelPanel(id: number): Promise<ResultadoDeAccion> {
  return acciones.borrar(id);
}

/**
 * Deja a la especialidad con ese grupo de temáticas (2026-11-28). Desde ese momento los supervisores con esa
 * especialidad solo ven y dictaminan campañas en revisión de esas temáticas (las que ya tomaron siguen siendo suyas).
 */
export async function asignarTematicasAEspecialidad(especialidadId: number, tematicaIds: number[]): Promise<ResultadoDeAccion> {
  if (!(await hasRootSession())) return { ok: false, error: "Tu sesión de SuperUsuario terminó. Vuelve a entrar." };
  const resultado = await reemplazarTematicas(Number(especialidadId), Array.isArray(tematicaIds) ? tematicaIds.map(Number) : []);
  if (!resultado.ok) return resultado;
  await registrarAuditoria({
    actor: { tipo: "superusuario" },
    accion: "especialidad.tematicas",
    objetivo: { tipo: "especialidad", id: especialidadId },
    detalle: { especialidad: resultado.especialidad, antes: resultado.antes, despues: resultado.despues },
  });
  revalidatePath("/sistema/especialidades");
  revalidatePath("/usuarios", "layout");
  return { ok: true };
}
