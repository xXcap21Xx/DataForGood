// Pantalla /sistema/campanas/dashboard: tablero de campañas del SuperUsuario.
// Server Component. Datos: obtenerDashboardDeCampanas (lib/campanas/sistema.ts, la comparte el inicio /sistema) y
// obtenerDetallesDeCampanas (lib/campanas/dashboard-detalle.ts, solo de aquí).
// Desde el 2026-11-30 (a pedido del usuario) va de lo general a lo específico, con selector de periodo (ui/SelectorDePeriodo,
// "Este mes" por defecto; antes no tenía) y cada sección dice si es del periodo o de hoy: 1. cifras, 2. creadas,
// 3. estado (las pausadas juntas, sin separar quién las pausó), 4. supervisión, 5. cómo son las activas, 6. avance y vigencia, 7. participación y 8. lo más específico
// (las 5 activas con mayor participación, antes 3, y los 5 creadores con más campañas).

import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import GraficaDeTiempo from "@/components/ui/GraficaDeTiempo";
import SelectorDePeriodo from "@/components/ui/SelectorDePeriodo";
import MetricCard from "@/components/sistema/MetricCard";
import ProgressBar from "@/components/sistema/ProgressBar";
import RepartoPorUbicacion from "@/components/sistema/RepartoPorUbicacion";
import { ListaDeRenglones, Renglon } from "@/components/sistema/Renglones";
import { Bloque, CLASE_ENLACE, Seccion, Vacio, porcentaje } from "@/components/sistema/SeccionesDeTablero";
import Subtabs from "@/components/sistema/subtabs";
import Tag from "@/components/sistema/Tag";
import { Encabezado, EnlaceBoton, ListaClaveValor, Reparto, formatearNumero } from "@/components/sistema/ui";
import {
  ETIQUETA_DE_CAMPANA,
  NOMBRE_DE_TIPO,
  ORDEN_DE_ESTADOS,
  PESTANAS_CAMPANAS,
  obtenerDashboardDeCampanas,
  porcentajeDeMeta,
} from "@/lib/campanas/sistema";
import { obtenerDetallesDeCampanas } from "@/lib/campanas/dashboard-detalle";
import { duracion } from "@/lib/duracion";
import { periodoDesde, textoDelPeriodo } from "@/lib/periodo";
import { NOMBRE_DE_UNIDAD } from "@/lib/series-de-tiempo";
import { exigirSesionRoot } from "@/lib/supervision/root";

export const metadata: Metadata = { title: "Tablero de campañas" };
export const dynamic = "force-dynamic";

const corte = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const contar = (n: number, uno: string, varios: string) => `${formatearNumero(n)} ${n === 1 ? uno : varios}`;

