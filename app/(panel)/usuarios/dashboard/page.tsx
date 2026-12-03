// Pantalla /usuarios/dashboard: tablero de usuarios del SuperUsuario.
// Server Component. Datos: obtenerDashboardDeUsuarios (lib/usuarios/dashboard.ts, la comparte el inicio /sistema) y
// obtenerDetallesDeUsuarios (lib/usuarios/dashboard-detalle.ts, solo de aquí). Periodo en ui/SelectorDePeriodo (atajos,
// todo el histórico o fechas específicas; ?rango= de antes sigue sirviendo). Altas en ui/GraficaDeTiempo.
// Desde el 2026-11-30 (a pedido del usuario) va de lo general a lo específico, y cada sección dice si es del periodo
// elegido o de hoy: 1. cifras generales, 2. crecimiento, 3. estado del padrón, 4. roles y permisos, 5. perfil de las
// personas, 6. participación y 7. usuarios con mayor participación (desde ese día, del periodo).

import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import GraficaDeTiempo from "@/components/ui/GraficaDeTiempo";
import SelectorDePeriodo from "@/components/ui/SelectorDePeriodo";
import PestanasDeUsuarios from "@/components/sistema/PestanasDeUsuarios";
import {
  Encabezado,
  EnlaceBoton,
  ListaClaveValor,
  Reparto,
  formatearNumero,
} from "@/components/sistema/ui";
import { Bloque, CLASE_ENLACE, Seccion, Vacio, porcentaje } from "@/components/sistema/SeccionesDeTablero";
import MetricCard from "@/components/sistema/MetricCard";
import RepartoPorUbicacion from "@/components/sistema/RepartoPorUbicacion";
import Tag from "@/components/sistema/Tag";
import { ListaDeRenglones, Renglon } from "@/components/sistema/Renglones";
import { formatearCorte, obtenerDashboardDeUsuarios } from "@/lib/usuarios/dashboard";
import { obtenerDetallesDeUsuarios } from "@/lib/usuarios/dashboard-detalle";
import { periodoDesde, textoDelPeriodo } from "@/lib/periodo";
import { NOMBRE_DE_UNIDAD } from "@/lib/series-de-tiempo";
import { exigirSesionRoot } from "@/lib/supervision/root";

export const metadata: Metadata = { title: "Tablero de usuarios" };
export const dynamic = "force-dynamic";

const contar = (n: number, uno: string, varios: string) => `${formatearNumero(n)} ${n === 1 ? uno : varios}`;
const ENLACE = CLASE_ENLACE;

