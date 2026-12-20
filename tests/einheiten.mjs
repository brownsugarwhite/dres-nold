/*
  Einzeltests für die Bausteine ohne Browser: Textprüfung, Erkennung
  hochgeladener Dateien, Menümodell, Wiederholbarkeit des Umzugs.

    node tests/einheiten.mjs

  Die TypeScript-Dateien werden dafür mit esbuild (kommt mit Astro/Vite)
  zu einem Bündel zusammengefasst und dann geladen.
*/
import { build } from 'esbuild';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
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
      export * from './src/lib/hinweis.ts';
      export { pfad as pfadSchema, pruefen, zusatzregeln, zusammenhangPruefen } from './src/content/schema.ts';
      export { anfangPasst, ENDUNGEN, erlaubteEndungen, nameBereinigen, svgPruefen, onRequestPost as hochladen } from './functions/api/hochladen.ts';
      export { githubFehler } from './src/server/github.ts';
      export { bildPfadErlaubt, onRequestGet as bildLesen } from './functions/api/bild.ts';
      export { pfadFuerPruefung, istGeschuetzt, onRequest as zugangsschutz } from './functions/_middleware.ts';
      export { ohneAnmeldung } from './src/server/access.ts';
      export { onRequestPost as speichern } from './functions/api/save.ts';
      export { onRequestGet as alles } from './functions/api/alles.ts';
      export { onRequestGet as dateienListe } from './functions/api/dateien.ts';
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

/* ---- Sicherheitsprüfung vor der Übergabe (Dezember 2026) ---- */

test('Zugangsschutz: jede Schreibweise von /api und /admin ist geschützt, nur das Kontaktformular nicht', () => {
  const geschuetzt = (pfad) => m.istGeschuetzt(m.pfadFuerPruefung('https://dres-nold.de' + pfad));
  for (const pfad of ['/api/alles', '/api/ALLES', '/API/Save', '/Api/hochladen/', '/api/dateien', '/api/bild', '/api/inhalt',
    '/api/neu-erfunden', '/%61pi/save', '/api%2Fsave', '//api/save', '/admin', '/ADMIN/', '/admin/anleitung/']) {
    assert.ok(geschuetzt(pfad), pfad);
  }
  for (const pfad of ['/', '/api/kontakt', '/API/Kontakt/', '/leistungen/implantate/', '/apis', '/administration', '/bilder/x.jpg']) {
    assert.ok(!geschuetzt(pfad), pfad);
  }
});

test('Zugangsschutz: ohne Anmeldung und von fremden Seiten kommt nichts durch', async () => {
  const durch = async (url, optionen = {}, env = { ACCESS_TEAM: 'dres-nold', ACCESS_AUD: 'x' }) => {
    let weiter = false;
    const next = async () => { weiter = true; return new Response('ok'); };
    const antwort = await m.zugangsschutz({ request: new Request(url, optionen), env, data: {}, next });
    return weiter ? 'durch' : antwort.status;
  };
  assert.equal(await durch('https://dres-nold.de/api/ALLES'), 401);
  assert.equal(await durch('https://dres-nold.de/api/SAVE', { method: 'POST', headers: { Origin: 'https://dres-nold.de' } }), 401);
  assert.equal(await durch('https://dres-nold.de/api/save', { method: 'POST', headers: { Origin: 'https://boese.example' } }), 403);
  assert.equal(await durch('https://dres-nold.de/api/hochladen', { method: 'POST' }), 403, 'ohne Origin');
  assert.equal(await durch('https://dres-nold.de/api/kontakt', { method: 'POST' }), 'durch');
  assert.equal(await durch('https://dres-nold.de/leistungen/implantate/'), 'durch');
  assert.equal(await durch('http://localhost:8788/api/alles', {}, { ENTWICKLUNG: '1' }), 'durch', 'lokal mit .dev.vars');
  assert.equal(await durch('http://127.0.0.1:8788/api/alles', {}, { ENTWICKLUNG: '1' }), 401, 'nur „localhost"');
});

