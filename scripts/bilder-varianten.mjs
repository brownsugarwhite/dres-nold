/**
 * Bildvarianten — läuft vor jedem Build (`prebuild` in package.json) und
 * vor `npm run dev` (`predev`). Zwei Aufgaben:
 *
 * 1. Kleine Varianten für die Karten (September/Oktober 2026)
 *
 *    Die Karten auf der Startseite zeigen die Beitragsbilder rund 340 px
 *    breit; die Originale sind 1 300 px breit und 120 bis 170 KB groß.
 *    Safari dekodiert so große Bilder asynchron — und beim Erfassen für
 *    den Seitenwechsel blitzte das Bild der Karte dann für ein Bild weiß
 *    auf (Florian, 27. September 2026). Die Leistungskacheln mit ihren
 *    kleinen SVG-Symbolen kennen das nicht. Deshalb bekommt jede Karte
 *    eine Variante mit 600 px Breite (rund 30 bis 50 KB), die Safari
 *    synchron dekodiert; die Beitragsseite zeigt weiter das Original.
 *    Titelbilder eigener Seiten bekommen für ihre breite
 *    Ankündigungskarte eine 900er-Variante.
 *
 *    Die Varianten liegen neben dem Original (`name-600.jpg`).
 *
 * 2. Zugeschnittene Bilder (Dezember 2026)
 *
 *    Hat die Redaktion für ein Bild einen Ausschnitt gewählt
 *    (`bild_ausschnitt`, `titelbild_ausschnitt`, `foto_ausschnitt`),
 *    entsteht für jeden Platz, an dem das Bild steht, eine eigene Datei
 *    unter public/bilder/zuschnitt/ — genau im Format des Platzes und
 *    verkleinert. Name, Format und Größe legt src/lib/zuschnitt.ts fest;
 *    die Komponenten finden die Datei über dieselbe Rechnung.
 *
 * Beides steht in .gitignore und entsteht bei jedem Build neu — aus
 * genau den Bildern, die in src/content/ eingetragen sind. Zuschnitte,
 * die niemand mehr braucht, räumt das Skript weg.
 */
