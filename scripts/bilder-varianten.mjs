/**
 * Bildfassungen — läuft vor jedem Build (`prebuild` in package.json) und
 * vor `npm run dev` (`predev`).
 *
 * Jedes Foto aus der Redaktion bekommt für jeden Platz, an dem es steht,
 * eine eigene Datei unter public/bilder/varianten/ (Dezember 2026):
 *
 *   mit Ausschnitt    genau dieser Ausschnitt im Format des Platzes
 *                     (`bild_ausschnitt`, `titelbild_ausschnitt`,
 *                     `foto_ausschnitt`)
 *   ohne Ausschnitt   das ganze Foto, verkleinert
 *
 * Immer so groß, wie der Platz es auf hochauflösenden Bildschirmen
 * braucht, nie größer als das Original, und als WebP in hoher Qualität
 * (82): Bei Fotos ist das gut ein Drittel kleiner als ein gleich gutes
 * JPEG und ein Bruchteil eines PNG, Transparenz bleibt erhalten. Ein
 * Handyfoto von 5,7 MB wird so zum Titelbild von gut 100 KB.
 *
 * Name, Format und Größe legt src/lib/zuschnitt.ts fest; die Komponenten
 * finden die Datei über dieselbe Rechnung (src/lib/bilder.ts).
 *
 * Für die Karten zählt die Größe auch aus einem zweiten Grund: Safari
 * dekodiert große Bilder asynchron, und beim Erfassen für den
 * Seitenwechsel blitzte das Kartenbild dann für ein Bild weiß auf
 * (Florian, 27. September 2026). Bis Dezember 2026 gab es dafür eigene
 * 600/900er-Varianten neben dem Original — sie sind hierin aufgegangen,
 * die Karten sind jetzt 1200/1600 px breit (scharf auf Retina; siehe
 * PLAETZE in zuschnitt.ts, falls es auf dem iPhone wieder blitzt).
 *
 * Die Dateien stehen in .gitignore und entstehen bei jedem Build neu,
 * aus genau den Bildern, die in src/content/ eingetragen sind. Was nicht
 * mehr gebraucht wird, räumt das Skript weg.
 */