export default async function DashboardDeUsuariosPage({
  searchParams,
}: {
  // En Next 16 searchParams llega como promesa.
  searchParams: Promise<{ periodo?: string; desde?: string; hasta?: string; rango?: string }>;
}) {
  await exigirSesionRoot();
  const periodo = periodoDesde(await searchParams, "mes");
  const [d, x] = await Promise.all([obtenerDashboardDeUsuarios(periodo), obtenerDetallesDeUsuarios(periodo)]);
  const enElPeriodo = textoDelPeriodo(periodo);
  const total = d.totalRegistrados;
  const conPorcentaje = (valor: number) => `${formatearNumero(valor)} · ${porcentaje(valor, total)}%`;

  const e = d.estadoDeCuenta;

  return (
    <div>
      <PestanasDeUsuarios />

      <Encabezado
        titulo="Usuarios registrados"
        descripcion="De lo general a lo específico: cuántas cuentas hay y cuántas se suman, cómo están, qué roles tienen, quiénes son y cómo participan en el periodo elegido."
        subtitulo={formatearCorte(d.cortadoEn)}
        subtituloMono
        acciones={
          <>
            <Suspense fallback={null}>
              <SelectorDePeriodo periodo={periodo} defecto="mes" variante="botones" />
            </Suspense>
            <EnlaceBoton href="/usuarios">Ver lista</EnlaceBoton>
          </>
        }
      />

      {/* 1. Cifras generales */}
      <div className="mb-2 grid grid-cols-2 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="max-md:text-center">
          <MetricCard label="Total registrados" value={formatearNumero(total)} />
        </div>
        <div className="max-md:text-center">
          <MetricCard label="Altas en el periodo" value={formatearNumero(x.altasEnPeriodo)} />
        </div>
        <div className="max-md:text-center">
          <MetricCard label="Activos en el periodo" value={conPorcentaje(x.activosEnPeriodo)} />
        </div>
        <div className="max-md:text-center">
          <MetricCard label="Cuentas restringidas" value={formatearNumero(d.cuentasRestringidas)} />
        </div>
      </div>
      <p className="mb-8 text-[12px] text-system-500">
        Total y restringidas son de hoy; altas y activos, de {enElPeriodo}. Activos: aportaron, crearon una campaña, se
        inscribieron a una o iniciaron sesión en el periodo (una sesión ya cerrada no queda registrada).
      </p>

      {/* 2. Crecimiento */}
      <Seccion titulo={`Altas ${d.altas ? NOMBRE_DE_UNIDAD[d.altas.unidad] : ""}`} cuando={enElPeriodo}>
        <div>
          {d.altas ? (
            <GraficaDeTiempo
              serie={d.altas}
              series={[{ nombre: "Altas", color: "brand" }]}
              descripcion={`Altas de usuarios ${NOMBRE_DE_UNIDAD[d.altas.unidad]}, ${enElPeriodo}`}
              vacio="No hubo altas en este periodo."
            />
          ) : (
            <Vacio>Sin datos para la gráfica.</Vacio>
          )}
          {x.altasEnPeriodo > 0 && (
            <p className="mt-3 text-[12.5px] text-system-600">
              De las {contar(x.altasEnPeriodo, "alta", "altas")} del periodo, {formatearNumero(x.altasQueAportaron)} ya{" "}
              {x.altasQueAportaron === 1 ? "mandó" : "mandaron"} algún aporte (
              {porcentaje(x.altasQueAportaron, x.altasEnPeriodo)}%)
              {x.medianaDiasAlPrimerAporte !== null
                ? `; el primero llegó a una mediana de ${formatearNumero(x.medianaDiasAlPrimerAporte)} ${
                    x.medianaDiasAlPrimerAporte === 1 ? "día" : "días"
                  } del registro.`
                : "."}
            </p>
          )}
        </div>
      </Seccion>

      {/* 3. Estado del padrón */}
      <Seccion titulo="Estado del padrón" cuando="hoy">
        <Bloque titulo="Estado de la cuenta">
          <ListaClaveValor
            filas={[
              { clave: <Tag tone="ok">Activas</Tag>, valor: formatearNumero(e.activas) },
              { clave: <Tag tone="warn">Con avisos acumulados</Tag>, valor: formatearNumero(e.conStrikes) },
              { clave: <Tag tone="danger">Suspendidas</Tag>, valor: formatearNumero(e.suspendidas) },
              { clave: <Tag tone="danger">Baneadas</Tag>, valor: formatearNumero(e.baneadas) },
            ]}
          />
        </Bloque>

        <Bloque titulo="Cómo se registraron" nota="Con las dos formas pueden entrar con su correo y contraseña o con Google.">
          <Reparto
            maximo={Math.max(1, total)}
            anchoEtiqueta={150}
            anchoValor={76}
            filas={[
              { etiqueta: "Correo y contraseña", valor: x.registro.correo },
              { etiqueta: "Google", valor: x.registro.google },
              { etiqueta: "Las dos formas", valor: x.registro.ambos },
            ].map((f) => ({ ...f, display: conPorcentaje(f.valor) }))}
          />
        </Bloque>

        <Bloque titulo="Otros datos de las cuentas">
          <ListaClaveValor
            filas={[
              { clave: "Correo sin verificar", valor: formatearNumero(e.correoSinVerificar) },
              {
                clave: "Nunca han participado (sin aportes, campañas ni inscripciones)",
                valor: formatearNumero(x.nuncaParticiparon),
              },
              { clave: "Con avisos en el teléfono activados", valor: formatearNumero(x.conAvisosEnElTelefono) },
              { clave: "Bloqueadas por intentos fallidos al entrar", valor: formatearNumero(x.bloqueadasPorIntentos) },
              { clave: "Con baja solicitada (en plazo de gracia)", valor: formatearNumero(x.bajasEnCurso) },
              { clave: "Eliminadas", valor: formatearNumero(x.eliminadas) },
            ]}
          />
        </Bloque>
      </Seccion>

      {/* 4. Roles y permisos */}
      <Seccion titulo="Roles y permisos" cuando="hoy">
        <Bloque
          titulo="Por rol asignado"
          nota="Un mismo usuario puede aparecer en más de una fila: crear campañas no excluye tener rol de revisor."
        >
          <Reparto filas={d.porRol} />
        </Bloque>

        <Bloque titulo="Permisos quitados por el SuperUsuario">
          <ListaClaveValor
            filas={[
              {
                clave: "Sin permiso para crear campañas",
                valor:
                  x.sinPermisoDeCrear > 0 ? (
                    <Link href="/usuarios?rol=sin_creador" className={ENLACE}>
                      {formatearNumero(x.sinPermisoDeCrear)}
                      <span className="sr-only">: verlos en el directorio</span>
                    </Link>
                  ) : (
                    "0"
                  ),
              },
              {
                clave: "Sin permiso para aportar",
                valor:
                  x.sinPermisoDeAportar > 0 ? (
                    <Link href="/usuarios?rol=sin_aportador" className={ENLACE}>
                      {formatearNumero(x.sinPermisoDeAportar)}
                      <span className="sr-only">: verlos en el directorio</span>
                    </Link>
                  ) : (
                    "0"
                  ),
              },
            ]}
          />
        </Bloque>
      </Seccion>

      {/* 5. Perfil de las personas */}
      <Seccion titulo="Perfil de las personas" cuando="hoy">
        {/* Por estado y, al desplegarlo, por municipio (2026-11-22, a pedido del usuario). */}
        <Bloque titulo="Por ubicación">
          <RepartoPorUbicacion
            estados={d.porUbicacion.estados}
            extras={[{ etiqueta: "Sin ubicación declarada", valor: d.porUbicacion.sinUbicacion }]}
            sinMunicipio="Sin municipio declarado"
          />
        </Bloque>

        <Bloque
          titulo="Especialidad"
          nota={`Las cinco con más personas, en porcentaje del total. Hay ${contar(
            x.especialidadesDistintas,
            "especialidad distinta",
            "especialidades distintas",
          )}; ${contar(x.sinEspecialidad, "cuenta no tiene", "cuentas no tienen")} ninguna.`}
        >
          {x.especialidades.length === 0 ? (
            <Vacio>Nadie ha declarado su especialidad todavía.</Vacio>
          ) : (
            <Reparto
              maximo={Math.max(1, total)}
              anchoEtiqueta={180}
              anchoValor={76}
              filas={x.especialidades.map((f) => ({ ...f, display: conPorcentaje(f.valor) }))}
            />
          )}
        </Bloque>

        <Bloque titulo="Organización">
          <p className="text-[13px] text-system-700">
            {contar(x.conOrganizacion, "persona dice", "personas dicen")} pertenecer a una organización: el{" "}
            {porcentaje(x.conOrganizacion, total)}% del total.{" "}
            <Link href="/sistema/organizaciones/dashboard" className={ENLACE}>
              Ver el tablero de organizaciones
            </Link>
          </p>
        </Bloque>

        <Bloque titulo="Temáticas de interés declaradas" nota="Los cinco temas más elegidos, en porcentaje del total de usuarios registrados.">
          {d.interesesDeclarados.length === 0 ? (
            <Vacio>Ningún usuario ha declarado intereses todavía.</Vacio>
          ) : (
            <Reparto
              anchoEtiqueta={150}
              anchoValor={38}
              maximo={100}
              filas={d.interesesDeclarados.map((i) => ({ etiqueta: i.etiqueta, valor: i.porcentaje, display: `${i.porcentaje}%` }))}
            />
          )}
        </Bloque>

        <Bloque titulo="Enfoque" nota="El enfoque que eligen al registrarse (DataTracker, DataCollector o DataExplorer).">
          <Reparto
            maximo={Math.max(1, total)}
            anchoEtiqueta={150}
            anchoValor={76}
            filas={[...x.enfoques, { etiqueta: "Sin enfoque", valor: x.sinEnfoque }].map((f) => ({
              ...f,
              display: conPorcentaje(f.valor),
            }))}
          />
        </Bloque>
      </Seccion>

      {/* 6. Participación. Usuarios por aportes (2026-11-22): cuántas cuentas enviaron 0, 1, 2 a 5... aportes en el
          periodo, y cuántas tienen esa cantidad de aprobados. Mismos grupos en las dos (GRUPOS_POR_APORTES). */}
      <Seccion titulo="Participación" cuando={enElPeriodo}>
        {([
          ["Usuarios por aportes enviados", d.porAportes.enviados],
          ["Usuarios por aportes aprobados", d.porAportes.aprobados],
        ] as const).map(([titulo, grupos]) => (
          <Bloque key={titulo} titulo={titulo}>
            {grupos.length === 0 ? (
              <Vacio>Sin datos.</Vacio>
            ) : (
              <Reparto
                anchoEtiqueta={90}
                anchoValor={76}
                maximo={Math.max(1, total)}
                filas={grupos.map((g) => ({ etiqueta: g.etiqueta, valor: g.valor, display: conPorcentaje(g.valor) }))}
              />
            )}
          </Bloque>
        ))}
        <p className="-mt-3.5 text-[12.5px] text-system-500">
          Cuántas cuentas hay en cada grupo según los aportes que enviaron con su cuenta en el periodo, y cuántos de esos se
          aprobaron; el porcentaje es del total de usuarios registrados. Los aportes sin cuenta no cuentan.
        </p>

        <Bloque titulo="Qué más hicieron">
          <ListaClaveValor
            filas={[
              { clave: "Crearon al menos una campaña", valor: formatearNumero(x.participacion.crearonCampana) },
              { clave: "Se inscribieron a una campaña", valor: formatearNumero(x.participacion.seInscribieron) },
              { clave: "Guardaron una campaña", valor: formatearNumero(x.participacion.guardaronCampana) },
              { clave: "Revisores que decidieron aportes", valor: formatearNumero(x.participacion.revisoresActivos) },
              { clave: "Supervisores que dictaminaron campañas", valor: formatearNumero(x.participacion.supervisoresActivos) },
            ]}
          />
        </Bloque>
      </Seccion>

      {/* 7. Lo más específico */}
      <Seccion titulo="Usuarios con mayor participación" cuando={enElPeriodo}>
        {d.masActivos.length === 0 ? (
          <Vacio>Nadie mandó aportes con su cuenta en el periodo.</Vacio>
        ) : (
          <div>
            <div className="space-y-3 md:hidden">
              {d.masActivos.map((u) => (
                <article key={u.id} className="rounded-lg border border-system-200 bg-white p-4 shadow-sm">
                  <div className="min-w-0">
                    <p className="break-words text-[14px] font-bold leading-snug text-system-900">{u.nombre}</p>
                    <p className="mt-1 break-all font-mono text-[11px] text-system-500">{u.correo}</p>
                  </div>

                  <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-system-200 pt-3">
                    <div>
                      <dt className="text-[11px] text-system-600">Aportes aprobados</dt>
                      <dd className="mt-0.5 font-mono text-[15px] font-semibold tabular-nums text-system-900">
                        {formatearNumero(u.aportesAprobados)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-system-600">Campañas</dt>
                      <dd className="mt-0.5 font-mono text-[15px] font-semibold tabular-nums text-system-900">
                        {formatearNumero(u.campanas)}
                      </dd>
                    </div>
                    <div className="col-span-2 flex items-center justify-between gap-3">
                      <dt className="text-[11px] text-system-600">Estado</dt>
                      <dd>
                        <Tag tone={u.estado.tono}>{u.estado.texto}</Tag>
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-3 grid">
                    <EnlaceBoton href={`/usuarios/${u.id}`}>
                      Ver ficha<span className="sr-only"> de {u.nombre}</span>
                    </EnlaceBoton>
                  </div>
                </article>
              ))}
            </div>

            {/* Escritorio: renglones como la vista de lista de Mis aportes (2026-11-25); toda la tarjeta abre la ficha. */}
            <ListaDeRenglones etiqueta="Usuarios más activos" soloEscritorio>
              {d.masActivos.map((u) => (
                <Renglon
                  key={u.id}
                  href={`/usuarios/${u.id}`}
                  titulo={u.nombre}
                  detalles={[
                    u.correo,
                    `${formatearNumero(u.aportesAprobados)} ${u.aportesAprobados === 1 ? "aporte aprobado" : "aportes aprobados"}`,
                    `${formatearNumero(u.campanas)} ${u.campanas === 1 ? "campaña" : "campañas"}`,
                  ]}
                  lateral={<Tag tone={u.estado.tono}>{u.estado.texto}</Tag>}
                />
              ))}
            </ListaDeRenglones>
            <p className="mt-2.5 text-[12.5px] text-system-500">
              Los diez con más aportes aprobados entre los que mandaron en el periodo, con cuántas campañas.
            </p>
          </div>
        )}
      </Seccion>
    </div>
  );
}
