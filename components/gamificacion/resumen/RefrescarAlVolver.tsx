"use client";

// Refresca el Resumen al volver a la pestaña (2026-11-30): «se apaga en 5 h», «Hoy llegas a 5 días» y las misiones listas
// se calculan al cargar la página, y con la pestaña abierta mucho tiempo se quedan viejos (por ejemplo, después de enviar
// un aporte desde otra pestaña). Solo si pasó más de un minuto desde la última carga, para no recargar en cada cambio de
// pestaña. router.refresh() vuelve a pedir los datos al servidor sin perder el estado de los componentes (el calendario
// abierto sigue abierto). No dibuja nada.

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

export default function RefrescarAlVolver({ despuesDeMs = 60_000 }: { despuesDeMs?: number }) {
  const router = useRouter();
  const ultima = useRef(Date.now());

  useEffect(() => {
    const alVolver = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - ultima.current < despuesDeMs) return;
      ultima.current = Date.now();
      router.refresh();
    };
    document.addEventListener("visibilitychange", alVolver);
    window.addEventListener("focus", alVolver);
    return () => {
      document.removeEventListener("visibilitychange", alVolver);
      window.removeEventListener("focus", alVolver);
    };
  }, [router, despuesDeMs]);

  return null;
}
