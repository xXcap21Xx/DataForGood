const FORMATO_FECHA_SOLA = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function fecha(valor: string | null | undefined): string | null {
  if (!valor) return null;
  const dato = new Date(`${valor}T12:00:00Z`);
  if (Number.isNaN(dato.getTime())) return null;
  return FORMATO_FECHA_SOLA.format(dato);
}

export function fechasDeTarjeta(campana: { startDate?: string | null; endDate?: string | null }, mostrarCierre = false): string {
  const fechaElegida = fecha(mostrarCierre ? campana.endDate : campana.startDate);
  return `${mostrarCierre ? "Cierre" : "Inicio"}: ${fechaElegida ?? "sin fecha"}`;
}
