// Contenido de la pantalla de sanciones de la moderación (2026-10-13): /sanciones del panel (el SuperUsuario; del
// 2026-10-13 al 2026-11-28 era /supervisar/sanciones del modo supervisor) y /supervision/sanciones (usuario con rol
// de supervisor). El supervisor ve sanciones de campañas que supervisa y las que aplicó al resolver reportes;
// el SuperUsuario ve todas. También muestra la lista negra de correos (listarListaNegra). La sección "Dispositivos
// anónimos bloqueados" se quitó el 2026-11-28 (a pedido del usuario: ya no se requiere); el bloqueo automático de
// lib/aportes/sanciones-anonimas.ts sigue y vence solo.
// Server Component; la página de cada zona comprueba antes la sesión (exigirModerador). Datos:
// listarSanciones(supervisorId?) (lib/usuarios/directorio.ts).
// La lista agrupada por usuario está en ListaDeSanciones (cliente). Acción: BotonRestaurar.
// "Sancionar a alguien" (?buscar=): busca a cualquier usuario por nombre, correo o id (buscarUsuarios) y lleva
// a su pantalla de sanción; no muestra correos, solo el nombre y el estado de la cuenta.
// En el panel lleva las pestañas de Usuarios (Sanciones es una de ellas, junto a Tickets y Apelaciones, 2026-11-28); se quitó
// `soloLectura` (la copia de solo consulta de /usuarios/sanciones, que ahora redirige aquí).

import Link from "next/link";

import Button from "@/components/sistema/Button";
import { Input } from "@/components/sistema/Input";
import Tag from "@/components/sistema/Tag";
import { Aviso, Encabezado } from "@/components/sistema/ui";
import type { Moderador } from "@/lib/moderacion/moderador";
import { rutasDeModeracion, type ZonaDeModeracion } from "@/lib/moderacion/rutas";
import { ETIQUETA_DE_ESTADO, buscarUsuarios, formatearFecha, formatearFechaYHora, listarSanciones } from "@/lib/usuarios/directorio";
import ListaDeSanciones from "./ListaDeSanciones";
import PestanasDeModeracion from "./PestanasDeModeracion";
import PestanasDeUsuarios from "@/components/sistema/PestanasDeUsuarios";
import { listarListaNegra } from "@/lib/usuarios/lista-negra";
import { AVISOS_PARA_BANEO } from "@/lib/usuarios/escala-de-avisos";
import { BASE_PATH } from "@/lib/base-path";
import FiltrosEnLaUrl from "@/components/sistema/FiltrosEnLaUrl";
import { busquedaDeLaUrl, coincideConLaBusqueda, cuantosDeCuantos, opcionDeLaUrl } from "@/lib/filtros-en-la-url";
import { ticketsDelSupervisor } from "@/lib/tickets/consultas";
import TicketsDelSupervisor from "@/components/moderacion/TicketsDelSupervisor";

const TIPOS_DE_SANCION = ["STRIKE", "SUSPENSION", "BANEO", "BANEO_EN_CAMPANA"] as const;
const NOMBRE_DE_TIPO_DE_SANCION: Record<(typeof TIPOS_DE_SANCION)[number], string> = {
  STRIKE: "Avisos",
  SUSPENSION: "Suspensiones",
  BANEO: "Baneos",
  BANEO_EN_CAMPANA: "Baneos en campaña",
};

