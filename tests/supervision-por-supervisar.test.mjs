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

const { esCampanaPorSupervisar } = await import("../lib/supervision/por-supervisar.ts");

test("Educación no muestra Deporte aunque la campaña ya esté asignada", () => {
  const temas = new Set(["educacion", "salud"]);
  const base = { status: "en_revision", creatorId: "2", supervisorId: "1" };
  assert.equal(esCampanaPorSupervisar({ ...base, tematica: "Deporte" }, "1", temas), false);
  assert.equal(esCampanaPorSupervisar({ ...base, tematica: "Educación" }, "1", temas), true);
  assert.equal(esCampanaPorSupervisar({ ...base, supervisorId: null, tematica: "Deporte" }, "1", temas), false);
  assert.equal(esCampanaPorSupervisar({ ...base, supervisorId: null, tematica: "Educación" }, "1", temas), true);
});
