// Pantalla /aportes/dashboard (SCR-WEB-34): tablero de los aportes de toda la plataforma.
// Acceso: sesión raíz (layout de (panel) + exigirSesionRoot()). Server Component.
// Datos: obtenerDashboardDeAportes (lib/aportes/dashboard.ts, la comparte el inicio /sistema) y obtenerDetallesDeAportes
// (lib/aportes/dashboard-detalle.ts, solo de aquí). Periodo en ui/SelectorDePeriodo (?periodo=, o ?desde=&hasta=;
// ?rango= de antes sigue sirviendo). La gráfica (ui/GraficaDeTiempo) agrupa por día, semana, mes o año.
// Desde el 2026-11-30 (a pedido del usuario) va de lo general a lo específico y cada sección dice si es del periodo o
// de hoy: 1. cifras, 2. llegada, 3. por estado, 4. revisión y cola, 5. qué llega, 6. cuándo llega, 7. moderación,
// 8. personas y 9. campañas y personas que más aportan. Piezas de components/sistema/SeccionesDeTablero.
// Solo consulta: el SuperUsuario ve cifras, nunca el contenido de un aporte ni correos.

import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import GraficaDeTiempo from "@/components/ui/GraficaDeTiempo";
import SelectorDePeriodo from "@/components/ui/SelectorDePeriodo";
import MetricCard from "@/components/sistema/MetricCard";
import { Bloque, CLASE_ENLACE, Seccion, Vacio, porcentaje } from "@/components/sistema/SeccionesDeTablero";
import Subtabs from "@/components/sistema/subtabs";
import { Encabezado, ListaClaveValor, Reparto, formatearNumero } from "@/components/sistema/ui";
import { PESTANAS_APORTES } from "@/lib/aportes/bandeja";
import { obtenerDashboardDeAportes } from "@/lib/aportes/dashboard";
import { obtenerDetallesDeAportes } from "@/lib/aportes/dashboard-detalle";
import { duracion } from "@/lib/duracion";
import { exigirSesionRoot } from "@/lib/supervision/root";
import { formatearCorte } from "@/lib/usuarios/dashboard";
import { periodoDesde, textoDelPeriodo } from "@/lib/periodo";
import { NOMBRE_DE_UNIDAD } from "@/lib/series-de-tiempo";

export const metadata: Metadata = { title: "Tablero de aportes" };
export const dynamic = "force-dynamic";

const contar = (n: number, uno: string, varios: string) => `${formatearNumero(n)} ${n === 1 ? uno : varios}`;

/** "54.5 MB" o "1.2 GB". */
function formatearBytes(bytes: number): string {
  const mb = bytes / 1_048_576;
  if (mb >= 1024) return `${formatearNumero(Math.round((mb / 1024) * 10) / 10)} GB`;
  return `${formatearNumero(Math.round(mb * 10) / 10)} MB`;
}

