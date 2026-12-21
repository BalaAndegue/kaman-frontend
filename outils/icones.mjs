// Réduit la police Material Symbols (Apache 2.0) aux seules icônes utilisées dans src/.
// Usage : node outils/icones.mjs   (à relancer après l'ajout d'une icône)
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const NAVIGATEUR = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const fichiers = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? fichiers(join(d, f)) : [join(d, f)]));
const candidats = new Set();
for (const f of fichiers("src").filter((f) => /\.tsx?$/.test(f))) {
  for (const m of readFileSync(f, "utf8").matchAll(/["'`]([a-z][a-z0-9_]{1,40})["'`]/g)) candidats.add(m[1]);
}
const liste = await (await fetch("https://raw.githubusercontent.com/google/material-design-icons/master/variablefont/MaterialSymbolsOutlined%5BFILL%2CGRAD%2Copsz%2Cwght%5D.codepoints")).text();
const connus = new Set(liste.split("\n").map((l) => l.split(" ")[0]).filter(Boolean));
const noms = [...candidats].filter((n) => connus.has(n)).sort();
const css = await (await fetch(`https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200&icon_names=${noms.join(",")}&display=block`, { headers: { "User-Agent": NAVIGATEUR } })).text();
const url = css.match(/url\((https:[^)]+)\)/)?.[1];
if (!url) throw new Error("Réponse inattendue de Google Fonts :\n" + css.slice(0, 500));
const police = Buffer.from(await (await fetch(url)).arrayBuffer());
writeFileSync("public/polices/material-symbols-outlined.woff2", police);
writeFileSync("public/polices/icones.txt", noms.join("\n") + "\n");
console.log(`${noms.length} icônes, ${(police.length / 1024).toFixed(1)} Ko`);
