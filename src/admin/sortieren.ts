/**
 * Einträge einer Liste per Ziehen umsortieren — mit Maus, Finger oder
 * Stift (Pointer-Events; das Ziehen und Ablegen von HTML kann der Finger
 * auf iPhone und iPad nicht).
 *
 * Wie die Ebenen in einem Bildprogramm (Florian, 19. Dezember 2026): Der
 * Eintrag hängt beim Ziehen am Zeiger und gleitet mit, die anderen
 * weichen ihm sichtbar aus. Erst beim Loslassen ändert sich die
 * Reihenfolge im Dokument, und der Eintrag gleitet in seine Lücke.
 *
 * Vorher rückte das Skript den Eintrag bei jedem Schritt im Dokument
 * um. Dabei verlor der Browser den gehaltenen Zeiger: Das Ziehen ruckte,
 * „Loslassen" kam nie an, und der Eintrag blieb hervorgehoben, auch wenn
 * man längst etwas anderes anklickte.
 *
 * Gezogen wird am Griff (⠿). Feste Einträge (Startbereich, Sprechstunden,
 * Fuß) bleiben stehen. Nahe am Rand rollt die Liste mit — die eigene
 * Rollfläche (der Seitenplan) oder sonst das Fenster.
 *
 * Ziehen ist nie der einzige Weg: Jeder Eintrag hat daneben ▲ und ▼
 * (WCAG 2.5.7, „Ziehbewegungen") — die Tastatur und Vorleseprogramme
 * kommen nur so an die Reihenfolge. Auch dort gleiten die beiden
 * Einträge an ihren neuen Platz.
 */
import { ansagen } from './werkzeug';

export interface SortierOptionen {
  /** Auswahl der Einträge innerhalb der Liste (direkte Kinder) */
  eintrag: string;
  /** Auswahl des Griffs innerhalb eines Eintrags */
  griff: string;
  /** Feste Einträge, die nicht verschoben werden */
  fest?: (e: HTMLElement) => boolean;
  /** Wie der Eintrag heißt — für die Ansage „… steht jetzt an Stelle 3" */
  name: (e: HTMLElement) => string;
  /** Nach jeder Verschiebung */
  verschoben: () => void;
}

/** Wie lange das Gleiten dauert (Ausweichen, Einrasten) */
const DAUER = 200;
const KURVE = 'cubic-bezier(0.2, 0.8, 0.2, 1)';
const bewegungAus = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const beweglich = (liste: HTMLElement, o: SortierOptionen) =>
  [...liste.children].filter((k): k is HTMLElement => k instanceof HTMLElement && k.matches(o.eintrag) && !o.fest?.(k));

function stelleAnsagen(liste: HTMLElement, eintrag: HTMLElement, o: SortierOptionen) {
  const alle = beweglich(liste, o);
  ansagen(`${o.name(eintrag)} steht jetzt an Stelle ${alle.indexOf(eintrag) + 1} von ${alle.length}.`);
}

/**
 * Lässt Elemente von ihrer alten Lage an die neue gleiten (FLIP): erst
 * umstellen, dann von der alten Stelle her ins Ziel bewegen.
 */
function gleiten(elemente: HTMLElement[], vorher: Map<HTMLElement, DOMRect>) {
  if (bewegungAus()) return;
  for (const e of elemente) {
    const alt = vorher.get(e);
    if (!alt) continue;
    const dy = alt.top - e.getBoundingClientRect().top;
    if (Math.abs(dy) < 0.5) continue;
    e.animate([{ transform: `translateY(${dy}px)` }, { transform: 'translateY(0)' }], { duration: DAUER, easing: KURVE });
  }
}

/** Das nächste Element darüber, das selbst rollt — sonst `null` (das Fenster) */
function rollflaeche(von: HTMLElement): HTMLElement | null {
  for (let p = von.parentElement; p; p = p.parentElement) {
    const y = getComputedStyle(p).overflowY;
    if ((y === 'auto' || y === 'scroll') && p.scrollHeight > p.clientHeight) return p;
  }
  return null;
}

/** Einen Schritt nach oben (−1) oder unten (+1) — für ▲ und ▼ */
export function schieben(liste: HTMLElement, eintrag: HTMLElement, richtung: -1 | 1, o: SortierOptionen): void {
  const alle = beweglich(liste, o);
  const i = alle.indexOf(eintrag);
  const ziel = alle[i + richtung];
  if (!ziel) return;
  const vorher = new Map([eintrag, ziel].map((e) => [e, e.getBoundingClientRect()] as const));
  if (richtung < 0) liste.insertBefore(eintrag, ziel);
  else liste.insertBefore(ziel, eintrag);
  gleiten([eintrag, ziel], vorher);
  o.verschoben();
  stelleAnsagen(liste, eintrag, o);
}

