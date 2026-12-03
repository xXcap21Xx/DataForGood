import Link from "next/link";
import { notFound } from "next/navigation";
import { pool } from "@/lib/db";
import { columnasDeArchivo } from "@/lib/aportes/tabla-archivos";
import { columnaDeRespuestas } from "@/lib/campanas/tabla-checklists";
import { formatearTamano } from "@/lib/aportes/archivo";
import ArchivoDelAporte from "@/components/ui/ArchivoDelAporte";
import Tag from "@/components/ui/Tag";
import BotonDescartar from "@/components/moderacion/BotonDescartar";
import { exigirModerador } from "@/lib/moderacion/moderador";
import { rutasDeModeracion, type ZonaDeModeracion } from "@/lib/moderacion/rutas";
import { supervisorPuedeVerClaveDeReportes } from "@/lib/reportes/reportes";
import { escribirClaveDeReportes } from "@/lib/reportes/motivos";
import { BASE_PATH } from "@/lib/base-path";

export default async function DetalleDeAporteReportado({ zona, aporteId }: { zona: ZonaDeModeracion; aporteId: string }) {
  const moderador = await exigirModerador(zona);
  const id = Number(aporteId);
  if (!Number.isInteger(id) || id < 1) notFound();
  const supervisorId = moderador.tipo === "usuario" ? moderador.usuarioId : null;
  if (!(await supervisorPuedeVerClaveDeReportes({ tipo: "aporte", id }, supervisorId))) notFound();

  const { rows } = await pool.query<{
    id: number; user_id: number | null; participant_name: string; description: string;
    file_type: string; file_path: string; file_mime_type: string | null; file_size_bytes: number | null;
    archivo_borrado_en: string | null; caracteristicas: string[] | null; status: string;
    submitted_at: string; campaign_id: number; campaign_name: string;
    reportado_id: number | null; reporte_estado: string; ticket_id: number | null;
    reporte_motivo: string | null; reporte_descripcion: string | null;
  }>(
    `SELECT a.id, a.user_id, a.participant_name, a.description, a.file_type,
            ${columnasDeArchivo("a")}, ${columnaDeRespuestas("a")}, a.status, a.submitted_at,
            c.id AS campaign_id, c.name AS campaign_name, r.reportado_id,
            r.estado AS reporte_estado, r.ticket_id, r.motivo AS reporte_motivo,
            r.descripcion AS reporte_descripcion
       FROM aportes a JOIN campanas c ON c.id = a.campaign_id
       JOIN reportes r ON r.aporte_id = a.id AND r.tipo = 'aporte' AND r.origen = 'supervision'
      WHERE a.id = $1 AND ($2::int IS NULL OR r.reportado_id IS DISTINCT FROM $2)
      LIMIT 1`,
    [id, supervisorId],
  );
  const aporte = rows[0];
  if (!aporte) notFound();
  const rutas = rutasDeModeracion(zona);
  const clave = escribirClaveDeReportes({ tipo: "aporte", id });
  const pendiente = aporte.reporte_estado === "pendiente";
  const estado = aporte.status === "aceptado" ? "Aceptado" : aporte.status === "rechazado" ? "Rechazado" : "En revisión";

  return (
    <main className="mx-auto w-full max-w-6xl pb-10">
      <Link href={rutas.reportes} className="mb-5 inline-block text-sm text-system-600 hover:text-brand-700">← Volver a {zona === "supervision" ? "amonestaciones" : "reportes"}</Link>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-brand-600">Aporte reportado · {aporte.campaign_name}</p>
          <h1 className="mt-2 text-2xl font-extrabold text-system-900">Revisar aporte #{id}</h1>
          <p className="mt-1 text-sm text-system-600">Enviado por {aporte.participant_name} el {new Date(aporte.submitted_at).toLocaleDateString("es-MX", { dateStyle: "medium", timeZone: "America/Mazatlan" })}.</p>
        </div>
        <div className="flex gap-2"><Tag tone={pendiente ? "warn" : "default"}>{pendiente ? "Reporte pendiente" : "Reporte resuelto"}</Tag><Tag tone={aporte.status === "rechazado" ? "danger" : aporte.status === "aceptado" ? "ok" : "warn"}>{estado}</Tag></div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(280px,.8fr)]">
        <section className="rounded-xl border border-system-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-lg font-bold text-system-900">Contenido del aporte</h2>
          {aporte.archivo_borrado_en ? <p className="rounded-lg bg-system-100 p-4 text-sm text-system-600">El archivo fue eliminado.</p> : (
            <ArchivoDelAporte aporteId={id} tipo={aporte.file_type} mimeType={aporte.file_mime_type ?? undefined} sinArchivo={!aporte.file_path} alt={`Archivo del aporte ${id}`} />
          )}
          {aporte.file_type === "texto" && aporte.file_path && !aporte.archivo_borrado_en && <a className="mt-3 inline-block text-sm font-semibold text-brand-700 underline" href={`${BASE_PATH}/api/aportes/${id}/archivo`} target="_blank" rel="noreferrer">Abrir texto completo</a>}
          <p className="mt-3 text-xs text-system-600">{aporte.file_type}{aporte.file_size_bytes ? ` · ${formatearTamano(Number(aporte.file_size_bytes))}` : ""}</p>
          <h3 className="mt-6 text-sm font-bold text-system-900">Descripción</h3>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-system-700">{aporte.description}</p>
          {Array.isArray(aporte.caracteristicas) && aporte.caracteristicas.length > 0 && <div className="mt-5"><h3 className="text-sm font-bold text-system-900">Características</h3><div className="mt-2 flex flex-wrap gap-2">{aporte.caracteristicas.map((valor) => <Tag key={valor}>{valor}</Tag>)}</div></div>}
        </section>
        <section className="rounded-xl border border-system-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-bold text-system-900">Motivo del reporte</h2>
          <p className="mt-4 text-sm font-semibold text-system-900">{aporte.reporte_motivo || "Otro motivo"}</p>
          {aporte.reporte_descripcion && <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-system-700">{aporte.reporte_descripcion}</p>}
          {pendiente && <p className="mt-5 rounded-lg bg-warning-50 p-3 text-sm text-warning-800">El aportador no puede editar este contenido mientras se resuelve el reporte.</p>}
          {pendiente && !aporte.ticket_id && <div className="mt-5 flex flex-wrap gap-3 border-t border-system-200 pt-5">
            {aporte.reportado_id && <Link href={rutas.sancionar(String(aporte.reportado_id), clave)} className="rounded-full bg-error-700 px-4 py-2 text-sm font-bold text-white">Elegir sanción</Link>}
            <BotonDescartar zona={zona} clave={clave} caso={`aporte #${id}`} />
          </div>}
          {aporte.ticket_id && <p className="mt-5 text-sm text-system-600">Este caso espera la resolución de un ticket.</p>}
        </section>
      </div>
    </main>
  );
}
