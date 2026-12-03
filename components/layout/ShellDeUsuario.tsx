// Estructura de la zona de usuario con sesión: TopBar + SidebarNav + VigilanteDeSesion +
// ActualizacionEnVivo + DetectorDeUbicacion (zona por GPS) + Celebraciones (rango, medalla y racha, 2026-11-16) + <main id="contenido">.
// Si la cuenta aún no tiene enfoque, sale la ventana para elegirlo (RF-GAM-115) en lugar de las celebraciones; si lo
// tiene, las celebraciones lo reciben para sus textos (RF-GAM-119). La usan el layout de (dashboard) y las pantallas
// públicas que, si hay sesión, deben verse igual que el resto de la app (hoy ninguna: /leaderboard pasó a /progreso/leaderboard el 2026-11-09).
// Server Component: no valida la sesión, recibe el usuario ya validado por quien lo llama.
// Calcula aquí el total de pendientes y el potenciador activo (lib/gamificacion/inventario.ts): se actualizan con cada router.refresh de
// ActualizacionEnVivo.

import type { ReactNode } from "react";
import type { SessionUser } from "@/lib/session";
import { contarPendientesParaUsuario } from "@/lib/usuarios/aviso-del-menu";
import { obtenerPotenciadores } from "@/lib/gamificacion/inventario";
import { enfoqueParaElPanel } from "@/lib/gamificacion/enfoque";
import TopBar from "@/components/layout/TopBar";
import SidebarNav from "@/components/layout/SidebarNav";
import VigilanteDeSesion from "@/components/layout/VigilanteDeSesion";
import ActualizacionEnVivo from "@/components/layout/ActualizacionEnVivo";
import DetectorDeUbicacion from "@/components/layout/DetectorDeUbicacion";
import Celebraciones from "@/components/gamificacion/celebraciones/Celebraciones";
import BurbujaDelPotenciador from "@/components/gamificacion/BurbujaDelPotenciador";
import VentanaDeEnfoque from "@/components/gamificacion/enfoque/VentanaDeEnfoque";

export default async function ShellDeUsuario({ usuario, children }: { usuario: SessionUser; children: ReactNode }) {
  // El mismo total alimenta el menú lateral y el botón de la barra superior.
  const [pendientes, potenciadores, enfoque] = await Promise.all([
    contarPendientesParaUsuario(usuario),
    obtenerPotenciadores(usuario.id),
    enfoqueParaElPanel(usuario.id),
  ]);
  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-system-50">
      <VigilanteDeSesion />
      <ActualizacionEnVivo />
      <DetectorDeUbicacion />
      {enfoque.opciones ? <VentanaDeEnfoque opciones={enfoque.opciones} /> : <Celebraciones enfoque={enfoque.clave} />}
      <TopBar usuario={usuario} pendientes={pendientes} />
      <div className="dashboard-shell flex w-full min-w-0 max-w-full overflow-x-clip">
        <SidebarNav usuario={usuario} pendientes={pendientes} potenciadores={potenciadores} />
        <main id="contenido" className="w-full min-w-0 max-w-full flex-1 overflow-x-clip">
          <div className="dashboard-content mx-auto w-full min-w-0 max-w-7xl px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
            {children}
          </div>
        </main>
        {/* En teléfono el potenciador va en una burbuja que se puede mover (2026-11-23). */}
        <BurbujaDelPotenciador potenciadores={potenciadores} />
      </div>
    </div>
  );
}
