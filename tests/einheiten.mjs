/*
  Einzeltests für die Bausteine ohne Browser: Textprüfung, Erkennung
  hochgeladener Dateien, Menümodell, Wiederholbarkeit des Umzugs.

    node tests/einheiten.mjs

  Die TypeScript-Dateien werden dafür mit esbuild (kommt mit Astro/Vite)
  zu einem Bündel zusammengefasst und dann geladen.
*/
import { build } from 'esbuild';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WURZEL } from './hilfen.mjs';

const ordner = await mkdtemp(join(tmpdir(), 'einheiten-'));
const buendel = join(ordner, 'b.mjs');
await build({
  stdin: {
    contents: `
      export * from './src/lib/richtext-pruefen.ts';
      export * from './src/lib/aufbau.ts';
      export * from './src/lib/verweise.ts';
      export * from './src/lib/zuschnitt.ts';
      export { pruefen, zusatzregeln, zusammenhangPruefen } from './src/content/schema.ts';
      export { anfangPasst, ENDUNGEN, erlaubteEndungen, nameBereinigen } from './functions/api/hochladen.ts';
      export { githubFehler } from './src/server/github.ts';
      export { bildPfadErlaubt } from './functions/api/bild.ts';
    `,
    resolveDir: WURZEL,
    loader: 'ts',
  },
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile: buendel,
  logLevel: 'silent',
});
const m = await import(buendel);
const json = async (name) => JSON.parse(await readFile(join(WURZEL, 'src/content', `${name}.json`), 'utf8'));

test('Redaktionstext: Erlaubtes geht durch', () => {
  assert.deepEqual(m.richtextPruefen('<p>Text <a href="/dentosophie/#mundatmung">Link</a></p><ul><li>a</li></ul>'), []);
  assert.deepEqual(m.richtextPruefen('<p><a href="https://example.org/?a=1&amp;b=2">x</a><br></p>'), []);
});

test('Redaktionstext: Verbotenes wird abgewiesen', () => {
  assert.ok(m.richtextPruefen('<script>alert(1)</script>').length);
  assert.ok(m.richtextPruefen('<p onclick="x()">a</p>').length);
  assert.ok(m.richtextPruefen('<a href="javascript:alert(1)">a</a>').length);
  assert.ok(m.richtextPruefen('<img src="https://fremd.de/a.png" alt="">').length);
  assert.ok(m.richtextPruefen('<p style="color:red">a</p>').length);
  assert.ok(m.richtextPruefen("<a href='x'>a</a>").length);
});

test('Alle vorhandenen Inhalte bestehen die Prüfung', async () => {
  for (const name of ['hinweis', 'oeffnungszeiten', 'leistungen', 'team', 'galerie', 'stellen', 'startseite', 'seite', 'seitenaufbau', 'bereiche']) {
    const e = m.pruefen(name, await json(name));
    assert.ok(e.ok, `${name}: ${e.fehler?.join('; ')}`);
    assert.deepEqual(m.zusatzregeln(name, e.daten), [], name);
  }
});

test('Hochladen: Dateianfang muss zur Endung passen', () => {
  const pdf = new TextEncoder().encode('%PDF-1.7 …');
  const zip = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0]);
  const html = new TextEncoder().encode('<html><script>alert(1)</script>');
  assert.ok(m.anfangPasst(m.ENDUNGEN.pdf, pdf));
  assert.ok(!m.anfangPasst(m.ENDUNGEN.pdf, html));
  assert.ok(m.anfangPasst(m.ENDUNGEN.docx, zip));
  assert.ok(!m.anfangPasst(m.ENDUNGEN.txt, html), 'HTML als .txt');
  assert.ok(m.anfangPasst(m.ENDUNGEN.csv, new TextEncoder().encode('a;b;c\n1;2;3')));
  assert.ok(!m.erlaubteEndungen('dokumente').includes('svg'));
  assert.ok(!m.erlaubteEndungen('dokumente').includes('html'));
  assert.ok(!m.erlaubteEndungen('team').includes('pdf'));
  assert.equal(m.nameBereinigen('Frau Müller Foto.JPG'), 'frau-mueller-foto');
});

