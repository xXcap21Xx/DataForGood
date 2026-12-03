// Pantalla /supervisar/[campaignId]: revisar una campaña y dictaminar como SuperUsuario.
// Server Component. Datos: obtenerCampanaParaRoot() y, en revisión, obtenerCampanasSimilares(). Botones en acciones.tsx.
// Participantes y panel de cualquier campaña que ya recolecta, la haya aceptado él u otro supervisor.
// Activa o pausada: pausar (con motivo), reanudar y finalizar (con motivo), en EstadoComoSuperUsuario.
// En revisión y libre: "Asignar a un supervisor" (asignar.tsx, 2026-11-30), con opcionesDeAsignacion().

import { textoDeUbicacion } from "@/lib/campanas/ubicacion";
import Link from "next/link";
import { notFound } from "next/navigation";
import Tag from "@/components/ui/Tag";
import { obtenerCampanaParaRoot } from "@/lib/supervision/root";
import { obtenerCampanasSimilares } from "@/lib/supervision/similares";
import CampanasSimilares from "@/components/supervision/CampanasSimilares";
import { repartoSugerido } from "@/lib/campanas/reparto-sugerido";
import { resumenDeCuotaPorTipo } from "@/lib/campanas/cuota-por-tipo";
import { BackLink } from "../_ui";
import { quienOrganiza } from "@/lib/campanas/organizacion";
import { textoDelProposito } from "@/lib/campanas/proposito";
import AccionesDeSupervision, { DatosAbiertosComoSuperUsuario, EstadoComoSuperUsuario } from "./acciones";
import AsignarSupervisor from "./asignar";
import { opcionesDeAsignacion } from "@/lib/supervision/asignacion";
import type { Metadata } from "next";
import { exigirSesionRoot } from "@/lib/supervision/root";
import { BASE_PATH } from "@/lib/base-path";
import { rutasDeModeracion } from "@/lib/moderacion/rutas";

export const metadata: Metadata = { title: "Supervisar campaña" };

const statusMap = {
  en_revision: { label: "En revisión", tone: "warn" },
  aceptada: { label: "Aceptada", tone: "warn" },
  activa: { label: "Activa", tone: "ok" },
  rechazada: { label: "Rechazada", tone: "danger" },
  borrador: { label: "Borrador", tone: "default" },
  finalizada: { label: "Finalizada", tone: "default" },
  pausada: { label: "Pausada", tone: "default" },
} as const;

function formatDate(date: string | null) {
  if (!date) return "sin fecha";
  const [year, month, day] = date.split("-").map(Number);
  if (!year || !month || !day) return "sin fecha";
  return new Date(year, month - 1, day).toLocaleDateString("es-MX", { day: "2-digit", month: "short", year: "numeric" });
}

