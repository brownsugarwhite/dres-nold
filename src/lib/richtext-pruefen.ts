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
