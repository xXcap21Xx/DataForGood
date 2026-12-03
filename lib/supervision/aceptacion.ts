/** Valida los datos opcionales de una aceptación antes de tomar o modificar la campaña. */
export function validarDatosDeAceptacion(
  entrada: { notaParaCreador?: unknown; campanaRelacionadaId?: unknown },
  similares: { id: string; name: string }[],
): { ok: true; nota: string | null; relacionada: { id: number; nombre: string } | null } | { ok: false; error: string } {
  if (entrada.notaParaCreador != null && typeof entrada.notaParaCreador !== "string") {
    return { ok: false, error: "El mensaje para el creador no es válido" };
  }
  const nota = String(entrada.notaParaCreador ?? "").trim();
  if (nota.length > 1000) return { ok: false, error: "El mensaje no puede superar los 1000 caracteres" };

  if (entrada.campanaRelacionadaId == null || entrada.campanaRelacionadaId === "") {
    return { ok: true, nota: nota || null, relacionada: null };
  }
  const id = String(entrada.campanaRelacionadaId).trim();
  if (!/^\d{1,9}$/.test(id)) return { ok: false, error: "Campaña relacionada inválida" };
  const disponible = similares.find((campana) => campana.id === id);
  if (!disponible) return { ok: false, error: "La campaña relacionada ya no figura entre las similares. Vuelve a cargar la página" };
  return { ok: true, nota: nota || null, relacionada: { id: Number(disponible.id), nombre: disponible.name } };
}
