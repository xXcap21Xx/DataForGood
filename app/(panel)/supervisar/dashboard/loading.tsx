// Esqueleto mientras el servidor arma la página (Next lo muestra solo; ver ui/Esqueletos).
// Dashboard del SuperUsuario en modo supervisor (/supervisar/dashboard, 2026-11-26).

import PantallaEsqueleto from "@/components/ui/Esqueletos";

export default function Loading() {
  return <PantallaEsqueleto tipo="tablero" etiqueta="Cargando el tablero de supervisión…" />;
}
