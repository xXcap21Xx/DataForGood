// Pantalla /usuarios: directorio de usuarios con búsqueda y filtros.
// Server Component. Datos: buscarUsuarios() de lib/usuarios/directorio.ts. Protegida solo por el layout del panel.
// Filtros: búsqueda, rol, estado y, desde el 2026-11-22, organización (?organizacion=; organizacionesDelDirectorio); desde el
// 2026-11-29 (a pedido del usuario) también especialidad (?especialidad=; especialidadesDelDirectorio).
// Cada fila muestra la organización de la persona bajo su correo.

import type { Metadata } from "next";
import { Suspense } from "react";

import PestanasDeUsuarios from "@/components/sistema/PestanasDeUsuarios";
import { Encabezado, EnlaceBoton, Paginacion, formatearNumero } from "@/components/sistema/ui";
import Tag from "@/components/sistema/Tag";
import { ListaDeRenglones, Renglon } from "@/components/sistema/Renglones";
import Avatar from "@/components/ui/Avatar";
import {
  ETIQUETA_DE_ESTADO,
  POR_PAGINA,
  buscarUsuarios,
  especialidadesDelDirectorio,
  organizacionesDelDirectorio,
} from "@/lib/usuarios/directorio";
import Filtros from "./filtros";
import { exigirSesionRoot } from "@/lib/supervision/root";

export const metadata: Metadata = { title: "Directorio de usuarios" };
export const dynamic = "force-dynamic";

type Busqueda = {
  q?: string;
  rol?: string;
  estado?: string;
  organizacion?: string;
  especialidad?: string;
  pagina?: string;
  movil?: string;
};

export default async function DirectorioPage({
  searchParams,
}: {
  searchParams: Promise<Busqueda>;
}) {
  await exigirSesionRoot();
  const sp = await searchParams;
  const pagina = Math.max(1, Number(sp.pagina ?? 1) || 1);

  const [{ filas, total }, organizaciones, especialidades] = await Promise.all([
    buscarUsuarios({ q: sp.q, rol: sp.rol, estado: sp.estado, organizacion: sp.organizacion, especialidad: sp.especialidad, pagina }),
    organizacionesDelDirectorio(),
    especialidadesDelDirectorio(),
  ]);

  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const desde = (pagina - 1) * POR_PAGINA + 1;
  const hasta = Math.min(pagina * POR_PAGINA, total);

  function enlaceDePagina(p: number) {
    const params = new URLSearchParams();
    if (sp.q) params.set("q", sp.q);
    if (sp.rol) params.set("rol", sp.rol);
    if (sp.estado) params.set("estado", sp.estado);
    if (sp.organizacion) params.set("organizacion", sp.organizacion);
    if (sp.especialidad) params.set("especialidad", sp.especialidad);
    if (p > 1) params.set("pagina", String(p));
    const qs = params.toString();
    return qs ? `/usuarios?${qs}` : "/usuarios";
  }

  return (
    <div>
      <PestanasDeUsuarios
        listaEnMovil={sp.movil === "menu"}
        menuInicialMovil={sp.movil === "menu"}
        volverAlMenuEnMovil={sp.movil !== "menu"}
      />

      <div className={sp.movil === "menu" ? "hidden md:block" : undefined}>
        <Encabezado
          titulo="Usuarios"
          descripcion="El directorio de cuentas de la plataforma. Busca o filtra por rol, estado, organización o especialidad y abre una para ver su ficha."
          subtitulo={`${formatearNumero(total)} registrados`}
          acciones={<EnlaceBoton href="/usuarios/dashboard">Ver tablero</EnlaceBoton>}
        />

        <Suspense fallback={null}>
          <Filtros
            q={sp.q ?? ""}
            rol={sp.rol ?? ""}
            estado={sp.estado ?? ""}
            organizacion={sp.organizacion ?? ""}
            organizaciones={organizaciones}
            especialidad={sp.especialidad ?? ""}
            especialidades={especialidades}
          />
        </Suspense>

        {filas.length === 0 ? (
          <p className="py-7 text-[13px] text-system-600">
            Ningún usuario coincide con la búsqueda. Prueba con otro término o quita
            alguno de los filtros.
          </p>
        ) : (
          <>
            <div className="space-y-3 md:hidden">
              {filas.map((u) => {
                const estado = ETIQUETA_DE_ESTADO[u.estado];
                return (
                  <article key={u.id} className="rounded-lg border border-system-200 bg-white p-4 shadow-sm">
                    <div className="min-w-0">
                      <p className="break-words text-[14px] font-bold leading-snug text-system-900">
                        {u.nombre}
                      </p>
                      <p className="mt-1 break-all font-mono text-[11px] text-system-500">{u.correo}</p>
                      <p className="mt-0.5 break-words text-[12px] text-system-600">{u.organizacion ?? "Sin organización"}</p>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-system-200 pt-3">
                      {u.roles.map((rol) => (
                        <Tag key={rol}>{rol}</Tag>
                      ))}
                      {u.rolesRetirados.map((rol) => (
                        <Tag key={rol} tone="warn">{rol}</Tag>
                      ))}
                      {u.rolDetalle ? (
                        <span className="text-[12.5px] text-system-500">{u.rolDetalle}</span>
                      ) : null}
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-3">
                      <span className="text-[11px] text-system-600">Estado</span>
                      <Tag tone={estado.tono}>
                        {u.estado === "CON_STRIKES" ? `${u.strikes} ${u.strikes === 1 ? "aviso" : "avisos"}` : estado.texto}
                      </Tag>
                    </div>

                    <div className="mt-3 grid">
                      <EnlaceBoton href={`/usuarios/${u.id}`}>
                        Abrir ficha<span className="sr-only"> de {u.nombre}</span>
                      </EnlaceBoton>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Escritorio: renglones como la vista de lista de Mis aportes (2026-11-25); toda la tarjeta abre la ficha. */}
            <ListaDeRenglones etiqueta="Usuarios" soloEscritorio>
              {filas.map((u) => {
                const estado = ETIQUETA_DE_ESTADO[u.estado];
                return (
                  <Renglon
                    key={u.id}
                    href={`/usuarios/${u.id}`}
                    // Su foto o el ícono que eligió (2026-11-26, a pedido del usuario); si no eligió, sus iniciales.
                    miniatura={<Avatar datos={u.avatar} />}
                    titulo={u.nombre}
                    detalles={[u.correo, u.organizacion ?? "Sin organización", u.especialidad ?? "Sin especialidad", u.rolDetalle]}
                    lateral={
                      <>
                        {u.roles.map((rol) => (
                          <Tag key={rol}>{rol}</Tag>
                        ))}
                        {u.rolesRetirados.map((rol) => (
                          <Tag key={rol} tone="warn">{rol}</Tag>
                        ))}
                        <Tag tone={estado.tono}>
                          {u.estado === "CON_STRIKES" ? `${u.strikes} ${u.strikes === 1 ? "aviso" : "avisos"}` : estado.texto}
                        </Tag>
                      </>
                    }
                  />
                );
              })}
            </ListaDeRenglones>

            <Paginacion
              desde={desde}
              hasta={hasta}
              total={total}
              pagina={pagina}
              paginas={paginas}
              href={enlaceDePagina}
            />
          </>
        )}
      </div>
    </div>
  );
}
