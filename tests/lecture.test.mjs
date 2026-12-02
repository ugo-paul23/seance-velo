// Lecture des séances : chaque cas est un texte que des gens (ou leur IA) collent vraiment.
// Pour ajouter un cas signalé sur Instagram : copie le texte exact dans CASES avec le résultat attendu.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { openApp, read } from "./helpers.mjs";

const IA_OK = `Échauffement: 10min from 118 to 215W
4x 3min @ 100rpm, 264W, 2min @ 85rpm, 156W
Retour au calme: 5min @ 85rpm, 140W
FTP: 300W
Total: 35min`;

// blocks : nombre de blocs attendu, total : durée en secondes, first : début attendu [durée s, W début, W fin, rpm]
const CASES = [
  { name: "format exact du guide IA", text: IA_OK, blocks: 10, total: 2100, first: [[600, 118, 215, null], [180, 264, 264, 100], [120, 156, 156, 85], [180, 264, 264, 100]], noWarn: true },
  { name: "réponse IA avec intro et bloc de code", text: "Voici ta séance :\n\n```\n" + IA_OK + "\n```\n\nBonne séance !", blocks: 10, total: 2100 },
  { name: "IA qui garde les guillemets « » du guide", text: "« Échauffement: 10min from 118 to 215W »\n« 4x 3min @ 100rpm, 264W, 2min @ 85rpm, 156W »", blocks: 9, total: 1800 },
  { name: "guillemets droits", text: '"10min @ 200W"\n"4x 1min @ 300W, 1min @ 100W"', blocks: 9, total: 1080 },
  { name: "puces + gras markdown", text: "- **Échauffement** : 10min from 118 to 215W\n- **Bloc principal** : 4x 3min @ 100rpm, 264W, 2min @ 85rpm, 156W", blocks: 9, total: 1800, names: ["Échauffement"] },
  { name: "liste numérotée", text: "1. Échauffement: 10min from 118 to 215W\n2. 4x 3min @ 264W, 2min @ 156W\n3) 5min @ 140W", blocks: 10, total: 2100 },
  { name: "répétition annoncée puis sous-liste", text: "Échauffement: 10min @ 150W\n4x :\n- 3min @ 264W\n- 2min @ 156W\nRetour au calme: 5min @ 140W", blocks: 10, total: 2100 },
  { name: "répétition en sous-liste indentée", text: "- 10min @ 150W\n- Répéter 3 fois :\n  - 3min @ 264W\n  - 2min @ 156W\n- 5min @ 140W", blocks: 8, total: 1800 },
  { name: "« 4 séries de »", text: "4 séries de 3min @ 264W, 2min @ 156W", blocks: 8, total: 1200 },
  { name: "répétition en fin de ligne", text: "3min @ 264W, 2min @ 156W x4", blocks: 8, total: 1200 },
  { name: "% FTP avec ligne FTP", text: "10min from 50% to 75%\n5x 4min @ 105%, 3min @ 55%\nFTP: 250W", blocks: 11, total: 2700, first: [[600, 125, 188, null], [240, 263, 263, null]] },
  { name: "% FTP avec le champ FTP", text: "10min @ 60%", ftp: 300, blocks: 1, total: 600, first: [[600, 180, 180, null]] },
  { name: "% FTP sans FTP : avertit au lieu d'inventer", text: "10min @ 60%", blocks: 0, total: 0, warn: /FTP/ },
  { name: "espaces insécables (ChatGPT en français)", text: "10 min @ 60 %\nFTP : 250 W", blocks: 1, total: 600 },
  { name: "caractères invisibles", text: "﻿10min @ 200W\n5min​ @ 250W", blocks: 2, total: 900 },
  { name: "fins de ligne Windows", text: "10min @ 200W\r\n5min @ 250W\r\n", blocks: 2, total: 900 },
  { name: "formats de durée", text: "1:30 @ 300W\n1'30\" @ 300W\n1min30 @ 300W\n1min 30sec @ 300W\n90sec @ 300W\n1h @ 180W\n1h30 @ 180W\n1h05 @ 150W", blocks: 8, total: 90 * 5 + 3600 + 5400 + 3900 },
  { name: "rampes : from/to, de/à, flèches", text: "10min from 118W to 215W\n10min de 118 à 215 W\n10min 118→215W\n10min 118 -> 215 W", blocks: 4, total: 2400, first: [[600, 118, 215, null], [600, 118, 215, null], [600, 118, 215, null], [600, 118, 215, null]] },
  { name: "plage de watts et cadence", text: "20min @ 85–95rpm, 200-220W", blocks: 1, total: 1200, first: [[1200, 210, 210, "85-95"]] },
  { name: "majuscules", text: "10MIN @ 200W\n5 MIN @ 90RPM, 250 WATTS", blocks: 2, total: 900 },
  { name: "texte libre en français", text: "Échauffement 15 min progressif de 100 à 200 W\n3 x 8 min à 280 W récup 4 min à 150 W\nRetour au calme 10 min 120 W", blocks: 8, total: 3660 },
  { name: "nom de bloc contenant un chiffre", text: "Bloc 1: 5min @ 200W\nZ2: 20min @ 180W", blocks: 2, total: 1500, names: ["Bloc 1", "Z2"] },
  { name: "ligne sans puissance : signalée, pas avalée en silence", text: "10min Z2\n5min @ 200W", blocks: 1, total: 300, warn: /Ligne 1 ignorée/ },
  { name: "répétition collée « 4x3min »", text: "4x3min @ 264W, 2min @ 156W", blocks: 8, total: 1200 },
  { name: "apostrophes automatiques de l'iPhone (8’ 30’’)", text: "4×8’ à 105%\n3’30’’ à 50%", ftp: 300, blocks: 5, total: 4 * 480 + 210, first: [[480, 315, 315, null]], noWarn: true },
  { name: "secondes avec ″", text: "1’30″ @ 300W", blocks: 1, total: 90 },
  { name: "tableau markdown (Gemini)", text: "| Bloc | Durée | Puissance | Cadence |\n|---|---|---|---|\n| Échauffement | 10min | 118 → 215W | |\n| 4x | 3min | 264W | 100rpm |\n| Retour au calme | 5min | 140W | 85rpm |", blocks: 6, total: 1620 },
  { name: "format vertical Durée / Puissance", text: "Échauffement\nDurée : 10 min\nPuissance : 150 W\n\nBloc\nDurée : 5 min\nPuissance : 250 W\nCadence : 95", blocks: 2, total: 900, names: ["Échauffement", "Bloc"], first: [[600, 150, 150, null], [300, 250, 250, 95]] },
  { name: "puissance écrite avant la durée", text: "200W pendant 10min\n250W x 5min", blocks: 2, total: 900 },
  { name: "% suivi de FTP", text: "10min @ 55-75% FTP\n20min à 90 % de FTP", ftp: 300, blocks: 2, total: 1800, first: [[600, 195, 195, null], [1200, 270, 270, null]] },
  { name: "FTP à 4 chiffres lue en entier", text: "FTP: 1000W\n10min @ 50%", blocks: 1, total: 600, first: [[600, 500, 500, null]] },
  { name: "répétition imbriquée : avertit", text: "2x (3x 1min @ 400W, 1min @ 150W), 5min @ 120W", warn: /répétition dans une répétition/, blocks: 6, total: 840 },
  { name: "texte vide", text: "  \n\n ", blocks: 0, total: 0, warn: /Aucun bloc/ },
  { name: "emojis en début de ligne", text: "🔥 Échauffement 🔥: 10min @ 150W\n💪 5x 1min @ 400W, 1min @ 100W", blocks: 11, total: 1200, names: ["Échauffement"], noWarn: true },
  { name: "nom seul sur sa ligne puis les blocs", text: "Échauffement :\n10min @ 150W\nBloc principal :\n3x 5min @ 280W, 3min @ 150W", blocks: 7, total: 2040 },
  { name: "rampe descendante", text: "10min from 200 to 100W", blocks: 1, total: 600, first: [[600, 200, 100, null]] },
  { name: "plage « 250 à 270W » et « entre 250 et 270 W »", text: "20min @ 250 à 270W\n20min entre 250 et 270 W", blocks: 2, total: 2400, first: [[1200, 260, 260, null], [1200, 260, 260, null]] },
  { name: "« progressif 100 à 200 W » reste une rampe", text: "15 min progressif 100 à 200 W", blocks: 1, total: 900, first: [[900, 100, 200, null]] },
  { name: "cadence avant la puissance", text: "5min @ 90rpm 250W", blocks: 1, total: 300, first: [[300, 250, 250, 90]] },
  { name: "lignes km / kcal ignorées sans casser", text: "Distance: 20km\nCalories: 500kcal\n10min @ 200W", blocks: 1, total: 600 },
  { name: "W et % mélangés", text: "10min @ 150W\n5min @ 100%", ftp: 250, blocks: 2, total: 900, first: [[600, 150, 150, null], [300, 250, 250, null]] },
  { name: "le champ FTP l'emporte sur la ligne FTP", text: "FTP: 200W\n10min @ 100%", ftp: 300, blocks: 1, total: 600, first: [[600, 300, 300, null]] },
  { name: "FTP négative refusée", text: "10min @ 50%", ftp: -200, blocks: 0, total: 0, warn: /entre 50 et 2000/ },
  { name: "total annoncé différent : avertit", text: "3x 5min @ 300W\nTotal: 60min", blocks: 3, total: 900, warn: /Total annoncé/ },
  { name: "séparateurs ; / + et « R »", text: "4x 3min @ 264W; 2min @ 156W\n4x 3min @ 264W / 2min @ 156W\n4x 3min @ 264W + 2min @ 156W\n4x 3min @ 264W R 2min @ 156W", blocks: 32, total: 4800 },
  { name: "« (4 fois) » et « x 4 » en fin de ligne", text: "3min @ 264W, 2min @ 156W (4 fois)\n3min @ 264W, 2min @ 156W x 4", blocks: 16, total: 2400 },
  { name: "« 3 tours : »", text: "3 tours : 4min @ 280W, 2min @ 140W", blocks: 6, total: 1080, names: ["Effort 1/3", "Récup 1/3"] },
  { name: "100 répétitions", text: "100x 10sec @ 500W, 20sec @ 100W", blocks: 200, total: 3000 },
  { name: "secondes seules, tabulations, w minuscule", text: "45s @ 400W\n\t15s\t@\t100w", blocks: 2, total: 60 },
  { name: "retours à la ligne perdus au copier-coller (réponse ChatGPT)", text: "10min @ 200W 4x 3min @ 215W, 1min @ 150W 10min @ 120W", blocks: 10, total: 2160, first: [[600, 200, 200, null], [180, 215, 215, null], [60, 150, 150, null]], noWarn: true },
  { name: "retours à la ligne perdus, avec noms, FTP et total", text: IA_OK.replace(/\n/g, " "), blocks: 10, total: 2100, names: ["Échauffement", "Effort 1/4"], noWarn: true },
  { name: "retours à la ligne perdus, en % de FTP", text: "10min @ 55-75% FTP 3x 8min @ 105%, 4min @ 50% 10min @ 50%", ftp: 300, blocks: 8, total: 3360 },
  { name: "retours à la ligne perdus, nom avec chiffre", text: "Bloc 1: 5min @ 200W Z2: 20min @ 180W", blocks: 2, total: 1500, names: ["Bloc 1", "Z2"] },
  { name: "« 200W pendant 10min » n'est pas découpé à tort", text: "200W pendant 10min\n5min @ 90rpm 250W", blocks: 2, total: 900 },
  // Séance signalée par un testeur (copiée telle quelle), et sa réécriture par une IA.
  { name: "séance réelle : easy / full rest, « 4 sets of 6min : », FTP déduite, cadence globale", text: "Warm-up :\n8min from 100 to 187W\n30sec @ 187W / 30sec easy\n30sec @ 205W / 30sec easy\n-Rest 2min-\n\n4 sets of 6min :\n3min @ 172W (92% FTP)\n3min @ 181W (97% FTP)\n-2min full rest-\n\nCool down : 4min easy\n\nTotal : ≈ 46min\nNormalement : @RPE8\n\n⚙️ Cadence 85-95 rpm", blocks: 19, total: 2880,
    first: [[480, 100, 187, "85-95"], [30, 187, 187, "85-95"], [30, 75, 75, "85-95"], [30, 205, 205, "85-95"], [30, 75, 75, "85-95"], [120, 0, 0, null], [180, 172, 172, "85-95"], [180, 181, 181, "85-95"], [120, 0, 0, null]],
    names: [undefined, undefined, "Récup", undefined, "Récup", "Repos", "Effort 1/4", "Effort 1/4", "Repos 1/4"], warn: /FTP déduite de ta séance : 187 W/ },
  { name: "réécriture IA en % sans FTP : rien d'inventé, on demande la FTP", text: "8min from 100 to 187W\n30sec @ 187W, 30sec easy\n30sec @ 205W, 30sec easy\n2min full rest\n4x 3min @ 92%, 3min @ 97%, 2min full rest\n4min easy\nTotal: 46min", blocks: 0, total: 0, warn: /indique ta FTP/ },
  { name: "réécriture IA en % avec la FTP : séance complète", text: "8min from 100 to 187W\n30sec @ 187W, 30sec easy\n30sec @ 205W, 30sec easy\n2min full rest\n4x 3min @ 92%, 3min @ 97%, 2min full rest\n4min easy\nTotal: 46min", ftp: 187, blocks: 19, total: 2880 },
  { name: "« 2min récup » et « 5min repos » sans watts deviennent des blocs faciles", text: "4x 3min @ 264W, 2min récup\n5min repos", ftp: 300, blocks: 9, total: 1500, first: [[180, 264, 264, null], [120, 120, 120, null]], names: ["Effort 1/4", "Récup 1/4"] },
  { name: "« Cadence : 90 rpm » s'applique aux blocs sans cadence", text: "Cadence : 90 rpm\n10min @ 200W\n5min @ 100rpm, 250W", blocks: 2, total: 900, first: [[600, 200, 200, 90], [300, 250, 250, 100]] },
  { name: "« Total : ≈ » tolère un petit écart", text: "40min @ 200W\nTotal : ≈ 42min", blocks: 1, total: 2400, noWarn: true },
  { name: "sortie du nouveau guide IA (watts partout, repos à 0 W, cadence sur chaque effort)", text: "Échauffement: 8min from 100 to 187W @ 85-95rpm\n30sec @ 187W @ 85-95rpm, 30sec @ 75W\n30sec @ 205W @ 85-95rpm, 30sec @ 75W\nRepos: 2min @ 0W\n4x 3min @ 172W @ 85-95rpm, 3min @ 181W @ 85-95rpm, 2min @ 0W\nRetour au calme: 4min @ 75W\nTotal: 46min", blocks: 19, total: 2880,
    first: [[480, 100, 187, "85-95"], [30, 187, 187, "85-95"], [30, 75, 75, null], [30, 205, 205, "85-95"], [30, 75, 75, null], [120, 0, 0, null], [180, 172, 172, "85-95"], [180, 181, 181, "85-95"], [120, 0, 0, null]], names: [undefined, undefined, undefined, undefined, undefined, "Repos"] },
  { name: "série « 4x 6min : » sans ligne vide : s'arrête au retour au calme", text: "4x 6min :\n3min @ 172W\n3min @ 181W\nCool down: 4min @ 100W", blocks: 9, total: 1680, names: ["Effort 1/4", "Effort 1/4"] },
  { name: "série « 4 sets : » sans durée, lignes simples, puis bloc long", text: "4 sets :\n3min @ 172W\n2min easy\n10min @ 120W", ftp: 187, blocks: 9, total: 1800, first: [[180, 172, 172, null], [120, 75, 75, null]] },
  { name: "série : une récup plus longue que l'effort reste dans la série", text: "3x :\n30sec @ 400W\n4min30sec easy\n\n10min @ 150W", ftp: 300, blocks: 7, total: 1500, names: ["Sprint 1/3", "Récup 1/3"] },
  { name: "série à 4 lignes avec FTP et retour au calme nommé", text: "5 sets:\n1min @ 350W\n1min easy\n2min @ 300W\n2min easy\n\nCool down: 10min easy\nFTP: 280W", blocks: 21, total: 2400 },
  { name: "deux efforts proches dans une série : pas de « Récup »", text: "4x 3min @ 172W, 3min @ 181W, 2min @ 0W", blocks: 12, total: 1920, names: ["Effort 1/4", "Effort 1/4", "Récup 1/4"] },
  { name: "« easy » sans FTP : watts estimés et signalés", text: "6x 30sec @ 400W, 30sec easy", blocks: 12, total: 360, warn: /estimés à ~160 W/ },
  { name: "mots « offset » / « interest » ne sont pas des repos", text: "5min @ 200W\n2min offset 150W\n3min interest 150W", blocks: 3, total: 600, first: [[300, 200, 200, null], [120, 150, 150, null], [180, 150, 150, null]] },
  { name: "effort sous la FTP reste nommé Effort", text: "4x 3min @ 264W, 2min @ 156W\nFTP: 300W", blocks: 8, total: 1200, names: ["Effort 1/4", "Récup 1/4"] }
];

