/**
 * Was die Redaktion zu jedem Teil der Seite zeigt — welche Felder, in
 * welcher Datei, an welcher Stelle.
 *
 * Eine Ansicht besteht aus Teilen; jeder Teil ist ein Formular über
 * einem Stück einer Inhaltsdatei (src/content/*.json). Die Begrüßung etwa
 * hat ihre Texte in startseite.json und ihren Platz im Menü in
 * seitenaufbau.json — in der Redaktion steht beides an einer Stelle.
 *
 * Neue Felder: erst in src/content/schema.ts, dann hier eintragen. Ein
 * Feld, das hier fehlt, sieht die Redaktion nicht (es bleibt beim
 * Speichern aber erhalten). Die Feldarten stehen in felder.ts.
 */
import type { Datei } from '../content/schema';
import { BILDHOEHE, KNOEPFE, SATZ, type Feld, type Eintrag } from './felder';
import { hinweisKnoepfe } from '../lib/hinweis';
import { BLOCKNAMEN } from './ziele';
import { SKIZZEN } from './skizzen';

export type Pfad = (string | number)[];

export interface Teil {
  titel?: string;
  hilfe?: string;
  datei: Datei;
  /** Wo im Inhalt der Datei — wird bei jedem Lesen neu bestimmt, weil sich
      Positionen durch Verschieben ändern */
  pfad: () => Pfad | null;
  felder: Feld[];
  /** Bereitet den Eintrag fürs Formular auf, ohne die Datei zu ändern —
      etwa einen Knopf der alten Fassung als Eintrag der Knopfliste. Gespeichert
      wird nur, was jemand im Formular ändert. */
  einlesen?: (e: Eintrag) => Eintrag;
}

export interface Ansicht {
  titel: string;
  /** Kleine Zeile über dem Titel, z. B. „Eigene Seite" */
  art: string;
  skizze: string;
  /** Wo es online zu sehen ist */
  adresse?: string;
  teile: Teil[];
  /** Darf gelöscht werden (eigene Bereiche, reine Menüpunkte) */
  loeschbar?: boolean;
}

/** Der Ausschnitt der Inhalte, den die Formulare zum Rechnen brauchen */
export interface Inhalte {
  seitenaufbau: { bloecke: { id: string; art: string }[] };
  bereiche: { eintraege: { id: string; typ: string; titel: string; abschnitte?: { titel: string; im_menue: boolean }[] }[] };
  leistungen: { kategorien: { id: string; titel: string; aktiv: boolean }[] };
  /** Wie der Aufklapp-Knopf im Team je Gruppe heißt (Formular „Team") */
  team: { taetigkeiten_titel_aerzte?: string; taetigkeiten_titel_team?: string };
}

/* ---------- Bausteine ---------- */

const SYMBOL_HILFE = 'Am besten eine SVG-Zeichnung in der Hausfarbe, wie die vorhandenen.';

const zeitenListe = (name: string, label: string): Feld => ({
  typ: 'gruppe', name, label,
  felder: [
    { typ: 'text', name: 'titel', label: 'Überschrift' },
    {
      typ: 'eintraege', name: 'zeilen', label: 'Tage', einzahl: 'Tag', titelfeld: 'tag',
      hilfe: 'Ein Tag ohne Zeiten wird auf der Seite ausgeblendet.',
      felder: [
        { typ: 'text', name: 'tag', label: 'Wochentag' },
        { typ: 'text', name: 'vormittag', label: 'Erste Zeitspanne', platzhalter: '8.00 - 12.00 Uhr' },
        { typ: 'text', name: 'nachmittag', label: 'Zweite Zeitspanne', platzhalter: 'leer lassen, wenn es nur eine gibt' },
      ],
      neu: () => ({ tag: '', vormittag: '', nachmittag: '' }),
    },
    { typ: 'text', name: 'zusatz', label: 'Fußnote', platzhalter: '…und nach Vereinbarung' },
  ],
});

const ueberschrift = (mitText = true): Feld[] => [
  { typ: 'text', name: 'titel', label: 'Überschrift' },
  ...(mitText ? [{ typ: 'mehrzeilig', name: 'text', label: 'Einleitung (freiwillig)' } as Feld] : []),
];

