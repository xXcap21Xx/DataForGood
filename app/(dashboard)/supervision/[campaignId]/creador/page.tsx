import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Avatar from "@/components/ui/Avatar";
import { BackLink } from "../../_ui";
import { condicionDeVisibilidad } from "@/lib/campanas/visibilidad";
import { pool } from "@/lib/db";
import { exigirUsuario } from "@/lib/session";
import { datosDeAvatar } from "@/lib/usuarios/avatar-opciones";

export const metadata: Metadata = { title: "Perfil del creador" };

type Creador = {
  id: number;
  nombre: string;
  apellidos: string;
  organizacion: string | null;
  state: string | null;
  city: string | null;
  specialty: string | null;
  avatar: string | null;
  intereses: string[];
  intereses_texto: string | null;
  subtematicas: string[];
  created_at: Date;
  campana: string;
};

export default async function PerfilDelCreadorPage({
  params,
}: {
  params: Promise<{ campaignId: string }>;
}) {
  const usuario = await exigirUsuario();
  const { campaignId } = await params;
  if (!/^\d{1,15}$/.test(campaignId)) notFound();

  const visible = await condicionDeVisibilidad(usuario, "c", 2);
  const resultado = await pool.query<Creador>(
    `SELECT u.id, u.nombre, u.apellidos, u.organizacion, u.state, u.city,
            u.specialty, u.avatar, u.intereses, u.intereses_texto, u.created_at,
            ARRAY(
              SELECT e.nombre
                FROM usuario_etiquetas ue
                JOIN etiquetas e ON e.id = ue.etiqueta_id
               WHERE ue.usuario_id = u.id
               ORDER BY e.nombre
            ) AS subtematicas,
            c.name AS campana
       FROM campanas c
       JOIN usuarios u ON u.id = c.creator_id
      WHERE c.id = $1 AND ${visible.sql}
      LIMIT 1`,
    [campaignId, ...visible.params],
  );
  const creador = resultado.rows[0];
  if (!creador) notFound();

  const nombre = `${creador.nombre} ${creador.apellidos}`.trim() || "Usuario";
  const ubicacion = [creador.city, creador.state].filter(Boolean).join(", ") || "No declarada";
  const intereses = Array.isArray(creador.intereses) ? creador.intereses.filter((tema) => typeof tema === "string" && tema.trim()) : [];
  const subtematicas = Array.isArray(creador.subtematicas) ? creador.subtematicas : [];
  const interesesTexto = creador.intereses_texto?.trim();
  const avatar = datosDeAvatar({
    id: creador.id,
    nombre,
    // Las fotos de otras cuentas están restringidas por la ruta del avatar.
    avatar: creador.avatar === "foto" ? null : creador.avatar,
  });
  const datos = [
    { etiqueta: "Organización", valor: creador.organizacion?.trim() || "No declarada" },
    { etiqueta: "Ubicación", valor: ubicacion },
    { etiqueta: "Especialidad", valor: creador.specialty?.trim() || "No declarada" },
    {
      etiqueta: "Miembro desde",
      valor: new Intl.DateTimeFormat("es-MX", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "America/Mazatlan",
      }).format(new Date(creador.created_at)),
    },
  ];

  return (
    <div className="w-full min-w-0">
      <BackLink href={`/supervision/${campaignId}`}>Volver al detalle de campaña</BackLink>

      <div className="mb-6">
        <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-600">Creador de campaña</p>
        <h1 className="mt-2 text-2xl font-extrabold text-system-900">Perfil de {nombre}</h1>
        <p className="mt-1 text-[13px] text-system-600">Creador de «{creador.campana}»</p>
      </div>

      <section className="rounded-lg border border-system-200 bg-white p-5 shadow-sm sm:p-6" aria-label="Identidad del creador">
        <div className="flex flex-wrap items-center gap-4">
          <Avatar datos={avatar} tamano="lg" />
          <div>
            <h2 className="text-lg font-extrabold text-system-900">{nombre}</h2>
            <p className="mt-1 text-[13px] text-system-600">{creador.organizacion?.trim() || "Creador de campaña"}</p>
          </div>
        </div>
      </section>

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <section className="min-w-0 rounded-lg border border-system-200 bg-white p-5 shadow-sm sm:p-6" aria-labelledby="datos-del-creador">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-600">Perfil</p>
          <h2 id="datos-del-creador" className="mt-1 text-lg font-extrabold text-system-900">Datos del creador</h2>
          <dl className="mt-4">
            {datos.map(({ etiqueta, valor }) => (
              <div key={etiqueta} className="flex flex-wrap justify-between gap-x-4 gap-y-1 border-b border-system-200 py-4 text-[13px] last:border-b-0">
                <dt className="text-system-600">{etiqueta}</dt>
                <dd className="min-w-0 text-right font-semibold text-system-900 [overflow-wrap:anywhere]">{valor}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="min-w-0 rounded-lg border border-system-200 bg-white p-5 shadow-sm sm:p-6" aria-labelledby="intereses-del-creador">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-600">Intereses</p>
          <h2 id="intereses-del-creador" className="mt-1 text-lg font-extrabold text-system-900">Temáticas que le interesan</h2>
          {interesesTexto && <p className="mt-4 text-[13px] leading-6 text-system-600 [overflow-wrap:anywhere]">{interesesTexto}</p>}
          {intereses.length > 0 && (
            <div className="mt-4">
              <h3 className="text-[12px] font-bold text-system-600">Temáticas</h3>
              <ul className="mt-2 flex flex-wrap gap-2">
                {intereses.map((tema) => (
                  <li key={tema} className="rounded-pill border border-brand-200 bg-brand-50 px-3 py-1 text-[12px] font-semibold text-brand-700">{tema}</li>
                ))}
              </ul>
            </div>
          )}
          {subtematicas.length > 0 && (
            <div className="mt-4">
              <h3 className="text-[12px] font-bold text-system-600">Subtemáticas</h3>
              <ul className="mt-2 flex flex-wrap gap-2">
                {subtematicas.map((tema, indice) => (
                  <li key={`${tema}-${indice}`} className="rounded-pill border border-system-200 bg-system-50 px-3 py-1 text-[12px] text-system-700">{tema}</li>
                ))}
              </ul>
            </div>
          )}
          {!interesesTexto && intereses.length === 0 && subtematicas.length === 0 && (
            <p className="mt-4 text-[13px] text-system-600">No ha agregado intereses a su perfil.</p>
          )}
        </section>
      </div>
    </div>
  );
}
