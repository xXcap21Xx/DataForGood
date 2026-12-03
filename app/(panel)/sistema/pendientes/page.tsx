// Pantalla /sistema/pendientes del panel (2026-11-24, a pedido del usuario): lo que el SuperUsuario tiene por hacer,
// cada pendiente por separado con su enlace, su espera y su urgencia, por sección (Tickets, Supervisión, Moderación,
// Temáticas, subtemáticas y organizaciones). Sin aportes por revisar desde el 2026-12-01: el SuperUsuario no los revisa.
// Desde el 2026-12-01 (a pedido del usuario: "igual a la que tiene el usuario común") se ve como /pendientes: mismo
// ancho, mismo título con su descripción, las secciones dentro de un grupo ("Pendientes de SuperUsuario", como
// "Pendientes de usuario") y los renglones que se marcan como vistos al abrirlos (en localStorage, con "root").
// Server Component. Acceso: sesión raíz (exigirSesionRoot, además del layout). Datos: pendientesDelPanel() de
// lib/pendientes/del-panel.ts, la misma fuente del recuadro azul del menú y del número del botón "Pendientes" de la barra superior.
// Solo lectura; se actualiza en vivo (ActualizacionEnVivo del layout).

import type { Metadata } from "next";

import ListaDePendientes, { type GrupoDePendientes } from "@/components/pendientes/ListaDePendientes";
import { pendientesDelPanel } from "@/lib/pendientes/del-panel";
import { SECCIONES_DEL_PANEL, type Pendiente } from "@/lib/pendientes/tipos";
import { exigirSesionRoot } from "@/lib/supervision/root";

export const metadata: Metadata = { title: "Pendientes" };
export const dynamic = "force-dynamic";

const GRUPOS: GrupoDePendientes[] = [
  { clave: "superusuario", titulo: "Pendientes de SuperUsuario", secciones: SECCIONES_DEL_PANEL.map((s) => s.clave) },
];

export default async function PendientesDelPanelPage() {
  await exigirSesionRoot();
  let pendientes: Pendiente[] | null = null;
  try {
    pendientes = await pendientesDelPanel();
  } catch (error) {
    console.error("No se pudieron leer los pendientes del panel", error);
  }

  return (
    <div className="w-full min-w-0 space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-system-900 max-md:text-xl max-md:leading-tight">Pendientes</h1>
        <p className="mt-1 max-w-2xl text-[13.5px] text-system-600">
          Lo que espera tu decisión como SuperUsuario, de lo más urgente a lo menos. Cada renglón te lleva a donde se resuelve.
        </p>
      </div>
      {pendientes ? (
        <ListaDePendientes
          pendientes={pendientes}
          secciones={SECCIONES_DEL_PANEL}
          grupos={GRUPOS}
          vistosDe="root"
          sinPendientes="No hay campañas, reportes, apelaciones ni propuestas esperando tu decisión."
        />
      ) : (
        <p role="alert" className="rounded border border-error-700 bg-error-50 p-3 text-sm text-error-700">
          No se pudieron cargar los pendientes. Recarga la página en un momento.
        </p>
      )}
    </div>
  );
}