const anhaenge: Feld = {
  typ: 'eintraege', name: 'dateien', label: 'Zum Herunterladen', einzahl: 'Datei', geschlecht: 'w', titelfeld: 'titel',
  hilfe: 'Erscheinen am Ende als Liste mit Dateiart und Größe — meist PDFs.',
  felder: [
    { typ: 'datei', name: 'datei', label: 'Datei' },
    { typ: 'text', name: 'titel', label: 'Bezeichnung', platzhalter: 'z. B. „Anamnesebogen"' },
    { typ: 'text', name: 'beschreibung', label: 'Kurzbeschreibung (freiwillig)' },
  ],
  neu: () => ({ datei: '', titel: '', beschreibung: '' }),
};

/** Index eines Eintrags nach Kennung — oder null */
const stelle = (liste: { id: string }[] | undefined, id: string) => {
  const i = liste?.findIndex((e) => e.id === id) ?? -1;
  return i < 0 ? null : i;
};

/* ---------- Der Block im Seitenplan: sichtbar? im Menü? ---------- */

function blockTeil(id: string, inhalte: () => Inhalte, automatisch: () => string[] = () => [], ohneSichtbar = false): Teil {
  return {
    titel: 'Auf der Startseite und im Menü',
    datei: 'seitenaufbau',
    pfad: () => {
      const i = stelle(inhalte().seitenaufbau.bloecke, id);
      return i === null ? null : ['bloecke', i];
    },
    felder: [
      ...(ohneSichtbar ? [] : [{ typ: 'schalter', name: 'aktiv', label: 'Auf der Startseite zeigen', hilfe: 'Aus = der Block ist ausgeblendet, samt Menüpunkt. Nichts geht verloren.' } as Feld]),
      { typ: 'menue', name: 'menue', label: 'Im Menü zeigen', automatisch },
    ],
  };
}

/* ---------- Die festen Teile ---------- */

export const HINWEIS: Ansicht = {
  titel: 'Hinweis beim Öffnen der Seite',
  art: 'Urlaub, Vertretung, Notfall',
  skizze: SKIZZEN.hinweis,
  teile: [{
    datei: 'hinweis', pfad: () => [],
    /* Der eine Knopf der alten Fassung erscheint als Eintrag der Liste (lib/hinweis.ts) */
    einlesen: (e) => ({ ...e, knoepfe: hinweisKnoepfe(e) }),
    felder: [
      { typ: 'schalter', name: 'aktiv', label: 'Hinweis eingeschaltet', hilfe: 'Er erscheint nur im Zeitraum unten — und verschwindet danach von selbst.' },
      { typ: 'text', name: 'titel', label: 'Überschrift' },
      { typ: 'richtext', name: 'text', label: 'Text', ohneBild: true, ohneTabelle: true },
      { typ: 'datum', name: 'von', label: 'Sichtbar ab' },
      { typ: 'datum', name: 'bis', label: 'Sichtbar bis einschließlich' },
      /* Wie unter jedem Abschnitt: anlegen, ändern, löschen (Florian, 20. Dezember 2026) */
      { ...KNOEPFE, label: 'Knöpfe (freiwillig)', hilfe: 'Der erste ist gefüllt, weitere stehen daneben.' } as Feld,
      { typ: 'schalter', name: 'einmal_pro_besuch', label: 'Nur einmal pro Besuch zeigen', hilfe: 'Wurde der Hinweis weggeklickt, bleibt er für diesen Besuch fort.' },
    ],
  }],
};

export const SPRECHSTUNDEN: Ansicht = {
  titel: 'Sprechstunden',
  art: 'Fester Block — fährt über das Logo herein',
  skizze: SKIZZEN.sprechstunden,
  adresse: '/#oz_anchor',
  teile: [
    { titel: 'Überschrift', datei: 'startseite', pfad: () => ['sprechstunden'], felder: ueberschrift() },
    {
      titel: 'Zeiten', datei: 'oeffnungszeiten', pfad: () => [],
      felder: [
        zeitenListe('zahnaerztlich', 'Zahnärztliche Sprechstunde'),
        zeitenListe('kieferorthopaedisch', 'Kieferorthopädische Sprechstunde'),
        zeitenListe('telefonisch', 'Telefonische Erreichbarkeit'),
      ],
    },
    {
      titel: 'Im Menü', hilfe: 'Steht immer vorn — die Karte ist das Erste auf der Seite.',
      datei: 'seitenaufbau', pfad: () => ['sprechstunden', 'menue'],
      felder: [
        { typ: 'text', name: 'titel', label: 'Bezeichnung im Menü', hoechstens: 18 },
        { typ: 'symbol', name: 'symbol', label: 'Symbol' },
      ],
    },
  ],
};

