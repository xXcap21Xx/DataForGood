import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const raiz = fileURLToPath(new URL("..", import.meta.url));

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      return nextResolve(pathToFileURL(resolve(raiz, `${specifier.slice(2)}.ts`)).href, context);
    }
    return nextResolve(specifier, context);
  },
});

const { medirSimilitud, esCoincidenciaUtil, PESOS_DEL_INDICE } = await import("../lib/supervision/parecido.ts");

const campana = {
  tematica: "Medio ambiente",
  name: "Medición de agua potable",
  description: "Analizar calidad del agua potable en Tepic",
  proposito: "investigacion_cientifica",
  etiquetas: ["Agua potable"],
  dataTypes: ["foto", "texto"],
  locationState: "Nayarit",
  locationCity: "Tepic",
  startDate: "2026-11-01",
  endDate: "2026-12-01",
};

test("compartir solo temática y contexto no sugiere un duplicado", () => {
  const otra = {
    ...campana,
    name: "Rescate de aves silvestres",
    description: "Contar nidos y registrar especies locales",
    etiquetas: ["Fauna"],
  };
  const similitud = medirSimilitud(campana, otra);
  assert.equal(similitud.porAspecto.tematica, 100);
  assert.equal(similitud.porAspecto.titulo, 0);
  assert.equal(similitud.porAspecto.descripcion, 0);
  assert.equal(esCoincidenciaUtil(similitud), false);
});

test("un contenido casi idéntico se muestra con porcentaje alto", () => {
  const similitud = medirSimilitud(campana, { ...campana });
  assert.equal(similitud.indice, 100);
  assert.equal(esCoincidenciaUtil(similitud), true);
});

test("las palabras genéricas en plural no crean parecido entre asuntos distintos", () => {
  const a = { ...campana, name: "Datos de personas sobre el agua", description: "Recopilar datos de personas sobre el agua" };
  const b = { ...campana, name: "Datos de personas sobre las aves", description: "Recopilar datos de personas sobre las aves", etiquetas: ["Fauna"] };
  const similitud = medirSimilitud(a, b);
  assert.equal(similitud.porAspecto.titulo, 0);
  assert.equal(similitud.porAspecto.descripcion, 0);
  assert.equal(esCoincidenciaUtil(similitud), false);
});

test("una sola palabra compartida entre títulos con varios conceptos pesa menos", () => {
  const a = { ...campana, name: "Medición de agua potable" };
  const b = { ...campana, name: "Medición de aire limpio" };
  const similitud = medirSimilitud(a, b);
  assert.ok(similitud.porAspecto.titulo <= 20);
  assert.equal(medirSimilitud(a, a).porAspecto.titulo, 100);
});

test("una errata en el título cuenta, pero palabras distintas de una letra no", () => {
  const potable = { ...campana, name: "Agua potable" };
  assert.equal(medirSimilitud(potable, { ...potable, name: "Agua potabel" }).porAspecto.titulo, 100);
  const renta = { ...campana, name: "Rentas" };
  assert.equal(medirSimilitud(renta, { ...renta, name: "Ventas" }).porAspecto.titulo, 0);
});

test("reconoce sinónimos del diccionario en título y descripción", () => {
  const a = { ...campana, tematica: "Agua y saneamiento", name: "Calidad del agua en pozos", description: "Analizar calidad del agua en pozos" };
  const b = { ...a, name: "Agua contaminada en pozos", description: "Evaluar agua contaminada en pozos" };
  const similitud = medirSimilitud(a, b);
  assert.equal(similitud.porAspecto.titulo, 100);
  assert.equal(similitud.porAspecto.descripcion, 100);
  assert.equal(medirSimilitud(b, a).indice, similitud.indice);
});

test("una errata no pierde la coincidencia al usar el diccionario de la temática", () => {
  const a = { ...campana, tematica: "Agua y saneamiento", name: "Agua potable" };
  const b = { ...a, name: "Agua potabel" };
  assert.equal(medirSimilitud(a, b).porAspecto.titulo, 100);
});

test("las campañas de perros grandes y perros enormes de las capturas aparecen como similares", () => {
  const a = {
    ...campana, tematica: "Educación", name: "campaña para fotos de perros grandes",
    description: "fotos de los perros mas grandes de la ciudad", etiquetas: [],
    dataTypes: ["foto"], todoElPais: true,
  };
  const b = {
    ...a, name: "campaña para recabar informacion de perros enormes",
    description: "buscamos a los perros mas enormes", dataTypes: ["foto", "video", "audio", "texto"],
  };
  const similitud = medirSimilitud(a, b);
  assert.ok(similitud.porAspecto.titulo >= 60, JSON.stringify(similitud));
  assert.ok(similitud.porAspecto.descripcion >= 60, JSON.stringify(similitud));
  assert.ok(similitud.indice >= 80, JSON.stringify(similitud));
  assert.equal(esCoincidenciaUtil(similitud), true);
});

test("perros no se descarta como la palabra común pero", () => {
  const a = { ...campana, name: "Perros", description: "Perros" };
  const b = { ...a, name: "Pero", description: "Pero" };
  assert.equal(medirSimilitud(a, a).porAspecto.titulo, 100);
  assert.equal(medirSimilitud(a, b).porAspecto.titulo, 0);
});