export default async function DashboardDeAportesPage({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string; desde?: string; hasta?: string; rango?: string }>;
}) {
  await exigirSesionRoot();
  const periodo = periodoDesde(await searchParams, "mes");
  // La primera exige la sesión raíz; los detalles van después.
  const d = await obtenerDashboardDeAportes(periodo);
  const x = await obtenerDetallesDeAportes(periodo);
  const enElPeriodo = textoDelPeriodo(periodo);
  const delPeriodo = (valor: number) => `${formatearNumero(valor)} · ${porcentaje(valor, d.enRango)}%`;
  const decididos = x.revision.porCreador + x.revision.porRevisor;

  return (
    <div>
      <Subtabs pestanas={PESTANAS_APORTES} etiquetaAria="Secciones de aportes" distribuidasEnMovil />

      <Encabezado
        titulo="Aportes recolectados"
        descripcion="De lo general a lo específico: cuántos aportes llegan y cómo, en qué estado están, cómo se revisan, qué y cuándo llega, qué se modera y quiénes aportan en el periodo elegido."
        subtitulo={formatearCorte(d.cortadoEn)}
        subtituloMono
        acciones={
          <Suspense fallback={null}>
            <SelectorDePeriodo periodo={periodo} defecto="mes" variante="botones" />
          </Suspense>
        }
      />

      {/* 1. Cifras generales */}
      <div className="mb-2 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <MetricCard label="Total" value={formatearNumero(d.total)} />
        <MetricCard label="Recibidos en el periodo" value={formatearNumero(d.enRango)} />
        <MetricCard label="En revisión" value={formatearNumero(d.pendientes)} />
        <MetricCard label="Tasa de aprobación" value={d.tasaDeAprobacion === null ? "—" : `${d.tasaDeAprobacion}%`} />
      </div>
      <p className="mb-8 text-[12px] text-system-500">
        Total y en revisión son de hoy (en revisión: los que esperan la decisión del creador o del revisor); recibidos y
        tasa de aprobación (aprobados entre revisados), de los enviados {enElPeriodo}.
      </p>

      {/* 2. Llegada */}
      <Seccion titulo={`Aportes recibidos ${d.serie ? NOMBRE_DE_UNIDAD[d.serie.unidad] : ""}`} cuando={enElPeriodo}>
        {!d.serie ? (
          <Vacio>Sin datos para la gráfica.</Vacio>
        ) : (
          <GraficaDeTiempo
            serie={d.serie}
            series={[{ nombre: "Aportes", color: "brand" }]}
            descripcion={`Aportes recibidos ${NOMBRE_DE_UNIDAD[d.serie.unidad]}, ${enElPeriodo}`}
            vacio="No llegaron aportes en este periodo."
          />
        )}
        {d.enRango > 0 && (
          <Bloque
            titulo="Cómo llegaron"
            nota={`${contar(x.origen.porEnlace, "llegó", "llegaron")} por un enlace público de la campaña.`}
          >
            <Reparto
              maximo={d.enRango}
              anchoEtiqueta={110}
              anchoValor={76}
              filas={[
                { etiqueta: "Con cuenta", valor: x.origen.conCuenta },
                { etiqueta: "Sin cuenta", valor: x.origen.sinCuenta },
              ].map((f) => ({ ...f, display: delPeriodo(f.valor) }))}
            />
          </Bloque>
        )}
      </Seccion>

      {/* 3. Por estado (2026-11-29, a pedido del usuario) */}
      <Seccion titulo="Por estado" cuando={enElPeriodo}>
        {d.enRango === 0 ? (
          <Vacio>No llegaron aportes en el periodo.</Vacio>
        ) : (
          <>
            <Bloque
              titulo="Cómo están hoy los que llegaron"
              nota={
                <>
                  Ver todos en la bandeja:{" "}
                  <Link href="/aportes?etapa=pendientes" className={CLASE_ENLACE}>
                    en revisión
                  </Link>
                  {" · "}
                  <Link href="/aportes?etapa=aceptado" className={CLASE_ENLACE}>
                    aprobados
                  </Link>
                  {" · "}
                  <Link href="/aportes?etapa=rechazado" className={CLASE_ENLACE}>
                    rechazados
                  </Link>{" "}
                  (la bandeja no tiene periodo).
                </>
              }
            >
              <Reparto
                maximo={d.enRango}
                anchoEtiqueta={96}
                anchoValor={88}
                filas={[
                  { etiqueta: "En revisión", valor: d.porEstado.enRevision },
                  { etiqueta: "Aprobados", valor: d.porEstado.aprobados },
                  { etiqueta: "Rechazados", valor: d.porEstado.rechazados },
                ].map((f) => ({ ...f, display: delPeriodo(f.valor) }))}
              />
            </Bloque>

            <Bloque titulo="Por tipo de dato">
              <ListaClaveValor
                filas={d.porTipoYEstado.map((t) => ({
                  clave: t.etiqueta,
                  valor: (
                    <span className="text-right">
                      {formatearNumero(t.enRevision)} en revisión · {contar(t.aprobados, "aprobado", "aprobados")} ·{" "}
                      {contar(t.rechazados, "rechazado", "rechazados")}
                    </span>
                  ),
                }))}
              />
            </Bloque>
          </>
        )}
      </Seccion>

      {/* 4. Revisión */}
      <Seccion titulo="Revisión" cuando={enElPeriodo}>
        <Bloque
          titulo="Quién decidió"
          nota={
            x.revision.medianaEnHoras !== null
              ? `Del envío a la decisión pasó una mediana de ${duracion(x.revision.medianaEnHoras * 3600)}. Cuenta los aportes decididos en el periodo.`
              : "Cuenta los aportes decididos en el periodo."
          }
        >
          {decididos === 0 ? (
            <Vacio>No se decidió ningún aporte en el periodo.</Vacio>
          ) : (
            <Reparto
              maximo={decididos}
              anchoEtiqueta={170}
              anchoValor={76}
              filas={[
                { etiqueta: "Quien creó la campaña", valor: x.revision.porCreador },
                { etiqueta: "Un revisor de aportes", valor: x.revision.porRevisor },
              ].map((f) => ({ ...f, display: `${formatearNumero(f.valor)} · ${porcentaje(f.valor, decididos)}%` }))}
            />
          )}
        </Bloque>

        <Bloque
          titulo="Calificación"
          nota={
            x.revision.promedio !== null
              ? `Promedio de ${formatearNumero(x.revision.promedio)} estrellas en ${contar(x.revision.calificados, "aporte calificado", "aportes calificados")}.`
              : undefined
          }
        >
          {x.revision.calificados === 0 ? (
            <Vacio>No se calificó ningún aporte en el periodo.</Vacio>
          ) : (
            <Reparto
              maximo={x.revision.calificados}
              anchoEtiqueta={96}
              anchoValor={76}
              filas={x.revision.estrellas.map((f) => ({
                ...f,
                display: `${formatearNumero(f.valor)} · ${porcentaje(f.valor, x.revision.calificados)}%`,
              }))}
            />
          )}
        </Bloque>

        <Bloque titulo="Motivos de rechazo">
          {d.motivosDeRechazo.length === 0 ? (
            <Vacio>No hubo rechazos en el periodo.</Vacio>
          ) : (
            <ListaClaveValor
              filas={d.motivosDeRechazo.map((m) => ({
                clave: <span className="break-words">{m.etiqueta}</span>,
                valor: formatearNumero(m.valor),
              }))}
            />
          )}
        </Bloque>
      </Seccion>

      <Seccion titulo="Cola de revisión" cuando="hoy">
        <Bloque titulo="Esperando decisión">
          <ListaClaveValor
            filas={[
              {
                clave: "En revisión",
                valor: (
                  <Link href="/aportes?etapa=pendientes" className={CLASE_ENLACE}>
                    {formatearNumero(d.pendientes)}
                    <span className="sr-only">: verlos en la bandeja</span>
                  </Link>
                ),
              },
              {
                clave: "El que más espera",
                valor: x.cola.masViejoEnSegundos === null ? "—" : duracion(x.cola.masViejoEnSegundos),
              },
              { clave: "Llevan más de 7 días", valor: formatearNumero(x.cola.conMasDe7Dias) },
            ]}
          />
        </Bloque>

        <Bloque titulo="Campañas con más aportes en revisión">
          {d.masEnRevision.length === 0 ? (
            <Vacio>No hay aportes esperando revisión.</Vacio>
          ) : (
            <ListaClaveValor
              filas={d.masEnRevision.map((c) => ({
                clave: (
                  <Link href={`/sistema/campanas/${c.id}`} className="break-words hover:text-brand-600">
                    {c.nombre}
                  </Link>
                ),
                valor: (
                  <Link href={`/aportes?campana=${c.id}&etapa=pendientes`} className={CLASE_ENLACE}>
                    {formatearNumero(c.aportes)}
                    <span className="sr-only"> en revisión: verlos en la bandeja</span>
                  </Link>
                ),
              }))}
            />
          )}
        </Bloque>
      </Seccion>

      {/* 5. Qué llega */}
      <Seccion titulo="Qué llega" cuando={enElPeriodo}>
        <Bloque titulo="Por tipo de dato">
          {d.porTipo.length === 0 ? (
            <Vacio>No llegaron aportes en el periodo.</Vacio>
          ) : (
            <Reparto
              maximo={Math.max(1, d.enRango)}
              filas={d.porTipo.map((f) => ({ ...f, display: delPeriodo(f.valor) }))}
              anchoEtiqueta={96}
              anchoValor={76}
            />
          )}
        </Bloque>

        <Bloque titulo="Por temática" nota="Las cinco temáticas de campaña con más aportes.">
          {d.porTematica.length === 0 ? (
            <Vacio>No llegaron aportes en el periodo.</Vacio>
          ) : (
            <ListaClaveValor filas={d.porTematica.map((t) => ({ clave: t.etiqueta, valor: formatearNumero(t.valor) }))} />
          )}
        </Bloque>

        <Bloque titulo="Contenido">
          <ListaClaveValor
            filas={[
              { clave: "Con respuestas de checklist", valor: delPeriodo(x.conChecklist) },
              { clave: "Espacio que ocupan todos los archivos (hoy)", valor: formatearBytes(x.espacioEnBytes) },
            ]}
          />
        </Bloque>
      </Seccion>

      {/* 6. Cuándo llegan */}
      <Seccion titulo="Cuándo llegan" cuando={enElPeriodo}>
        {d.enRango === 0 ? (
          <Vacio>No llegaron aportes en el periodo.</Vacio>
        ) : (
          <>
            <Bloque titulo="Por día de la semana">
              <Reparto
                maximo={d.enRango}
                anchoEtiqueta={96}
                anchoValor={76}
                filas={x.porDia.map((f) => ({ ...f, display: delPeriodo(f.valor) }))}
              />
            </Bloque>
            <Bloque
              titulo="Por hora del día"
              nota={
                x.horaPico
                  ? `Hora de Tepic. La hora con más aportes es de las ${x.horaPico.hora}: ${contar(x.horaPico.valor, "aporte", "aportes")}.`
                  : "Hora de Tepic."
              }
            >
              <Reparto
                maximo={d.enRango}
                anchoEtiqueta={150}
                anchoValor={76}
                filas={x.porFranja.map((f) => ({ ...f, display: delPeriodo(f.valor) }))}
              />
            </Bloque>
          </>
        )}
      </Seccion>

      {/* 7. Moderación */}
      <Seccion titulo="Moderación" cuando="hoy">
        <ListaClaveValor
          filas={[
            {
              clave: "Aportes con reportes pendientes",
              valor:
                x.moderacion.conReportesPendientes > 0 ? (
                  <Link href="/supervisar/reportes?tipo=aporte" className={CLASE_ENLACE}>
                    {formatearNumero(x.moderacion.conReportesPendientes)}
                    <span className="sr-only">: ver los reportes</span>
                  </Link>
                ) : (
                  "0"
                ),
            },
            { clave: "Marcados como inapropiados", valor: formatearNumero(x.moderacion.inapropiados) },
            { clave: "Editados y reenviados por quien aportó", valor: formatearNumero(x.moderacion.editados) },
          ]}
        />
      </Seccion>

      {/* 8. Personas */}
      <Seccion titulo="Personas que aportaron" cuando={enElPeriodo}>
        {x.personas.total === 0 ? (
          <Vacio>Nadie aportó en el periodo.</Vacio>
        ) : (
          <Bloque
            titulo="Quiénes aportaron"
            nota="Una persona es una cuenta, un correo o un dispositivo sin cuenta. Primera vez: su primer aporte en la plataforma fue en el periodo."
          >
            <ListaClaveValor
              filas={[
                { clave: "Personas distintas", valor: formatearNumero(x.personas.total) },
                {
                  clave: "Aportes por persona, en promedio",
                  valor: formatearNumero(Math.round((x.personas.aportes / x.personas.total) * 10) / 10),
                },
                {
                  clave: "Aportaron por primera vez",
                  valor: `${formatearNumero(x.personas.primeraVez)} · ${porcentaje(x.personas.primeraVez, x.personas.total)}%`,
                },
                {
                  clave: "Ya habían aportado antes",
                  valor: `${formatearNumero(x.personas.total - x.personas.primeraVez)} · ${porcentaje(
                    x.personas.total - x.personas.primeraVez,
                    x.personas.total,
                  )}%`,
                },
              ]}
            />
          </Bloque>
        )}
      </Seccion>

      {/* 9. Lo más específico */}
      <Seccion titulo="Quiénes más aportan" cuando={enElPeriodo}>
        <Bloque titulo="Campañas que más aportes reciben">
          {d.masAportan.length === 0 ? (
            <Vacio>No llegaron aportes en el periodo.</Vacio>
          ) : (
            <ListaClaveValor
              filas={d.masAportan.map((c) => ({
                clave: (
                  <Link href={`/sistema/campanas/${c.id}`} className="break-words hover:text-brand-600">
                    {c.nombre}
                  </Link>
                ),
                valor: formatearNumero(c.aportes),
              }))}
            />
          )}
        </Bloque>

        <Bloque
          titulo="Personas que más aportan"
          nota="Las cinco con más aportes enviados en el periodo, con cuántos se aprobaron. Sin cuenta no se muestra quién es."
        >
          {x.masAportan.length === 0 ? (
            <Vacio>Nadie aportó en el periodo.</Vacio>
          ) : (
            <ListaClaveValor
              filas={x.masAportan.map((p, i) => ({
                clave: p.id ? (
                  <Link href={`/usuarios/${p.id}`} className="break-words hover:text-brand-600">
                    {p.nombre}
                  </Link>
                ) : (
                  <span key={i} className="text-system-500">
                    {p.nombre}
                  </span>
                ),
                valor: `${contar(p.aportes, "aporte", "aportes")} · ${contar(p.aprobados, "aprobado", "aprobados")}`,
              }))}
            />
          )}
        </Bloque>
      </Seccion>
    </div>
  );
}