test('Menü: Sprechstunden vorn, dann die Blöcke in Seitenfolge', async () => {
  const daten = Object.fromEntries(
    await Promise.all(['seitenaufbau', 'bereiche', 'leistungen', 'galerie', 'team', 'stellen'].map(async (n) => [n, m.pruefen(n, await json(n)).daten])),
  );
  const menue = m.menueBauen(daten);
  assert.equal(menue[0].id, 'zeiten');
  const reihe = daten.seitenaufbau.bloecke.filter((b) => b.menue).map((b) => b.id);
  assert.deepEqual(menue.slice(1).map((p) => p.id), reihe.filter((id) => menue.some((p) => p.id === id)));
  const dento = menue.find((p) => p.id === 'dentosophie');
  assert.equal(dento.ziel, '/dentosophie/');
  assert.ok(dento.unterpunkte.some((u) => u.ziel === '/dentosophie/#mundatmung'));
  const leist = menue.find((p) => p.id === 'leistungen');
  assert.ok(leist.unterpunkte.every((u) => u.ziel.startsWith('/#leistungen-')));
  assert.ok(!leist.unterpunkte.some((u) => u.titel === 'Test'), 'ausgeblendete Kategorie');
});

test('Menü: ausgeblendeter Block nimmt seinen Menüpunkt mit', async () => {
  const daten = Object.fromEntries(
    await Promise.all(['seitenaufbau', 'bereiche', 'leistungen', 'galerie', 'team', 'stellen'].map(async (n) => [n, m.pruefen(n, await json(n)).daten])),
  );
  daten.seitenaufbau.bloecke.find((b) => b.id === 'team').aktiv = false;
  assert.ok(!m.menueBauen(daten).some((p) => p.id === 'team'));
});

test('Seitenplan: zu viele Menüpunkte werden gemeldet', async () => {
  const aufbau = m.pruefen('seitenaufbau', await json('seitenaufbau')).daten;
  for (const b of aufbau.bloecke) b.menue ??= { titel: b.id, symbol: '', unterpunkte: [] };
  assert.ok(m.zusatzregeln('seitenaufbau', aufbau).some((f) => f.includes('Platz')));
});

test('Verweise: Art des Ziels', () => {
  assert.equal(m.verweisArt('/dokumente/flyer.pdf'), 'datei');
  assert.equal(m.verweisArt('/dentosophie/#atmen'), 'intern');
  assert.equal(m.verweisArt('https://example.org'), 'extern');
  assert.equal(m.verweisArt('tel:072457171'), 'kontakt');
  assert.match(m.verweiseAufbereiten('<a href="https://x.de">x</a>'), /target="_blank"/);
});

const nah = (a, b, text) => assert.ok(Math.abs(a - b) < 1e-9, `${text}: ${a} ≠ ${b}`);

test('Zuschnitt: „mittig" ist das, was object-fit: cover zeigt', () => {
  /* 4 : 3-Foto in 16 : 9 — volle Breite, oben und unten je ein Achtel weg */
  const a = m.mittig(4 / 3, 16 / 9);
  nah(a.breite, 1, 'Breite');
  nah(a.hoehe, 0.75, 'Höhe');
  nah(a.oben, 0.125, 'oben');
  /* 16 : 9-Foto hochkant 3 : 4 — volle Höhe, mittig */
  const b = m.mittig(16 / 9, 3 / 4);
  nah(b.hoehe, 1, 'Höhe');
  nah(b.links + b.breite / 2, 0.5, 'Mitte');
  /* „Wie das Foto": alles */
  assert.deepEqual(m.mittig(1.5, 0), { links: 0, oben: 0, breite: 1, hoehe: 1, format: 1.5 });
});

