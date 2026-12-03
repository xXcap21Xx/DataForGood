import test from "node:test";
import assert from "node:assert/strict";
import { validarDatosDeAceptacion } from "../lib/supervision/aceptacion.ts";

const similares = [{ id: "17", name: "Campaña similar" }];

test("permite aceptar sin mensaje ni campaña relacionada", () => {
  assert.deepEqual(validarDatosDeAceptacion({}, similares), { ok: true, nota: null, relacionada: null });
});

test("conserva un mensaje opcional y una campaña de la lista", () => {
  assert.deepEqual(validarDatosDeAceptacion({ notaParaCreador: "  Hay una campaña parecida.  ", campanaRelacionadaId: "17" }, similares), {
    ok: true, nota: "Hay una campaña parecida.", relacionada: { id: 17, nombre: "Campaña similar" },
  });
});

test("la campaña relacionada no exige escribir mensaje", () => {
  assert.deepEqual(validarDatosDeAceptacion({ campanaRelacionadaId: "17" }, similares), {
    ok: true, nota: null, relacionada: { id: 17, nombre: "Campaña similar" },
  });
});

test("rechaza referencias ajenas a las campañas similares", () => {
  assert.equal(validarDatosDeAceptacion({ campanaRelacionadaId: "18" }, similares).ok, false);
  assert.equal(validarDatosDeAceptacion({ campanaRelacionadaId: "../17" }, similares).ok, false);
});

test("limita y valida el mensaje opcional", () => {
  assert.equal(validarDatosDeAceptacion({ notaParaCreador: "x".repeat(1001) }, similares).ok, false);
  assert.equal(validarDatosDeAceptacion({ notaParaCreador: {} }, similares).ok, false);
});
