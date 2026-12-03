// Pantalla de un catálogo del perfil en el panel (2026-10-26): /sistema/especialidades y
// /sistema/organizaciones. Formulario de alta, búsqueda (?q=, la hace la página), lista con origen,
// personas (y campañas, si aplica) y "Más" para editar o borrar las que no son base.
// Server Component: recibe las filas ya leídas y las server actions para los componentes cliente.

import type { ReactNode } from "react";
import FiltrosEnLaUrl from "@/components/sistema/FiltrosEnLaUrl";
import { Encabezado, formatearNumero } from "@/components/sistema/ui";
import { ListaDeRenglones, Renglon } from "@/components/sistema/Renglones";
import type { ElementoDelPanel } from "@/lib/catalogos/catalogo-de-perfil";
import type { ResultadoDeAccion } from "@/lib/catalogos/acciones-de-catalogo";
import { ZONA_DE_CAMPANAS } from "@/lib/campaign-date";
import EditarOBorrarDelCatalogo from "./EditarOBorrarDelCatalogo";
import NuevoDelCatalogo from "./NuevoDelCatalogo";
import AsignarTematicas from "./AsignarTematicas";
import type { TematicaParaAsignar } from "@/lib/usuarios/especialidad-tematicas";

const fecha = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeZone: ZONA_DE_CAMPANAS });

const ORIGEN = { base: "Base", usuario: "De un usuario", panel: "Creada aquí" } as const;

export default function PantallaDeCatalogo({
  cabecera,
  tematicas,
  titulo,
  subtitulo,
  q,
  elementos,
  conCampanas,
  textos,
  maximo,
  acciones,
}: {
  /** Arriba del título, p. ej. las pestañas de Usuarios en /sistema/especialidades (2026-11-28). */
  cabecera?: ReactNode;
  /**
   * Grupo de temáticas de cada elemento (2026-11-28, solo especialidades): se ve bajo el renglón y se cambia con el
   * botón "Temáticas" (también en las base).
   */
  tematicas?: {
    porElemento: Record<number, TematicaParaAsignar[]>;
    catalogo: TematicaParaAsignar[];
    asignar: (id: number, tematicaIds: number[]) => Promise<ResultadoDeAccion>;
  };
  titulo: string;
  subtitulo: string;
  q: string;
  elementos: ElementoDelPanel[];
  /** Mostrar cuántas campañas usan cada uno (organizaciones). */
  conCampanas: boolean;
  textos: { nuevo: string; placeholder: string; ayuda: string; buscar: string; sustantivo: string; sinElDato: string; ninguna: string };
  maximo: number;
  acciones: {
    crear: (nombre: string) => Promise<ResultadoDeAccion>;
    editar: (id: number, nombre: string) => Promise<ResultadoDeAccion>;
    borrar: (id: number) => Promise<ResultadoDeAccion>;
  };
}) {
  const deUsuarios = elementos.filter((e) => e.origen === "usuario").length;
  const delPanel = elementos.filter((e) => e.origen === "panel").length;
  const sinTematicas = tematicas ? elementos.filter((e) => !(tematicas.porElemento[e.id]?.length)).length : 0;

  return (
    <div>
      {cabecera}
      <Encabezado titulo={titulo} subtitulo={subtitulo} />

      <NuevoDelCatalogo titulo={textos.nuevo} placeholder={textos.placeholder} ayuda={textos.ayuda} maximo={maximo} crear={acciones.crear} />

      {/* Búsqueda como en el resto del panel (2026-11-29, a pedido del usuario): a todo el ancho y se aplica sola al
          dejar de escribir (antes un formulario con Enter, de 320 px); las cifras van debajo. */}
      <FiltrosEnLaUrl busqueda={{ etiqueta: textos.buscar, placeholder: textos.buscar }} className="mb-2" />
      <div className="mb-4">
        <p className="font-mono text-[12px] text-system-500">
          {formatearNumero(elementos.length)} {q ? "encontradas" : "en total"} · {formatearNumero(deUsuarios)} de usuarios ·{" "}
          {formatearNumero(delPanel)} creadas aquí
          {tematicas ? ` · ${formatearNumero(sinTematicas)} sin temáticas` : ""}
        </p>
      </div>

      {elementos.length === 0 ? (
        <p className="py-7 text-[13px] text-system-600">{q ? `Ninguna coincide con «${q}».` : textos.ninguna}</p>
      ) : (
        // Renglones como la vista de lista de Mis aportes (2026-11-26, a pedido del usuario; antes una lista dividida).
        <ListaDeRenglones etiqueta={titulo}>
          {elementos.map((e) => (
            <Renglon
              key={e.id}
              titulo={e.nombre}
              rotulo={ORIGEN[e.origen]}
              detalles={[
                e.origen === "base" ? null : fecha.format(new Date(e.creadaEl)),
                `${formatearNumero(e.personas)} ${e.personas === 1 ? "persona" : "personas"}`,
                conCampanas ? `${formatearNumero(e.campanas)} ${e.campanas === 1 ? "campaña" : "campañas"}` : null,
              ]}
              debajo={
                tematicas ? (
                  <p className="text-[12px] text-system-600">
                    {tematicas.porElemento[e.id]?.length ? (
                      <>
                        <span className="text-system-500">Supervisa: </span>
                        {tematicas.porElemento[e.id].map((t) => t.nombre).join(", ")}
                      </>
                    ) : (
                      <span className="text-warning-800">Sin temáticas: sus supervisores no reciben campañas nuevas</span>
                    )}
                  </p>
                ) : undefined
              }
              lateral={
                <>
                {tematicas ? (
                  <AsignarTematicas
                    especialidadId={e.id}
                    especialidad={e.nombre}
                    elegidas={(tematicas.porElemento[e.id] ?? []).map((t) => t.id)}
                    catalogo={tematicas.catalogo}
                    asignar={tematicas.asignar}
                  />
                ) : null}
                {e.origen !== "base" ? (
                  <EditarOBorrarDelCatalogo
                    id={e.id}
                    nombre={e.nombre}
                    personas={e.personas}
                    campanas={conCampanas ? e.campanas : null}
                    sustantivo={textos.sustantivo}
                    sinElDato={textos.sinElDato}
                    maximo={maximo}
                    editar={acciones.editar}
                    borrar={acciones.borrar}
                  />
                ) : null}
                </>
              }
            />
          ))}
        </ListaDeRenglones>
      )}
    </div>
  );
}