export default async function PantallaDeSanciones({
  zona,
  moderador,
  buscar = "",
  filtros = {},
  ticketEnviado = false,
}: {
  zona: ZonaDeModeracion;
  moderador: Moderador;
  /** Texto del buscador "Sancionar a alguien" (?buscar=). */
  buscar?: string;
  /** Filtros de la lista (2026-11-22): ?q= (persona, motivo, campaña o quién), ?tipo= y ?vigencia=. */
  filtros?: { q?: string; tipo?: string; vigencia?: string };
  /** Llegó de enviar una sanción como ticket (?ticket=enviado, 2026-11-24). */
  ticketEnviado?: boolean;
}) {
  const cuentaPropia = moderador.tipo === "usuario" ? String(moderador.usuarioId) : null;
  const rutas = rutasDeModeracion(zona);
  const texto = buscar.trim().slice(0, 100);
  const encontrados = texto
    ? (await buscarUsuarios({ q: texto })).filas.filter((u) => u.id !== cuentaPropia)
    : null;
  const [sanciones, listaNegra, tickets] = await Promise.all([
    listarSanciones(zona === "supervision" && moderador.tipo === "usuario" ? moderador.usuarioId : undefined),
    listarListaNegra(),
    // "Tus tickets" del supervisor (2026-11-24).
    zona === "supervision" && moderador.tipo === "usuario" ? ticketsDelSupervisor(moderador.usuarioId) : Promise.resolve([]),
  ]);
  const vigentes = sanciones.filter((s) => s.vigente).length;

  const q = busquedaDeLaUrl(filtros.q);
  const tipo = opcionDeLaUrl(filtros.tipo, TIPOS_DE_SANCION);
  const vigencia = opcionDeLaUrl(filtros.vigencia, ["vigentes", "pasadas"] as const);
  const filtradas = sanciones.filter(
    (s) =>
      (!tipo || s.tipo === tipo) &&
      (!vigencia || s.vigente === (vigencia === "vigentes")) &&
      coincideConLaBusqueda(q, s.usuario, s.motivo, s.campana?.nombre, s.porReportes?.campana?.nombre, s.quien, s.aporteId),
  );

  return (
    <div>
      {zona === "supervisar" ? <PestanasDeUsuarios /> : <PestanasDeModeracion zona={zona} />}

      <Encabezado
        titulo="Sanciones"
        descripcion={
          zona === "supervision"
            ? "Usuarios sancionados por amonestaciones o rechazos de tus campañas, y las amonestaciones que resolviste."
            : "Avisos, suspensiones y baneos de las cuentas, los baneos en campañas, la lista negra de correos y los dispositivos bloqueados. Aquí tienes la decisión final: sancionas o restauras el acceso; lo que piden los supervisores está en Tickets y lo que apelan las personas, en Apelaciones."
        }
        subtitulo={`${sanciones.length} ${sanciones.length === 1 ? "sanción" : "sanciones"} · ${vigentes} ${vigentes === 1 ? "vigente" : "vigentes"}`}
      />
      {ticketEnviado && (
        <Aviso tono="info" className="mb-6 max-w-xl">
          Enviaste la sanción al SuperUsuario como ticket. Se aplica solo si la aprueba; te avisaremos de su respuesta.
        </Aviso>
      )}
      {zona === "supervision" && <TicketsDelSupervisor tickets={tickets} />}

      <section aria-labelledby="sancionar-a-alguien" className="mb-8 max-w-xl">
        <h2 id="sancionar-a-alguien" className="mb-1 text-[15px] font-bold text-system-900">Sancionar a alguien</h2>
        <p className="mb-3 text-[12.5px] text-system-600">Busca a la persona por su nombre, su correo o su número de usuario.</p>
        <form method="get" action={`${BASE_PATH}${rutas.sanciones}`} className="flex gap-2">
          <label htmlFor="buscar-usuario" className="sr-only">Nombre, correo o número de usuario</label>
          <Input id="buscar-usuario" name="buscar" defaultValue={texto} maxLength={100} placeholder="Nombre, correo o número" />
          <Button type="submit" variant="secondary" size="sm" className="shrink-0">Buscar</Button>
        </form>
        {encontrados && (
          encontrados.length === 0 ? (
            <p className="mt-3 text-[12.5px] text-system-600">Nadie coincide con «{texto}».</p>
          ) : (
            <ul className="mt-3 divide-y divide-system-200 rounded-lg border border-system-200 bg-white shadow-sm">
              {encontrados.map((u) => (
                <li key={u.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-4 py-3">
                  <span className="min-w-0">
                    <span className="block break-words text-[13.5px] font-semibold text-system-900">{u.nombre}</span>
                    <span className="block text-[11.5px] text-system-500">
                      {u.rol} · {u.strikes} {u.strikes === 1 ? "aviso" : "avisos"}
                    </span>
                  </span>
                  <span className="flex items-center gap-3">
                    <Tag tone={ETIQUETA_DE_ESTADO[u.estado].tono}>{ETIQUETA_DE_ESTADO[u.estado].texto}</Tag>
                    <Link href={rutas.sancionar(u.id)} className="whitespace-nowrap text-[12.5px] font-semibold text-brand-600 hover:underline">
                      Sancionar<span className="sr-only"> a {u.nombre}</span>
                    </Link>
                  </span>
                </li>
              ))}
            </ul>
          )
        )}
      </section>

      {sanciones.length === 0 ? (
        <p className="py-7 text-[13px] text-system-600">
          {zona === "supervision"
            ? "Todavía no hay sanciones de tus campañas ni de amonestaciones que hayas resuelto."
            : "Ningún usuario tiene sanciones."}
        </p>
      ) : (
        <>
          <FiltrosEnLaUrl
            // El acomodo en dos filas es del panel del SuperUsuario (2026-11-29); el supervisor con cuenta sigue con el de antes.
            acomodo={zona === "supervisar" ? "dos-filas" : "fila"}
            busqueda={{ etiqueta: "Buscar sanciones", placeholder: "Buscar por persona, motivo o campaña" }}
            listas={[
              {
                clave: "tipo",
                etiqueta: "Filtrar por tipo de sanción",
                todas: "Tipo: todos",
                opciones: TIPOS_DE_SANCION.map((t) => ({ valor: t, etiqueta: NOMBRE_DE_TIPO_DE_SANCION[t] })),
              },
              {
                clave: "vigencia",
                etiqueta: "Filtrar por vigencia",
                todas: "Vigentes y pasadas",
                opciones: [
                  { valor: "vigentes", etiqueta: "Solo vigentes" },
                  { valor: "pasadas", etiqueta: "Ya no vigentes" },
                ],
              },
            ]}
            className="mb-4"
          />
          {filtradas.length === 0 ? (
            <p className="py-7 text-[13px] text-system-600">Ninguna sanción coincide con los filtros.</p>
          ) : (
            <>
              {filtradas.length < sanciones.length && (
                <p className="mb-3 text-[12.5px] text-system-500">
                  {cuantosDeCuantos(filtradas.length, sanciones.length)} sanciones
                </p>
              )}
              <ListaDeSanciones
                zona={zona}
                cuentaPropia={cuentaPropia}
                sanciones={filtradas.map(({ fecha, ...s }) => ({ ...s, fechaTexto: formatearFechaYHora(fecha) }))}
              />
            </>
          )}
        </>
      )}

      <Aviso tono="neutro" className="mt-5">
        Escala de avisos: el 1.º es solo un mensaje, el 2.º suspende la cuenta 2 días, el 3.º 7 días y el
        {" "}{AVISOS_PARA_BANEO}.º la banea y pone su correo en la lista negra. Los avisos no caducan ni se
        restauran (los strikes de antes cuentan como avisos). Restaurar un baneo saca el correo de la lista
        negra. El baneo en una campaña lo quita quien la creó, desde la lista de aportes de su campaña.
        {" "}Para dar un aviso o banear a alguien, búscalo arriba o entra desde {zona === "supervision" ? "una amonestación" : "un reporte"}.
      </Aviso>

      <h2 className="mb-1 mt-10 text-[17px] font-extrabold text-system-900">Lista negra de correos</h2>
      <p className="mb-4 text-[13px] text-system-600">
        Correos de cuentas baneadas: no pueden registrarse otra vez ni entrar con Google como cuenta nueva.
        Para sacar uno, restaura el baneo de la cuenta.
      </p>
      {listaNegra.length === 0 ? (
        <p className="py-4 text-[13px] text-system-600">No hay correos en la lista negra.</p>
      ) : (
        <ul className="divide-y divide-system-200 rounded-lg border border-system-200 bg-white shadow-sm">
          {listaNegra.map((c) => (
            <li key={c.email} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 px-5 py-3.5">
              <span className="min-w-0">
                <span className="block break-all font-mono text-[12.5px] text-system-900">{c.email}</span>
                <span className="block text-[12px] text-system-600">
                  {c.usuarioId && c.usuario ? c.usuario : "Cuenta eliminada"}
                  {c.motivo ? ` · ${c.motivo}` : ""}
                </span>
              </span>
              <span className="shrink-0 font-mono text-[11px] text-system-500">desde {formatearFecha(c.desde)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