test('Geschützte Schnittstellen antworten ohne geprüfte Person nicht', async () => {
  assert.equal(m.ohneAnmeldung({ person: 'praxis@example.de' }), null);
  assert.equal(m.ohneAnmeldung({ person: '' }).status, 401);
  const lesen = () => new Request('https://dres-nold.de/api/x?ordner=team&pfad=/bilder/a.jpg');
  const schreiben = () => new Request('https://dres-nold.de/api/x', { method: 'POST', body: '{}' });
  for (const [name, aufruf] of Object.entries({
    alles: () => m.alles({ env: {}, data: {} }),
    dateien: () => m.dateienListe({ request: lesen(), env: {}, data: {} }),
    bild: () => m.bildLesen({ request: lesen(), env: {}, data: {} }),
    save: () => m.speichern({ request: schreiben(), env: {}, data: {} }),
    hochladen: () => m.hochladen({ request: schreiben(), env: {}, data: {} }),
  })) {
    assert.equal((await aufruf()).status, 401, name);
  }
});

test('Speichern: der Stand muss eine Commit-Prüfsumme sein', async () => {
  for (const basis of ['main', '../../../../user/repos?', 'a'.repeat(40) + '/x', 42]) {
    const request = new Request('https://dres-nold.de/api/save', {
      method: 'POST',
      body: JSON.stringify({ basis, aenderungen: [{ datei: 'hinweis', daten: {} }] }),
    });
    assert.equal((await m.speichern({ request, env: {}, data: { person: 'p' } })).status, 400, String(basis));
  }
});