export const ALLGEMEIN: Ansicht = {
  titel: 'Praxisangaben und Suchmaschinen',
  art: 'Gilt für die ganze Seite',
  skizze: SKIZZEN.fuss,
  teile: [
    {
      titel: 'Die Praxis', hilfe: 'Erscheint in der Kopfzeile, im Kontakt und im Fuß.', datei: 'seite', pfad: () => ['praxis'],
      felder: [
        { typ: 'text', name: 'name', label: 'Name' },
        { typ: 'text', name: 'strasse', label: 'Straße' },
        { typ: 'text', name: 'plz', label: 'PLZ' },
        { typ: 'text', name: 'ort', label: 'Ort' },
        { typ: 'text', name: 'telefon', label: 'Telefon' },
        { typ: 'text', name: 'fax', label: 'Fax' },
        { typ: 'text', name: 'email', label: 'E-Mail' },
      ],
    },
    {
      titel: 'Für Suchmaschinen', hilfe: 'So erscheint die Seite bei Google.', datei: 'seite', pfad: () => [],
      felder: [
        { typ: 'text', name: 'titel', label: 'Seitentitel', hoechstens: 70 },
        { typ: 'mehrzeilig', name: 'beschreibung', label: 'Beschreibung', hilfe: 'Unter 160 Zeichen.' },
        { typ: 'bild', name: 'vorschaubild', label: 'Vorschaubild beim Teilen', ordner: 'allgemein' },
      ],
    },
  ],
};

/* ---------- Eingebaute Blöcke ---------- */