let app;
before(async () => { app = await openApp(); });
after(async () => { await app.browser.close(); });

for (const c of CASES) {
  test(c.name, async () => {
    const r = await read(app.page, c.text, c.ftp);
    const show = `\n${r.blocks.map(b => `  ${b.name} ${b.dur}s ${b.a}→${b.b}W rpm=${b.rpm}`).join("\n")}\n  avertissements: ${JSON.stringify(r.warnings)}`;
    assert.equal(r.blocks.length, c.blocks, "nombre de blocs" + show);
    assert.equal(r.total, c.total, "durée totale (s)" + show);
    (c.first || []).forEach(([dur, a, b, rpm], i) => assert.deepEqual([r.blocks[i].dur, r.blocks[i].a, r.blocks[i].b, r.blocks[i].rpm], [dur, a, b, rpm], `bloc ${i + 1}` + show));
    (c.names || []).forEach((n, i) => n !== undefined && assert.equal(r.blocks[i].name, n, `nom du bloc ${i + 1}` + show));
    if (c.warn) assert.ok(r.warnings.some(w => c.warn.test(w)), "avertissement attendu" + show);
    if (c.noWarn) assert.deepEqual(r.warnings, [], "aucun avertissement" + show);
  });
}

test("aucune erreur JavaScript au chargement", () => assert.deepEqual(app.errors, []));