export default async function DashboardDeCampanasPage({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string; desde?: string; hasta?: string }>;
}) {
  await exigirSesionRoot();
  const periodo = periodoDesde(await searchParams, "mes");
  // La primera exige la sesión raíz y activa o finaliza las campañas que tocan; los detalles van después.
  const d = await obtenerDashboardDeCampanas();
  const x = await obtenerDetallesDeCampanas(periodo);
  const enElPeriodo = textoDelPeriodo(periodo);
  const v = d.vigencia;
  const activas = d.activas;
  const deLasActivas = (valor: number) => `${formatearNumero(valor)} · ${porcentaje(valor, activas)}%`;
  const dic = x.dictamenes;
  const totalDeDictamenes = dic.aceptadasPorSupervisores + dic.rechazadasPorSupervisores + dic.aceptadasPorTi + dic.rechazadasPorTi;

  return (
    <div>
      <Subtabs pestanas={PESTANAS_CAMPANAS} etiquetaAria="Secciones de campañas" distribuidasEnMovil />

      <Encabezado
        titulo="Campañas"
        descripcion="De lo general a lo específico: cuántas campañas hay y cuántas se crean, en qué estado están, cómo va su supervisión, cómo son las activas, su avance y su participación en el periodo elegido."
        subtitulo={`Corte al ${corte.format(d.cortadoEn)}`}
        subtituloMono
        acciones={
          <>
            <Suspense fallback={null}>
              <SelectorDePeriodo periodo={periodo} defecto="mes" variante="botones" />
            </Suspense>
            <EnlaceBoton href="/sistema/campanas">Ver lista</EnlaceBoton>
          </>
        }
      />

      {/* 1. Cifras generales */}
      <div className="mb-2 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <MetricCard label="Registradas" value={formatearNumero(d.registradas)} />
        <MetricCard label="Creadas en el periodo" value={formatearNumero(x.creadasEnPeriodo)} />
        <MetricCard label="Activas" value={formatearNumero(activas)} />
        <MetricCard label="Aportes en el periodo" value={formatearNumero(x.aportesEnPeriodo)} />
      </div>
      <p className="mb-8 text-[12px] text-system-500">
        Registradas y activas son de hoy; creadas y aportes, de {enElPeriodo}.
      </p>

      {/* 2. Crecimiento */}
      <Seccion titulo={`Campañas creadas ${x.creadas ? NOMBRE_DE_UNIDAD[x.creadas.unidad] : ""}`} cuando={enElPeriodo}>
        {x.creadas ? (
          <GraficaDeTiempo
            serie={x.creadas}
            series={[{ nombre: "Creadas", color: "brand" }]}
            descripcion={`Campañas creadas ${NOMBRE_DE_UNIDAD[x.creadas.unidad]}, ${enElPeriodo}`}
            vacio="No se crearon campañas en este periodo."
          />
        ) : (
          <Vacio>Sin datos para la gráfica.</Vacio>
        )}
      </Seccion>

      {/* 3. Estado */}
      <Seccion titulo="Estado" cuando="hoy">
        <Bloque titulo="Por estado">
          <ListaClaveValor
            // Las pausadas van juntas, sin separar quién las pausó (2026-11-30, a pedido del usuario).
            filas={ORDEN_DE_ESTADOS.map((e) => {
              const et = ETIQUETA_DE_CAMPANA[e];
              return { clave: <Tag tone={et.tono}>{et.texto}</Tag>, valor: formatearNumero(d.porEstado[e]) };
            })}
          />
        </Bloque>

        <Bloque titulo="Esperando revisión">
          {x.enRevision.total === 0 ? (
            <Vacio>Ninguna campaña espera revisión.</Vacio>
          ) : (
            <p className="text-[13px] text-system-700">
              {contar(x.enRevision.total, "campaña espera", "campañas esperan")} su dictamen.
              {x.enRevision.laQueMasEspera && (
                <>
                  {" "}
                  La que más espera es{" "}
                  <Link href={`/supervisar/${x.enRevision.laQueMasEspera.id}`} className={CLASE_ENLACE}>
                    «{x.enRevision.laQueMasEspera.nombre}»
                  </Link>
                  : {duracion(x.enRevision.laQueMasEspera.esperaEnSegundos)}.
                </>
              )}{" "}
              <Link href="/supervisar" className={CLASE_ENLACE}>
                Ir a supervisar
              </Link>
            </p>
          )}
        </Bloque>
      </Seccion>

      {/* 4. Supervisión */}
      <Seccion titulo="Supervisión" cuando={enElPeriodo}>
        <Bloque
          titulo="Dictámenes"
          nota={
            <>
              {dic.medianaEnHoras !== null
                ? `Del envío a revisión al dictamen pasó una mediana de ${duracion(dic.medianaEnHoras * 3600)}. `
                : ""}
              <Link href="/usuarios/supervisores/dictamenes" className={CLASE_ENLACE}>
                Ver los dictámenes de los supervisores
              </Link>
            </>
          }
        >
          {totalDeDictamenes === 0 ? (
            <Vacio>No hubo dictámenes en el periodo.</Vacio>
          ) : (
            <ListaClaveValor
              filas={[
                { clave: "Aceptadas por los supervisores", valor: formatearNumero(dic.aceptadasPorSupervisores) },
                { clave: "Rechazadas por los supervisores", valor: formatearNumero(dic.rechazadasPorSupervisores) },
                { clave: "Aceptadas por ti", valor: formatearNumero(dic.aceptadasPorTi) },
                { clave: "Rechazadas por ti", valor: formatearNumero(dic.rechazadasPorTi) },
              ]}
            />
          )}
        </Bloque>

        <Bloque titulo="Reportes y datos abiertos (hoy)">
          <ListaClaveValor
            filas={[
              {
                clave: "Campañas con reportes pendientes",
                valor:
                  x.conReportesPendientes > 0 ? (
                    <Link href="/supervisar/reportes?tipo=campana" className={CLASE_ENLACE}>
                      {formatearNumero(x.conReportesPendientes)}
                      <span className="sr-only">: ver los reportes</span>
                    </Link>
                  ) : (
                    "0"
                  ),
              },
              { clave: "Datos abiertos por decidir", valor: formatearNumero(x.datosAbiertos.porDecidir) },
              { clave: "Datos abiertos publicados", valor: formatearNumero(x.datosAbiertos.publicadas) },
              { clave: "Datos abiertos no publicados", valor: formatearNumero(x.datosAbiertos.noPublicadas) },
            ]}
          />
        </Bloque>
      </Seccion>

      {/* 5. Cómo son las activas */}
      <Seccion titulo={`Cómo son las ${contar(activas, "activa", "activas")}`} cuando="hoy">
        {activas === 0 ? (
          <Vacio>No hay campañas activas.</Vacio>
        ) : (
          <>
            <Bloque titulo="Por temática">
              <Reparto filas={d.porTematica} anchoEtiqueta={150} anchoValor={30} />
            </Bloque>

            <Bloque
              titulo="Por tipo de dato solicitado"
              nota="Una campaña puede pedir varios tipos de dato, por eso la suma puede superar el total de campañas."
            >
              <Reparto filas={d.porTipoDeDato} anchoEtiqueta={96} anchoValor={30} />
            </Bloque>

            <Bloque titulo="Por propósito" nota="Para qué se usarán los datos, según su creador.">
              <Reparto filas={x.activas.porProposito} anchoEtiqueta={180} anchoValor={30} />
            </Bloque>

            <Bloque titulo="Por ubicación">
              <RepartoPorUbicacion
                estados={x.activas.ubicacion.estados}
                extras={[
                  { etiqueta: "Todo el país", valor: x.activas.ubicacion.todoElPais },
                  { etiqueta: "Sin ubicación", valor: x.activas.ubicacion.sinUbicacion },
                ]}
                sinMunicipio="Todo el estado"
              />
            </Bloque>

            <Bloque titulo="Características" nota="En porcentaje de las campañas activas.">
              <ListaClaveValor
                filas={[
                  {
                    clave: (
                      <>
                        Con organización{" "}
                        <Link href="/sistema/organizaciones/dashboard" className={`text-[12px] ${CLASE_ENLACE}`}>
                          (ver tablero)
                        </Link>
                      </>
                    ),
                    valor: deLasActivas(x.activas.conOrganizacion),
                  },
                  { clave: "Aceptan aportes sin cuenta", valor: deLasActivas(x.activas.aceptanSinCuenta) },
                  { clave: "Con revisor de aportes", valor: deLasActivas(x.activas.conRevisor) },
                  { clave: "Con checklists", valor: deLasActivas(x.activas.conChecklists) },
                  { clave: "Con etiquetas (subtemáticas)", valor: deLasActivas(x.activas.conEtiquetas) },
                ]}
              />
            </Bloque>
          </>
        )}
      </Seccion>

      {/* 6. Avance y vigencia */}
      <Seccion titulo="Avance y vigencia" cuando="hoy">
        <Bloque titulo="Avance de las activas">
          <ListaClaveValor
            filas={[
              { clave: "Avance medio hacia su meta", valor: `${d.avanceMedio}%` },
              { clave: "Todavía sin ningún aporte", valor: formatearNumero(d.activasSinAportes) },
            ]}
          />
        </Bloque>

        <Bloque titulo="Tiempo restante de las activas">
          <ListaClaveValor
            filas={[
              { clave: "Vencen en menos de 7 días", valor: formatearNumero(v.menosDe7) },
              { clave: "Entre 7 y 30 días", valor: formatearNumero(v.entre7y30) },
              { clave: "Más de 30 días", valor: formatearNumero(v.masDe30) },
              ...(v.sinFecha > 0 ? [{ clave: "Sin fecha de cierre", valor: formatearNumero(v.sinFecha) }] : []),
              {
                clave: "Duración media configurada",
                valor: v.duracionMediaEnDias === null ? "—" : `${v.duracionMediaEnDias} días`,
              },
              {
                clave: "Antigüedad media",
                valor: v.antiguedadMediaEnDias === null ? "—" : `${v.antiguedadMediaEnDias} días`,
              },
            ]}
          />
        </Bloque>

        <Bloque titulo="Finalizadas">
          {d.finalizadas.conMeta === 0 ? (
            <Vacio>Todavía no hay campañas finalizadas con meta.</Vacio>
          ) : (
            <p className="text-[13px] text-system-700">
              {formatearNumero(d.finalizadas.alcanzaronMeta)} de {contar(d.finalizadas.conMeta, "finalizada", "finalizadas")}{" "}
              {d.finalizadas.alcanzaronMeta === 1 ? "alcanzó" : "alcanzaron"} su meta (
              {porcentaje(d.finalizadas.alcanzaronMeta, d.finalizadas.conMeta)}%).
            </p>
          )}
        </Bloque>
      </Seccion>

      {/* 7. Participación */}
      <Seccion titulo="Participación" cuando={enElPeriodo}>
        <ListaClaveValor
          filas={[
            { clave: "Aportes recibidos", valor: formatearNumero(x.aportesEnPeriodo) },
            {
              clave: "Participantes únicos (con cuenta, correo o dispositivo sin cuenta)",
              valor: formatearNumero(x.participantesEnPeriodo),
            },
            {
              clave: "Inscripciones a campañas",
              valor: `${formatearNumero(x.participacion.inscripciones)} · ${contar(x.participacion.personasInscritas, "persona", "personas")}`,
            },
            { clave: "Veces que se guardó una campaña", valor: formatearNumero(x.participacion.guardadas) },
          ]}
        />
      </Seccion>

      {/* 8. Lo más específico */}
      <Seccion titulo="Campañas activas con mayor participación" cuando="hoy">
        {d.masParticipacion.length === 0 ? (
          <Vacio>No hay campañas activas.</Vacio>
        ) : (
          <div>
            <div className="space-y-3 md:hidden">
              {d.masParticipacion.map((c) => {
                const pct = porcentajeDeMeta(c.aprobados, c.meta);
                return (
                  <article key={c.id} className="rounded-lg border border-system-200 bg-white p-4 shadow-sm">
                    <div className="min-w-0">
                      <p className="break-words text-[14px] font-bold leading-snug text-system-900">{c.nombre}</p>
                      <p className="mt-1 break-words text-[11px] text-system-500">
                        {c.tiposDeDato.map((t) => NOMBRE_DE_TIPO[t]).join(" · ") || "—"}
                      </p>
                    </div>

                    <p className="mt-3 break-words border-t border-system-200 pt-3 text-[12px] text-system-600">
                      {c.tematica || "Sin temática"}
                    </p>

                    <dl className="mt-3 grid grid-cols-2 gap-3">
                      <div>
                        <dt className="text-[11px] text-system-600">Participantes</dt>
                        <dd className="mt-0.5 font-mono text-[14px] font-semibold tabular-nums text-system-900">
                          {formatearNumero(c.participantes)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-system-600">Aportes</dt>
                        <dd className="mt-0.5 font-mono text-[14px] font-semibold tabular-nums text-system-900">
                          {formatearNumero(c.aportes)}
                        </dd>
                      </div>
                    </dl>

                    <div className="mt-3">
                      <div className="mb-1 flex items-center justify-between gap-3 text-[11px] text-system-600">
                        <span>Avance de meta</span>
                        <span className="font-mono tabular-nums">
                          {formatearNumero(c.aprobados)}/{formatearNumero(c.meta)}
                        </span>
                      </div>
                      <ProgressBar pct={pct} tone="ok" />
                    </div>

                    <div className="mt-3 grid">
                      <EnlaceBoton href={`/sistema/campanas/${c.id}`}>
                        Ver campaña<span className="sr-only"> {c.nombre}</span>
                      </EnlaceBoton>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Escritorio: renglones como la vista de lista de Mis aportes (2026-11-25); toda la tarjeta abre la campaña. */}
            <ListaDeRenglones etiqueta="Campañas con más participación" soloEscritorio>
              {d.masParticipacion.map((c) => {
                const pct = porcentajeDeMeta(c.aprobados, c.meta);
                return (
                  <Renglon
                    key={c.id}
                    href={`/sistema/campanas/${c.id}`}
                    titulo={c.nombre}
                    rotulo={c.tiposDeDato.map((t) => NOMBRE_DE_TIPO[t]).join(" · ") || null}
                    detalles={[
                      c.tematica || "Sin temática",
                      `${formatearNumero(c.participantes)} ${c.participantes === 1 ? "participante" : "participantes"}`,
                      `${formatearNumero(c.aportes)} ${c.aportes === 1 ? "aporte" : "aportes"}`,
                    ]}
                    lateral={
                      <div className="w-40">
                        <ProgressBar pct={pct} tone="ok" />
                        <span className="font-mono text-[11px] text-system-500">
                          {formatearNumero(c.aprobados)}/{formatearNumero(c.meta)} aprobados
                        </span>
                      </div>
                    }
                  />
                );
              })}
            </ListaDeRenglones>
            <p className="mt-2.5 text-[12.5px] text-system-500">Las cinco activas con más participantes, con su avance de meta.</p>
          </div>
        )}
      </Seccion>

      <Seccion titulo="Creadores con más campañas" cuando="hoy">
        {x.creadores.length === 0 ? (
          <Vacio>Todavía nadie ha creado campañas.</Vacio>
        ) : (
          <div>
            <ListaDeRenglones etiqueta="Creadores con más campañas">
              {x.creadores.map((c) => (
                <Renglon
                  key={c.id}
                  href={`/usuarios/${c.id}`}
                  titulo={c.nombre}
                  detalles={[contar(c.campanas, "campaña", "campañas"), contar(c.activas, "activa", "activas")]}
                />
              ))}
            </ListaDeRenglones>
            <p className="mt-2.5 text-[12.5px] text-system-500">Los cinco con más campañas, sin contar borradores.</p>
          </div>
        )}
      </Seccion>
    </div>
  );
}
