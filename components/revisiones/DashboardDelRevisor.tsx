// Dashboard del revisor (2026-11-13, a pedido del usuario), arriba de la lista de /revisiones ("En curso").
// Server Component: recibe lo que arma obtenerDashboardDelRevisor() (lib/revisiones/dashboard.ts).
// - Cuatro cifras: por revisar (con la espera más larga), revisados hoy (y en 7 días), tasa de aceptación y
//   mediana del tiempo de respuesta en 30 días.
// - Actividad: tus decisiones por día, semana, mes o año (ui/GraficaDeTiempo, con detalle al pasar el cursor) del
//   periodo que eliges arriba de la gráfica (ui/SelectorDePeriodo, este mes por defecto; 2026-11-22).
// - Estrellas que das: cuántos aceptados calificaste con cada número de estrellas (una sola serie, sin leyenda).
// - Campañas con pendientes: las tres con aportes pendientes más recientes y acceso a su bandeja desde la tarjeta.
// Se actualiza solo: ActualizacionEnVivo refresca la página del servidor cuando cambia algo.

import CampanasPendientesDelRevisor from "@/components/revisiones/CampanasPendientesDelRevisor";
import MetricCard from "@/components/ui/MetricCard";
import { Suspense } from "react";
import GraficaDeTiempo from "@/components/ui/GraficaDeTiempo";
import SelectorDePeriodo from "@/components/ui/SelectorDePeriodo";
import Panel from "@/components/ui/PanelDeDashboard";
import { duracion, esperaDesde } from "@/lib/duracion";
import type { DashboardDelRevisor as Datos } from "@/lib/revisiones/dashboard";
import { NOMBRE_DE_UNIDAD, textoDelPeriodo, type Periodo } from "@/lib/periodo";

const nf = new Intl.NumberFormat("es-MX");
const decimal = new Intl.NumberFormat("es-MX", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export default function DashboardDelRevisor({ datos, periodo }: { datos: Datos; periodo: Periodo }) {
  // eslint-disable-next-line react-hooks/purity -- Server Component: la espera se calcula al armar la página.
  const ahora = Date.now();
  const decididos = datos.aceptados + datos.rechazados;
  const tasa = decididos > 0 ? Math.round((datos.aceptados / decididos) * 100) : null;
  const maxEstrellas = Math.max(1, ...datos.porEstrellas);
  const conEstrellas = datos.porEstrellas.reduce((suma, n) => suma + n, 0);

  return (
    <section aria-labelledby="resumen-del-revisor" className="mb-8 min-w-0">
      <h2 id="resumen-del-revisor" className="sr-only">
        Tu resumen como revisor
      </h2>

      <div className="mb-4 grid min-w-0 grid-cols-[repeat(2,minmax(0,1fr))] gap-3 max-[359px]:grid-cols-1 lg:grid-cols-4">
        <MetricCard
          label="Por revisar"
          value={nf.format(datos.porRevisar)}
          detalle={
            datos.pendienteMasAntiguo
              ? `El más antiguo espera desde hace ${esperaDesde(datos.pendienteMasAntiguo, ahora)}`
              : "Todo al día"
          }
        />
        <MetricCard label="Revisados hoy" value={nf.format(datos.hoy)} detalle={`${nf.format(datos.semana)} en los últimos 7 días`} />
        <MetricCard
          label="Aceptas"
          value={tasa === null ? "—" : `${tasa}%`}
          detalle={
            decididos > 0
              ? `${nf.format(datos.aceptados)} ${datos.aceptados === 1 ? "aceptado" : "aceptados"} · ${nf.format(datos.rechazados)} ${datos.rechazados === 1 ? "rechazado" : "rechazados"}`
              : "Aún no decides ningún aporte"
          }
        />
        <MetricCard
          label="Tiempo de respuesta"
          value={datos.medianaDeRespuesta === null ? "—" : duracion(datos.medianaDeRespuesta)}
          detalle="Mediana del envío a tu decisión, últimos 30 días"
        />
      </div>

      <div className="mb-4 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel titulo={`Tus decisiones ${NOMBRE_DE_UNIDAD[datos.actividad.unidad]} · ${textoDelPeriodo(periodo)}`} className="min-w-0 overflow-hidden">
          <div className="mb-3">
            <Suspense fallback={null}>
              <SelectorDePeriodo periodo={periodo} defecto="mes" />
            </Suspense>
          </div>
          <GraficaDeTiempo
            serie={datos.actividad}
            series={[
              { nombre: "Aceptados", color: "brand" },
              { nombre: "Rechazados", color: "error" },
            ]}
            descripcion={`Tus decisiones ${NOMBRE_DE_UNIDAD[datos.actividad.unidad]}, ${textoDelPeriodo(periodo)}`}
            vacio="Aún no decides aportes en este periodo."
          />
        </Panel>

        <Panel titulo="Estrellas que das" className="min-w-0">
          {conEstrellas === 0 ? (
            <p className="rounded-lg bg-system-100 p-4 text-center text-[13px] text-system-600">
              Cuando aceptes aportes, aquí verás cómo los calificas.
            </p>
          ) : (
            <>
              <p className="mb-3 text-[13px] text-system-600">
                Promedio{" "}
                <span className="font-semibold text-system-900">
                  {datos.promedioDeEstrellas === null ? "—" : `${decimal.format(datos.promedioDeEstrellas)} ★`}
                </span>{" "}
                en {nf.format(conEstrellas)} {conEstrellas === 1 ? "aporte aceptado" : "aportes aceptados"}
              </p>
              <ul className="space-y-2">
                {[5, 4, 3, 2, 1].map((estrellas) => {
                  const n = datos.porEstrellas[estrellas - 1];
                  return (
                    <li key={estrellas} className="grid grid-cols-[2.5rem_minmax(0,1fr)_2rem] items-center gap-2 text-[12.5px]">
                      <span className="font-mono text-system-600">{estrellas} ★</span>
                      <span className="h-2.5 overflow-hidden rounded-full bg-system-100" aria-hidden="true">
                        <span
                          className="block h-full rounded-full bg-brand-600"
                          style={{ width: `${n === 0 ? 0 : Math.max(4, (n / maxEstrellas) * 100)}%` }}
                        />
                      </span>
                      <span className="text-right font-mono text-system-700">
                        {nf.format(n)}
                        <span className="sr-only"> {n === 1 ? "aporte" : "aportes"} con {estrellas} estrellas</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </Panel>
      </div>

      <div className="min-w-0">
        <h2 id="campanas-con-aportes-por-revisar" className="mb-3 text-xl font-extrabold text-system-900">
          Campañas con aportes más recientes
        </h2>
        <section aria-labelledby="campanas-con-aportes-por-revisar" className="rounded-lg border border-system-200 bg-white p-4">
          {datos.conPendientes.length === 0 ? (
            <p className="text-[13px] text-system-600">No tienes aportes pendientes en tus campañas en curso.</p>
          ) : (
            <CampanasPendientesDelRevisor campanas={datos.conPendientes} ahora={ahora} />
          )}
        </section>
      </div>
    </section>
  );
}