test("reconoce objetivo y tema equivalentes sin confundir objetivos diferentes", () => {
  const a = { ...campana, tematica: "Residuos y reciclaje", name: "Documentar basura", description: "Documentar basura en parques" };
  const equivalente = { ...a, name: "Reportar desechos", description: "Reportar desechos en parques" };
  const diferente = { ...a, name: "Limpiar desechos", description: "Limpiar desechos en parques" };
  const mismo = medirSimilitud(a, equivalente);
  const distinto = medirSimilitud(a, diferente);
  assert.equal(mismo.porAspecto.titulo, 100);
  assert.equal(mismo.porAspecto.descripcion, 100);
  assert.ok(distinto.porAspecto.titulo < mismo.porAspecto.titulo);
  assert.ok(distinto.porAspecto.descripcion < mismo.porAspecto.descripcion);
});

test("no usa sinónimos de otra temática para cambiar el sentido de un texto", () => {
  const a = { ...campana, tematica: "Salud", name: "Documentar basura", description: "Documentar basura" };
  const b = { ...a, name: "Reportar desechos", description: "Reportar desechos" };
  const similitud = medirSimilitud(a, b);
  assert.ok(similitud.porAspecto.titulo < 100);
  assert.ok(similitud.porAspecto.descripcion < 100);
});

test("un texto idéntico sigue siendo parecido aunque cambie la temática", () => {
  const similitud = medirSimilitud(campana, { ...campana, tematica: "Educación", etiquetas: [] });
  assert.equal(similitud.porAspecto.tematica, 0);
  assert.ok(similitud.indice >= 60);
  assert.equal(esCoincidenciaUtil(similitud), true);
});

test("la subtemática y los datos de contexto afinan el porcentaje", () => {
  const distinta = { ...campana, etiquetas: ["Contaminación"], dataTypes: ["audio"], locationCity: "Xalisco" };
  const igual = medirSimilitud(campana, campana);
  const parcial = medirSimilitud(campana, distinta);
  assert.ok(igual.indice > parcial.indice);
  assert.equal(parcial.porAspecto.subtematica, 0);
  assert.equal(parcial.porAspecto.tipos, 0);
});

test("sin subtemáticas y con alcance nacional en ambas campañas, los dos aspectos coinciden", () => {
  const sinSubtematica = { ...campana, etiquetas: [], todoElPais: true, locationState: "", locationCity: "" };
  const similitud = medirSimilitud(sinSubtematica, { ...sinSubtematica, description: "Otro objetivo" });
  assert.equal(similitud.porAspecto.subtematica, 100);
  assert.equal(similitud.porAspecto.lugar, 100);
  assert.equal(similitud.subtematicaConDatos, false);
  assert.equal(similitud.indice, 75);
});

test("una subtemática vacía no basta para sugerir campañas con distinto contenido", () => {
  const sinSubtematica = { ...campana, etiquetas: [], todoElPais: true };
  const otra = { ...sinSubtematica, name: "Rescate de aves", description: "Contar nidos", startDate: "2027-01-01", endDate: "2027-02-01" };
  const similitud = medirSimilitud(sinSubtematica, otra);
  assert.equal(similitud.porAspecto.subtematica, 100);
  assert.equal(esCoincidenciaUtil(similitud), false);
});

test("un lugar nacional y uno local no coinciden; una subtemática ausente en una sola campaña tampoco", () => {
  const nacional = { ...campana, etiquetas: [], todoElPais: true };
  const local = { ...campana, todoElPais: false };
  const similitud = medirSimilitud(nacional, local);
  assert.equal(similitud.porAspecto.subtematica, 0);
  assert.equal(similitud.porAspecto.lugar, 0);
});

test("el propósito de catálogo suma al índice cuando coincide y no cuando es diferente", () => {
  const igual = medirSimilitud(campana, campana);
  const distinto = medirSimilitud(campana, { ...campana, proposito: "educacion" });
  assert.equal(Object.values(PESOS_DEL_INDICE).reduce((total, peso) => total + peso, 0), 100);
  assert.equal(igual.porAspecto.proposito, 100);
  assert.equal(distinto.porAspecto.proposito, 0);
  assert.equal(igual.indice - distinto.indice, PESOS_DEL_INDICE.proposito);
});

test("cambiar las fechas no altera la similitud ni agrega un porcentaje de periodo", () => {
  const igual = medirSimilitud(campana, campana);
  const otrasFechas = medirSimilitud(campana, { ...campana, startDate: "2030-01-01", endDate: "2031-12-31" });
  assert.deepEqual(otrasFechas, igual);
  assert.equal(Object.hasOwn(otrasFechas.porAspecto, "periodo"), false);
});

test("dos propósitos Otro se comparan por su texto, no solo por la opción", () => {
  const actual = { ...campana, proposito: "otro", propositoOtro: "Capacitar docentes rurales" };
  const igual = medirSimilitud(actual, { ...actual });
  const diferente = medirSimilitud(actual, { ...actual, propositoOtro: "Reparar caminos" });
  assert.equal(igual.porAspecto.proposito, 100);
  assert.equal(diferente.porAspecto.proposito, 0);
});
