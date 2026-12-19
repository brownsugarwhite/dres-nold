/**
 * Welche Bilddatei eine Komponente zeigt — nur beim Bauen (liest das
 * Dateisystem).
 *
 * Hat die Redaktion einen Ausschnitt gewählt (lib/zuschnitt.ts), steht
 * die zugeschnittene Datei unter /bilder/zuschnitt/ — vorausgesetzt,
 * scripts/bilder-varianten.mjs ist gelaufen. Das geschieht vor jedem
 * Build (`prebuild`) und vor `npm run dev` (`predev`). Fehlt die Datei
 * trotzdem, zeigt die Seite das Original wie ohne Ausschnitt — mittig
 * beschnitten statt kaputt.
 */
import { existsSync } from 'node:fs';
import { zuschnittBild, type Ausschnitt, type Platz } from './zuschnitt';

export type { Ausschnitt } from './zuschnitt';

export function zugeschnitten(bild: string | undefined, ausschnitt: Ausschnitt | undefined | null, platz: Platz) {
  const z = zuschnittBild(bild, ausschnitt, platz);
  if (!z) return null;
  if (existsSync(`public${z.src}`)) return z;
  console.warn(`Zuschnitt fehlt: ${z.src} (für ${bild}) — node scripts/bilder-varianten.mjs erzeugt ihn`);
  return null;
}