test('SVG: Skripte und fremde Adressen werden auch getarnt erkannt', () => {
  const S = (inhalt) => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">${inhalt}</svg>`;
  const mitVorsilbe = (inhalt) => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:s="http://www.w3.org/2000/svg">${inhalt}</svg>`;
  const boese = {
    'Skript': S('<script>alert(1)</script>'),
    'Skript mit Vorsilbe': mitVorsilbe('<s:script>alert(1)</s:script>'),
    'HTML mit Vorsilbe': mitVorsilbe('<s:foreignObject/>'),
    'onload': '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>',
    'javascript: als Zeichenreferenz': S('<a href="&#106;avascript:alert(1)"><text>x</text></a>'),
    'javascript: mit Tabulator': S('<a href="java&#9;script:alert(1)"><text>x</text></a>'),
    'fremder Server als Zeichenreferenz': S('<image href="&#104;ttps://example.com/x.png"/>'),
    'fremder Server ohne https:': S('<image href="&#x2F;&#x2F;example.com/x.png"/>'),
    'set ändert href': S('<a><set attributeName="href" to="https://example.com"/><text>x</text></a>'),
    'set setzt onload': S('<set attributeName="onload" to="alert(1)"/>'),
    'eigene Zeichen-Definition': '<!DOCTYPE svg [<!ENTITY a "javascript:alert(1)">]><svg xmlns="http://www.w3.org/2000/svg"><a href="&a;"/></svg>',
    '@import': S('<style>@import "https://example.com/x.css";</style>'),
  };
  for (const [name, svg] of Object.entries(boese)) assert.ok(m.svgPruefen(svg), name);
  assert.equal(m.svgPruefen(S('<style>.a{fill:#6c1a51}</style><path class="a" d="M0 0h10v10z"/><use href="#x"/>')), null, 'schlichtes Symbol');
});

test('SVG: die vorhandenen Symbole bestehen die Prüfung', async () => {
  for (const ordner of ['public/icons/eigene', 'public/icons/symbole']) {
    const namen = (await readdir(join(WURZEL, ordner)).catch(() => [])).filter((n) => n.endsWith('.svg'));
    for (const name of namen) assert.equal(m.svgPruefen(await readFile(join(WURZEL, ordner, name), 'utf8')), null, `${ordner}/${name}`);
  }
});

test('Redaktionstext: ein Tag ohne schließendes > wird abgewiesen', () => {
  assert.ok(m.richtextPruefen('<p>x</p><img src=x onerror=alert(1)// ').length);
  assert.ok(m.richtextPruefen('<p>x</p><meta http-equiv=refresh content="0;url=https://example.com/" ').length);
  assert.ok(m.richtextPruefen('<p>a < b</p>').length);
  assert.deepEqual(m.richtextPruefen('<p>a &lt; b</p>'), []);
});

test('Verweise und Pfade: „//anderer-server" und „..“ gelten nicht als eigene Seite', () => {
  assert.ok(m.VERWEIS.test('/leistungen/implantate/#ablauf'));
  assert.ok(!m.VERWEIS.test('//example.com/x'));
  assert.ok(m.BILD.test('/bilder/abschnitte/a.webp'));
  assert.ok(!m.BILD.test('//example.com/x.png'));
  for (const gut of ['', '/bilder/team/paul.jpg', '/dokumente/anamnese.v2.pdf']) assert.ok(m.pfadSchema.safeParse(gut).success, gut);
  for (const schlecht of ['//example.com/x.jpg', '/bilder/../../geheim.jpg', '/bilder/..', '/bilder//x.jpg']) {
    assert.ok(!m.pfadSchema.safeParse(schlecht).success, schlecht);
  }
});

/* ---- Eigene Abschnitte: kurzer Abschnitt, Bannerbild; Bildseite der Ankündigung (20. Dezember 2026) ---- */

test('Eigene Bereiche: neue Felder haben Vorgaben, alte Inhalte bleiben gültig', () => {
  const r = m.pruefen('bereiche', { eintraege: [
    { typ: 'abschnitt', id: 'probe-a', titel: 'Probe', abschnitte: [] },
    { typ: 'seite', id: 'probe-s', titel: 'Probe' },
  ] });
  assert.ok(r.ok, r.fehler?.join(' | '));
  const [a, s] = r.daten.eintraege;
  assert.equal(a.form, 'abschnitte');
  assert.equal(a.banner_titel, 'im_bild');
  assert.equal(a.bild_seite, 'links');
  assert.equal(s.titelbild_seite, 'links');
  assert.equal(a.handy_titel, 'ueber_bild', 'kurzer Abschnitt: Überschrift auf Handys über dem Bild');
  assert.equal(s.handy_titel, 'unter_bild', 'Ankündigung: wie bisher unter dem Bild');
  /* Ohne Feld „mittel" wie bei neuen Abschnitten — die Redaktion zeigt dasselbe (`standard`) */
  assert.equal(a.bild_breite, 'mittel');
  assert.equal(a.bild_hoehe, 'format');
});

test('Kurzer Abschnitt: Bildbreite und Bildhöhe nur aus der Auswahl (20. Dezember 2026)', () => {
  const pruefe = (b) => m.pruefen('bereiche', { eintraege: [{ typ: 'abschnitt', id: 'probe', titel: 'Probe', form: 'kurz', abschnitte: [], ...b }] });
  for (const bild_breite of ['schmal', 'mittel', 'breit']) {
    for (const bild_hoehe of ['format', 'voll']) assert.ok(pruefe({ bild_breite, bild_hoehe }).ok, `${bild_breite}/${bild_hoehe}`);
  }
  assert.ok(!pruefe({ bild_breite: 'riesig' }).ok);
  assert.ok(!pruefe({ bild_hoehe: 'halb' }).ok);
});

test('Eigene Bereiche: Bildbeschreibung ist Pflicht — für die Bilder der gewählten Form', () => {
  const fehler = (b) => m.pruefen('bereiche', { eintraege: [{ id: 'probe', titel: 'Probe', abschnitte: [], ...b }] }).fehler?.join(' ') ?? '';
  assert.match(fehler({ typ: 'abschnitt', banner: '/bilder/x.jpg' }), /Bildbeschreibung ist Pflicht/);
  assert.match(fehler({ typ: 'abschnitt', form: 'kurz', bild: '/bilder/x.jpg' }), /Bildbeschreibung ist Pflicht/);
  assert.equal(fehler({ typ: 'abschnitt', form: 'kurz', banner: '/bilder/x.jpg', bild: '/bilder/y.jpg', bild_alt: 'Y' }), '', 'Banner gehört zur anderen Form');
});

test('Kurzer Abschnitt: steht ohne Abschnitte auf der Seite und bringt keine Sprungmarken ins Menü', async () => {
  const daten = Object.fromEntries(
    await Promise.all(['seitenaufbau', 'bereiche', 'leistungen', 'galerie', 'team', 'stellen'].map(async (n) => [n, m.pruefen(n, await json(n)).daten])),
  );
  daten.bereiche.eintraege.push({
    typ: 'abschnitt', id: 'probe-kurz', aktiv: true, titel: 'Probe', kicker: '', form: 'kurz', kurz: '', bild: '', bild_alt: '', bild_seite: 'rechts', ziel: '', mehr: '',
    banner: '', banner_alt: '', banner_titel: 'im_bild',
    abschnitte: [{ art: 'kapitel', id: 'versteckt', titel: 'Versteckt', im_menue: true, text: '', knoepfe_text: '', knoepfe: [] }],
  });
  daten.seitenaufbau.bloecke.push({ id: 'probe-kurz', art: 'bereich', aktiv: true, menue: { titel: 'Probe', symbol: '', unterpunkte: [] }, ziel: '' });
  assert.ok(m.sichtbareBloecke(daten).some((s) => s.block.id === 'probe-kurz'), 'sichtbar');
  const punkt = m.menueBauen(daten).find((p) => p.id === 'probe-kurz');
  assert.ok(punkt, 'im Menü');
  assert.ok(!JSON.stringify(punkt).includes('versteckt'), 'keine Sprungmarke eines nicht gezeigten Abschnitts');
  daten.bereiche.eintraege.at(-1).form = 'abschnitte';
  daten.bereiche.eintraege.at(-1).abschnitte = [];
  assert.ok(!m.sichtbareBloecke(daten).some((s) => s.block.id === 'probe-kurz'), 'ohne Abschnitte und nicht kurz: ausgeblendet wie bisher');
});

test('Bildfassungen: Banner 5 : 2, Karte des kurzen Abschnitts 16 : 9 oder im Format des Ausschnitts', () => {
  const a = { links: 0, oben: 0.1, breite: 1, hoehe: 0.5, format: 2.5 };
  assert.equal(m.zuschnittBild('/bilder/x.jpg', a, 'banner').hoehe, Math.round(2400 / 2.5));
  assert.equal(m.ZUSCHNITTE.banner.formate[0].format, 5 / 2);
  assert.equal(m.ZUSCHNITTE.karte.formate[0].format, 16 / 9, 'ohne Ausschnitt 16 : 9');
  const quadrat = m.zuschnittBild('/bilder/x.jpg', { links: 0.2, oben: 0, breite: 0.5625, hoehe: 1, format: 1 }, 'kurz');
  assert.equal(quadrat.hoehe, quadrat.breite, 'mit Ausschnitt in dessen Format');
});

test('Formate: 16 : 9 ist überall wählbar, wo ein Format wählbar ist', () => {
  for (const [art, z] of Object.entries(m.ZUSCHNITTE)) {
    if (z.formate.length < 2) continue;
    assert.ok(z.formate.some((f) => Math.abs(f.format - 16 / 9) < 0.001), art);
  }
  assert.ok(m.ZUSCHNITTE.karte.formate.length >= 5, 'kurzer Abschnitt: Auswahl wie beim Bild neben einem Text');
});

test('Kurzer Abschnitt: Knöpfe statt Verweis, höchstens drei', () => {
  const basis = { typ: 'abschnitt', id: 'probe', titel: 'Probe', form: 'kurz', abschnitte: [] };
  const r = m.pruefen('bereiche', { eintraege: [{ ...basis, knoepfe: [{ text: 'Termin', ziel: '/#contact' }] }] });
  assert.ok(r.ok, r.fehler?.join(' | '));
  assert.deepEqual(r.daten.eintraege[0].knoepfe, [{ text: 'Termin', ziel: '/#contact' }]);
  const zuViele = Array.from({ length: 4 }, (_, i) => ({ text: `K${i}`, ziel: '/#contact' }));
  assert.ok(!m.pruefen('bereiche', { eintraege: [{ ...basis, knoepfe: zuViele }] }).ok);
});

test.after(() => rm(ordner, { recursive: true, force: true }));

/* ---- Absätze im Redaktionstext (20. Dezember 2026) ---- */

test('Absätze: loser Text nach einer Zwischenüberschrift kommt in einen Absatz, leere Absätze fallen weg', () => {
  /* So stand es im Beitrag „40 Jahre" — der erste Absatz im Flattersatz */
  assert.equal(
    m.absaetzeOrdnen('<p></p><h3>Dank:</h3>Mit ihrer Loyalität …<p></p><p>Danke auch.</p>'),
    '<h3>Dank:</h3><p>Mit ihrer Loyalität …</p><p>Danke auch.</p>',
  );
  assert.equal(m.absaetzeOrdnen('Nur Text mit <strong>Fett</strong>'), '<p>Nur Text mit <strong>Fett</strong></p>');
  assert.equal(m.absaetzeOrdnen('<p>A</p><p><br></p><p>&nbsp;</p><p>B</p>'), '<p>A</p><p>B</p>');
  assert.equal(m.absaetzeOrdnen(''), '');
});

test('Absätze: sauberer Text bleibt, wie er ist — Listen in Listen und Tabellen eingeschlossen', () => {
  const sauber = [
    '<p>Eins</p><h3>Titel</h3><ul><li>a<ul><li>b</li></ul></li><li>c</li></ul><p>Zwei</p>',
    '<table><thead><tr><th>A</th></tr></thead><tbody><tr><td>1</td></tr></tbody></table><p>Danach</p>',
    '<ol><li>x</li></ol><h4>Klein</h4><p><a href="/x/">Verweis</a></p>',
  ];
  for (const html of sauber) assert.equal(m.absaetzeOrdnen(html), html);
});

test('Absätze: alle vorhandenen Redaktionstexte bleiben gültig', async () => {
  for (const datei of ['bereiche', 'leistungen', 'hinweis', 'stellen']) {
    const sammeln = (w, aus = []) => {
      if (typeof w === 'string' && /<(p|h3|ul|ol|table)\b/.test(w)) aus.push(w);
      else if (w && typeof w === 'object') Object.values(w).forEach((x) => sammeln(x, aus));
      return aus;
    };
    for (const html of sammeln(await json(datei))) assert.deepEqual(m.richtextPruefen(m.absaetzeOrdnen(html)), [], datei);
  }
});

/* ---- Hinweis: Knöpfe wie unter jedem Abschnitt (20. Dezember 2026) ---- */

test('Hinweis: Knopfliste geht vor; ohne Liste gilt der eine Knopf der alten Fassung', () => {
  const alt = { mehr_erfahren_text: 'Vertretung', mehr_erfahren_ziel: 'https://example.com' };
  assert.deepEqual(m.hinweisKnoepfe(alt), [{ text: 'Vertretung', ziel: 'https://example.com' }]);
  assert.deepEqual(m.hinweisKnoepfe({ mehr_erfahren_text: '', mehr_erfahren_ziel: '/#contact' }), [{ text: 'Mehr erfahren', ziel: '/#contact' }]);
  assert.deepEqual(m.hinweisKnoepfe({ mehr_erfahren_text: 'X', mehr_erfahren_ziel: '' }), []);
  /* Liste vorhanden — auch leer: der alte Knopf ist dann gelöscht */
  assert.deepEqual(m.hinweisKnoepfe({ ...alt, knoepfe: [] }), []);
  assert.deepEqual(m.hinweisKnoepfe({ ...alt, knoepfe: [{ text: 'A', ziel: '/a/' }] }), [{ text: 'A', ziel: '/a/' }]);
});

test('Hinweis: Schema nimmt alte und neue Fassung, Knöpfe wie überall geprüft', () => {
  const basis = { aktiv: true, titel: 'Urlaub', text: '<p>Zu</p>', von: '2026-08-01', bis: '2026-08-20', einmal_pro_besuch: true };
  assert.ok(m.pruefen('hinweis', { ...basis, mehr_erfahren_text: 'X', mehr_erfahren_ziel: 'https://example.com' }).ok);
  assert.ok(m.pruefen('hinweis', { ...basis, knoepfe: [{ text: 'Vertretung', ziel: 'tel:+4972457171' }] }).ok);
  assert.ok(m.pruefen('hinweis', { ...basis }).ok, 'ohne Knopf');
  assert.ok(!m.pruefen('hinweis', { ...basis, knoepfe: [{ text: 'Ohne Ziel', ziel: '' }] }).ok);
  assert.ok(!m.pruefen('hinweis', { ...basis, knoepfe: [1, 2, 3, 4].map((i) => ({ text: `K${i}`, ziel: '/' })) }).ok, 'höchstens drei');
});
