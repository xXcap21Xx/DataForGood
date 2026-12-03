// Pantalla /sistema/organizaciones/dashboard (2026-11-29, a pedido del usuario): tablero de las organizaciones.
// Acceso: sesión raíz. Server Component. Datos: obtenerDashboardDeOrganizaciones() de
// lib/usuarios/dashboard-de-organizaciones.ts (nombres juntados por claveDeCatalogo) y obtenerDetallesDeOrganizaciones()
// de lib/usuarios/dashboard-de-organizaciones-detalle.ts. Periodo en ui/SelectorDePeriodo (?periodo=, ?desde=&hasta=;
// "Este mes" por defecto).
// Desde el 2026-11-30 (a pedido del usuario) va de lo general a lo específico y cada sección dice si es del periodo o
// de hoy: 1. cifras, 2. catálogo y su revisión, 3. campañas, 4. miembros, 5. participación y 6. las más activas.
// Piezas de components/sistema/SeccionesDeTablero. Solo lectura: el catálogo se administra en /sistema/organizaciones.

import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import GraficaDeTiempo from "@/components/ui/GraficaDeTiempo";
import SelectorDePeriodo from "@/components/ui/SelectorDePeriodo";
import MetricCard from "@/components/sistema/MetricCard";
import { ListaDeRenglones, Renglon } from "@/components/sistema/Renglones";
import PestanasDeOrganizaciones from "@/components/sistema/PestanasDeOrganizaciones";
import { Bloque, CLASE_ENLACE, Seccion, Vacio, porcentaje } from "@/components/sistema/SeccionesDeTablero";
import Tag from "@/components/sistema/Tag";
import { Encabezado, EnlaceBoton, ListaClaveValor, Reparto, formatearNumero } from "@/components/sistema/ui";
import { RUTA_POR_REVISAR, obtenerDashboardDeOrganizaciones } from "@/lib/usuarios/dashboard-de-organizaciones";
import { obtenerDetallesDeOrganizaciones } from "@/lib/usuarios/dashboard-de-organizaciones-detalle";
import { formatearCorte } from "@/lib/usuarios/dashboard";
import { duracion } from "@/lib/duracion";
import { periodoDesde, textoDelPeriodo } from "@/lib/periodo";
import { NOMBRE_DE_UNIDAD } from "@/lib/series-de-tiempo";
import { exigirSesionRoot } from "@/lib/supervision/root";

export const metadata: Metadata = { title: "Tablero de organizaciones" };
export const dynamic = "force-dynamic";

const contar = (n: number, uno: string, varios: string) => `${formatearNumero(n)} ${n === 1 ? uno : varios}`;
const conPorcentaje = (parte: number, total: number) => `${formatearNumero(parte)} · ${porcentaje(parte, total)}%`;