import { readFile, stat, mkdir, readdir, rm, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { build } from 'esbuild';

const wurzel = new URL('..', import.meta.url).pathname;
const lesen = async (datei) => JSON.parse(await readFile(path.join(wurzel, 'src/content', datei), 'utf8'));
const inhalt = await lesen('bereiche.json');
const team = await lesen('team.json');
const galerie = await lesen('galerie.json');

/* Die gemeinsame Rechnung aus src/lib/zuschnitt.ts — TypeScript, deshalb
   einmal mit esbuild gebündelt (wie in tests/einheiten.mjs) */
const buendel = path.join(await mkdtemp(path.join(tmpdir(), 'zuschnitt-')), 'zuschnitt.mjs');
await build({
  entryPoints: [path.join(wurzel, 'src/lib/zuschnitt.ts')],
  bundle: true, platform: 'node', format: 'esm', outfile: buendel, logLevel: 'silent',
});
const { zuschnittBild } = await import(buendel);

/* ---------- 1. Kartenvarianten ---------- */

/** [Bild, Breite] je Karte */
const auftraege = inhalt.eintraege.flatMap((b) =>
  b.typ === 'blog' ? (b.beitraege ?? []).map((p) => [p.bild, 600])
    : b.typ === 'seite' ? [[b.titelbild, 900]]
      : [],
);

export function varianteFuer(bild, breite) {
  const m = /^(.*)\.(jpe?g|png)$/i.exec(bild || '');
  return m ? `${m[1]}-${breite}.${m[2]}` : null;
}

/** Ist `ausgabe` jünger als `quelle`? Dann bleibt sie, wie sie ist. */
async function aktuell(quelle, ausgabe) {
  try {
    return (await stat(ausgabe)).mtimeMs >= (await stat(quelle)).mtimeMs;
  } catch {
    return false;
  }
}

let erzeugt = 0;
for (const [bild, breite] of auftraege) {
  const ziel = varianteFuer(bild, breite);
  if (!ziel) continue;
  const quelle = path.join(wurzel, 'public', bild);
  const ausgabe = path.join(wurzel, 'public', ziel);
  try { await stat(quelle); } catch { console.warn(`bilder-varianten: ${bild} fehlt`); continue; }
  if (await aktuell(quelle, ausgabe)) continue;
  await mkdir(path.dirname(ausgabe), { recursive: true });
  const s = sharp(quelle).resize({ width: breite, withoutEnlargement: true });
  if (/\.png$/i.test(ziel)) await s.png({ compressionLevel: 9 }).toFile(ausgabe);
  else await s.jpeg({ quality: 78, mozjpeg: true }).toFile(ausgabe);
  erzeugt++;
}
console.log(`bilder-varianten: ${erzeugt} Variante(n) erzeugt`);

/* ---------- 2. Zuschnitte ---------- */

/** [Bild, Ausschnitt, Platz] — für jeden Platz, an dem das Bild steht */
const zuschnitte = [];
const textbilder = (abschnitte = []) => {
  for (const a of abschnitte) if (a.art === 'text' && a.bild && a.bild_ausschnitt) zuschnitte.push([a.bild, a.bild_ausschnitt, 'text']);
};
for (const b of inhalt.eintraege) {
  if (b.typ === 'blog') {
    for (const p of b.beitraege ?? []) {
      if (p.bild && p.bild_ausschnitt) zuschnitte.push([p.bild, p.bild_ausschnitt, 'karte'], [p.bild, p.bild_ausschnitt, 'titel']);
      textbilder(p.abschnitte);
    }
  }
  if (b.typ === 'seite' && b.titelbild && b.titelbild_ausschnitt) {
    zuschnitte.push([b.titelbild, b.titelbild_ausschnitt, 'karteBreit'], [b.titelbild, b.titelbild_ausschnitt, 'titelBreit']);
  }
  textbilder(b.abschnitte);
}
for (const p of team.eintraege) if (p.foto && p.foto_ausschnitt) zuschnitte.push([p.foto, p.foto_ausschnitt, 'team']);
for (const g of galerie.eintraege) if (g.bild && g.bild_ausschnitt) zuschnitte.push([g.bild, g.bild_ausschnitt, 'galerie']);

const ordner = path.join(wurzel, 'public/bilder/zuschnitt');
await mkdir(ordner, { recursive: true });

/* Jedes Original nur einmal öffnen: gedreht, wie es die Kamera meint
   (EXIF), und als rohe Bildpunkte — die Anteile des Ausschnitts
   beziehen sich auf das Foto, wie es im Browser erscheint. Nach Bild
   sortiert, damit immer nur eines im Speicher liegt (ein Handyfoto sind
   roh gut 70 MB). */
let offen = { bild: '', daten: null };
const oeffnen = async (bild) => {
  if (offen.bild !== bild) offen = { bild, daten: await sharp(path.join(wurzel, 'public', bild)).rotate().raw().toBuffer({ resolveWithObject: true }) };
  return offen.daten;
};
zuschnitte.sort((a, b) => a[0].localeCompare(b[0]));

const gebraucht = new Set();
let zugeschnitten = 0;
for (const [bild, ausschnitt, platz] of zuschnitte) {
  const z = zuschnittBild(bild, ausschnitt, platz);
  if (!z) continue;
  const name = path.basename(z.src);
  gebraucht.add(name);
  const quelle = path.join(wurzel, 'public', bild);
  const ausgabe = path.join(ordner, name);
  try { await stat(quelle); } catch { console.warn(`bilder-varianten: ${bild} fehlt`); continue; }
  if (await aktuell(quelle, ausgabe)) continue;

  const { data, info } = await oeffnen(bild);
  const a = z.ausschnitt;
  const left = Math.min(info.width - 1, Math.max(0, Math.round(a.links * info.width)));
  const top = Math.min(info.height - 1, Math.max(0, Math.round(a.oben * info.height)));
  const width = Math.max(1, Math.min(info.width - left, Math.round(a.breite * info.width)));
  const height = Math.max(1, Math.min(info.height - top, Math.round(a.hoehe * info.height)));
  /* Nicht größer als der Ausschnitt im Original — vergrößert wird nie */
  const breite = Math.min(z.breite, width);
  const hoehe = Math.max(1, Math.round(breite / a.format));
  const s = sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } })
    .extract({ left, top, width, height })
    .resize(breite, hoehe, { fit: 'cover' });
  if (name.endsWith('.jpg')) await s.jpeg({ quality: 80, mozjpeg: true }).toFile(ausgabe);
  else await s.webp({ quality: 82 }).toFile(ausgabe);
  zugeschnitten++;
}

/* Was kein Inhalt mehr braucht, kommt weg — sonst wanderten alte
   Zuschnitte bei jedem lokalen Build mit nach dist/ */
let entfernt = 0;
for (const datei of await readdir(ordner)) {
  if (gebraucht.has(datei)) continue;
  await rm(path.join(ordner, datei));
  entfernt++;
}
console.log(`bilder-varianten: ${zugeschnitten} Zuschnitt(e) erzeugt${entfernt ? `, ${entfernt} alte entfernt` : ''}`);
