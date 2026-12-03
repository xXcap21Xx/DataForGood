// Layout del panel del SuperUsuario: Topbar + Sidebar de components/sistema.
// ActualizacionEnVivo vuelve a leer las pantallas cuando cambia algo en la base (lib/en-vivo.ts).
// Guardia: hasRootSession() (cookie root_session_token); sin sesión raíz → /root.
// Además, cada página llama a exigirSesionRoot() (2026-10-28): no depende solo de este layout.

import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";
import ActualizacionEnVivo from "@/components/layout/ActualizacionEnVivo";
import RastroDelPanel from "@/components/sistema/RastroDelPanel";
import Sidebar from "@/components/sistema/Sidebar";
import Topbar from "@/components/sistema/Topbar";
import { hasRootSession } from "@/lib/rootSession";
import { contarReportesPendientes } from "@/lib/reportes/reportes";
import { contarTematicasPendientes } from "@/lib/tematicas/catalogo";
import { contarEtiquetasPendientes } from "@/lib/etiquetas/catalogo";
import { contarApelacionesPendientes } from "@/lib/apelaciones/apelaciones";
import { contarTicketsPendientes } from "@/lib/tickets/consultas";
import { contarOrganizacionesPorRevisar } from "@/lib/usuarios/organizaciones";
import { tituloDeSeccion } from "@/lib/titulo";
import { avisoDelMenuParaRoot } from "@/lib/sistema/aviso-del-menu";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: tituloDeSeccion("Panel"),
  robots: { index: false, follow: false },
};

export default async function PanelLayout({ children }: { children: ReactNode }) {
  const sesionValida = await hasRootSession();

  if (!sesionValida) {
    redirect("/root");
  }
  // "Temáticas" cuenta también las etiquetas que propusieron los creadores (2026-10-27): se revisan en la misma pantalla.
  // Recuadro azul del menú y número del botón "Pendientes" de la barra superior (2026-11-24): lib/pendientes/del-panel.ts, la misma fuente
  // que /sistema/pendientes.
  const [{ reportes }, tematicasPendientes, etiquetasPendientes, apelaciones, tickets, organizaciones, { aviso, pendientes }] = await Promise.all([
    contarReportesPendientes(),
    contarTematicasPendientes(),
    contarEtiquetasPendientes(),
    contarApelacionesPendientes(),
    contarTicketsPendientes(),
    contarOrganizacionesPorRevisar(),
    avisoDelMenuParaRoot(),
  ]);
  const tematicas = tematicasPendientes + etiquetasPendientes;

  return (
    <div className="min-h-screen bg-system-50">
      <ActualizacionEnVivo />
      {/* Rastro de navegación para "Volver" (2026-11-23): regresa a la pantalla de donde se llegó. */}
      <Suspense fallback={null}>
        <RastroDelPanel />
      </Suspense>
      <Topbar identificador={process.env.ROOT_USER_ID ?? "raíz"} pendientes={pendientes} />
      <div className="dashboard-shell flex min-w-0">
        <Sidebar reportesPendientes={reportes} tematicasPendientes={tematicas} apelacionesPendientes={apelaciones} ticketsPendientes={tickets} organizacionesPendientes={organizaciones} aviso={aviso} />
        <main id="contenido" className="min-w-0 flex-1">
          <div className="mx-auto w-full min-w-0 max-w-7xl px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