function eingebaut(art: string, inhalte: () => Inhalte): Ansicht {
  const name = BLOCKNAMEN[art] ?? art;
  const block = blockTeil(art, inhalte, art === 'leistungen'
    ? () => inhalte().leistungen.kategorien.filter((k) => k.aktiv).map((k) => k.titel)
    : undefined);
  const ansicht = (teile: Teil[], adresse: string): Ansicht => ({ titel: name, art: 'Block der Startseite', skizze: SKIZZEN[art] ?? '', adresse, teile: [...teile, block] });

  switch (art) {
    case 'willkommen':
      return ansicht([{
        titel: 'Begrüßung', datei: 'startseite', pfad: () => ['willkommen'],
        felder: [
          { typ: 'mehrzeilig', name: 'titel', label: 'Überschrift', hilfe: 'Zwei Zeilen: oben die kleine, unten die große („Willkommen in unserer" / „Praxis Dres. Nold").' },
          { typ: 'mehrzeilig', name: 'text', label: 'Kurzer Text daneben' },
        ],
      }], '/#praxis');
    case 'galerie':
      return ansicht([{
        titel: 'Bilder', datei: 'galerie', pfad: () => [],
        felder: [{
          typ: 'eintraege', name: 'eintraege', label: 'Bilder im Band', einzahl: 'Bild', geschlecht: 's', standard: true, titelfeld: 'alt',
          hilfe: 'Laufen endlos von rechts nach links durch.',
          felder: [{ typ: 'bild', name: 'bild', label: 'Bild', ordner: 'galerie', altName: 'alt', zuschnitt: { name: 'bild_ausschnitt', art: 'galerie' } }],
          neu: () => ({ bild: '', alt: '' }),
        }],
      }], '/#galerie');
    case 'leistungen':
      return ansicht([
        { titel: 'Überschrift', datei: 'startseite', pfad: () => ['leistungen'], felder: ueberschrift() },
        {
          titel: 'Leistungen', datei: 'leistungen', pfad: () => [],
          hilfe: 'Jede Leistung hat eine eigene Seite unter dres-nold.de/leistungen/…',
          felder: [
            {
              typ: 'eintraege', name: 'eintraege', label: 'Leistungen', einzahl: 'Leistung', geschlecht: 'w', standard: true, titelfeld: 'titel',
              unterzeile: (e) => {
                const k = inhalte().leistungen.kategorien.find((k) => k.id === e.kategorie);
                return k ? k.titel : '';
              },
              felder: [
                { typ: 'text', name: 'titel', label: 'Titel' },
                { typ: 'auswahl', name: 'kategorie', label: 'Gruppe', optionen: () => inhalte().leistungen.kategorien.map((k) => ({ wert: k.id, label: k.aktiv ? k.titel : `${k.titel} (ausgeblendet)` })) },
                { typ: 'mehrzeilig', name: 'kurz', label: 'Kurztext auf der Kachel', hilfe: 'Ein bis zwei Sätze.' },
                { typ: 'symbol', name: 'icon', label: 'Symbol auf der Kachel', hilfe: SYMBOL_HILFE },
                { typ: 'richtext', name: 'inhalt', label: 'Text der Seite', ordner: 'allgemein' },
                { typ: 'text', name: 'knoepfe_text', label: 'Satz über den Knöpfen (freiwillig)' },
                {
                  typ: 'eintraege', name: 'knoepfe', label: 'Knöpfe unter dem Text', einzahl: 'Knopf', titelfeld: 'text', hoechstens: 3,
                  felder: [{ typ: 'text', name: 'text', label: 'Beschriftung' }, { typ: 'ziel', name: 'ziel', label: 'Führt zu' }],
                  neu: () => ({ text: '', ziel: '' }),
                },
              ],
              neu: () => ({ titel: '', kategorie: inhalte().leistungen.kategorien[0]?.id ?? '', kurz: '', icon: '', inhalt: '', knoepfe_text: '', knoepfe: [] }),
            },
            {
              typ: 'eintraege', name: 'kategorien', label: 'Gruppen', einzahl: 'Gruppe', geschlecht: 'w', standard: true, titelfeld: 'titel',
              hilfe: 'Gliedern die Kacheln und sind die Unterpunkte von „Leistungen" im Menü. Leere Gruppen erscheinen nicht.',
              felder: [
                { typ: 'text', name: 'titel', label: 'Titel' },
                { typ: 'text', name: 'kurz', label: 'Zusatzzeile im Menü', platzhalter: 'z. B. „Vorsorge, Zahnerhalt und Zahnersatz"' },
                { typ: 'richtext', name: 'beschreibung', label: 'Erklärtext über den Kacheln (freiwillig)', ohneBild: true, ohneTabelle: true, klein: true },
              ],
              neu: () => ({ titel: '', kurz: '', beschreibung: '' }),
            },
          ],
        },
      ], '/#leistungen');
    case 'team': {
      /* Wie der Aufklapp-Knopf einer Gruppe heißt — leer: „Tätigkeiten".
         Das Listenfeld jeder Person trägt diesen Namen (Florian,
         19. Dezember 2026: „oder wie der Knopf oben heißt" war unklar). */
      const knopfName = (gruppe: unknown) => {
        const t = inhalte().team;
        return (gruppe === 'aerzte' ? t?.taetigkeiten_titel_aerzte : t?.taetigkeiten_titel_team)?.trim() || 'Tätigkeiten';
      };
      return ansicht([
        { titel: 'Überschrift', datei: 'startseite', pfad: () => ['team'], felder: ueberschrift(false) },
        {
          titel: 'Knopf zum Aufklappen', datei: 'team', pfad: () => [],
          hilfe: 'Unter Name und Funktion steht ein Knopf, hinter dem die Liste einer Person aufklappt. So heißt er — '
            + 'zum Beispiel „Schwerpunkte" bei den Ärztinnen und Ärzten. Leer lassen: „Tätigkeiten".',
          felder: [
            { typ: 'text', name: 'taetigkeiten_titel_aerzte', label: 'Bei Ärztinnen und Ärzten', platzhalter: 'Tätigkeiten' },
            { typ: 'text', name: 'taetigkeiten_titel_team', label: 'Beim Praxisteam', platzhalter: 'Tätigkeiten' },
          ],
        },
        {
          titel: 'Personen', datei: 'team', pfad: () => [],
          felder: [{
            typ: 'eintraege', name: 'eintraege', label: 'Personen', einzahl: 'Person', geschlecht: 'w', standard: true, titelfeld: 'name',
            hilfe: 'Wer ausscheidet: ausschalten statt entfernen — so bleibt das Foto erhalten.',
            unterzeile: (e) => String(e.funktion ?? '').split('\n').map((z) => z.trim()).filter(Boolean).join(' · '),
            felder: (e) => [
              { typ: 'text', name: 'name', label: 'Name' },
              { typ: 'segment', name: 'gruppe', label: 'Gruppe', optionen: [{ wert: 'aerzte', label: 'Ärztinnen und Ärzte' }, { wert: 'team', label: 'Praxisteam' }] },
              { typ: 'mehrzeilig', name: 'funktion', label: 'Funktion', hilfe: 'Je Zeile eine. Stehen auf der Seite untereinander.' },
              {
                typ: 'liste', name: 'taetigkeiten', label: knopfName(e.gruppe),
                hilfe: `Je Zeile ein Punkt. Klappt auf der Seite hinter dem Knopf „${knopfName(e.gruppe)}" unter Name und Funktion auf. `
                  + 'Wie der Knopf heißt, steht oben im Teil „Knopf zum Aufklappen".',
              },
              { typ: 'bild', name: 'foto', label: 'Foto', ordner: 'team', altName: 'foto_alt', hilfe: 'Hochformat vor weißem Hintergrund, wie die vorhandenen.', zuschnitt: { name: 'foto_ausschnitt', art: 'team' } },
            ],
            neu: () => ({ name: '', gruppe: 'team', funktion: '', taetigkeiten: [], foto: '', foto_alt: '' }),
          }],
        },
      ], '/#team');
    }
    case 'stellen':
      return ansicht([{
        titel: 'Stellenangebote', datei: 'stellen', pfad: () => [],
        hilfe: 'Ist keine Stelle eingeschaltet, blendet sich der Block aus.',
        felder: [
          { typ: 'text', name: 'titel', label: 'Überschrift' },
          { typ: 'text', name: 'einleitung', label: 'Einleitung' },
          {
            typ: 'eintraege', name: 'eintraege', label: 'Stellen', einzahl: 'Stelle', geschlecht: 'w', standard: true, titelfeld: 'titel',
            unterzeile: (e) => String(e.umfang ?? ''),
            felder: [
              { typ: 'text', name: 'titel', label: 'Bezeichnung' },
              { typ: 'text', name: 'umfang', label: 'Umfang', platzhalter: 'z. B. Vollzeit oder Teilzeit' },
              { typ: 'richtext', name: 'beschreibung', label: 'Beschreibung', ohneBild: true },
              { typ: 'text', name: 'ansprechpartner', label: 'Ansprechperson' },
              { typ: 'datei', name: 'pdf_datei', label: 'Ausführliche Anzeige zum Herunterladen (freiwillig)' },
            ],
            neu: () => ({ titel: '', umfang: '', beschreibung: '', ansprechpartner: '', pdf_datei: '' }),
          },
        ],
      }], '/#stellen');
    case 'kontakt':
      return ansicht([
        { titel: 'Überschrift', datei: 'startseite', pfad: () => ['kontakt'], felder: ueberschrift() },
        { titel: 'Kontaktformular', datei: 'startseite', pfad: () => ['formular'], felder: ueberschrift() },
        { titel: 'Adresse, Telefon, E-Mail', datei: 'seite', pfad: () => ['praxis'], hilfe: 'Gelten für die ganze Seite.', felder: [
          { typ: 'text', name: 'telefon', label: 'Telefon' },
          { typ: 'text', name: 'fax', label: 'Fax' },
          { typ: 'text', name: 'email', label: 'E-Mail' },
          { typ: 'text', name: 'strasse', label: 'Straße' },
          { typ: 'text', name: 'plz', label: 'PLZ' },
          { typ: 'text', name: 'ort', label: 'Ort' },
        ] },
      ], '/#contact');
  }
  return ansicht([], '/');
}

