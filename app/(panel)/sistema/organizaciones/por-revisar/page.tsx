// Pantalla /sistema/organizaciones/por-revisar (2026-11-29, a pedido del usuario): pestaña "Por revisar" de
// Organizaciones. Las organizaciones que escribieron las personas en su perfil o en una campaña esperan a que el
// SuperUsuario las investigue y las apruebe o rechace (el mismo día fueron una sección arriba del catálogo).
// Acceso: sesión raíz. Server Component. Datos: organizacionesDelPanel.listarDelPanel() de lib/usuarios/organizaciones.ts
// (solo las que no están aprobadas, de la que más lleva esperando a la más nueva). Lista y acciones:
// components/sistema/catalogo/OrganizacionesPorRevisar con aprobarOrganizacion / rechazarOrganizacion de
// lib/usuarios/acciones-organizaciones.ts.

import type { Metadata } from "next";

import OrganizacionesPorRevisar from "@/components/sistema/catalogo/OrganizacionesPorRevisar";
import PestanasDeOrganizaciones from "@/components/sistema/PestanasDeOrganizaciones";
import { Encabezado, formatearNumero } from "@/components/sistema/ui";
import { exigirSesionRoot } from "@/lib/supervision/root";
import { organizacionesDelPanel } from "@/lib/usuarios/organizaciones";
import { aprobarOrganizacion, rechazarOrganizacion } from "@/lib/usuarios/acciones-organizaciones";

export const metadata: Metadata = { title: "Organizaciones por revisar" };
export const dynamic = "force-dynamic";

export default async function OrganizacionesPorRevisarPage() {
  await exigirSesionRoot();
  const porRevisar = (await organizacionesDelPanel.listarDelPanel())
    .filter((o) => !o.aprobada)
    .sort((a, b) => a.creadaEl.localeCompare(b.creadaEl));

  return (
    <div>
      <PestanasDeOrganizaciones />
      <Encabezado
        titulo="Organizaciones por revisar"
        descripcion="Las escribieron personas en su perfil o en una campaña. Mientras no decidas, siguen en esos perfiles y campañas, pero no se sugieren a nadie. Investígalas antes de decidir: quién la propuso, qué campañas la usan y si la organización existe."
        subtitulo={
          porRevisar.length === 0
            ? "Ninguna espera revisión"
            : `${formatearNumero(porRevisar.length)} ${porRevisar.length === 1 ? "espera" : "esperan"} revisión · de la que más lleva esperando a la más nueva`
        }
      />
      {porRevisar.length === 0 ? (
        <p className="py-7 text-[13px] text-system-600">
          No hay organizaciones por revisar. Las que escriban las personas aparecerán aquí.
        </p>
      ) : (
        <OrganizacionesPorRevisar elementos={porRevisar} aprobar={aprobarOrganizacion} rechazar={rechazarOrganizacion} />
      )}
    </div>
  );
}
