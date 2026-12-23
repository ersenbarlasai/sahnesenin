import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { ALANLAR, alanDisi, yollar } from "../.github/klasor-kontrolu.mjs";

test("klasör kontrolü yalnızca alan dışındaki dosyaları bildirir", () => {
  assert.deepEqual(alanDisi("jury", ["frontend/jury/JuryContest.tsx"]), []);
  assert.deepEqual(alanDisi("jury", ["frontend/jury/a.tsx", "frontend/style.css"]), ["frontend/style.css"]);
  assert.deepEqual(alanDisi("jury", ["frontend/jury-eski/a.tsx"]), ["frontend/jury-eski/a.tsx"]);
  assert.deepEqual(alanDisi("scoring", ["backend/yildiz.mjs", "test/yildiz.test.mjs"]), []);
  assert.deepEqual(alanDisi("scoring", ["backend/yarisma.mjs"]), ["backend/yarisma.mjs"]);
  assert.deepEqual(alanDisi("admin", ["package.json"]), []);
});

test("başka klasörden taşınan dosya da bildirilir", () => {
  const liste = yollar([[{ filename: "public/ses/a.mp3", previous_filename: "public/a.mp3" }], [{ filename: "public/ses/b.mp3" }]]);
  assert.deepEqual(alanDisi("audio", liste), ["public/a.mp3"]);
});

test("iş akışı ile alan listesi aynı dalları içerir", () => {
  const akis = readFileSync(new URL("../.github/workflows/klasor-kontrolu.yml", import.meta.url), "utf8");
  assert.deepEqual(JSON.parse(akis.match(/fromJSON\('(.+?)'\)/)[1]), Object.keys(ALANLAR));
});
