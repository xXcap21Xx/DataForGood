import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Avatar from "@/components/ui/Avatar";
import { BASE_PATH } from "@/lib/base-path";
import { obtenerPerfilDeParticipante } from "@/lib/gamificacion/clasificacion";
import { exigirUsuario } from "@/lib/session";

export const metadata: Metadata = { title: "Perfil de participante" };

const numero = new Intl.NumberFormat("es-MX");

export default async function PerfilDeParticipante({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, usuario] = await Promise.all([params, exigirUsuario()]);
  if (!/^[1-9]\d*$/.test(id)) notFound();
  const perfil = await obtenerPerfilDeParticipante(Number(id));
  if (!perfil) notFound();

  return (
    <div className="w-full space-y-6">
      <Link href="/progreso/leaderboard" className="inline-flex min-h-11 items-center text-[13.5px] font-bold text-brand-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600">
        ← Clasificación global
      </Link>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
        <div className="min-w-0 space-y-5">
          <section className="rounded-[18px] border border-system-200 bg-white p-6 shadow-sm sm:p-8" aria-labelledby="nombre-del-participante">
            <div className="flex flex-col items-center gap-5 text-center sm:flex-row sm:text-left">
              <Avatar datos={{ usuarioId: perfil.usuarioId, nombre: perfil.nombre, avatar: perfil.avatar, version: perfil.version }} tamano="xl" />
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-system-600">Perfil de participante</p>
                <h1 id="nombre-del-participante" className="text-2xl font-extrabold text-system-900">{perfil.nombre}</h1>
                <p className="mt-1 text-[14px] text-system-700">
                  <span className="font-semibold">Especialidad:</span> {perfil.especialidad ?? "No indicada"}
                </p>
                {perfil.usuarioId === usuario.id && <span className="text-[13px] font-bold text-brand-700">Tú</span>}
              </div>
            </div>
          </section>

          <section aria-label="Aportes en la comunidad" className="grid gap-3 sm:grid-cols-3">
            {[
              { nombre: "Aportes aprobados", valor: perfil.aportes },
              { nombre: "Campañas apoyadas", valor: perfil.campanas },
              { nombre: "Rango", valor: perfil.rango },
            ].map((dato) => (
              <div key={dato.nombre} className="rounded-xl border border-system-200 bg-white p-5 shadow-sm">
                <p className="text-[13px] text-system-600">{dato.nombre}</p>
                <p className="mt-2 text-2xl font-extrabold text-system-900">{numero.format(dato.valor)}</p>
              </div>
            ))}
          </section>

          <section className="rounded-[18px] border border-system-200 bg-white p-6 shadow-sm" aria-labelledby="intereses-del-participante">
            <h2 id="intereses-del-participante" className="text-lg font-bold text-system-900">Intereses</h2>
            {perfil.intereses.length > 0 ? (
              <ul className="mt-4 flex flex-wrap gap-2">
                {perfil.intereses.map((interes) => (
                  <li key={interes} className="rounded-full bg-brand-50 px-3 py-1.5 text-[13px] font-semibold text-brand-700">{interes}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-[13px] text-system-600">Aún no ha agregado intereses a su perfil.</p>
            )}

            <div className="mt-5 border-t border-system-200 pt-4">
              <h3 className="text-[14px] font-bold text-system-900">Subtemáticas</h3>
              {perfil.subtematicas.length > 0 ? (
                <ul className="mt-3 flex flex-wrap gap-2">
                  {perfil.subtematicas.map((subtematica) => (
                    <li key={subtematica.id} className="rounded-full border border-system-200 bg-system-50 px-3 py-1.5 text-[13px] text-system-800">
                      {subtematica.nombre} <span className="text-system-500">· {subtematica.tematica}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-[13px] text-system-600">Aún no ha agregado subtemáticas a su perfil.</p>
              )}
            </div>
          </section>

          {perfil.tematicas.length > 0 && (
            <section className="rounded-[18px] border border-system-200 bg-white p-6 shadow-sm" aria-labelledby="tematicas-del-participante">
              <h2 id="tematicas-del-participante" className="text-lg font-bold text-system-900">Aportes por temática</h2>
              <ul className="mt-4 divide-y divide-system-200">
                {perfil.tematicas.map((tematica) => (
                  <li key={tematica.nombre} className="flex items-center justify-between gap-4 py-3 text-[14px]">
                    <span className="text-system-800">{tematica.nombre}</span>
                    <span className="shrink-0 font-semibold text-system-900">{numero.format(tematica.aportes)} {tematica.aportes === 1 ? "aporte" : "aportes"}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <section className="flex min-h-[360px] min-w-0 flex-col items-center justify-center rounded-[18px] border border-system-200 bg-white p-6 shadow-sm" aria-labelledby="avatar-del-participante">
          <h2 id="avatar-del-participante" className="self-start text-lg font-bold text-system-900">Avatar</h2>
          {/* eslint-disable-next-line @next/next/no-img-element -- imagen WebP compuesta en el servidor para esta cuenta */}
          <img
            src={`${BASE_PATH}/api/avatar/participantes/${perfil.usuarioId}`}
            alt={`Avatar de ${perfil.nombre}`}
            className="mt-4 h-auto max-h-[560px] w-full max-w-[420px] object-contain"
          />
        </section>
      </div>
    </div>
  );
}