export default async function DashboardDeOrganizacionesPage({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string; desde?: string; hasta?: string }>;
}) {
  await exigirSesionRoot();
  const periodo = periodoDesde(await searchParams, "mes");
  const [d, x] = await Promise.all([obtenerDashboardDeOrganizaciones(periodo), obtenerDetallesDeOrganizaciones(periodo)]);
  const enElPeriodo = textoDelPeriodo(periodo);
  const fueraDelCatalogo = d.total - d.enCatalogo;
  const c = x.campanas;
  const m = x.miembros;
  const p = x.participacion;

  return (
    <div>
      <PestanasDeOrganizaciones />

      <Encabezado
        titulo="Organizaciones"
        descripcion="De lo general a lo específico: cuántas organizaciones hay y cómo va su revisión, qué campañas organizan, quiénes pertenecen a ellas y cuántos aportes reciben en el periodo elegido."
        subtitulo={formatearCorte(d.cortadoEn)}
        subtituloMono
        acciones={
          <>
            <Suspense fallback={null}>
              <SelectorDePeriodo periodo={periodo} defecto="mes" variante="botones" />
            </Suspense>
            <EnlaceBoton href="/sistema/organizaciones">Ver catálogo</EnlaceBoton>
          </>
        }
      />

      {/* 1. Cifras generales */}
      <div className="mb-2 grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <div className="max-md:text-center">
          <MetricCard label="Aprobadas" value={formatearNumero(d.aprobadas)} />
        </div>
        <div className="max-md:text-center">
          <MetricCard label="Por revisar" value={formatearNumero(d.porRevisar)} />
        </div>
        <div className="max-md:text-center">
          <MetricCard label="Con campañas activas" value={formatearNumero(d.conCampanasActivas)} />
        </div>
        <div className="max-md:text-center">
          <MetricCard label="Aportes a sus campañas" value={formatearNumero(d.aportesConOrganizacion)} />
        </div>
      </div>
      <p className="mb-8 text-[12px] text-system-500">
        Aprobadas, por revisar y con campañas activas son de hoy; los aportes, de {enElPeriodo}. Una organización es cada
        nombre distinto del catálogo, de los perfiles y de las campañas (sin contar borradores), sin importar acentos ni
        mayúsculas: hay {contar(d.total, "en total", "en total")}
        {fueraDelCatalogo > 0 ? `, ${contar(fueraDelCatalogo, "fuera del catálogo", "fuera del catálogo")}` : ""}.
      </p>

      {/* 2. Catálogo */}
      <Seccion titulo="Catálogo" cuando="hoy">
        <Bloque
          titulo="Por origen"
          nota="«En revisión»: la escribió una persona y espera tu decisión; no se sugiere a nadie hasta que la apruebes. «Fuera del catálogo»: el nombre solo aparece en perfiles o campañas (escrito antes de la revisión), así que no se sugiere; se agrega con «Nueva organización» en el catálogo."
        >
          {d.porOrigen.length === 0 ? (
            <Vacio>Todavía no hay organizaciones.</Vacio>
          ) : (
            <Reparto anchoEtiqueta={160} anchoValor={40} filas={d.porOrigen} />
          )}
          {(d.porRevisar > 0 || d.sinActividad > 0) && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {d.porRevisar > 0 && (
                <EnlaceBoton href={RUTA_POR_REVISAR}>
                  Revisar {contar(d.porRevisar, "organización propuesta", "organizaciones propuestas")}
                </EnlaceBoton>
              )}
              {d.sinActividad > 0 && (
                <Tag tone="warn">{contar(d.sinActividad, "aprobada sin miembros ni campañas", "aprobadas sin miembros ni campañas")}</Tag>
              )}
            </div>
          )}
        </Bloque>
      </Seccion>

      <Seccion titulo="Revisión del catálogo" cuando={enElPeriodo}>
        <Bloque
          titulo="Propuestas y decisiones"
          nota="Propuestas nuevas: las que escribieron las personas en el periodo y siguen en el catálogo (las que rechazaste ya no están)."
        >
          <ListaClaveValor
            filas={[
              { clave: "Propuestas nuevas", valor: formatearNumero(x.revision.propuestasNuevas) },
              { clave: "Aprobadas por ti", valor: formatearNumero(x.revision.aprobadas) },
              { clave: "Rechazadas por ti", valor: formatearNumero(x.revision.rechazadas) },
            ]}
          />
        </Bloque>
        {x.revision.laQueMasEspera && (
          <p className="-mt-3 text-[13px] text-system-700">
            La propuesta que más espera (hoy) es «{x.revision.laQueMasEspera.nombre}»:{" "}
            {duracion(x.revision.laQueMasEspera.esperaEnSegundos)}.{" "}
            <Link href={RUTA_POR_REVISAR} className={CLASE_ENLACE}>
              Ir a «Por revisar»
            </Link>
          </p>
        )}
      </Seccion>

      {/* 3. Campañas */}
      <Seccion titulo="Campañas" cuando="hoy">
        <Bloque titulo="Campañas con organización" nota="Sin contar borradores.">
          <ListaClaveValor
            filas={[
              { clave: "Con organización", valor: conPorcentaje(c.conOrganizacion, c.total) },
              { clave: "Sin organización", valor: conPorcentaje(c.total - c.conOrganizacion, c.total) },
              { clave: "Activas con organización", valor: formatearNumero(c.activasConOrganizacion) },
              {
                clave: "Su creador pertenece a esa misma organización",
                valor: conPorcentaje(c.coincidenConSuCreador, c.conOrganizacion),
              },
              {
                clave: "Organizaciones con bases de datos publicadas",
                valor: formatearNumero(d.conBasesPublicadas),
              },
            ]}
          />
        </Bloque>

        <Bloque titulo="Temáticas en las que más trabajan" nota="Las cinco temáticas con más campañas con organización.">
          {c.tematicas.length === 0 ? (
            <Vacio>Ninguna campaña tiene organización.</Vacio>
          ) : (
            <Reparto anchoEtiqueta={180} anchoValor={30} filas={c.tematicas} />
          )}
        </Bloque>
      </Seccion>

      {/* 4. Miembros */}
      <Seccion titulo="Miembros" cuando="hoy">
        <Bloque
          titulo="Personas con organización"
          nota="Las que eligieron una en «¿Perteneces a alguna organización?» (sin cuentas dadas de baja)."
        >
          <ListaClaveValor
            filas={[
              { clave: "Con organización", valor: conPorcentaje(d.personasConOrganizacion, d.cuentas) },
              { clave: "Sin organización", valor: formatearNumero(d.cuentas - d.personasConOrganizacion) },
              { clave: "De ellas, crearon alguna campaña", valor: conPorcentaje(m.crearonCampana, m.total) },
              { clave: "De ellas, aportaron alguna vez", valor: conPorcentaje(m.aportaron, m.total) },
              { clave: "De ellas, tienen el rol de supervisor", valor: formatearNumero(m.supervisores) },
            ]}
          />
        </Bloque>

        <Bloque titulo="Organizaciones con más miembros">
          {d.porMiembros.length === 0 ? (
            <Vacio>Nadie ha dicho a qué organización pertenece.</Vacio>
          ) : (
            <Reparto
              anchoEtiqueta={190}
              anchoValor={40}
              filas={d.porMiembros.map((o) => ({ etiqueta: o.nombre, valor: o.miembros, display: formatearNumero(o.miembros) }))}
            />
          )}
        </Bloque>
      </Seccion>

      {/* 5. Participación */}
      <Seccion
        titulo={`Aportes a campañas con organización ${d.aportes ? NOMBRE_DE_UNIDAD[d.aportes.unidad] : ""}`}
        cuando={enElPeriodo}
      >
        <div>
          {d.aportes ? (
            <GraficaDeTiempo
              serie={d.aportes}
              series={[{ nombre: "Aportes recibidos", color: "brand" }]}
              descripcion={`Aportes recibidos por campañas con organización ${NOMBRE_DE_UNIDAD[d.aportes.unidad]}, ${enElPeriodo}`}
              vacio="No llegaron aportes a campañas con organización en este periodo."
            />
          ) : (
            <Vacio>Sin datos para la gráfica.</Vacio>
          )}
          <p className="mt-3 text-[12.5px] text-system-600">
            {formatearNumero(d.aportesConOrganizacion)} de {contar(d.aportesTotales, "aporte", "aportes")} del periodo (
            {porcentaje(d.aportesConOrganizacion, d.aportesTotales)}%) fueron a campañas con organización, de{" "}
            {contar(p.participantes, "participante distinto", "participantes distintos")}.
          </p>
        </div>

        {d.aportesConOrganizacion > 0 && (
          <Bloque titulo="Cómo están hoy">
            <Reparto
              maximo={d.aportesConOrganizacion}
              anchoEtiqueta={96}
              anchoValor={88}
              filas={[
                { etiqueta: "En revisión", valor: p.enRevision },
                { etiqueta: "Aprobados", valor: p.aprobados },
                { etiqueta: "Rechazados", valor: p.rechazados },
              ].map((f) => ({ ...f, display: conPorcentaje(f.valor, d.aportesConOrganizacion) }))}
            />
          </Bloque>
        )}
      </Seccion>

      {/* 6. Lo más específico */}
      <Seccion titulo="Organizaciones más activas" cuando={enElPeriodo}>
        {d.masActivas.length === 0 ? (
          <Vacio>Ninguna organización tiene campañas todavía.</Vacio>
        ) : (
          <div>
            <ListaDeRenglones etiqueta="Organizaciones más activas">
              {d.masActivas.map((o) => (
                <Renglon
                  key={o.nombre}
                  titulo={o.nombre}
                  rotulo={o.enRevision ? "En revisión" : o.origen ? null : "Fuera del catálogo"}
                  detalles={[
                    contar(o.miembros, "miembro", "miembros"),
                    `${contar(o.activas, "activa", "activas")} de ${contar(o.campanas, "campaña", "campañas")}`,
                    o.publicadas > 0 ? contar(o.publicadas, "base publicada", "bases publicadas") : null,
                    contar(o.participantes, "participante", "participantes"),
                  ]}
                  lateral={
                    <span className="text-right">
                      <span className="block font-mono text-[13px] font-semibold text-system-900">
                        {contar(o.aprobados, "aprobado", "aprobados")}
                      </span>
                      <span className="block font-mono text-[11px] text-system-500">
                        de {contar(o.recibidos, "recibido", "recibidos")}
                        {o.rechazados > 0 ? ` · ${contar(o.rechazados, "rechazado", "rechazados")}` : ""}
                      </span>
                    </span>
                  }
                />
              ))}
            </ListaDeRenglones>
            <p className="mt-2.5 text-[12.5px] text-system-500">
              Las {d.masActivas.length} con más aportes aprobados {enElPeriodo}. Miembros, campañas y bases publicadas son
              los de hoy; participantes y aportes, los del periodo.
            </p>
          </div>
        )}
      </Seccion>
    </div>
  );
}
