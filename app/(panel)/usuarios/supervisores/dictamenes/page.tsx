// Pantalla /usuarios/supervisores/dictamenes (2026-11-29, a pedido del usuario): los dictámenes de todos los
// supervisores juntos, en la pestaña Dictámenes de Supervisores (PESTANAS_SUPERVISORES de lib/usuarios/dashboard.ts).
// Antes solo se veían supervisor por supervisor en /usuarios/supervisores/[id].
// Server Component. Acceso: sesión raíz. Datos: listarDictamenes() de lib/usuarios/supervisores.ts (bitácora
// supervision.dictaminar de cuentas con el rol; lo que dictamina el SuperUsuario desde /supervisar no sale).
// Filtros en la URL: ?periodo= (ui/SelectorDePeriodo, "Este mes" por defecto), ?q=, ?supervisor=, ?decision= y ?pagina=.
// "Revertir" lleva a la pantalla de siempre, /usuarios/supervisores/[id]/revertir/[accionId].

import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import FiltrosEnLaUrl from "@/components/sistema/FiltrosEnLaUrl";
import MetricCard from "@/components/sistema/MetricCard";
import PestanasDeUsuarios from "@/components/sistema/PestanasDeUsuarios";
import { ListaDeRenglones, Renglon } from "@/components/sistema/Renglones";
import Subtabs from "@/components/sistema/subtabs";
import Tag from "@/components/sistema/Tag";
import { Encabezado, EnlaceBoton, Paginacion, formatearNumero } from "@/components/sistema/ui";
import SelectorDePeriodo from "@/components/ui/SelectorDePeriodo";
import { busquedaDeLaUrl, opcionDeLaUrl } from "@/lib/filtros-en-la-url";
import { periodoDesde, textoDelPeriodo } from "@/lib/periodo";
import { exigirSesionRoot } from "@/lib/supervision/root";
import { PESTANAS_SUPERVISORES } from "@/lib/usuarios/dashboard";
import {
  DICTAMENES_POR_PAGINA,
  ETIQUETA_DE_ACCION,
  TIPOS_DE_DICTAMEN,
  formatearFechaHoraSup,
  formatearFechaSup,
  listarDictamenes,
} from "@/lib/usuarios/supervisores";

export const metadata: Metadata = { title: "Dictámenes de los supervisores" };
export const dynamic = "force-dynamic";

type Parametros = {
  periodo?: string;
  desde?: string;
  hasta?: string;
  q?: string;
  supervisor?: string;
  decision?: string;
  pagina?: string;
};

const contar = (n: number, uno: string, varios: string) => `${formatearNumero(n)} ${n === 1 ? uno : varios}`;

/** Redondeado, pero sin decir 100% si falta alguno ni 0% si hay alguno. */
function porcentaje(parte: number, total: number): number {
  if (total <= 0 || parte <= 0) return 0;
  return Math.min(parte < total ? 99 : 100, Math.max(1, Math.round((parte / total) * 100)));
}

