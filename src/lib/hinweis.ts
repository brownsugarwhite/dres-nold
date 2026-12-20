/**
 * Die Knöpfe der Hinweis-Sprechblase (Florian, 20. Dezember 2026: „so
 * wie bei den anderen Knöpfen"): eine Liste wie unter jedem Abschnitt,
 * in der Redaktion mit „+ Neuer Knopf" anzulegen und wieder zu löschen.
 *
 * Bis dahin hatte der Hinweis genau einen Knopf aus zwei Feldern
 * (`mehr_erfahren_text`, `mehr_erfahren_ziel`); sein Ziel ließ sich nicht
 * mehr leeren, der Knopf also nicht entfernen. Solange es die Liste
 * `knoepfe` noch nicht gibt, gilt dieser alte Knopf weiter — die
 * Redaktion zeigt ihn beim Öffnen als ersten Eintrag der Liste und
 * speichert die Liste, sobald jemand daran etwas ändert. Die Inhaltsdatei
 * muss dafür niemand umbauen.
 */
export interface HinweisKnopf {
  text: string;
  ziel: string;
}

export function hinweisKnoepfe(h: { knoepfe?: unknown; mehr_erfahren_text?: unknown; mehr_erfahren_ziel?: unknown }): HinweisKnopf[] {
  if (Array.isArray(h.knoepfe)) return h.knoepfe as HinweisKnopf[];
  const ziel = typeof h.mehr_erfahren_ziel === 'string' ? h.mehr_erfahren_ziel : '';
  const text = typeof h.mehr_erfahren_text === 'string' ? h.mehr_erfahren_text : '';
  return ziel ? [{ text: text || 'Mehr erfahren', ziel }] : [];
}
