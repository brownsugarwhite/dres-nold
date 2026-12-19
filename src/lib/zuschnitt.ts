/**
 * Bilder selbst zuschneiden (19. Dezember 2026).
 *
 * Die Redaktion speichert neben einem Bild, welchen Ausschnitt die Seite
 * davon zeigen soll — als Anteile des Originals von 0 bis 1, damit es auf
 * die Größe der Datei nicht ankommt:
 *
 *   "bild": "/bilder/bereiche/img-4222.jpg",
 *   "bild_ausschnitt": { "links": 0.1, "oben": 0.05, "breite": 0.8, "hoehe": 0.6, "format": 1.7778 }
 *
 * `format` ist das Seitenverhältnis des Ausschnitts in Bildpunkten
 * (Breite durch Höhe, 1,7778 = 16 : 9). Das Original bleibt unverändert;
 * der Ausschnitt lässt sich jederzeit neu wählen.
 *
 * Beim Bauen schneidet scripts/bilder-varianten.mjs jedes Bild mit
 * Ausschnitt für die Plätze zu, an denen es steht, und verkleinert es
 * dabei (aus 5 MB großen Handyfotos werden so einige hundert KB). Die
 * Komponenten holen sich die Adresse dieser Datei über
 * `zugeschnitten()` (lib/bilder.ts). **Ohne Ausschnitt bleibt alles wie
 * bisher:** Das Original steht im Rahmen und wird mittig beschnitten
 * (`object-fit: cover`) — genau das, was die Redaktion als Ausgangslage
 * zeigt (`mittig`).
 *
 * Diese Datei ist die eine Stelle für Plätze, Formate und Dateinamen.
 * Skript, Komponenten und Redaktion teilen sie — ändert sich ein Format
 * der Gestaltung, wird es hier nachgezogen.
 */

export interface Ausschnitt {
  /** Linke Kante, Anteil der Bildbreite */
  links: number;
  /** Obere Kante, Anteil der Bildhöhe */
  oben: number;
  /** Anteil der Bildbreite */
  breite: number;
  /** Anteil der Bildhöhe */
  hoehe: number;
  /** Seitenverhältnis des Ausschnitts in Bildpunkten (Breite : Höhe) */
  format: number;
}

/**
 * Die Plätze auf der Seite: welches Format dort steht und wie breit die
 * zugeschnittene Datei wird (etwa doppelt so breit wie gezeigt, für
 * hochauflösende Bildschirme). `format: 0` heißt: das Format des
 * Ausschnitts selbst.
 */
export const PLAETZE = {
  /** Beitragskarte einer Kartenreihe (BeitragKarte.astro) */
  karte: { format: 16 / 9, breite: 600 },
  /** Breite Ankündigungskarte einer eigenen Seite (SeitenTeaser.astro) */
  karteBreit: { format: 16 / 9, breite: 900 },
  /** Titelbild eines Beitrags, höchstens 58 rem breit (Inhaltsseite.astro) */
  titel: { format: 2, breite: 1800 },
  /** Titelbild einer eigenen Seite, höchstens 72 rem breit */
  titelBreit: { format: 2, breite: 2200 },
  /** Bild neben einem Text — im Format des Ausschnitts (Abschnitte.astro) */
  text: { format: 0, breite: 1200 },
  /** Praxisbilder im Band (Galerie.astro) */
  galerie: { format: 3 / 2, breite: 1500 },
  /** Porträt im Team (Team.astro) */
  team: { format: 3 / 4, breite: 820 },
} as const;

export type Platz = keyof typeof PLAETZE;

/** Ein Format, das die Redaktion anbietet. `format: 0` = wie das Foto selbst. */
export interface FormatWahl {
  format: number;
  label: string;
}

/** Was der Zuschneide-Dialog für ein Bildfeld wissen muss */
export interface ZuschnittArt {
  /** Das erste ist die Ausgangslage — so zeigt die Seite das Bild ohne Ausschnitt */
  formate: FormatWahl[];
  /** Eine gestrichelte Linie im Rahmen: was ein zweiter Platz davon zeigt */
  hilfslinie?: { format: number; text: string };
  /** Ein Satz unter dem Bild im Dialog */
  hinweis?: string;
  /** So viele Bildpunkte breit zeigt die Seite den Ausschnitt höchstens.
      Hat er im Original weniger als die Hälfte davon, warnt der Dialog:
      Das Bild würde unscharf. */
  breite: number;
}

/**
 * Die Bildfelder der Redaktion und ihre Formate — dieselben, die die
 * Gestaltung an diesen Plätzen zeigt. Nur das Bild neben einem Text hat
 * kein festes Format; dort wählt die Redaktion es selbst.
 */
