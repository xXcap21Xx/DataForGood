"use client";
import { useState } from "react";
import type { DatosDeTrayectoria } from "@/lib/gamificacion/mi-progreso-tipos";
import type { AvatarDeProgreso } from "@/lib/gamificacion/progreso-tipos";
import type { FichaDeRangoActual, FichaDeRangoAvistado, FichaDeRangoSiguiente } from "@/lib/gamificacion/rangos";
import FichaDeRango from "./FichaDeRango";
import SenderoDeRangos from "./SenderoDeRangos";
import TablaDeRequisitosDeRangos from "./TablaDeRequisitosRango";
import { TarjetaDelRangoActual, TrayectoriaCompleta } from "./TarjetasDeLaTrayectoria";

export default function TrayectoriaDeRangos({
  actual,
  total,
  datos,
  avatar,
}: {
  avatar?: AvatarDeProgreso | null;
  actual: number;
  total: number;
  datos: DatosDeTrayectoria;
}) {
  const [abierta, setAbierta] = useState<number | null>(null);
  const fichaActual = datos.fichas.find((f): f is FichaDeRangoActual => f.estado === "actual");
  const siguiente = datos.fichas.find((f): f is FichaDeRangoSiguiente => f.estado === "siguiente");
  const avistado = datos.fichas.find((f): f is FichaDeRangoAvistado => f.estado === "avistado");

  return (
    <div className="space-y-5">
      {/* En la tarjeta de tu rango, las clases flex no aplican dentro de la rejilla: ocupa su columna. */}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(360px,2fr)]">
        {/* key: tras un ascenso (router.refresh) el sendero se vuelve a montar y su trazo se dibuja de nuevo. */}
        <SenderoDeRangos
          key={actual}
          actual={actual}
          total={total}
          eslabones={datos.eslabones}
          recorrido={datos.recorrido}
          pista={avistado?.pista ?? null}
          avatar={avatar}
          onAbrir={setAbierta}
          className="order-2 lg:order-1"
        />
        {/* En teléfono va primero: es lo que hay que leer, y el sendero ocupa buena parte de la pantalla. */}
        {fichaActual && siguiente ? (
          <TarjetaDelRangoActual ficha={fichaActual} siguiente={siguiente} onAbrir={setAbierta} className="order-1 lg:order-2" />
        ) : (
          <TrayectoriaCompleta total={total} className="order-1 lg:order-2" />
        )}
      </div>

      <TablaDeRequisitosDeRangos tabla={datos.tabla} actual={actual} total={total} />

      <FichaDeRango fichas={datos.fichas} abierta={abierta} total={total} onIr={setAbierta} onCerrar={() => setAbierta(null)} />
    </div>
  );
}
