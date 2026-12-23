// Öğrenci dallarındaki Pull Request'lerin yalnızca kendi alanına dokunduğunu denetler.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

// Sonu / ile biten yollar klasördür, diğerleri tek dosyadır.
export const ALANLAR = {
  scoring: ["backend/yildiz.mjs", "test/"],
  jury: ["frontend/jury/"],
  design: ["public/kimlik/"],
  backgrounds: ["public/sahneler/"],
  stage: ["frontend/stage/"],
  audio: ["public/ses/"],
};

export function alanDisi(dal, dosyalar) {
  if (!Object.hasOwn(ALANLAR, dal)) return [];
  return dosyalar.filter(
    (dosya) => !ALANLAR[dal].some((alan) => (alan.endsWith("/") ? dosya.startsWith(alan) : dosya === alan)),
  );
}

// GitHub'ın dosya listesi. Taşınan dosyanın eski yolu da değişmiş sayılır.
export function yollar(sayfalar) {
  return sayfalar.flat().flatMap((d) => (d.previous_filename ? [d.previous_filename, d.filename] : [d.filename]));
}

const kacis = (metin) => metin.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dal = process.env.DAL ?? "";
  const dosyalar = yollar(JSON.parse(readFileSync(process.argv[2], "utf8")));
  const disarida = alanDisi(dal, dosyalar);
  for (const dosya of disarida) {
    console.log(`::error title=Alan dışı dosya::${kacis(dosya)} bu görevin alanında değil. Değişikliği geri alın veya öğretmeninize danışın.`);
  }
  if (disarida.length) {
    console.log(`Bu dalın alanı: ${ALANLAR[dal].join(", ")}`);
    process.exitCode = 1;
  } else {
    console.log(`${dosyalar.length} dosyanın hepsi görev alanında.`);
  }
}