/* ---------- Eigene Bereiche ---------- */

export const BEREICHSARTEN: Record<string, { titel: string; text: string; skizze: string }> = {
  seite: { titel: 'Eigene Seite', text: 'Eine Seite mit eigener Adresse, z. B. dres-nold.de/dentosophie — auf der Startseite mit einer Karte angekündigt.', skizze: SKIZZEN.seite },
  blog: { titel: 'Beiträge (Blog)', text: 'Mehrere Beiträge mit Datum und Bild, wie die Neuigkeiten. Jeder Beitrag öffnet als eigene Seite.', skizze: SKIZZEN.blog },
  abschnitt: { titel: 'Abschnitt auf der Startseite', text: 'Überschrift, Text und Bilder direkt auf der Startseite — wahlweise mit Bannerbild, oder als kurzer Abschnitt im Format einer Ankündigungskarte.', skizze: SKIZZEN.abschnitt },
};

/** Bild links oder rechts — die Skizze einer Karte, für „rechts" gespiegelt */
const gespiegelt = (skizze: string) => skizze.replace('<svg class="skizze"', '<svg class="skizze skizze--gespiegelt"');
const BILDSEITE = [
  { wert: 'links', label: 'Links', skizze: SKIZZEN.seite },
  { wert: 'rechts', label: 'Rechts', skizze: gespiegelt(SKIZZEN.seite) },
];

