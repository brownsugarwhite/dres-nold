/**
 * Welche Bilddatei eine Komponente zeigt — nur beim Bauen (liest das
 * Dateisystem).
 *
 * Jedes Foto aus der Redaktion steht für jeden Platz aufbereitet unter
 * /bilder/varianten/: verkleinert und als WebP, mit gewähltem Ausschnitt
 * zugeschnitten (lib/zuschnitt.ts). Die Dateien erzeugt
 * scripts/bilder-varianten.mjs vor jedem Build (`prebuild`) und vor
 * `npm run dev` (`predev`). Fehlt eine trotzdem, zeigt die Seite das
 * Original — mittig beschnitten statt kaputt.
 */
import { existsSync } from 'node:fs';
import { bildVariante, type Ausschnitt, type Platz } from './zuschnitt';

export type { Ausschnitt } from './zuschnitt';

/**
 * Die Datei für ein Bild an einem Platz. `zuschnitt` sind die Maße, wenn
 * ein Ausschnitt gewählt ist (dann steht das Bild in dessen Format),
 * sonst `null`.
 */
export function bildFuer(bild: string, ausschnitt: Ausschnitt | undefined | null, platz: Platz):
  { src: string; zuschnitt: { breite: number; hoehe: number } | null } {
  const v = bildVariante(bild, ausschnitt, platz);
  if (v && existsSync(`public${v.src}`)) return v;
  if (v) console.warn(`Bildfassung fehlt: ${v.src} (für ${bild}) — node scripts/bilder-varianten.mjs erzeugt sie`);
  return { src: bild, zuschnitt: null };
}