export default async function SupervisarCampanaPage({
  params,
  searchParams,
}: {
  params: Promise<{ campaignId: string }>;
  searchParams: Promise<{ reportes?: string; similarDe?: string }>;
}) {
  await exigirSesionRoot();
  const [{ campaignId }, { reportes, similarDe }] = await Promise.all([params, searchParams]);
  const campaign = await obtenerCampanaParaRoot(campaignId);
  if (!campaign) notFound();
  const claveDeReporte = reportes === `campana-${campaignId}` ? reportes : null;
  const enRevisionLibre = campaign.status === "en_revision" && campaign.supervision === "libre";
  const [similares, asignacion] = await Promise.all([
    campaign.status === "en_revision" ? obtenerCampanasSimilares(campaign.id) : null,
    enRevisionLibre ? opcionesDeAsignacion(campaign.id) : null,
  ]);

  const currentStatus = statusMap[campaign.status as keyof typeof statusMap] ?? { label: "En revisión", tone: "warn" };
  const dataTypes = campaign.dataTypes.length > 0 ? campaign.dataTypes : ["texto"];
  const yaRecolecta = campaign.status === "activa" || campaign.status === "pausada" || campaign.status === "finalizada";
  const location = textoDeUbicacion({ todoElPais: campaign.todoElPais, colonia: campaign.locationColonia, municipio: campaign.locationCity, estado: campaign.locationState }, "Sin ubicación");

  const filas: [string, React.ReactNode][][] = [
    [
      ["Creador de la campaña", <span key="c" className="font-semibold">{campaign.creatorName || "Usuario"}</span>],
      // La organización que puso; si no puso ninguna, el nombre de quien la creó (2026-10-23).
      ["Organiza", quienOrganiza(campaign)],
      ["Propósito", textoDelProposito(campaign.proposito, campaign.propositoOtro) ?? "Sin definir"],
      ["Supervisada por", campaign.supervisadaPor ?? "Nadie todavía"],
      ["Temática", campaign.tag || "Sin temática"],
      ["Subtemática", campaign.etiquetas.map((etiqueta) => etiqueta.nombre).join(", ") || "Sin subtemática"],
      ["Estado", <Tag key="s" tone={currentStatus.tone}>{currentStatus.label}</Tag>],
      ["Tipo de aporte", dataTypes.join(" y ")],
    ],
    [
      ["Ubicación", location],
      ["Periodo", <span key="p" className="font-mono">{formatDate(campaign.startDate)} - {formatDate(campaign.endDate)}</span>],
      ["Meta de la campaña", <span key="g" className="font-mono">{campaign.goalContributions} aportes</span>],
      [
        "Cuota por usuario",
        <span key="q" className="font-mono">
          {campaign.quotaPerUser}
          {resumenDeCuotaPorTipo(campaign.dataTypes, campaign.cuotaPorTipo)
            ? ` (${resumenDeCuotaPorTipo(campaign.dataTypes, campaign.cuotaPorTipo)})`
            : repartoSugerido(campaign.quotaPerUser, campaign.dataTypes) ? ` (sugerido: ${repartoSugerido(campaign.quotaPerUser, campaign.dataTypes)})` : ""}
        </span>,
      ],
    ],
  ];

  return (
    <div className="w-full min-w-0">
      <BackLink href="/supervisar">Volver a supervisar</BackLink>

      {similarDe && campaign.supervision !== "mia" && (
        <div role="alert" className="mb-5 rounded-lg border border-warning-200 bg-warning-50 p-4 text-[13px] text-system-800">
          Esta campaña se parece a la que estás revisando, pero no la estás supervisando.
        </div>
      )}

      <AccionesDeSupervision
        campaignId={campaign.id}
        nombre={campaign.name}
        status={campaign.status}
        supervision={campaign.supervision}
        similares={similares?.campanas.map(({ id, name, status, similitud }) => ({ id, name, status, similitud })) ?? []}
        encabezado={
          <div className="min-w-0 flex-[1_1_20rem] [overflow-wrap:anywhere]">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-600">Detalle de campaña</p>
            <h1 className="mt-2 text-2xl font-extrabold text-system-900">{campaign.name}</h1>
            <p className="mt-1 text-[13px] text-system-600">
              {campaign.status === "en_revision"
                ? "Revisa lo que pide esta campaña y decide si se acepta o se rechaza."
                : "Los datos de la campaña, su estado y lo que puedes hacer con ella como supervisor."}
            </p>
            <p className="mt-1 text-[13px] text-system-500">
              {campaign.tag || "Sin temática"} · creada por {campaign.creatorName || "Usuario"} · meta {campaign.goalContributions} aportes
            </p>
          </div>
        }
      />

      <div className="mb-5 rounded-lg border border-system-200 bg-system-100 p-4 text-[13px] text-system-600">
        La decisión queda registrada como tomada por el SuperUsuario.
      </div>

      {asignacion?.asignable && (
        <AsignarSupervisor
          campaignId={campaign.id}
          nombre={campaign.name}
          tematica={asignacion.tematica}
          supervisores={asignacion.supervisores}
        />
      )}

      {claveDeReporte && campaign.creatorId && (
        <section className="mb-5 rounded-lg border border-warning-200 bg-warning-50 p-4">
          <h2 className="text-[13.5px] font-bold text-system-900">Reporte de esta campaña</h2>
          <p className="mt-1 text-[12.5px] text-system-600">
            Puedes elegir un aviso, una suspensión o un baneo para el creador. La sanción resolverá los reportes pendientes de esta campaña.
          </p>
          <Link
            href={rutasDeModeracion("supervisar").sancionar(campaign.creatorId, claveDeReporte)}
            className="mt-3 inline-flex rounded-pill border border-error-700/40 bg-white px-3.5 py-2 text-[12.5px] font-bold text-error-700 hover:bg-error-50"
          >
            Elegir sanción para el creador
          </Link>
        </section>
      )}

      {/* Activa o pausada, la supervise quien la supervise (2026-10-15). */}
      <EstadoComoSuperUsuario campaignId={campaign.id} status={campaign.status} pausa={campaign.pausa} />

      {/* Terminada (2026-11-04): el SuperUsuario decide sobre cualquiera. */}
      {campaign.datosAbiertos && (
        <DatosAbiertosComoSuperUsuario
          campaignId={campaign.id}
          datos={campaign.datosAbiertos}
          aprobados={campaign.approvedContributions}
          meta={campaign.goalContributions}
          participantes={campaign.participants}
        />
      )}

      <section className="overflow-hidden rounded-lg border border-system-200 bg-white shadow-sm">
        {campaign.hasBanner && (
          <div className="border-b border-system-200 bg-system-50 p-3 sm:p-5">
            <div className="mx-auto w-1/2 max-w-md overflow-hidden rounded-lg bg-system-100">
              <img
                src={`${BASE_PATH}/api/campanas/${campaign.id}/banner?v=${encodeURIComponent(campaign.bannerVersion ?? "")}`}
                alt={`Banner de ${campaign.name}`}
                className="block aspect-[4/3] max-h-48 w-full object-contain"
                style={{ objectPosition: `${campaign.bannerPositionX}% ${campaign.bannerPositionY}%`, transform: `scale(${campaign.bannerScale})` }}
              />
            </div>
          </div>
        )}

        <div className="p-4 sm:p-5 lg:p-6">
          <p className="max-w-prose text-[13.5px] leading-6 text-system-600 [overflow-wrap:anywhere]">{campaign.description}</p>

          <div className="mt-5 grid gap-x-8 gap-y-3 xl:grid-cols-2">
            {filas.map((grupo, indice) => (
              <dl key={indice} className="min-w-0 space-y-3">
                {grupo.map(([etiqueta, valor]) => (
                  <div key={etiqueta} className="flex justify-between gap-3 border-b border-system-200 pb-3 text-[13px]">
                    <dt className="text-system-600">{etiqueta}</dt>
                    <dd className="min-w-0 text-right [overflow-wrap:anywhere]">{valor}</dd>
                  </div>
                ))}
              </dl>
            ))}
          </div>

          <div className="mt-5 flex flex-wrap gap-3">
          {/* Cualquier campaña que ya recolecta, la haya aceptado quien sea (2026-10-15). */}
          {yaRecolecta && (
            <Link href={`/supervisar/${campaign.id}/usuarios`} className="rounded-pill bg-brand-600 px-5 py-3 text-[12.5px] font-bold text-white shadow-sm hover:bg-brand-800">
              Ver participantes
            </Link>
          )}
          {yaRecolecta && (
            <Link href={`/supervisar/${campaign.id}/panel`} className="rounded-pill border border-system-300 bg-white px-5 py-3 text-[12.5px] font-bold text-system-600 hover:border-brand-600 hover:text-brand-600">
              Abrir panel
            </Link>
          )}
          </div>
        </div>
      </section>

      {similares && <CampanasSimilares similares={similares} rutaBase="/supervisar" origenId={campaign.id} />}
    </div>
  );
}