export function sortierbar(liste: HTMLElement, o: SortierOptionen): void {
  liste.addEventListener('pointerdown', (e) => {
    const griff = (e.target as Element).closest<HTMLElement>(o.griff);
    if (!griff || e.button > 0) return;
    const eintrag = griff.closest<HTMLElement>(o.eintrag);
    if (!eintrag || eintrag.parentElement !== liste || o.fest?.(eintrag)) return;
    e.preventDefault();

    const alle = beweglich(liste, o);
    const von = alle.indexOf(eintrag);
    if (von < 0) return;
    /* Gleitet noch etwas (▲/▼ oder das letzte Ablegen), erst ans Ziel —
       sonst stimmten die gemessenen Lagen nicht */
    for (const k of alle) for (const a of k.getAnimations()) a.finish();

    /* Die Lage aller Einträge beim Zupacken, bezogen auf die Liste. Bis
       zum Loslassen bewegt sich im Dokument nichts — nur `transform`. */
    const listeOben = () => liste.getBoundingClientRect().top;
    const anfang = listeOben();
    const lagen = alle.map((k) => {
      const r = k.getBoundingClientRect();
      return { oben: r.top - anfang, hoehe: r.height };
    });
    const eigene = lagen[von];
    /* So weit weichen die anderen aus: die Höhe des gezogenen Eintrags
       und der Abstand zum Nachbarn */
    const nachbar = lagen[von + 1] ?? lagen[von - 1];
    const luecke = nachbar
      ? (nachbar.oben > eigene.oben ? nachbar.oben - eigene.oben - eigene.hoehe : eigene.oben - nachbar.oben - nachbar.hoehe)
      : 0;
    const platz = eigene.hoehe + Math.max(0, luecke);
    /* Der Eintrag bleibt zwischen dem ersten und dem letzten beweglichen */
    const kleinstes = lagen[0].oben - eigene.oben;
    const groesstes = lagen[lagen.length - 1].oben + lagen[lagen.length - 1].hoehe - eigene.oben - eigene.hoehe;

    const griffY = e.clientY - anfang;
    let zeigerY = e.clientY;
    let nach = von;

    griff.setPointerCapture(e.pointerId);
    eintrag.dataset.zieht = '';
    liste.dataset.sortiert = '';
    const rollen = rollflaeche(liste);

    /* Eintrag an den Zeiger, die anderen aus dem Weg */
    const stellen = () => {
      const dy = Math.max(kleinstes, Math.min(groesstes, zeigerY - listeOben() - griffY));
      eintrag.style.transform = `translateY(${dy}px)`;
      const mitte = eigene.oben + eigene.hoehe / 2 + dy;
      nach = von;
      alle.forEach((k, j) => {
        if (j === von) return;
        const m = lagen[j].oben + lagen[j].hoehe / 2;
        let versatz = 0;
        if (j > von && mitte > m) { versatz = -platz; nach = Math.max(nach, j); }
        if (j < von && mitte < m) { versatz = platz; nach = Math.min(nach, j); }
        k.style.transform = versatz ? `translateY(${versatz}px)` : '';
      });
    };

    /* Nahe am Rand rollen — je näher, desto schneller. Oben sitzt die
       klebende Kopfleiste der Redaktion, darunter beginnt der Rand. */
    let rollBild = 0;
    const amRand = () => {
      const r = rollen?.getBoundingClientRect();
      const oben = Math.max(r?.top ?? 0, 80) + 48;
      const unten = Math.min(r?.bottom ?? innerHeight, innerHeight) - 48;
      const tempo = zeigerY < oben ? -Math.min(18, (oben - zeigerY) / 3)
        : zeigerY > unten ? Math.min(18, (zeigerY - unten) / 3) : 0;
      if (tempo) {
        (rollen ?? window).scrollBy(0, tempo);
        stellen();
      }
      rollBild = requestAnimationFrame(amRand);
    };
    rollBild = requestAnimationFrame(amRand);

    const bewegen = (ev: PointerEvent) => {
      zeigerY = ev.clientY;
      stellen();
    };

    let vorbei = false;
    const ende = () => {
      if (vorbei) return;
      vorbei = true;
      cancelAnimationFrame(rollBild);
      griff.removeEventListener('pointermove', bewegen);
      griff.removeEventListener('pointerup', ende);
      griff.removeEventListener('pointercancel', ende);
      griff.removeEventListener('lostpointercapture', ende);

      /* Wo der Eintrag gerade schwebt — von dort gleitet er in die Lücke */
      const vorher = new Map([[eintrag, eintrag.getBoundingClientRect()]]);
      /* Die anderen stehen nach dem Umstellen genau dort, wohin sie
         ausgewichen sind: ohne Übergang zurücksetzen */
      delete liste.dataset.sortiert;
      for (const k of alle) k.style.transform = '';
      delete eintrag.dataset.zieht;
      if (nach !== von) {
        const ziel = alle[nach];
        if (nach > von) ziel.after(eintrag);
        else liste.insertBefore(eintrag, ziel);
      }
      gleiten([eintrag], vorher);
      if (nach !== von) {
        o.verschoben();
        stelleAnsagen(liste, eintrag, o);
      }
    };

    griff.addEventListener('pointermove', bewegen);
    griff.addEventListener('pointerup', ende);
    griff.addEventListener('pointercancel', ende);
    /* Verliert der Griff den Zeiger aus anderem Grund, endet das Ziehen
       trotzdem sauber — nichts bleibt hervorgehoben */
    griff.addEventListener('lostpointercapture', ende);
  });
}
