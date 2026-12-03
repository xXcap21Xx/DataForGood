// Pantalla /sistema/tematicas: catálogo de temáticas (2026-10-07). Las base y las que salen de lo
// que escriben los usuarios sobre sus gustos (lib/tematicas/analizar.ts). El SuperUsuario oculta las
// que no deben ofrecerse (groserías que pasaron el filtro, palabras sin sentido) o las vuelve a mostrar.
// Desde el 2026-10-19 las nuevas de usuarios entran pendientes (arriba de todo): Aprobar o Rechazar
// en BotonesDeRevision (revisarTematica); desde el 2026-10-22 rechazar la borra del catálogo
// (antes quedaba "Rechazada" con "Aprobar"). El menú lleva el número de pendientes. Desde el
// 2026-10-20 el texto ya no crea temáticas: solo quedan por revisar las que se crearon antes.
// Server Component. Acceso: sesión raíz. Datos: lib/tematicas/catalogo.ts. Búsqueda con ?q=.
// Acción: cambiarVisibilidadDeTematica (lib/tematicas/acciones-tematicas.ts), en BotonDeVisibilidad.
// Desde el 2026-10-26 el SuperUsuario crea temáticas (NuevaTematica, origen "panel") y edita o borra
// las que no son base desde "Más" (EditarOBorrar): renombrar las cambia en perfiles y campañas; no se
// borra una que usan campañas. Las base solo se ocultan.
// Desde el 2026-10-27 cada temática despliega sus etiquetas (subtemáticas; EtiquetasDeTematica): el
// SuperUsuario las crea, edita, borra, oculta, y aprueba o rechaza las que propusieron los creadores.
// Desde el 2026-10-29 los usuarios proponen temáticas desde su perfil y al crear o editar una campaña
// (pendientes, con quién la propuso). Si se rechaza una que usan campañas, BotonesDeRevision pide a qué
// temática aprobada pasan (tematicasVisibles).

import type { Metadata } from "next";

import Tag from "@/components/sistema/Tag";
import { ListaDeRenglones, Renglon } from "@/components/sistema/Renglones";
import FiltrosEnLaUrl from "@/components/sistema/FiltrosEnLaUrl";
import { Encabezado, formatearNumero } from "@/components/sistema/ui";
import { exigirSesionRoot } from "@/lib/supervision/root";
import { listarTematicasDelPanel, tematicasVisibles } from "@/lib/tematicas/catalogo";
import { listarEtiquetasDelPanel } from "@/lib/etiquetas/catalogo";
import EtiquetasDeTematica from "./EtiquetasDeTematica";
import { ZONA_DE_CAMPANAS } from "@/lib/campaign-date";
import BotonDeVisibilidad from "./BotonDeVisibilidad";
import BotonesDeRevision from "./BotonesDeRevision";
import EditarOBorrar from "./EditarOBorrar";
import NuevaTematica from "./NuevaTematica";

export const metadata: Metadata = { title: "Temáticas" };
export const dynamic = "force-dynamic";

const fecha = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium", timeZone: ZONA_DE_CAMPANAS });

