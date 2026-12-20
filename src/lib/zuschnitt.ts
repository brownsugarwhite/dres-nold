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
 * Beim Bauen bereitet scripts/bilder-varianten.mjs jedes Foto für jeden
 * Platz auf, an dem es steht — eine eigene Datei unter /bilder/varianten/,
 * so groß, wie der Platz es braucht, und als WebP (Dezember 2026; aus
 * einem 5,7 MB großen Handyfoto werden so gut 100 KB):
 *
 *   mit Ausschnitt    genau dieser Ausschnitt im Format des Platzes
 *   ohne Ausschnitt   das ganze Foto, nur verkleinert — der Rahmen auf
 *                     der Seite beschneidet es wie bisher mittig
 *                     (`object-fit: cover`), genau so, wie es die
 *                     Redaktion als Ausgangslage zeigt (`mittig`)
 *
 * Die Komponenten holen sich die Adresse über `bildFuer()` (lib/bilder.ts).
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
 * aufbereitete Datei wird (etwa doppelt so breit wie gezeigt, für
 * hochauflösende Bildschirme). `format: 0` heißt: das Format des
 * Ausschnitts selbst — ohne Ausschnitt rechnet das Skript dort mit 4 : 3.
 *
 * `mittig`: Der Rahmen hat immer genau dieses Format und beschneidet mit
 * `cover`. Ohne Ausschnitt schneidet das Skript das Foto dann gleich
 * mittig auf dieses Format zu — Bild für Bild das, was die Seite ohnehin
 * zeigt, nur ohne die abgeschnittenen Ränder in der Datei. Galerie (in
 * voller Höhe, wandert durch den Rahmen), Text (Format oder „so hoch wie
 * der Text") und Team (eigenes Format) bekommen das ganze Foto.
 */
interface PlatzAngaben {
  format: number;
  breite: number;
  mittig: boolean;
  /** Nur die Galerie: Das Bild steht dort in voller Höhe und wandert
      seitlich. Die Fassung bekommt diese Höhe, ihre Breite folgt dem Bild
      (mindestens `breite`, damit auch ein Hochformat den Rahmen füllt). */
  hoehe?: number;
}

export const PLAETZE = {
  /** Beitragskarte einer Kartenreihe (BeitragKarte.astro). Bei ein oder
      zwei Beiträgen ist eine Karte gut 600 px breit — doppelt so viel für
      Retina (19. Dezember 2026; vorher 600, zu weich). Blitzt das
      Kartenbild auf dem iPhone beim Seitenwechsel weiß auf (Safari
      dekodiert große Bilder spät, 27. September 2026), hier zurück auf 600. */
  karte: { format: 16 / 9, breite: 1200, mittig: true },
  /** Breite Ankündigungskarte einer eigenen Seite (SeitenTeaser.astro),
      gut 760 px breit — vorher 900 */
  karteBreit: { format: 16 / 9, breite: 1600, mittig: true },
  /** Titelbild eines Beitrags, höchstens 58 rem breit (Inhaltsseite.astro) */
  titel: { format: 2, breite: 1800, mittig: true },
  /** Titelbild einer eigenen Seite, höchstens 72 rem breit */
  titelBreit: { format: 2, breite: 2200, mittig: true },
  /** Bild neben einem Text — im Format des Ausschnitts (Abschnitte.astro).
      1500 statt der knappen Spaltenbreite mal zwei: Bei „So hoch wie der
      Text" kann der Rahmen höher sein als das Format. */
  text: { format: 0, breite: 1500, mittig: false },
  /** Praxisbilder im Band (Galerie.astro): Rahmen 4 : 3, auf Handys
      quadratisch. Das Bild steht darin in voller Höhe und wandert beim
      Durchlaufen über seine ganze Breite (20. Dezember 2026; vorher fest
      4 : 3, davor 3 : 2). 1125 Bildpunkte hoch — etwa so hoch, wie ein
      Handy mit dreifacher Auflösung den quadratischen Rahmen zeigt.
      `format: 0`: Ein Ausschnitt behält sein Format („Wie das Foto" oder 4 : 3). */
  galerie: { format: 0, breite: 1500, hoehe: 1125, mittig: false },
  /** Porträt im Team (Team.astro) */
  team: { format: 3 / 4, breite: 820, mittig: false },
  /** Bild eines kurzen Abschnitts MIT Ausschnitt (KurzerAbschnitt.astro):
      im Format, das die Redaktion gewählt hat. Ohne Ausschnitt nimmt die
      Karte `karteBreit` — 16 : 9 wie die Ankündigung. */
  kurz: { format: 0, breite: 1600, mittig: false },
  /** Bannerbild über einem eigenen Abschnitt (Banner.astro), über die
      ganze Fensterbreite wie das Gruppenfoto im Team — auf breiten
      Schirmen etwa 5 : 2, auf Handys 1,55 : 1 aus der Mitte */
  banner: { format: 5 / 2, breite: 2400, mittig: true },
} as const satisfies Record<string, PlatzAngaben>;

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
      { format: 16 / 9, label: 'Quer 16 : 9' },
      { format: 1, label: 'Quadrat' },
      { format: 3 / 4, label: 'Hoch 3 : 4' },
      { format: 0, label: 'Wie das Foto' },
    ],
    hinweis: 'Bei „So hoch wie der Text" kann die Seite oben und unten oder seitlich noch etwas mehr abschneiden.',
    breite: PLAETZE.text.breite,
  },
  /** Praxisbilder im Band: in voller Höhe, wandernd — Rahmen 4 : 3, auf Handys quadratisch */
  galerie: {
    formate: [
      { format: 0, label: 'Wie das Foto' },
      { format: 16 / 9, label: 'Quer 16 : 9' },
      { format: 4 / 3, label: 'Quer 4 : 3' },
    ],
    hinweis: 'Im Band steht das Bild in voller Höhe und wandert beim Durchlaufen von seiner rechten bis zur linken Kante '
      + 'durch den Rahmen (4 : 3, auf Handys quadratisch). Je breiter der Ausschnitt, desto mehr Bewegung — '
      + 'bei 4 : 3 steht es auf großen Bildschirmen fast still.',
    breite: PLAETZE.galerie.breite,
  },
  /** Bild eines kurzen Abschnitts — die Karte der Ankündigung, aber im
      Format frei wählbar (Florian, 20. Dezember 2026); ohne Ausschnitt
      16 : 9. Breite und Höhe auf der Karte wählt die Redaktion daneben. */
  karte: {
    formate: [
      { format: 16 / 9, label: 'Quer 16 : 9' },
      { format: 4 / 3, label: 'Quer 4 : 3' },
      { format: 3 / 2, label: 'Quer 3 : 2' },
      { format: 1, label: 'Quadrat' },
      { format: 3 / 4, label: 'Hoch 3 : 4' },
      { format: 0, label: 'Wie das Foto' },
    ],
    hinweis: 'Die Karte zeigt den ganzen Rahmen, so breit wie unter „Breite des Bildes" gewählt. Ein hohes Format macht die Karte höher; '
      + 'bei „So hoch wie der Text" kann die Seite links und rechts noch etwas mehr abschneiden.',
    breite: PLAETZE.karteBreit.breite,
  },
  /** Bannerbild über einem eigenen Abschnitt: breit, auf Handys der mittlere Teil */
  banner: {
    formate: [{ format: 5 / 2, label: 'Banner 5 : 2' }],
    hilfslinie: { format: 1.55, text: 'Auf Handys' },
    hinweis: 'Sehr breite Bildschirme zeigen oben und unten etwas weniger, Handys den Teil zwischen den Linien. '
      + 'Steht die Überschrift im Bild, steht sie unten links — dort sollte das Foto ruhig sein.',
    breite: PLAETZE.banner.breite,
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
 * Stand der Aufbereitung. Ändert sich, WIE das Skript die Dateien macht
 * (Qualität, Zuschnitt ohne Ausschnitt …), hier hochzählen: Dann haben
 * alle Dateien neue Namen, das Skript erzeugt sie neu, und kein Browser
 * zeigt aus seinem Zwischenspeicher die alten.
 */
export const AUFBEREITUNG = 2;

/** Der Name einer aufbereiteten Datei: Name des Fotos, Prüfsumme, Breite */
function variantenPfad(bild: string, schluessel: string, breite: number): string | null {
  const m = /^(.*\/)?([^/]+?)\.(jpe?g|png|webp)$/i.exec(bild);
  return m ? `/bilder/varianten/${m[2]}-${pruefsumme(`${schluessel}|${AUFBEREITUNG}`)}-${breite}.webp` : null;
}

/**
 * Die zugeschnittene Datei eines Bildes für einen Platz — Adresse und
 * Maße. `null`, wenn kein Ausschnitt gewählt ist.
 *
 * Im Namen steckt eine Prüfsumme über Bild, Ausschnitt und Platz: Ein
 * neuer Ausschnitt ist eine neue Datei, und kein Browser zeigt aus seinem
 * Zwischenspeicher den alten.
 */
export function zuschnittBild(bild: string | undefined, a: Ausschnitt | undefined | null, platz: Platz):
  { src: string; breite: number; hoehe: number; ausschnitt: Ausschnitt } | null {
  if (!bild || !a) return null;
  const p: PlatzAngaben = PLAETZE[platz];
  const format = p.format || a.format;
  const ausschnitt = gerundet(fuerFormat(a, format));
  /* Mit fester Höhe (Galerie) folgt die Breite dem Format des Ausschnitts */
  const breite = p.hoehe ? Math.round(Math.max(p.breite, p.hoehe * format)) : p.breite;
  const src = variantenPfad(bild, `${bild}|${JSON.stringify(ausschnitt)}|${breite}`, breite);
  return src ? { src, breite, hoehe: Math.round(breite / format), ausschnitt } : null;
}

/**
 * Die aufbereitete Datei eines Bildes OHNE Ausschnitt: das ganze Foto,
 * verkleinert. Wie groß genau, rechnet das Skript aus dem Foto selbst
 * (`ganzBreite`); die Komponente braucht nur die Adresse.
 */
export function ganzesBild(bild: string | undefined, platz: Platz): { src: string } | null {
  if (!bild) return null;
  const p: PlatzAngaben = PLAETZE[platz];
  /* Die Höhe gehört zum Schlüssel: Ändert sie sich, entsteht eine neue Datei */
  const schluessel = `${bild}|ganz|${platz}|${p.breite}${p.hoehe ? `|${p.hoehe}` : ''}`;
  const src = variantenPfad(bild, schluessel, p.breite);
  return src ? { src } : null;
}

/**
 * Wie breit das ganze Foto für einen Platz sein muss. Der Rahmen
 * beschneidet mit `cover`: Ist das Foto flacher als der Rahmen, füllt es
 * ihn mit der Höhe und braucht entsprechend mehr Breite. Vergrößert wird
 * nie (`bildBreite` ist die Breite des Originals).
 */
export function ganzBreite(bildBreite: number, bildFormat: number, platz: Platz): number {
  const p: PlatzAngaben = PLAETZE[platz];
  /* Feste Höhe (Galerie): so breit, wie das Bild bei dieser Höhe ist */
  if (p.hoehe) return Math.min(bildBreite, Math.round(Math.max(p.breite, p.hoehe * bildFormat)));
  const rahmen = p.format || 4 / 3;
  return Math.min(bildBreite, Math.round(p.breite * Math.max(1, bildFormat / rahmen)));
}

/** Mit Ausschnitt der Zuschnitt, sonst das ganze Foto — die Datei für einen Platz */
export function bildVariante(bild: string | undefined, a: Ausschnitt | undefined | null, platz: Platz):
  { src: string; zuschnitt: { breite: number; hoehe: number } | null } | null {
  const z = zuschnittBild(bild, a, platz);
  if (z) return { src: z.src, zuschnitt: { breite: z.breite, hoehe: z.hoehe } };
  const g = ganzesBild(bild, platz);
  return g ? { src: g.src, zuschnitt: null } : null;
}
