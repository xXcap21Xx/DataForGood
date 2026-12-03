// Lista de pendientes por sección (2026-11-24, a pedido del usuario). La usan /pendientes (zona de usuario) y
// /sistema/pendientes (panel). Arriba, cuántos hay y cuántos son urgentes; luego una tarjeta por sección con un renglón
// por pendiente: qué hacer (enlace), cuánto lleva esperando o cuándo vence, y la etiqueta Urgente/Pronto. Dentro de cada
// sección van de lo más urgente a lo menos (ya llegan ordenados). Sin pendientes, "Todo al día".
// Sin estado ni imports de servidor: se pinta en el servidor.

import {
  plural,
  type Pendiente,
  type Seccion,
} from "@/lib/pendientes/tipos";
import RenglonDePendiente from "@/components/pendientes/RenglonDePendiente";

export type GrupoDePendientes = { clave: string; titulo: string; secciones: string[] };
type SeccionConPendientes = Seccion & { lista: Pendiente[] };

function TarjetaDeSeccion({ s, nivel = "h2", vistosDe }: { s: SeccionConPendientes; nivel?: "h2" | "h3"; vistosDe?: number | string }) {
  const Encabezado = nivel;
  return (
    <section aria-labelledby={`pendientes-${s.clave}`} className="space-y-2">
      <header className="border-l-4 border-brand-600 pl-3">
        <Encabezado id={`pendientes-${s.clave}`} className="flex items-center gap-2 text-[16px] font-bold text-system-900">
          {s.titulo}
          <span className="rounded-pill bg-brand-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-brand-800">
            {s.lista.length}
          </span>
        </Encabezado>
        <p className="mt-1 text-[13px] text-system-700">{s.descripcion}</p>
      </header>
      <ul className="divide-y divide-system-200 rounded-lg border border-system-200 bg-white">
        {s.lista.map((p) => (
          <RenglonDePendiente key={p.clave} p={p} vistosDe={vistosDe} />
        ))}
      </ul>
    </section>
  );
}

export default function ListaDePendientes({
  pendientes,
  secciones,
  grupos,
  vistosDe,
  sugerencia,
  sinPendientes,
}: {
  pendientes: Pendiente[];
  secciones: Seccion[];
  /** Agrupación por rol: en /pendientes por los roles de la persona y en /sistema/pendientes uno, el del SuperUsuario. */
  grupos?: GrupoDePendientes[];
  /** De quién son los renglones vistos: el id de la cuenta (zona de usuario) o "root" (panel). */
  vistosDe?: number | string;
  /** Algo que no es pendiente pero conviene ver (zona de usuario): va al final, aparte. */
  sugerencia?: Pendiente | null;
  /** Texto de "Todo al día". */
  sinPendientes: string;
}) {
  const urgentes = pendientes.filter((p) => p.urgencia === "urgente").length;
  const pronto = pendientes.filter((p) => p.urgencia === "pronto").length;
  const conPendientes = secciones
    .map((s) => ({ ...s, lista: pendientes.filter((p) => p.seccion === s.clave) }))
    .filter((s) => s.lista.length > 0);

  return (
    <div className="space-y-6">
      {pendientes.length === 0 ? (
        <div className="rounded-[18px] border border-success-200 bg-success-50 p-6 text-center">
          <p className="text-[15px] font-bold text-success-800">Todo al día</p>
          <p className="mt-1 text-[13.5px] text-system-700">{sinPendientes}</p>
        </div>
      ) : (
        <p className="text-[13.5px] text-system-700" aria-live="polite">
          <strong className="text-system-900">{plural(pendientes.length, "pendiente", "pendientes")}</strong>
          {urgentes > 0 ? (
            <>
              {" · "}
              <span className="font-semibold text-error-700">{plural(urgentes, "urgente", "urgentes")}</span>
            </>
          ) : null}
          {pronto > 0 ? ` · ${pronto} para atender pronto` : ""}
          . Lo más urgente va primero en cada sección.
        </p>
      )}

      {grupos && pendientes.length > 0
        ? grupos.map((grupo) => {
            const seccionesDelGrupo = grupo.secciones
              .map((clave) => conPendientes.find((s) => s.clave === clave))
              .filter((s): s is SeccionConPendientes => Boolean(s));
            return (
              <section key={grupo.clave} aria-labelledby={`pendientes-grupo-${grupo.clave}`} className="space-y-3">
                <div className="flex items-center gap-2 border-b border-system-300 pb-2">
                  <h2 id={`pendientes-grupo-${grupo.clave}`} className="text-[18px] font-bold text-system-900">{grupo.titulo}</h2>
                  <span className="rounded-pill bg-system-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-system-700">
                    {seccionesDelGrupo.reduce((total, s) => total + s.lista.length, 0)}
                  </span>
                </div>
                {seccionesDelGrupo.length > 0
                  ? seccionesDelGrupo.map((s) => <TarjetaDeSeccion key={s.clave} s={s} nivel="h3" vistosDe={vistosDe} />)
                  : <p className="text-[13px] text-system-600">Sin pendientes en este rol.</p>}
              </section>
            );
          })
        : conPendientes.map((s) => <TarjetaDeSeccion key={s.clave} s={s} vistosDe={vistosDe} />)}

      {sugerencia ? (
        <section aria-labelledby="pendientes-sugerencia" className="space-y-2">
          <header className="border-l-4 border-brand-600 pl-3">
            <h2 id="pendientes-sugerencia" className="text-[16px] font-bold text-system-900">
              Te puede interesar
            </h2>
            <p className="mt-1 text-[13px] text-system-700">No es un pendiente: una campaña que cierra pronto y necesita aportes.</p>
          </header>
          <ul className="rounded-lg border border-dashed border-system-300 bg-white">
            <RenglonDePendiente p={sugerencia} />
          </ul>
        </section>
      ) : null}
    </div>
  );
}