/* Ein eigener Abschnitt hat zwei Formen (Dezember 2026); jedes Feld
   erscheint nur bei der Form, zu der es gehört */
const istKurz = (e: Eintrag) => e.form === 'kurz';
/* Lage, Breite und Höhe des Bildes erst, wenn eines gewählt ist */
const kurzMitBild = (e: Eintrag) => istKurz(e) && !!e.bild;

/** Wie breit das Bild auf der Karte eines kurzen Abschnitts steht */
const BILDBREITE = [
  { wert: 'schmal', label: 'Schmal', skizze: SKIZZEN.breiteSchmal },
  { wert: 'mittel', label: 'Mittel', skizze: SKIZZEN.breiteMittel },
  { wert: 'breit', label: 'Breit', skizze: SKIZZEN.breiteBreit },
];

/** Auf Handys steht die Karte in einer Spalte — die Überschrift über oder unter dem Bild */
const HANDY_TITEL = {
  unter: { wert: 'unter_bild', label: 'Unter dem Bild' },
  ueber: { wert: 'ueber_bild', label: 'Über dem Bild' },
};
const mitAbschnitten = (e: Eintrag) => e.form !== 'kurz';

function eigenerBereich(id: string, typ: string, inhalte: () => Inhalte): Ansicht {
  const pfad = () => {
    const i = stelle(inhalte().bereiche.eintraege, id);
    return i === null ? null : ['eintraege', i] as Pfad;
  };
  const autoUnter = () => (inhalte().bereiche.eintraege.find((b) => b.id === id)?.abschnitte ?? []).filter((a) => a.im_menue && a.titel.trim()).map((a) => a.titel);
  const titel = inhalte().bereiche.eintraege.find((b) => b.id === id)?.titel ?? id;
  const art = BEREICHSARTEN[typ];

  const kopf: Feld[] = [
    { typ: 'text', name: 'kicker', label: 'Kleine Zeile über der Überschrift (freiwillig)', platzhalter: typ === 'blog' ? 'Aktuelles' : 'z. B. „Ganzheitliche Kieferorthopädie"' },
    { typ: 'text', name: 'titel', label: 'Überschrift' },
  ];

  const inhalt: Feld[] =
    typ === 'seite' ? [
      { typ: 'schalter', name: 'aktiv', label: 'Seite ist online', hilfe: 'Aus = die Seite ist nicht erreichbar, auch nicht über Verweise.' },
      ...kopf,
      { typ: 'bild', name: 'titelbild', label: 'Titelbild', ordner: 'bereiche', altName: 'titelbild_alt', hilfe: 'Steht oben auf der Seite und auf der Ankündigungskarte.', zuschnitt: { name: 'titelbild_ausschnitt', art: 'titelbild' } },
      { typ: 'abschnitte', name: 'abschnitte', label: 'Abschnitte der Seite', hilfe: 'Untereinander, von oben nach unten.' },
      anhaenge,
    ]
      : typ === 'blog' ? [
        { typ: 'schalter', name: 'aktiv', label: 'Beiträge sind online' },
        ...kopf,
        { typ: 'text', name: 'einleitung', label: 'Einleitungssatz (freiwillig)' },
        {
          typ: 'eintraege', name: 'beitraege', label: 'Beiträge', einzahl: 'Beitrag', standard: true, titelfeld: 'titel',
          hilfe: 'Auf der Seite stehen sie nach Datum, neueste zuerst.',
          unterzeile: (e) => (e.datum ? new Date(String(e.datum)).toLocaleDateString('de-DE') : 'ohne Datum'),
          felder: [
            { typ: 'text', name: 'titel', label: 'Überschrift' },
            { typ: 'datum', name: 'datum', label: 'Datum' },
            { typ: 'mehrzeilig', name: 'kurz', label: 'Anrisstext auf der Karte' },
            { typ: 'bild', name: 'bild', label: 'Titelbild', ordner: 'bereiche', altName: 'bild_alt', zuschnitt: { name: 'bild_ausschnitt', art: 'titelbild' } },
            { typ: 'abschnitte', name: 'abschnitte', label: 'Inhalt des Beitrags' },
            anhaenge,
          ],
          neu: () => ({ titel: '', datum: new Date().toISOString().slice(0, 10), kurz: '', bild: '', bild_alt: '', abschnitte: [], dateien: [] }),
        },
      ]
        : [
          { typ: 'schalter', name: 'aktiv', label: 'Auf der Startseite zeigen' },
          {
            typ: 'segment', name: 'form', label: 'Form',
            optionen: [
              { wert: 'abschnitte', label: 'Abschnitte', skizze: SKIZZEN.abschnitt },
              { wert: 'kurz', label: 'Kurzer Abschnitt', skizze: SKIZZEN.seite },
            ],
            hilfe: 'Kurzer Abschnitt: eine Karte wie die Ankündigung einer eigenen Seite — Bild, Überschrift, kurzer Text und bis zu drei Knöpfe. Gut für kleine Hinweise und Teaser.',
          },
          ...kopf,
          {
            typ: 'bild', name: 'banner', label: 'Bannerbild über die ganze Breite (freiwillig)', ordner: 'bereiche', altName: 'banner_alt',
            hilfe: 'Wie das Gruppenfoto beim Team.', zuschnitt: { name: 'banner_ausschnitt', art: 'banner' }, wenn: mitAbschnitten,
          },
          {
            typ: 'segment', name: 'banner_titel', label: 'Wo steht die Überschrift?',
            optionen: [{ wert: 'im_bild', label: 'Im Bild, weiß' }, { wert: 'darunter', label: 'Darunter' }],
            wenn: (e) => mitAbschnitten(e) && !!e.banner,
          },
          { typ: 'abschnitte', name: 'abschnitte', label: 'Abschnitte', wenn: mitAbschnitten },
          { typ: 'mehrzeilig', name: 'kurz', label: 'Kurzer Text', wenn: istKurz },
          { typ: 'bild', name: 'bild', label: 'Bild', ordner: 'bereiche', altName: 'bild_alt', zuschnitt: { name: 'bild_ausschnitt', art: 'karte' }, wenn: istKurz },
          /* Lage, Breite, Höhe, Handys — paarweise nebeneinander */
          { typ: 'segment', name: 'bild_seite', label: 'Wo steht das Bild?', optionen: BILDSEITE, wenn: kurzMitBild, halb: true },
          {
            typ: 'segment', name: 'bild_breite', label: 'Bildbreite', optionen: BILDBREITE, standard: 'mittel', wenn: kurzMitBild, halb: true,
            hilfe: 'Schmal 35 %, mittel 45 %, breit wie die Ankündigung einer Seite. Für Hochformate passt „Schmal".',
          },
          { typ: 'segment', name: 'bild_hoehe', label: 'Bildhöhe', optionen: BILDHOEHE, wenn: kurzMitBild, halb: true },
          { typ: 'segment', name: 'handy_titel', label: 'Überschrift auf Handys', optionen: [HANDY_TITEL.ueber, HANDY_TITEL.unter], wenn: kurzMitBild, halb: true },
          { ...SATZ, wenn: istKurz } as Feld,
          { ...KNOEPFE, label: 'Knöpfe (freiwillig)', wenn: istKurz } as Feld,
        ];

  const teile: Teil[] = [{ titel: 'Inhalt', datei: 'bereiche', pfad, felder: inhalt }];
  if (typ === 'seite') {
    teile.push({
      titel: 'Ankündigung auf der Startseite', datei: 'bereiche', pfad,
      felder: [
        { typ: 'schalter', name: 'auf_startseite', label: 'Mit einer Karte auf der Startseite ankündigen', hilfe: 'Die Karte zeigt Titelbild, Überschrift und den Kurztext. Ein Klick öffnet die Seite.' },
        { typ: 'mehrzeilig', name: 'kurz', label: 'Kurztext der Karte', wenn: (e) => e.auf_startseite !== false },
        { typ: 'segment', name: 'titelbild_seite', label: 'Wo steht das Bild auf der Karte?', optionen: BILDSEITE, wenn: (e) => e.auf_startseite !== false, halb: true },
        { typ: 'segment', name: 'handy_titel', label: 'Überschrift auf Handys', optionen: [HANDY_TITEL.unter, HANDY_TITEL.ueber], wenn: (e) => e.auf_startseite !== false, halb: true },
      ],
    });
  }
  teile.push(blockTeil(id, inhalte, autoUnter, true));

  return { titel, art: art?.titel ?? typ, skizze: art?.skizze ?? '', adresse: typ === 'seite' ? `/${id}/` : `/#${id}`, teile, loeschbar: true };
}