test('Zuschnitt: Titelbild 2 : 1 ist der mittlere Streifen der 16 : 9-Karte (Morph)', () => {
  const karte = { links: 0.1, oben: 0.2, breite: 0.6, hoehe: 0.45, format: 16 / 9 };
  const titel = m.fuerFormat(karte, 2);
  nah(titel.links, karte.links, 'gleich weit links');
  nah(titel.breite, karte.breite, 'gleich breit');
  nah(titel.oben + titel.hoehe / 2, karte.oben + karte.hoehe / 2, 'gleiche Mitte');
  nah(titel.hoehe, (karte.hoehe * (16 / 9)) / 2, 'flacher');
  /* Schmaler (Galerie auf Handys, 4 : 5 aus 3 : 2): gleiche Höhe, gleiche Mitte */
  const band = { links: 0, oben: 0.05, breite: 1, hoehe: 0.889, format: 3 / 2 };
  const hoch = m.fuerFormat(band, 4 / 5);
  nah(hoch.hoehe, band.hoehe, 'gleich hoch');
  nah(hoch.links + hoch.breite / 2, 0.5, 'Mitte');
});

test('Bildfassungen: groß genug für den Platz, nie größer als das Original', () => {
  /* Titelbild 2 : 1: ein 4 : 3-Foto füllt den Rahmen mit der Breite */
  assert.equal(m.ganzBreite(5712, 4 / 3, 'titel'), 1800);
  /* ein Panorama 3 : 1 füllt ihn mit der Höhe — braucht mehr Breite */
  assert.equal(m.ganzBreite(6000, 3, 'titel'), 2700);
  /* kleine Fotos werden nicht vergrößert */
  assert.equal(m.ganzBreite(820, 0.75, 'team'), 820);
  assert.equal(m.ganzBreite(500, 1.5, 'karte'), 500);
});

test('Zuschnitt: Dateiname hängt an Bild, Ausschnitt und Platz', () => {
  const a = { links: 0.1, oben: 0.2, breite: 0.6, hoehe: 0.45, format: 1.7778 };
  const karte = m.zuschnittBild('/bilder/bereiche/foto.jpg', a, 'karte');
  assert.match(karte.src, /^\/bilder\/varianten\/foto-[a-z0-9]+-1200\.webp$/);
  assert.equal(karte.hoehe, 675);
  assert.equal(m.zuschnittBild('/bilder/bereiche/foto.jpg', { ...a }, 'karte').src, karte.src, 'gleich bleibt gleich');
  assert.notEqual(m.zuschnittBild('/bilder/bereiche/foto.jpg', { ...a, links: 0.2 }, 'karte').src, karte.src, 'neuer Ausschnitt');
  assert.notEqual(m.zuschnittBild('/bilder/bereiche/foto.jpg', a, 'titel').src, karte.src, 'anderer Platz');
  assert.match(m.zuschnittBild('/bilder/bereiche/bild.png', a, 'titel').src, /-1800\.webp$/, 'immer WebP');
  assert.equal(m.zuschnittBild('/bilder/bereiche/foto.jpg', undefined, 'karte'), null, 'ohne Ausschnitt');
  assert.equal(m.zuschnittBild('/icons/x.svg', a, 'karte'), null, 'SVG nicht');
  /* Bild neben dem Text: im Format des Ausschnitts */
  assert.equal(m.zuschnittBild('/bilder/a.jpg', { links: 0, oben: 0, breite: 0.5, hoehe: 1, format: 0.75 }, 'text').hoehe, 2000);
  /* Ohne Ausschnitt: das ganze Foto, eigene Datei je Platz */
  const ganz = m.bildVariante('/bilder/bereiche/foto.jpg', undefined, 'titel');
  assert.equal(ganz.zuschnitt, null);
  assert.match(ganz.src, /^\/bilder\/varianten\/foto-[a-z0-9]+-1800\.webp$/);
  assert.notEqual(ganz.src, m.bildVariante('/bilder/bereiche/foto.jpg', undefined, 'karte').src);
  assert.notEqual(ganz.src, m.bildVariante('/bilder/bereiche/foto.jpg', a, 'titel').src, 'mit Ausschnitt eine andere Datei');
  assert.equal(m.bildVariante('/bilder/team/platzhalter.svg', undefined, 'team'), null, 'SVG bleibt');
});

