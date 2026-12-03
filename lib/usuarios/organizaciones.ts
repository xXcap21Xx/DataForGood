// Catálogo de organizaciones del perfil (tabla `organizaciones`, lib/db-schema.ts), 2026-10-26.
// La persona dice en /bienvenida y /cuenta a qué organización pertenece (una, opcional;
// usuarios.organizacion). Al crear la tabla se siembra con las organizaciones que ya usaban las
// campañas (campanas.organizer); después crece con lo que escriben los usuarios.
// El SuperUsuario lo administra en /sistema/organizaciones; renombrar cambia también
// campanas.organizer. Al crear una campaña se propone la del perfil (NuevaCampanaForm).
// Desde el 2026-11-29 (a pedido del usuario; decisiones en dominio.md § 8) lo que escribe una persona entra "en
// revisión": queda en su perfil, no se sugiere a nadie hasta que el SuperUsuario lo aprueba tras investigarlo, y si
// lo rechaza se quita de los perfiles y de las campañas, con aviso y motivo. Una campaña solo usa una organización
// aprobada o la que su creador propuso (resolverOrganizacionDeCampana).
// Lógica común: lib/catalogos/catalogo-de-perfil.ts.

import { pool } from "@/lib/db";
import { crearCatalogo } from "@/lib/catalogos/catalogo-de-perfil";
import { claveDeCatalogo, validarOrganizacion } from "@/lib/perfil-opciones";

export const organizacionesDelPanel = crearCatalogo({
  tabla: "organizaciones",
  columnaDeUsuarios: "organizacion",
  columnaDeCampanas: "organizer",
  validar: validarOrganizacion,
  clave: claveDeCatalogo,
  articulo: "La organización",
  conAprobacion: true,
});

export const organizacionesVisibles = organizacionesDelPanel.visibles;
export const resolverOrganizacion = organizacionesDelPanel.resolver;
export const contarOrganizacionesPorRevisar = organizacionesDelPanel.contarPorRevisar;

/**
 * La organización que se guarda en una campaña (2026-11-29, decisión del usuario: "solo aprobadas"). Vacía → null.
 * Vale una aprobada, o una en revisión que propuso el creador (la escribió él o es la de su perfil); una que no
 * existe entra al catálogo en revisión, propuesta por el creador. La de otra persona en revisión, no: 400.
 * Se guarda siempre con el nombre del catálogo. Lo llaman POST, PUT y PATCH de /api/campanas solo cuando la
 * organización cambia (una campaña que ya la tenía no se bloquea al editarse).
 */
export async function resolverOrganizacionDeCampana(
  entrada: string,
  creador: { id: number | string; organizacion: string | null },
): Promise<{ ok: true; valor: string | null } | { ok: false; error: string }> {
  if (entrada.trim() === "") return { ok: true, valor: null };
  const validada = validarOrganizacion(entrada);
  if (!validada.ok) return validada;
  const existente = await pool.query<{ nombre: string; aprobada: boolean; creada_por: number | null }>(
    `SELECT nombre, aprobada, creada_por FROM organizaciones WHERE clave = $1`,
    [claveDeCatalogo(validada.nombre)],
  );
  const fila = existente.rows[0];
  if (!fila) return resolverOrganizacion(validada.nombre, Number(creador.id));
  const propia = fila.creada_por === Number(creador.id) || fila.nombre === creador.organizacion;
  if (fila.aprobada || propia) return { ok: true, valor: fila.nombre };
  return {
    ok: false,
    error: `La organización «${fila.nombre}» todavía está en revisión: elige una aprobada o espera a que el SuperUsuario la apruebe.`,
  };
}