/** Ein reiner Menüpunkt, der irgendwohin führt (Blockart „verweis") */
function verweis(id: string, inhalte: () => Inhalte): Ansicht {
  return {
    titel: 'Menüpunkt', art: 'Nur im Menü', skizze: SKIZZEN.verweis, loeschbar: true,
    teile: [{
      titel: 'Menüpunkt', datei: 'seitenaufbau',
      pfad: () => { const i = stelle(inhalte().seitenaufbau.bloecke, id); return i === null ? null : ['bloecke', i]; },
      felder: [
        { typ: 'schalter', name: 'aktiv', label: 'Im Menü zeigen' },
        { typ: 'ziel', name: 'ziel', label: 'Führt zu' },
        {
          typ: 'gruppe', name: 'menue', label: 'Im Menü',
          felder: [
            { typ: 'text', name: 'titel', label: 'Bezeichnung', hoechstens: 18 },
            { typ: 'symbol', name: 'symbol', label: 'Symbol' },
          ],
        },
      ],
    }],
  };
}

/** Die Ansicht zu einem Block des Seitenplans */
export function ansichtFuerBlock(block: { id: string; art: string }, inhalte: () => Inhalte): Ansicht {
  if (block.art === 'verweis') return verweis(block.id, inhalte);
  if (block.art === 'bereich') {
    const b = inhalte().bereiche.eintraege.find((e) => e.id === block.id);
    return eigenerBereich(block.id, b?.typ ?? 'abschnitt', inhalte);
  }
  return eingebaut(block.art, inhalte);
}

/** Leere Vorlage für einen neuen Bereich */
export function neuerBereich(typ: string, id: string, titel: string): Eintrag {
  const basis = { typ, id, aktiv: true, titel, kicker: '' };
  const erster = { art: 'text', id: 'einleitung', titel: '', im_menue: false, text: '', bild: '', bild_alt: '', bild_seite: 'links', bild_hoehe: 'format', knoepfe_text: '', knoepfe: [] };
  if (typ === 'blog') return { ...basis, einleitung: '', beitraege: [] };
  if (typ === 'seite') return { ...basis, auf_startseite: true, kurz: '', titelbild: '', titelbild_alt: '', titelbild_seite: 'links', handy_titel: 'unter_bild', abschnitte: [erster], dateien: [] };
  return {
    ...basis, form: 'abschnitte', banner: '', banner_alt: '', banner_titel: 'im_bild',
    kurz: '', bild: '', bild_alt: '', bild_seite: 'links', bild_breite: 'mittel', bild_hoehe: 'format', handy_titel: 'ueber_bild',
    knoepfe_text: '', knoepfe: [], abschnitte: [erster],
  };
}