test('Zuschnitt: das Schema nimmt Ausschnitte an und weist kaputte ab', async () => {
  const team = await json('team');
  const ausschnitt = { links: 0.1, oben: 0, breite: 0.6, hoehe: 0.8, format: 0.75 };
  team.eintraege[0].foto_ausschnitt = ausschnitt;
  const e = m.pruefen('team', team);
  assert.ok(e.ok, e.fehler?.join('; '));
  assert.deepEqual(e.daten.eintraege[0].foto_ausschnitt, ausschnitt, 'bleibt beim Speichern erhalten');
  team.eintraege[0].foto_ausschnitt = { ...ausschnitt, links: 0.6 };
  assert.ok(!m.pruefen('team', team).ok, 'ragt über den Rand');
  team.eintraege[0].foto_ausschnitt = { ...ausschnitt, breite: 0 };
  assert.ok(!m.pruefen('team', team).ok, 'leer');
  delete team.eintraege[0].foto_ausschnitt;
  assert.ok(!('foto_ausschnitt' in m.pruefen('team', team).daten.eintraege[0]), 'ohne Ausschnitt kein leeres Feld');
});

test('Meldungen: deutsch und verständlich (Dezember 2026)', async () => {
  /* Pflichtfeld ohne eigenen Text: nicht mehr „Too small: expected string …" */
  const team = await json('team');
  team.eintraege[0].name = '';
  const leer = m.pruefen('team', team);
  assert.ok(!leer.ok);
  assert.match(leer.fehler.join(' '), /eintraege\.0\.name: Darf nicht leer sein/);
  const seite = await json('seite');
  seite.praxis.email = 'keine-adresse';
  assert.match(m.pruefen('seite', seite).fehler.join(' '), /Keine gültige E-Mail-Adresse/);
  /* Eigene Texte an Feldern gehen vor */
  const galerie = await json('galerie');
  galerie.eintraege[0].alt = '';
  assert.match(m.pruefen('galerie', galerie).fehler.join(' '), /Bildbeschreibung ist Pflicht/);
  /* GitHub: was los ist, was zu tun ist, das Technische in Klammern */
  const abgelaufen = m.githubFehler(401, 'Lesen des Stands').message;
  assert.match(abgelaufen, /abgelaufen/);
  assert.match(abgelaufen, /Betreuung/);
  assert.match(abgelaufen, /\(Technisch: GitHub antwortete 401 beim Lesen des Stands\.\)$/);
  assert.match(m.githubFehler(0, 'Lesen des Stands').message, /nicht erreichbar/);
  assert.match(m.githubFehler(503, 'Anlegen des Commits').message, /nichts verloren/);
  /* Eingefügter Text aus Word: Abhilfe statt „Element <span> …" */
  const word = m.richtextPruefen('<p><span style="mso-x">Text</span></p>');
  assert.equal(word.length, 1, word.join(' | '));
  assert.match(word[0], /als reinen Text neu einfügen/);
});

test('Vorschau aus dem Repo: nur Bilder, ohne Umwege', () => {
  assert.ok(m.bildPfadErlaubt('/bilder/team/muster.jpg'));
  assert.ok(m.bildPfadErlaubt('/icons/eigene/zahn.svg'));
  assert.ok(!m.bildPfadErlaubt('/bilder/../src/content/team.json'), 'Umweg');
  assert.ok(!m.bildPfadErlaubt('/dokumente/flyer.pdf'), 'kein Bild');
  assert.ok(!m.bildPfadErlaubt('/.env'), 'Zugangsdaten');
  assert.ok(!m.bildPfadErlaubt('bilder/x.jpg'), 'ohne Schrägstrich');
});

test('Umzug ist wiederholbar: ein zweiter Lauf ändert nichts', () => {
  const vorher = execFileSync('git', ['status', '--porcelain', 'src/content'], { cwd: WURZEL }).toString();
  execFileSync('node', ['scripts/umzug-seitenaufbau.mjs'], { cwd: WURZEL });
  const nachher = execFileSync('git', ['status', '--porcelain', 'src/content'], { cwd: WURZEL }).toString();
  assert.equal(nachher, vorher);
});

test.after(() => rm(ordner, { recursive: true, force: true }));
