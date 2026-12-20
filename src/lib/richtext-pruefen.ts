/**
 * Prüft Redaktions-HTML gegen die erlaubten Elemente und Attribute.
 *
 * Der Texteditor der Redaktion (src/admin/richtext.ts) räumt beim
 * Einfügen und Speichern schon auf. Diese Prüfung ist die zweite Hürde
 * auf dem Server (functions/api/save.ts) und beim Bauen: Sie WEIST
 * zurück statt still zu reinigen — wer fremdes HTML schickt, bekommt
 * eine Meldung, und nichts Unerwartetes landet je mit `set:html` auf
 * der Seite.
 *
 * Ein vollständiger HTML-Parser ist hier nicht nötig (und auf
 * Cloudflare gibt es kein DOM): Redaktionstext besteht nur aus einfachen
 * Tags mit wenigen Attributen in doppelten Anführungszeichen. Alles, was
 * davon abweicht, ist ohnehin verdächtig und wird abgewiesen.
 */

/** Erlaubte Elemente und je Element die erlaubten Attribute */
export const ERLAUBT: Record<string, string[]> = {
  p: [], br: [], strong: [], em: [], u: [],
  ul: [], ol: [], li: [], h3: [], h4: [],
  a: ['href'], table: [], thead: [], tbody: [], tr: [], th: [], td: [],
  img: ['src', 'alt'],
};

/** Was auf der obersten Ebene eines Redaktionstexts als Block stehen darf */
const OBERSTE_BLOECKE = ['p', 'h3', 'h4', 'ul', 'ol', 'table'];
const LEER = /^(\s|&nbsp;|<br\s*\/?>)*$/i;

/**
 * Ordnet Redaktionstext in Absätze (Florian, 20. Dezember 2026).
 *
 * Macht man im Texteditor aus der ersten Zeile eines Absatzes eine
 * Zwischenüberschrift, lässt der Browser den Rest als losen Text dahinter
 * stehen — ohne Absatz. Dort griffen weder Blocksatz noch Absatzabstand
 * (Beitrag „40 Jahre", erster Absatz im Flattersatz). Loser Text zwischen
 * den Blöcken kommt deshalb in einen eigenen Absatz. Leere Absätze fallen
 * weg; sie haben keine Höhe und zeigen nichts.
 *
 * Läuft beim Bauen über jeden Redaktionstext (lib/verweise.ts) und in der
 * Redaktion beim Öffnen und Speichern (admin/richtext.ts). Ein Parser ist
 * nicht nötig: Die Redaktion speichert nur schlichtes, wohlgeformtes HTML
 * (siehe `richtextPruefen`). Nur die oberste Ebene wird angefasst.
 */
export function absaetzeOrdnen(html: string): string {
  const teile: string[] = [];
  let lose = '';
  const loseAbschliessen = () => {
    const inhalt = lose.trim();
    lose = '';
    if (!LEER.test(inhalt)) teile.push(`<p>${inhalt}</p>`);
  };

  const anfang = new RegExp(`<(${OBERSTE_BLOECKE.join('|')})(\\s[^>]*)?>`, 'iy');
  let i = 0;
  while (i < html.length) {
    anfang.lastIndex = i;
    const start = anfang.exec(html);
    if (!start) {
      /* Kein Block: bis zum nächsten Tag gehört es zum losen Text */
      const naechstes = html.indexOf('<', i + 1);
      const ende = naechstes === -1 ? html.length : naechstes;
      lose += html.slice(i, ende);
      i = ende;
      continue;
    }

    /* Das passende Ende — gleichnamige Blöcke darin mitgezählt (Liste in Liste) */
    const tag = start[1].toLowerCase();
    const suche = new RegExp(`<(/?)${tag}(\\s[^>]*)?>`, 'gi');
    suche.lastIndex = i + start[0].length;
    let tiefe = 1;
    let schluss: RegExpExecArray | null = null;
    for (let t = suche.exec(html); t; t = suche.exec(html)) {
      tiefe += t[1] ? -1 : 1;
      if (tiefe === 0) { schluss = t; break; }
    }
    loseAbschliessen();
    /* Ohne Ende (kommt aus der Redaktion nicht vor): unverändert lassen */
    if (!schluss) { teile.push(html.slice(i)); break; }

    const ende = schluss.index + schluss[0].length;
    const innen = html.slice(i + start[0].length, schluss.index);
    if (!(tag === 'p' && LEER.test(innen))) teile.push(html.slice(i, ende));
    i = ende;
  }
  loseAbschliessen();
  return teile.join('');
}

