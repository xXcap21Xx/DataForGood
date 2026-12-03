// Pantalla /supervisar: el SuperUsuario como supervisor (equivalente de /supervision con sesión raíz).
// Server Component. Datos: listarCampanasParaRoot() de lib/supervision/root.ts (exige sesión raíz).
// "Supervisadas", "Finalizadas" e incidencias muestran las de todos los supervisores, no solo las suyas (2026-10-15).
// Arriba, las pestañas Dashboard / Campañas / Reportes / Sanciones (components/moderacion/PestanasDeModeracion);
// esta es "Campañas". El Dashboard está en /supervisar/dashboard (2026-11-26) y es lo que abre el menú lateral.

import type { Metadata } from "next";
import { listarCampanasParaRoot } from "@/lib/supervision/root";
import PestanasDeModeracion from "@/components/moderacion/PestanasDeModeracion";
import PestanasDeSupervision from "./pestanas";
import { exigirSesionRoot } from "@/lib/supervision/root";
import { estaTerminada } from "@/lib/campanas/terminada";

export const metadata: Metadata = { title: "Modo supervisor" };

// Pestaña y filtros en la URL desde el 2026-11-23: los lee y escribe ./pestanas.tsx en el navegador.
export default async function SupervisarPage() {
  await exigirSesionRoot();
  const { pendientes, supervisadas } = await listarCampanasParaRoot();

  return (
    <>
    <PestanasDeModeracion zona="supervisar" />
    <PestanasDeSupervision
      pendientes={pendientes}
      supervisadas={supervisadas.filter((c) => c.status === "activa" || c.status === "aceptada" || c.status === "pausada")}
      finalizadas={supervisadas.filter((c) => estaTerminada(c.status))}
      conIncidencia={supervisadas.filter(
        (c) => c.latestSupervisionAction === "reportada" || c.status === "rechazada",
      )}
    />
    </>
  );
}