export default async function TematicasPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await exigirSesionRoot();
  const { q = "" } = await searchParams;
  const [tematicas, etiquetas, aprobadas] = await Promise.all([
    listarTematicasDelPanel(q),
    listarEtiquetasDelPanel(),
    tematicasVisibles(),
  ]);
  const etiquetasPorRevisar = [...etiquetas.values()].flat().filter((e) => !e.aprobada).length;
  const deUsuarios = tematicas.filter((t) => t.origen === "usuario").length;
  const delPanel = tematicas.filter((t) => t.origen === "panel").length;
  const ocultas = tematicas.filter((t) => t.oculta).length;
  const pendientes = tematicas.filter((t) => !t.aprobada && !t.oculta).length;

  return (
    <div>
      <Encabezado
        titulo="Temáticas"
        subtitulo="Intereses de los perfiles y temáticas de las campañas. Cada temática tiene sus etiquetas (subtemáticas, como Perros o Gatos en Protección animal): las creas aquí o las proponen los usuarios (al hacer su campaña o en sus intereses), y quedan por revisar; si rechazas una, se borra y se quita de las campañas y los perfiles que la tenían. Puedes crear temáticas y editar o borrar las que no son base (las base solo se ocultan). Los usuarios también proponen temáticas nuevas desde su perfil o al crear una campaña, y quedan pendientes: solo las tiene quien las propuso hasta que las apruebas; si la rechazas, se borra y se quita de su perfil, y si alguna campaña la usa eliges a qué temática pasa. Una oculta deja de ofrecerse, pero no se quita de los perfiles ni de las campañas que ya la tienen."
      />

      <NuevaTematica />

      {/* Búsqueda como en el resto del panel (2026-11-29, a pedido del usuario): a todo el ancho y se aplica sola al
          dejar de escribir (antes un formulario con Enter, de 320 px); las cifras van debajo. */}
      <FiltrosEnLaUrl busqueda={{ etiqueta: "Buscar temática", placeholder: "Buscar temática" }} className="mb-2" />
      <div className="mb-4">
        <p className="font-mono text-[12px] text-system-500">
          {formatearNumero(tematicas.length)} {q ? "encontradas" : "en total"} · {formatearNumero(pendientes)} por revisar ·{" "}
          {formatearNumero(deUsuarios)} de usuarios · {formatearNumero(delPanel)} creadas aquí ·{" "}
          {formatearNumero(ocultas)} ocultas · {formatearNumero(etiquetasPorRevisar)} subtemáticas por revisar
        </p>
      </div>

      {tematicas.length === 0 ? (
        <p className="py-7 text-[13px] text-system-600">Ninguna temática coincide con «{q}».</p>
      ) : (
        // Renglones como la vista de lista de Mis aportes (2026-11-26, a pedido del usuario; antes una lista dividida).
        // Las subtemáticas se despliegan en la misma tarjeta, bajo el renglón (`pie`).
        <ListaDeRenglones etiqueta="Temáticas">
          {tematicas.map((t) => (
            <Renglon
              key={t.id}
              titulo={<span className={t.oculta ? "text-system-500 line-through" : undefined}>{t.nombre}</span>}
              rotulo={t.origen === "base" ? "Base" : t.origen === "panel" ? "Creada aquí" : t.aprobada ? "De un usuario" : "Propuesta por un usuario"}
              detalles={[
                t.origen === "base" ? null : fecha.format(new Date(t.creadaEl)),
                `${formatearNumero(t.personas)} ${t.personas === 1 ? "persona" : "personas"}`,
                // Solo las activas (2026-11-09, decisión del usuario); el total sigue valiendo para editar o borrar.
                `${formatearNumero(t.campanasActivas)} ${t.campanasActivas === 1 ? "campaña activa" : "campañas activas"}`,
              ]}
              lateral={
                <>
                  {t.bloqueada ? <Tag tone="warn">Bloqueada por el filtro</Tag> : null}
                  {t.aprobada ? (
                    <>
                      {t.oculta ? <Tag tone="warn">Oculta</Tag> : null}
                      <BotonDeVisibilidad id={t.id} nombre={t.nombre} oculta={t.oculta} />
                    </>
                  ) : (
                    <>
                      <Tag tone="on">Pendiente</Tag>
                      <BotonesDeRevision
                        id={t.id}
                        nombre={t.nombre}
                        campanas={t.campanas}
                        reemplazos={aprobadas.filter((a) => a !== t.nombre)}
                      />
                    </>
                  )}
                  {t.origen !== "base" ? (
                    <EditarOBorrar id={t.id} nombre={t.nombre} personas={t.personas} campanas={t.campanas} />
                  ) : null}
                </>
              }
              pie={
                // Una pendiente solo muestra sus etiquetas si alguien propuso alguna (2026-10-29): se revisan junto con ella.
                t.aprobada || (etiquetas.get(t.id)?.length ?? 0) > 0 ? (
                  <EtiquetasDeTematica tematicaId={t.id} tematica={t.nombre} etiquetas={etiquetas.get(t.id) ?? []} />
                ) : null
              }
            />
          ))}
        </ListaDeRenglones>
      )}
    </div>
  );
}