export default async function DictamenesPage({ searchParams }: { searchParams: Promise<Parametros> }) {
  await exigirSesionRoot();
  const sp = await searchParams;
  const periodo = periodoDesde(sp, "mes");
  const q = busquedaDeLaUrl(sp.q);
  const supervisorId = typeof sp.supervisor === "string" && /^\d+$/.test(sp.supervisor) ? sp.supervisor : "";
  const tipo = opcionDeLaUrl(sp.decision, TIPOS_DE_DICTAMEN);
  const paginaPedida = Number.parseInt(sp.pagina ?? "1", 10);

  const d = await listarDictamenes({
    periodo,
    supervisorId,
    tipo,
    q,
    pagina: Number.isFinite(paginaPedida) ? paginaPedida : 1,
  });
  const enElPeriodo = textoDelPeriodo(periodo);
  const elegido = d.supervisores.find((s) => s.id === supervisorId);
  const conFiltros = Boolean(q || supervisorId || tipo);

  function enlaceDePagina(p: number) {
    const params = new URLSearchParams();
    for (const clave of ["periodo", "desde", "hasta", "q", "supervisor", "decision"] as const) {
      const valor = sp[clave];
      if (typeof valor === "string" && valor) params.set(clave, valor);
    }
    if (p > 1) params.set("pagina", String(p));
    const qs = params.toString();
    return qs ? `/usuarios/supervisores/dictamenes?${qs}` : "/usuarios/supervisores/dictamenes";
  }

  return (
    <div>
      <PestanasDeUsuarios />
      <Subtabs pestanas={PESTANAS_SUPERVISORES} etiquetaAria="Secciones de supervisores" />

      <Encabezado
        titulo="Dictámenes"
        descripcion="Lo que decidieron los supervisores sobre las campañas que revisaron: quién aceptó o rechazó cada una, cuándo y por qué. Desde aquí puedes revertir un dictamen. Los que das tú desde Supervisar no salen aquí."
        subtitulo={`${contar(d.resumen.total, "dictamen", "dictámenes")} ${enElPeriodo}${elegido ? ` de ${elegido.nombre}` : ""}`}
        acciones={
          <Suspense fallback={null}>
            <SelectorDePeriodo periodo={periodo} defecto="mes" variante="botones" />
          </Suspense>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <div className="max-md:text-center">
          <MetricCard label="Dictámenes" value={formatearNumero(d.resumen.total)} />
        </div>
        <div className="max-md:text-center">
          <MetricCard
            label="Aceptadas"
            value={`${formatearNumero(d.resumen.aceptados)} · ${porcentaje(d.resumen.aceptados, d.resumen.total)}%`}
          />
        </div>
        <div className="max-md:text-center">
          <MetricCard
            label="Rechazadas"
            value={`${formatearNumero(d.resumen.rechazados)} · ${porcentaje(d.resumen.rechazados, d.resumen.total)}%`}
          />
        </div>
        <div className="max-md:text-center">
          <MetricCard label="Revertidos" value={formatearNumero(d.resumen.revertidos)} />
        </div>
      </div>

      <FiltrosEnLaUrl
        busqueda={{ etiqueta: "Buscar dictámenes", placeholder: "Buscar por campaña, supervisor o motivo" }}
        listas={[
          {
            clave: "supervisor",
            etiqueta: "Filtrar por supervisor",
            todas: "Supervisor: todos",
            opciones: d.supervisores.map((s) => ({ valor: s.id, etiqueta: `${s.nombre} (${formatearNumero(s.total)})` })),
          },
          {
            clave: "decision",
            etiqueta: "Filtrar por decisión",
            todas: "Decisión: todas",
            opciones: TIPOS_DE_DICTAMEN.map((t) => ({ valor: t, etiqueta: ETIQUETA_DE_ACCION[t].texto })),
          },
        ]}
        tituloPanelMovil="Filtrar dictámenes"
      />

      {d.total === 0 ? (
        <p className="py-7 text-[13px] text-system-600">
          {conFiltros
            ? "Ningún dictamen coincide con los filtros."
            : `Los supervisores no dieron ningún dictamen ${enElPeriodo}.`}
        </p>
      ) : (
        <>
          {/* Renglones como la vista de lista de Mis aportes. Sin tarjetas propias para el teléfono: se ven así en
              todos los anchos (como el historial de /usuarios/supervisores/[id]). */}
          <ListaDeRenglones etiqueta="Dictámenes de los supervisores">
            {d.dictamenes.map((a) => {
              const et = ETIQUETA_DE_ACCION[a.tipo];
              return (
                <Renglon
                  key={a.id}
                  titulo={
                    a.campanaId ? (
                      // La ficha del panel: /campanas/[id] es de la zona de usuario y pide otra sesión.
                      <Link href={`/sistema/campanas/${a.campanaId}`} className="hover:text-brand-600">
                        {a.sobre}
                      </Link>
                    ) : (
                      a.sobre
                    )
                  }
                  detalles={[
                    a.supervisorId ? (
                      <Link
                        key="supervisor"
                        href={`/usuarios/supervisores/${a.supervisorId}`}
                        className="font-medium text-system-600 hover:text-brand-600"
                      >
                        {a.supervisor}
                      </Link>
                    ) : (
                      a.supervisor
                    ),
                    formatearFechaHoraSup(a.ejecutadaEn),
                    a.tipo === "ACEPTO_CAMPANA" ? (a.motivo ? `Mensaje al creador: ${a.motivo}` : "Sin mensaje al creador") : a.motivo,
                    a.campanaRelacionadaNombre ? `Campaña relacionada: ${a.campanaRelacionadaNombre}` : null,
                    a.revertidaEn ? `Revertido el ${formatearFechaSup(a.revertidaEn)}` : null,
                    // Reglas en puedeRevertirse (lib/usuarios/supervisores.ts).
                    !a.revertidaEn && !a.reversible ? a.noReversiblePorque : null,
                  ]}
                  lateral={
                    <>
                      <Tag tone={et.tono}>{et.texto}</Tag>
                      {a.revertidaEn && <Tag tone="default">Revertido</Tag>}
                      {!a.revertidaEn && a.reversible && (
                        <EnlaceBoton href={`/usuarios/supervisores/${a.supervisorId}/revertir/${a.id}`}>
                          Revertir<span className="sr-only"> el dictamen sobre {a.sobre}</span>
                        </EnlaceBoton>
                      )}
                    </>
                  }
                />
              );
            })}
          </ListaDeRenglones>

          <Paginacion
            desde={(d.pagina - 1) * DICTAMENES_POR_PAGINA + 1}
            hasta={Math.min(d.pagina * DICTAMENES_POR_PAGINA, d.total)}
            total={d.total}
            pagina={d.pagina}
            paginas={d.paginas}
            href={enlaceDePagina}
          />
        </>
      )}
    </div>
  );
}
