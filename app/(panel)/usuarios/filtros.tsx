"use client";

// Filtros del directorio /usuarios: los escribe en la URL (searchParams). Desde el 2026-11-22 también por
// organización (?organizacion=, a pedido del usuario): las que tienen al menos una cuenta, con cuántas, y "Sin
// organización" (lib/usuarios/directorio.ts, organizacionesDelDirectorio y SIN_ORGANIZACION). Desde el 2026-11-29 (a pedido
// del usuario) también por especialidad (?especialidad=, especialidadesDelDirectorio), con el mismo select (FiltroDeTexto).

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useState, useTransition } from "react";

/** El mismo valor que SIN_ORGANIZACION y SIN_ESPECIALIDAD de lib/usuarios/directorio.ts (ese módulo usa pg: no se importa aquí). */
const SIN_DATO = "__ninguna";

type Opciones = { opciones: { nombre: string; total: number }[]; sinDato: number };

// "Creador de campaña" y "Aportador" no van: los tiene casi todos. "Sin rol de creador" y "Sin rol de aportador"
// (2026-11-22) se quitaron del select el 2026-11-29 a pedido del usuario; ?rol=sin_creador|sin_aportador sigue
// funcionando en la URL y en GET /api/usuarios (lib/usuarios/directorio.ts, FILTRO_SIN_PERMISO).
const ROLES = [
  { valor: "usuario", etiqueta: "Usuario común" },
  { valor: "supervisor", etiqueta: "Supervisor" },
  { valor: "revisor", etiqueta: "Revisor de aportes" },
];
/** Solo si llegan en la URL (un enlace de antes): el select los muestra para que se vea el filtro y se pueda quitar. */
const ROLES_FUERA_DEL_SELECT: Record<string, string> = {
  sin_creador: "Sin rol de creador",
  sin_aportador: "Sin rol de aportador",
};
const ESTADOS = [
  { valor: "ACTIVA", etiqueta: "Activo" },
  { valor: "CON_STRIKES", etiqueta: "Con avisos" },
  { valor: "SUSPENDIDA", etiqueta: "Suspendida" },
  { valor: "BANEADA", etiqueta: "Baneada" },
];

const CLASE_SELECT =
  "rounded border border-system-300 bg-white px-3 text-sm text-system-900 outline-none transition-colors focus:border-brand-600 min-h-[38px]";

/**
 * Los filtros viven en la URL: la vista filtrada se puede compartir, el botón
 * atrás funciona y el filtrado real lo hace el servidor.
 */
export default function Filtros({
  q,
  rol,
  estado,
  organizacion,
  organizaciones,
  especialidad,
  especialidades,
}: {
  q: string;
  rol: string;
  estado: string;
  organizacion: string;
  /** Opciones del filtro, con cuántas cuentas tiene cada una. */
  organizaciones: Opciones;
  especialidad: string;
  especialidades: Opciones;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [, iniciar] = useTransition();
  const idBusqueda = useId();
  const idRol = useId();
  const idEstado = useId();

  const [texto, setTexto] = useState(q);

  // La búsqueda se aplica sola tras una pausa al teclear, sin botón aparte.
  useEffect(() => {
    if (texto === q) return;
    const t = setTimeout(() => aplicar("q", texto), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [texto]);

  function aplicar(clave: string, valor: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (valor) params.set(clave, valor);
    else params.delete(clave);
    // Cualquier cambio de filtro vuelve a la primera página.
    params.delete("pagina");

    const qs = params.toString();
    iniciar(() => router.replace(qs ? `${pathname}?${qs}` : pathname));
  }

  return (
    // Dos filas (2026-11-29, a pedido del usuario: con el filtro de especialidad, el último select caía solo a otra
    // fila): la búsqueda a todo el ancho y debajo los cuatro filtros en columnas iguales (2 en tableta, 1 en teléfono).
    <div className="mb-5 flex flex-col gap-2.5">
      <div>
        <label className="sr-only" htmlFor={idBusqueda}>
          Buscar usuarios
        </label>
        <input
          id={idBusqueda}
          type="search"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Buscar por correo, nombre o ID"
          className="min-h-[38px] w-full rounded border border-system-300 bg-white px-3.5 py-2 text-sm text-system-900 outline-none transition-colors focus:border-brand-600"
        />
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label className="sr-only" htmlFor={idRol}>
            Filtrar por rol
          </label>
          <select
            id={idRol}
            value={rol}
            onChange={(e) => aplicar("rol", e.target.value)}
            className={`${CLASE_SELECT} w-full`}
          >
            <option value="">Rol: todos</option>
            {ROLES.map((r) => (
              <option key={r.valor} value={r.valor}>
                {r.etiqueta}
              </option>
            ))}
            {ROLES_FUERA_DEL_SELECT[rol] && <option value={rol}>{ROLES_FUERA_DEL_SELECT[rol]}</option>}
          </select>
        </div>

        <div>
          <label className="sr-only" htmlFor={idEstado}>
            Filtrar por estado
          </label>
          <select
            id={idEstado}
            value={estado}
            onChange={(e) => aplicar("estado", e.target.value)}
            className={`${CLASE_SELECT} w-full`}
          >
            <option value="">Estado: todos</option>
            {ESTADOS.map((e2) => (
              <option key={e2.valor} value={e2.valor}>
                {e2.etiqueta}
              </option>
            ))}
          </select>
        </div>

        <FiltroDeTexto
          nombre="organización"
          plural="todas"
          sinDato="Sin organización"
          valor={organizacion}
          opciones={organizaciones}
          onCambiar={(v) => aplicar("organizacion", v)}
        />
        <FiltroDeTexto
          nombre="especialidad"
          plural="todas"
          sinDato="Sin especialidad"
          valor={especialidad}
          opciones={especialidades}
          onCambiar={(v) => aplicar("especialidad", v)}
        />
      </div>
    </div>
  );
}

/**
 * Select de un dato de texto del perfil (organización, especialidad): "<Nombre>: todas", "Sin …" con cuántas cuentas no
 * lo tienen y cada valor con su número. El servidor compara sin mayúsculas: el select marca la opción aunque la URL la
 * escriba distinto ("cicese"), y conserva la de la URL aunque ya no tenga cuentas.
 */
function FiltroDeTexto({
  nombre,
  plural,
  sinDato,
  valor,
  opciones,
  onCambiar,
}: {
  nombre: string;
  plural: string;
  sinDato: string;
  valor: string;
  opciones: Opciones;
  onCambiar: (valor: string) => void;
}) {
  const id = useId();
  const coincide = (o: { nombre: string }) => o.nombre.toLowerCase() === valor.toLowerCase();
  const elegido = opciones.opciones.find(coincide)?.nombre ?? valor;
  const titulo = nombre.charAt(0).toUpperCase() + nombre.slice(1);
  return (
    <div className="min-w-0">
      <label className="sr-only" htmlFor={id}>
        Filtrar por {nombre}
      </label>
      <select
        id={id}
        value={elegido}
        onChange={(e) => onCambiar(e.target.value)}
        className={`${CLASE_SELECT} w-full`}
      >
        <option value="">
          {titulo}: {plural}
        </option>
        {opciones.sinDato > 0 && (
          <option value={SIN_DATO}>
            {sinDato} ({opciones.sinDato})
          </option>
        )}
        {opciones.opciones.map((o) => (
          <option key={o.nombre} value={o.nombre}>
            {o.nombre} ({o.total})
          </option>
        ))}
        {valor && valor !== SIN_DATO && !opciones.opciones.some(coincide) && <option value={valor}>{valor} (0)</option>}
      </select>
    </div>
  );
}