import { readFile, stat, mkdir, readdir, rm, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { build } from 'esbuild';

/** WebP-Qualität: 82 ist bei Fotos vom Original nicht zu unterscheiden.
    Wer sie ändert, zählt AUFBEREITUNG in src/lib/zuschnitt.ts hoch. */
const QUALITAET = 82;

/* `fileURLToPath`, nicht `.pathname`: Das ließe ein Leerzeichen im Pfad
   als `%20` stehen, und keine Datei würde gefunden (20. Dezember 2026) */
const wurzel = fileURLToPath(new URL('..', import.meta.url));
const lesen = async (datei) => JSON.parse(await readFile(path.join(wurzel, 'src/content', datei), 'utf8'));
const bereiche = await lesen('bereiche.json');
const team = await lesen('team.json');
const galerie = await lesen('galerie.json');

/* Die gemeinsame Rechnung aus src/lib/zuschnitt.ts — TypeScript, deshalb
   einmal mit esbuild gebündelt (wie in tests/einheiten.mjs) */
const buendel = path.join(await mkdtemp(path.join(tmpdir(), 'bildfassungen-')), 'zuschnitt.mjs');
await build({
  entryPoints: [path.join(wurzel, 'src/lib/zuschnitt.ts')],
  bundle: true, platform: 'node', format: 'esm', outfile: buendel, logLevel: 'silent',
});
const { PLAETZE, zuschnittBild, ganzesBild, ganzBreite, mittig } = await import(buendel);

/* ---------- Welches Foto steht wo? ---------- */

/** [Bild, Ausschnitt oder undefined, Platz] */
const auftraege = [];
const textbilder = (abschnitte = []) => {
  for (const a of abschnitte) if (a.art === 'text' && a.bild) auftraege.push([a.bild, a.bild_ausschnitt, 'text']);
};
for (const b of bereiche.eintraege) {
  if (b.typ === 'blog') {
    for (const p of b.beitraege ?? []) {
      /* Beide Kartenformen: Steht ein Beitrag allein, ist seine Karte
         breit (Blog.astro) — wie viele eingeschaltet sind, weiß hier
         niemand sicher, eine Datei mehr kostet nichts */
      if (p.bild) {
        auftraege.push([p.bild, p.bild_ausschnitt, 'karte'], [p.bild, p.bild_ausschnitt, 'karteBreit'], [p.bild, p.bild_ausschnitt, 'titel']);
      }
      textbilder(p.abschnitte);
    }
  }
  if (b.typ === 'seite' && b.titelbild) {
    auftraege.push([b.titelbild, b.titelbild_ausschnitt, 'karteBreit'], [b.titelbild, b.titelbild_ausschnitt, 'titelBreit']);
  }
  /* Eigener Abschnitt: die Karte eines kurzen Abschnitts, das Bannerbild */
  if (b.typ === 'abschnitt' && b.bild) auftraege.push([b.bild, b.bild_ausschnitt, b.bild_ausschnitt ? 'kurz' : 'karteBreit']);
  if (b.typ === 'abschnitt' && b.banner) auftraege.push([b.banner, b.banner_ausschnitt, 'banner']);
  textbilder(b.abschnitte);
}
for (const p of team.eintraege) if (p.foto) auftraege.push([p.foto, p.foto_ausschnitt, 'team']);
for (const g of galerie.eintraege) if (g.bild) auftraege.push([g.bild, g.bild_ausschnitt, 'galerie']);

/* ---------- Aufbereiten ---------- */

const ordner = path.join(wurzel, 'public/bilder/varianten');
await mkdir(ordner, { recursive: true });

/** Ist `ausgabe` jünger als `quelle`? Dann bleibt sie, wie sie ist. */
async function aktuell(quelle, ausgabe) {
  try {
    return (await stat(ausgabe)).mtimeMs >= (await stat(quelle)).mtimeMs;
  } catch {
    return false;
  }
}

/* Jedes Original nur einmal öffnen: gedreht, wie es die Kamera meint
   (EXIF), und als rohe Bildpunkte — die Anteile eines Ausschnitts
   beziehen sich auf das Foto, wie es im Browser erscheint. Nach Bild
   sortiert, damit immer nur eines im Speicher liegt (ein Handyfoto sind
   roh gut 70 MB). */
let offen = { bild: '', daten: null };
const oeffnen = async (bild) => {
  if (offen.bild !== bild) offen = { bild, daten: await sharp(path.join(wurzel, 'public', bild)).rotate().raw().toBuffer({ resolveWithObject: true }) };
  return offen.daten;
};
auftraege.sort((a, b) => a[0].localeCompare(b[0]));

const gebraucht = new Set();
const gezaehlt = new Set();
let erzeugt = 0;
let vorher = 0;
let nachher = 0;
for (const [bild, ausschnitt, platz] of auftraege) {
  const z = zuschnittBild(bild, ausschnitt, platz);
  const ziel = z ?? ganzesBild(bild, platz);
  if (!ziel) continue; // SVG oder Unbekanntes: bleibt, wie es ist
  const name = path.basename(ziel.src);
  if (gebraucht.has(name)) continue;
  gebraucht.add(name);
  const quelle = path.join(wurzel, 'public', bild);
  const ausgabe = path.join(ordner, name);
  try { await stat(quelle); } catch { console.warn(`bilder-varianten: ${bild} fehlt`); continue; }

  if (!(await aktuell(quelle, ausgabe))) {
    const { data, info } = await oeffnen(bild);
    let s = sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } });
    /* Fester Rahmen ohne Ausschnitt: gleich mittig auf sein Format */
    const p = PLAETZE[platz];
    const schnitt = z ?? (p.mittig ? { ausschnitt: mittig(info.width / info.height, p.format), breite: p.breite } : null);
    if (schnitt) {
      const a = schnitt.ausschnitt;
      const left = Math.min(info.width - 1, Math.max(0, Math.round(a.links * info.width)));
      const top = Math.min(info.height - 1, Math.max(0, Math.round(a.oben * info.height)));
      const width = Math.max(1, Math.min(info.width - left, Math.round(a.breite * info.width)));
      const height = Math.max(1, Math.min(info.height - top, Math.round(a.hoehe * info.height)));
      /* Nicht größer als der Ausschnitt im Original — vergrößert wird nie */
      const breite = Math.min(schnitt.breite, width);
      s = s.extract({ left, top, width, height }).resize(breite, Math.max(1, Math.round(breite / a.format)), { fit: 'cover' });
    } else {
      s = s.resize({ width: ganzBreite(info.width, info.width / info.height, platz) });
    }
    await s.webp({ quality: QUALITAET, smartSubsample: true, effort: 5 }).toFile(ausgabe);
    erzeugt++;
  }
  if (!gezaehlt.has(bild)) { gezaehlt.add(bild); vorher += (await stat(quelle)).size; }
  nachher += (await stat(ausgabe)).size;
}

/* Was kein Inhalt mehr braucht, kommt weg — sonst wanderten alte
   Fassungen bei jedem lokalen Build mit nach dist/ */
let entfernt = 0;
for (const datei of await readdir(ordner)) {
  if (gebraucht.has(datei)) continue;
  await rm(path.join(ordner, datei));
  entfernt++;
}
/* Der Ordner der ersten Zuschnitte (bis 19. Dezember 2026) */
await rm(path.join(wurzel, 'public/bilder/zuschnitt'), { recursive: true, force: true });

const mb = (n) => `${(n / 1048576).toFixed(1).replace('.', ',')} MB`;
console.log(`bilder-varianten: ${gebraucht.size} Fassungen (${erzeugt} neu${entfernt ? `, ${entfernt} alte entfernt` : ''}) — `
  + `${gezaehlt.size} Originale ${mb(vorher)}, alle Fassungen zusammen ${mb(nachher)}`);