/** Ziel eines Verweises: eigene Seite, Sprungmarke, Web, E-Mail, Telefon.
    Eine eigene Seite beginnt mit genau einem „/" — „//anderer-server.de"
    wäre ein fremder Server, der wie ein eigener aussieht. */
export const VERWEIS = /^(\/(?!\/)[^\s"<>]*|#[^\s"<>]*|https?:\/\/[^\s"<>]+|mailto:[^\s"<>]+|tel:[+\d\s/()-]+)$/i;

/** Bilder im Text: nur Dateien von dieser Seite (nicht „//…") */
export const BILD = /^\/(?!\/)[a-z0-9._\-/]+$/i;

/**
 * Liefert eine Liste lesbarer Probleme; leer heißt: alles erlaubt.
 *
 * Die Meldungen sind für die Praxis geschrieben (Dezember 2026): Meist
 * stammt Unerlaubtes aus Text, der aus Word oder einer Website eingefügt
 * wurde. Statt „Element <span> ist nicht erlaubt" steht deshalb da, was
 * hilft — das Technische in Klammern für die Betreuung.
 */
export function richtextPruefen(html: string): string[] {
  const probleme: string[] = [];
  /** Was die Seite nicht übernimmt — gesammelt, eine Meldung genügt */
  const fremd = new Set<string>();
  // Kommentare, Doctype, CDATA: kommen aus dem Editor nie
  if (/<!/.test(html)) fremd.add('Kommentare');
  // Ein „<", das nach dem Entfernen aller vollständigen Tags übrig bleibt,
  // gehört zu einem Tag ohne schließendes „>" (etwa ganz am Ende). Der
  // Browser setzte es mit dem folgenden HTML der Seite zu einem Element
  // zusammen — ungeprüft. Text-„<" speichert der Editor als &lt;.
  if (html.replace(/<\/?[a-zA-Z][a-zA-Z0-9]*[^>]*>/g, '').includes('<')) fremd.add('unvollständige Tags');

  for (const treffer of html.matchAll(/<\/?([a-zA-Z][a-zA-Z0-9]*)([^>]*)>/g)) {
    const tag = treffer[1].toLowerCase();
    const rest = treffer[2];
    if (!(tag in ERLAUBT)) {
      fremd.add(`<${tag}>`);
      continue;
    }
    if (treffer[0].startsWith('</')) continue;

    // Attribute: name="wert", sonst nichts (ein / am Ende ist harmlos)
    const ohneAttribute = rest.replace(/\s+([a-zA-Z-]+)="([^"]*)"/g, (_, name: string, wert: string) => {
      const n = name.toLowerCase();
      if (!ERLAUBT[tag].includes(n)) fremd.add(`${n} an <${tag}>`);
      const w = wert.replace(/&amp;/g, '&');
      if (n === 'href' && !VERWEIS.test(w)) {
        probleme.push(`Ein Verweis im Text führt nirgendwohin („${w}“). Bitte den Verweis markieren und über „Verweis …" ein neues Ziel wählen.`);
      }
      if (n === 'src' && !BILD.test(w)) {
        probleme.push(`Ein Bild im Text liegt auf einer anderen Website („${w}“). Bitte das Bild hier hochladen, statt es zu verlinken.`);
      }
      return '';
    });
    if (ohneAttribute.replace(/\s*\/?\s*$/, '') !== '') fremd.add(`<${tag}${rest}>`);
  }
  if (fremd.size) {
    probleme.unshift('Der Text enthält Formatierungen aus einem anderen Programm, die die Seite nicht übernimmt. '
      + 'Am einfachsten den Text als reinen Text neu einfügen (Mac: Cmd + Umschalt + V, Windows: Strg + Umschalt + V) '
      + `und dann mit der Leiste über dem Feld gestalten. (Technisch: ${[...fremd].slice(0, 4).join(', ')}.)`);
  }
  return [...new Set(probleme)];
}
