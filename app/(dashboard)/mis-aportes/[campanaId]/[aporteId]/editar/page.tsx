"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import Button from "@/components/ui/Button";
import { buttonClasses } from "@/components/ui/Button";
import ArchivoDelAporte from "@/components/ui/ArchivoDelAporte";
import PantallaEsqueleto from "@/components/ui/Esqueletos";
import CamposDelAporte, { camposDelAporteCompletos } from "@/components/aportes/CamposDelAporte";
import ChecklistsDelAporte from "@/components/aportes/ChecklistsDelAporte";
import { acceptDeArchivo, errorDeArchivo } from "@/lib/aportes/archivo";
import { BASE_PATH } from "@/lib/base-path";
import type { Contribution } from "@/types";

export default function EditarAportePage() {
  const { campanaId, aporteId } = useParams<{ campanaId: string; aporteId: string }>();
  const router = useRouter();
  const [aporte, setAporte] = useState<Contribution | null>(null);
  const [descripcion, setDescripcion] = useState("");
  const [texto, setTexto] = useState("");
  const [archivo, setArchivo] = useState<File | null>(null);
  const [marcadas, setMarcadas] = useState<string[]>([]);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelado = false;
    async function cargar() {
      setCargando(true);
      try {
        const respuesta = await fetch(`${BASE_PATH}/api/aportes/${aporteId}`, { cache: "no-store" });
        const cuerpo = await respuesta.json().catch(() => ({}));
        if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo cargar el aporte");
        const item = cuerpo.data as Contribution;
        if (item.campaignId !== campanaId || !item.puedeEditar) {
          throw new Error("Este aporte no se puede editar en su estado actual");
        }
        let contenido = "";
        if (item.fileType === "texto" && !item.sinArchivo) {
          const archivoActual = await fetch(`${BASE_PATH}/api/aportes/${aporteId}/archivo`, { cache: "no-store" });
          if (!archivoActual.ok) throw new Error("No se pudo cargar el texto del aporte");
          contenido = await archivoActual.text();
        }
        if (cancelado) return;
        setAporte(item);
        setDescripcion(item.description);
        setTexto(contenido);
        setMarcadas(item.caracteristicas ?? []);
        setError(null);
      } catch (causa) {
        if (!cancelado) setError(causa instanceof Error ? causa.message : "No se pudo cargar el aporte");
      } finally {
        if (!cancelado) setCargando(false);
      }
    }
    void cargar();
    return () => { cancelado = true; };
  }, [aporteId, campanaId]);

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!aporte || guardando) return;
    const soloTexto = aporte.fileType === "texto";
    if (!camposDelAporteCompletos(soloTexto, descripcion, texto)) {
      setError("Completa los campos del aporte antes de continuar");
      return;
    }
    if (archivo) {
      const errorArchivo = errorDeArchivo(archivo, [aporte.fileType], aporte.formatosDeDocumento);
      if (errorArchivo) { setError(errorArchivo); return; }
    }
    setGuardando(true);
    setError(null);
    try {
      const datos = new FormData();
      datos.set("description", descripcion.trim());
      datos.set("contenidoVersion", String(aporte.contenidoVersion ?? 1));
      datos.set("reenviar", String(aporte.status === "rechazado"));
      for (const valor of marcadas) datos.append("caracteristicas", valor);
      if (soloTexto) datos.set("texto", texto);
      else if (archivo) datos.set("file", archivo);
      const respuesta = await fetch(`${BASE_PATH}/api/aportes/${aporteId}`, { method: "PUT", body: datos });
      const cuerpo = await respuesta.json().catch(() => ({}));
      if (!respuesta.ok) throw new Error(cuerpo.error ?? "No se pudo guardar el aporte");
      router.push(`/mis-aportes/${campanaId}/${aporteId}`);
      router.refresh();
    } catch (causa) {
      setError(causa instanceof Error ? causa.message : "No se pudo guardar el aporte");
      setGuardando(false);
    }
  }

  if (cargando) return <PantallaEsqueleto tipo="detalle" etiqueta="Cargando aporte…" className="mx-auto max-w-4xl" />;
  if (!aporte) return <div className="mx-auto max-w-4xl"><p className="text-error-700">{error}</p><Link href={`/mis-aportes/${campanaId}/${aporteId}`} className="mt-4 inline-block text-brand-700 underline">Volver al aporte</Link></div>;

  const rechazado = aporte.status === "rechazado";
  return (
    <main className="mx-auto w-full max-w-4xl pb-10">
      <Link href={`/mis-aportes/${campanaId}/${aporteId}`} className="mb-5 inline-block text-sm text-system-600 hover:text-system-900">← Volver al aporte</Link>
      <h1 className="text-2xl font-extrabold text-system-900">{rechazado ? "Corregir aporte rechazado" : "Editar aporte"}</h1>
      <p className="mt-2 text-sm text-system-600">{rechazado ? "Corrige el contenido y envíalo de nuevo a revisión." : "Puedes cambiar el contenido mientras no tenga una decisión."}</p>
      {rechazado && aporte.rejectionReason && <p className="mt-5 rounded-lg border border-error-200 bg-error-50 p-4 text-sm text-error-700"><strong>Motivo del rechazo:</strong> {aporte.rejectionReason}</p>}
      <form onSubmit={guardar} className="mt-6 space-y-6 rounded-xl border border-system-200 bg-white p-5 shadow-sm sm:p-7">
        {aporte.fileType !== "texto" && (
          <section>
            <h2 className="text-base font-bold text-system-900">Archivo</h2>
            <p className="mt-1 text-sm text-system-600">Puedes conservar el archivo actual o elegir uno nuevo del mismo tipo.</p>
            <div className="mt-4 max-w-xl overflow-hidden rounded-lg border border-system-200">
              <ArchivoDelAporte aporteId={aporte.id} tipo={aporte.fileType} mimeType={aporte.fileMimeType} sinArchivo={aporte.sinArchivo} alt="Archivo actual del aporte" />
            </div>
            <label className="mt-4 block text-sm font-semibold text-system-900" htmlFor="archivo-nuevo">Reemplazar archivo</label>
            <input id="archivo-nuevo" type="file" accept={acceptDeArchivo([aporte.fileType], aporte.formatosDeDocumento)} onChange={(e) => setArchivo(e.target.files?.[0] ?? null)} className="mt-2 block w-full rounded-lg border border-system-300 p-2 text-sm" />
            {archivo && <p className="mt-2 text-xs text-system-600">Nuevo archivo: {archivo.name}</p>}
          </section>
        )}
        <CamposDelAporte soloTexto={aporte.fileType === "texto"} descripcion={descripcion} onDescripcion={setDescripcion} texto={texto} onTexto={setTexto} />
        {(aporte.checklistSecciones?.length ?? 0) > 0 && (
          <section>
            <h2 className="mb-3 text-base font-bold text-system-900">Características</h2>
            <ChecklistsDelAporte visibles={aporte.checklistSecciones ?? []} faltaArchivo={false} marcadas={marcadas} onAlternar={(valor) => setMarcadas((actual) => actual.includes(valor) ? actual.filter((item) => item !== valor) : [...actual, valor])} fichas />
          </section>
        )}
        {error && <p role="alert" className="rounded-lg border border-error-200 bg-error-50 p-3 text-sm text-error-700">{error}</p>}
        <div className="flex flex-wrap gap-3 border-t border-system-200 pt-5">
          <Button type="submit" disabled={guardando}>{guardando ? "Guardando…" : rechazado ? "Reenviar a revisión" : "Guardar cambios"}</Button>
          <Link href={`/mis-aportes/${campanaId}/${aporteId}`} className={buttonClasses("secondary")}>Cancelar</Link>
        </div>
      </form>
    </main>
  );
}
