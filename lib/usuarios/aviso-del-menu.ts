// Total de pendientes para el menú lateral y la barra superior de la zona de usuario.
// Usa la misma fuente que /pendientes y se actualiza con cada router.refresh.

import type { SessionUser } from "@/lib/session";
import { pendientesDelUsuario } from "@/lib/pendientes/del-usuario";

/** Nunca lanza: si falla la consulta, muestra 0. */
export async function contarPendientesParaUsuario(usuario: SessionUser): Promise<number> {
  try {
    const { pendientes } = await pendientesDelUsuario(usuario, { incluirSugerencia: false });
    return pendientes.length;
  } catch (error) {
    console.error("No se pudieron contar los pendientes del usuario", error);
    return 0;
  }
}
