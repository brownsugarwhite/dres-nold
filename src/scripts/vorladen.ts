/**
 * Bilder rechtzeitig laden und dekodieren.
 *
 * Fast alle Bilder tragen `loading="lazy"`: Der Browser holt sie erst,
 * wenn sie beinahe im Bild sind — Safari sehr knapp davor. Beim ersten
 * Aufruf kamen sie deshalb oft erst im Bild an und wurden dort, mitten
 * im Scrollen, dekodiert: Sie blitzten weiß auf, und die Animationen
 * darum herum ruckelten (Florian, 20. Dezember 2026: „dass alle
 * Animationen vom ersten Aufruf an smooth laufen").
 *
 * Hier wird jedes dieser Bilder zwei Fensterhöhen, bevor es ins Bild
 * kommt, angestoßen (`loading = 'eager'`) und gleich dekodiert
 * (`decode()`, das läuft nebenher und hält das Scrollen nicht auf).
 * Wenn es sichtbar wird, ist es fertig.
 *
 * Gruppen: Steht `data-vorladen` an einem Bereich, kommen alle Bilder
 * darin zusammen dran, sobald der Bereich naht. Das braucht der
 * Bilderband (Galerie.astro): Seine Bilder stehen nebeneinander, weit
 * links und rechts außerhalb des Fensters, und kommen beim Anschubsen
 * schneller herein, als der Browser sie von selbst holt. Über das
 * Rundenende sprang das Band auf das Original des ersten Bildes, das
 * noch nie geladen war — auf dem iPhone blitzte es weiß auf.
 *
 * Ohne JavaScript bleibt es beim gewöhnlichen `loading="lazy"`.
 */

/** Wie weit im Voraus: zwei Fensterhöhen über und unter dem Fenster */
const VORAUS = '200% 0px 200% 0px';

let beobachter: IntersectionObserver | null = null;

/** Ein Bild sofort holen und nebenher dekodieren */
function holen(bild: HTMLImageElement) {
  if (bild.loading === 'lazy') bild.loading = 'eager';
  if (typeof bild.decode === 'function') bild.decode().catch(() => undefined);
}

function vorladenAufbauen() {
  if (!('IntersectionObserver' in window)) return;

  if (!beobachter) {
    beobachter = new IntersectionObserver((eintraege) => {
      for (const eintrag of eintraege) {
        if (!eintrag.isIntersecting) continue;
        const ziel = eintrag.target as HTMLElement;
        beobachter?.unobserve(ziel);
        if (ziel instanceof HTMLImageElement) holen(ziel);
        else {
          for (const bild of ziel.querySelectorAll<HTMLImageElement>('img')) holen(bild);
          ziel.dataset.vorladen = 'fertig';
        }
      }
    }, { rootMargin: VORAUS });
  }

  /* Nach einem Seitenwechsel sind es neue Elemente — die alten sind
     mit der alten Seite verschwunden */
  const gruppen = [...document.querySelectorAll<HTMLElement>('[data-vorladen]')];
  for (const gruppe of gruppen) if (gruppe.dataset.vorladen !== 'fertig') beobachter.observe(gruppe);
  for (const bild of document.querySelectorAll<HTMLImageElement>('img[loading="lazy"]')) {
    if (!gruppen.some((g) => g.contains(bild))) beobachter.observe(bild);
  }
}

vorladenAufbauen();
document.addEventListener('astro:page-load', vorladenAufbauen);