export const ZUSCHNITTE = {
  /** Titelbild eines Beitrags oder einer Seite: Karte 16 : 9, auf der Seite 2 : 1 */
  titelbild: {
    formate: [{ format: 16 / 9, label: '16 : 9' }],
    hilfslinie: { format: 2, text: 'Auf der Seite' },
    hinweis: 'Die Karte auf der Startseite zeigt den ganzen Rahmen, die Seite selbst den Streifen zwischen den Linien.',
    breite: PLAETZE.titelBreit.breite,
  },
  /** Bild neben einem Text: Format frei wählbar */
  text: {
    formate: [
      { format: 4 / 3, label: 'Quer 4 : 3' },
      { format: 3 / 2, label: 'Quer 3 : 2' },
      { format: 1, label: 'Quadrat' },
      { format: 3 / 4, label: 'Hoch 3 : 4' },
      { format: 0, label: 'Wie das Foto' },
    ],
    hinweis: 'Bei „So hoch wie der Text" kann die Seite oben und unten oder seitlich noch etwas mehr abschneiden.',
    breite: PLAETZE.text.breite,
  },
  /** Praxisbilder im Band: 3 : 2, auf Handys 4 : 5 */
  galerie: {
    formate: [{ format: 3 / 2, label: '3 : 2' }],
    hilfslinie: { format: 4 / 5, text: 'Auf Handys' },
    hinweis: 'Im Band wandert das Bild beim Durchlaufen leicht hin und her — der Rand des Rahmens ist nicht immer zu sehen.',
    breite: PLAETZE.galerie.breite,
  },
  /** Porträt im Team: hochkant 3 : 4 */
  team: {
    formate: [{ format: 3 / 4, label: 'Hoch 3 : 4' }],
    hinweis: 'Am besten mit etwas Luft über dem Kopf und bis zur Brust.',
    breite: PLAETZE.team.breite,
  },
} satisfies Record<string, ZuschnittArt>;

/**
 * Der größte Ausschnitt im gewünschten Format, mittig im Bild — das,
 * was `object-fit: cover` zeigt. `bildFormat` ist das Seitenverhältnis
 * des ganzen Fotos.
 */
export function mittig(bildFormat: number, format: number): Ausschnitt {
  const f = format || bildFormat;
  if (f >= bildFormat) {
    /* flacher als das Foto: volle Breite, oben und unten weniger */
    const hoehe = bildFormat / f;
    return { links: 0, oben: (1 - hoehe) / 2, breite: 1, hoehe, format: f };
  }
  const breite = f / bildFormat;
  return { links: (1 - breite) / 2, oben: 0, breite, hoehe: 1, format: f };
}

/**
 * Derselbe Ausschnitt für einen Platz mit anderem Format: gleiche Mitte,
 * und so viel wie möglich davon. Ein flacherer Platz verliert oben und
 * unten, ein schmalerer an den Seiten — wie die gestrichelte Hilfslinie
 * im Dialog. Karte (16 : 9) und Titelbild (2 : 1) bleiben so gleich
 * breit und mittig übereinander; davon lebt der Morph zwischen beiden
 * (styles/uebergaenge.css, „Das Bild der Neuigkeiten wandert wirklich").
 */
export function fuerFormat(a: Ausschnitt, format: number): Ausschnitt {
  if (!format || Math.abs(format - a.format) < 0.001) return a;
  if (format > a.format) {
    const hoehe = (a.hoehe * a.format) / format;
    return { ...a, oben: a.oben + (a.hoehe - hoehe) / 2, hoehe, format };
  }
  const breite = (a.breite * format) / a.format;
  return { ...a, links: a.links + (a.breite - breite) / 2, breite, format };
}

/** Auf vier Stellen — so steht der Ausschnitt in den Inhaltsdateien */
export function gerundet(a: Ausschnitt): Ausschnitt {
  const r = (n: number) => Math.round(n * 10000) / 10000;
  return { links: r(a.links), oben: r(a.oben), breite: r(a.breite), hoehe: r(a.hoehe), format: r(a.format) };
}

/** Kurze Prüfsumme (FNV-1a) — macht den Dateinamen eindeutig */
function pruefsumme(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/**
 * Die zugeschnittene Datei eines Bildes für einen Platz — Adresse und
 * Maße. `null`, wenn kein Ausschnitt gewählt ist.
 *
 * Die Dateien liegen unter /bilder/zuschnitt/ (in .gitignore, entstehen
 * bei jedem Build neu). Im Namen steckt eine Prüfsumme über Bild,
 * Ausschnitt und Platz: Ein neuer Ausschnitt ist eine neue Datei, und
 * kein Browser zeigt aus seinem Zwischenspeicher den alten.
 *
 * JPEG bleibt JPEG. PNG und WebP werden WebP — das hält Transparenz und
 * ist bei Fotos ein Bruchteil eines PNG.
 */
export function zuschnittBild(bild: string | undefined, a: Ausschnitt | undefined | null, platz: Platz):
  { src: string; breite: number; hoehe: number; ausschnitt: Ausschnitt } | null {
  if (!bild || !a) return null;
  const m = /^(.*\/)?([^/]+?)\.(jpe?g|png|webp)$/i.exec(bild);
  if (!m) return null;
  const p = PLAETZE[platz];
  const format = p.format || a.format;
  const ausschnitt = gerundet(fuerFormat(a, format));
  const endung = /^jpe?g$/i.test(m[3]) ? 'jpg' : 'webp';
  const schluessel = pruefsumme(`${bild}|${JSON.stringify(ausschnitt)}|${p.breite}`);
  return {
    src: `/bilder/zuschnitt/${m[2]}-${schluessel}-${p.breite}.${endung}`,
    breite: p.breite,
    hoehe: Math.round(p.breite / format),
    ausschnitt,
  };
}
