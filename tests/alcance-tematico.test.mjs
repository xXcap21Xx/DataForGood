import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const raiz = fileURLToPath(new URL("..", import.meta.url));

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@/lib/db") {
      return {
        url: "data:text/javascript,export const pool = { query: (...args) => globalThis.__consultaDeAlcance(...args) }",
        shortCircuit: true,
      };
    }
    if (specifier.startsWith("@/")) {
      return nextResolve(pathToFileURL(resolve(raiz, `${specifier.slice(2)}.ts`)).href, context);
    }
    return nextResolve(specifier, context);
  },
});

const {
  alcanceDelSupervisor,
  campanaEnAlcance,
  sqlEnAlcance,
  supervisoresParaLaTematica,
} = await import("../lib/supervision/alcance-tematico.ts");

test("el perfil Educación solo recibe las temáticas marcadas por SuperUsuario", async () => {
  globalThis.__consultaDeAlcance = async (sql) => {
    if (sql.includes("FROM especialidad_tematicas")) {
      return { rows: [
        { clave: "educacion", nombre: "Educación" },
        { clave: "educacion", nombre: "Salud" },
      ] };
    }
    if (sql.includes("SELECT specialty FROM usuarios")) {
      return { rows: [{ specialty: "Educación" }] };
    }
    if (sql.includes("SELECT u.id, u.specialty")) {
      return { rows: [{ id: 1, specialty: "Educación" }] };
    }
    throw new Error(`Consulta inesperada: ${sql}`);
  };

  const alcance = await alcanceDelSupervisor(1);
  assert.deepEqual(alcance.tematicas, ["Educación", "Salud"]);
  assert.deepEqual(await supervisoresParaLaTematica("Deporte"), []);
  assert.deepEqual(await supervisoresParaLaTematica("Educación"), [1]);
  delete globalThis.__consultaDeAlcance;
});

test("Educación solo cubre las temáticas asignadas", () => {
  const visibles = { propias: ["educacion", "salud"] };
  assert.equal(campanaEnAlcance("Educación", visibles), true);
  assert.equal(campanaEnAlcance("Salud", visibles), true);
  assert.equal(campanaEnAlcance("Deporte", visibles), false);
  assert.equal(campanaEnAlcance("Deporte", { propias: [] }), false);
});

test("la condición SQL solo acepta las temáticas del grupo", () => {
  const condicion = sqlEnAlcance("c", "$4");
  assert.match(condicion, /= ANY\(\$4::text\[\]\)/);
  assert.doesNotMatch(condicion, /\bOR\b/i);
});
