/**
 * Bilder zuschneiden (19. Dezember 2026).
 *
 * Der Dialog zeigt das ganze Foto und darüber einen Rahmen im Format des
 * Platzes, an dem das Bild steht. Was außerhalb liegt, ist abgedunkelt —
 * das schneidet die Seite ab.
 *
 *   Rahmen ziehen           verschieben (ein Klick daneben holt ihn her)
 *   Ecken ziehen            größer oder kleiner, das Format bleibt
 *   Regler „Größe"          dasselbe
 *   Pfeiltasten im Rahmen   verschieben, mit Umschalt in großen Schritten
 *   + und −                 größer, kleiner
 *
 * Wo der Platz es zulässt (Bild neben einem Text), steht darüber die
 * Wahl des Formats. Eine gestrichelte Linie zeigt, was ein zweiter Platz
 * vom Ausschnitt zeigt — etwa das Titelbild der Seite (2 : 1) in der
 * Karte (16 : 9).
 *
 * Gespeichert werden nur Anteile des Originals (src/lib/zuschnitt.ts);
 * das Foto selbst bleibt, wie es ist, und der Ausschnitt lässt sich
 * jederzeit neu wählen. Zugeschnitten wird erst beim Bauen der Seite.
 */
import { el, neueId, vorschauVon, masseVon, ausDemRepo } from './werkzeug';
import { rahmen } from './dialoge';
import { mittig, fuerFormat, gerundet, type Ausschnitt, type ZuschnittArt } from '../lib/zuschnitt';

/** Kleiner als dieser Anteil der größtmöglichen Breite wird der Rahmen nicht */
const KLEINSTE = 0.15;

const begrenzen = (wert: number, von: number, bis: number) => Math.min(bis, Math.max(von, wert));
const prozent = (n: number) => `${Math.round(n * 100)} %`;

/**
 * Zeigt in einer Vorschau (`<img>` in einem Rahmen mit `overflow:
 * hidden`, siehe .bild__rahmen) genau den Ausschnitt — ohne Ausschnitt
 * das Bild mittig beschnitten, wie die Seite es dann zeigt.
 */
export function ausschnittZeigen(bild: HTMLImageElement, a: Ausschnitt | undefined): void {
  bild.removeAttribute('style');
  if (!a) return;
  Object.assign(bild.style, {
    position: 'absolute',
    maxWidth: 'none',
    objectFit: 'fill',
    width: `${100 / a.breite}%`,
    height: `${100 / a.hoehe}%`,
    left: `${(-a.links / a.breite) * 100}%`,
    top: `${(-a.oben / a.hoehe) * 100}%`,
  });
}

/**
 * Lässt einen Ausschnitt wählen. Liefert ihn, gerundet, oder `null`,
 * wenn der Dialog ohne „Übernehmen" geschlossen wurde.
 */
export function ausschnittWaehlen(pfad: string, aktuell: Ausschnitt | undefined, art: ZuschnittArt): Promise<Ausschnitt | null> {
  return new Promise((fertig) => {
    let ergebnis: Ausschnitt | null = null;
    const r = rahmen('Ausschnitt wählen', () => fertig(ergebnis), true);
    r.dialog.classList.add('dialog--zuschnitt');

    const laden = el('p', { class: 'feld__hilfe', text: 'Das Bild wird geladen …' });
    r.koerper.append(laden);
    const foto = el('img', { class: 'zuschnitt__foto', alt: '', draggable: false });
    foto.addEventListener('load', () => { laden.remove(); aufbauen(); }, { once: true });
    /* Noch nicht veröffentlicht: dieselbe Datei direkt aus dem Repo
       (functions/api/bild.ts) — erst wenn auch das nicht geht, die Meldung */
    let ausRepo = false;
    foto.addEventListener('error', () => {
      if (!ausRepo && !foto.src.startsWith('data:')) {
        ausRepo = true;
        foto.src = ausDemRepo(pfad);
        return;
      }
      laden.textContent = 'Das Bild lässt sich gerade nicht laden. Bitte die Redaktion neu laden und es noch einmal versuchen; '
        + 'bleibt es dabei, an die Betreuung der Seite wenden.';
      laden.dataset.art = 'fehler';
    });
    foto.src = vorschauVon(pfad);

    function aufbauen() {
      const bildFormat = foto.naturalWidth / foto.naturalHeight;
      /** Bildpunkte des Originals — bei einem eben hochgeladenen Bild ist die Vorschau verkleinert */
      const originalBreite = masseVon(pfad)?.breite ?? foto.naturalWidth;
      const formatVon = (i: number) => art.formate[i].format || bildFormat;

      /* Womit der Dialog beginnt: mit dem gespeicherten Ausschnitt, im
         Format, das zu ihm passt — sonst mittig im ersten Format */
      let wahl = aktuell ? art.formate.findIndex((_, i) => Math.abs(formatVon(i) - aktuell.format) < 0.01) : 0;
      let a: Ausschnitt;
      if (aktuell && wahl >= 0) a = { ...aktuell };
      else {
        wahl = Math.max(0, wahl);
        a = aktuell ? fuerFormat(aktuell, formatVon(wahl)) : mittig(bildFormat, formatVon(wahl));
      }

      /** Die größte Breite, die ein Rahmen im Format `f` haben kann */
      const groessteBreite = (f: number) => Math.min(1, f / bildFormat);
      const hoeheZu = (breite: number, f: number) => (breite * bildFormat) / f;
      /** Ein Rahmen in Breite `breite` um die Mitte (cx, cy), ganz im Bild */
      const umMitte = (breite: number, f: number, cx: number, cy: number): Ausschnitt => {
        const b = begrenzen(breite, KLEINSTE * groessteBreite(f), groessteBreite(f));
        const h = hoeheZu(b, f);
        return { links: begrenzen(cx - b / 2, 0, 1 - b), oben: begrenzen(cy - h / 2, 0, 1 - h), breite: b, hoehe: h, format: f };
      };
      /* Ein gespeicherter Ausschnitt eines anderen Fotos (gleicher Name,
         neue Datei) könnte über den Rand ragen — einmal einpassen */
      a = umMitte(a.breite, a.format, a.links + a.breite / 2, a.oben + a.hoehe / 2);

      /* ---------- Aufbau ---------- */
      const hilfeId = neueId();
      const ecken = (['lo', 'ro', 'lu', 'ru'] as const).map((e) => el('span', { class: 'zuschnitt__ecke', 'data-ecke': e, 'aria-hidden': 'true' }));
      const linie = art.hilfslinie
        ? el('span', { class: 'zuschnitt__linie', 'aria-hidden': 'true' }, [el('span', { class: 'zuschnitt__linientext', text: art.hilfslinie.text })])
        : null;
      const rahmenEl = el('div', {
        class: 'zuschnitt__rahmen', tabIndex: 0, role: 'group',
        'aria-label': 'Ausschnitt', 'aria-describedby': hilfeId,
      }, [linie, ...ecken]);
      const buehne = el('div', { class: 'zuschnitt__buehne' }, [foto, rahmenEl]);

      const reglerId = neueId();
      const regler = el('input', { id: reglerId, type: 'range', min: String(Math.round(KLEINSTE * 100)), max: '100', step: '1', class: 'zuschnitt__regler' });
      const ansage = el('p', { class: 'nur-vorleser', 'aria-live': 'polite' });
      const warnung = el('p', { class: 'feld__hilfe', 'data-art': 'fehler', hidden: true });

      const formatWahl = art.formate.length > 1
        ? el('div', { class: 'segment zuschnitt__formate', role: 'radiogroup', 'aria-label': 'Format' }, art.formate.map((f, i) => {
            const eingabe = el('input', { type: 'radio', name: hilfeId, value: String(i), checked: i === wahl });
            eingabe.addEventListener('change', () => formatWechseln(i));
            return el('label', { class: 'segment__wahl' }, [eingabe, el('span', { class: 'zuschnitt__formatskizze', 'aria-hidden': 'true' }), el('span', { text: f.label })]);
          }))
        : null;
      /* Die kleinen Skizzen der Formate: ein Rechteck im jeweiligen Seitenverhältnis */
      formatWahl?.querySelectorAll<HTMLElement>('.zuschnitt__formatskizze').forEach((s, i) => { s.style.aspectRatio = String(formatVon(i)); });

      r.koerper.append(el('div', { class: 'zuschnitt' }, [
        formatWahl,
        buehne,
        el('div', { class: 'zuschnitt__groesse' }, [el('label', { class: 'feld__label', htmlFor: reglerId, text: 'Größe' }), regler]),
        el('p', { class: 'feld__hilfe', id: hilfeId, text: 'Ziehen Sie den Rahmen an die gewünschte Stelle; die Ecken oder der Regler ändern die Größe. '
          + 'Mit der Tastatur: Pfeiltasten verschieben, Plus und Minus ändern die Größe.' }),
        art.hinweis ? el('p', { class: 'feld__hilfe', text: art.hinweis }) : null,
        warnung,
        ansage,
      ]));

      const zurueck = el('button', { class: 'knopf knopf--leise zuschnitt__zurueck', type: 'button', text: 'Zurücksetzen' });
      const abbrechen = el('button', { class: 'knopf knopf--leise', type: 'button', text: 'Abbrechen' });
      const uebernehmen = el('button', { class: 'knopf knopf--haupt', type: 'button', text: 'Übernehmen' });
      r.fuss.append(zurueck, abbrechen, uebernehmen);
      zurueck.addEventListener('click', () => { a = mittig(bildFormat, formatVon(0)); formatSetzen(0); zeichnen(); ansagen(); });
      abbrechen.addEventListener('click', () => r.schliessen());
      uebernehmen.addEventListener('click', () => { ergebnis = gerundet(a); r.schliessen(); });

      /* ---------- Zeichnen ---------- */
      function zeichnen() {
        Object.assign(rahmenEl.style, {
          left: `${a.links * 100}%`, top: `${a.oben * 100}%`,
          width: `${a.breite * 100}%`, height: `${a.hoehe * 100}%`,
        });
        regler.value = String(Math.round((a.breite / groessteBreite(a.format)) * 100));
        if (linie && art.hilfslinie) {
          const h = fuerFormat(a, art.hilfslinie.format);
          Object.assign(linie.style, {
            left: `${((h.links - a.links) / a.breite) * 100}%`, top: `${((h.oben - a.oben) / a.hoehe) * 100}%`,
            width: `${(h.breite / a.breite) * 100}%`, height: `${(h.hoehe / a.hoehe) * 100}%`,
          });
        }
        const punkte = Math.round(a.breite * originalBreite);
        warnung.hidden = punkte >= art.breite / 2;
        warnung.textContent = `Der Ausschnitt ist im Original nur ${punkte} Bildpunkte breit — auf großen Bildschirmen wirkt er unscharf. Besser etwas größer wählen oder ein größeres Foto nehmen.`;
      }

      /** Für Vorleseprogramme, nach Tastatur und Regler — nicht bei jeder Mausbewegung */
      let ansageZeit = 0;
      function ansagen() {
        clearTimeout(ansageZeit);
        ansageZeit = window.setTimeout(() => {
          ansage.textContent = `Ausschnitt: ${prozent(a.breite)} der Bildbreite, ${prozent(a.links)} von links, ${prozent(a.oben)} von oben.`;
        }, 300);
      }

      function formatSetzen(i: number) {
        wahl = i;
        formatWahl?.querySelectorAll<HTMLInputElement>('input').forEach((e, j) => { e.checked = j === i; });
      }

      /** Neues Format: gleiche Mitte, gleiche Größe im Verhältnis zum Größtmöglichen */
      function formatWechseln(i: number) {
        const f = formatVon(i);
        const anteil = a.breite / groessteBreite(a.format);
        a = umMitte(groessteBreite(f) * anteil, f, a.links + a.breite / 2, a.oben + a.hoehe / 2);
        formatSetzen(i);
        zeichnen();
        ansagen();
      }

      /** Größer oder kleiner um die Mitte */
      function groesseSetzen(anteil: number) {
        a = umMitte(groessteBreite(a.format) * anteil, a.format, a.links + a.breite / 2, a.oben + a.hoehe / 2);
        zeichnen();
      }

      regler.addEventListener('input', () => { groesseSetzen(Number(regler.value) / 100); ansagen(); });

      /* ---------- Maus, Finger, Stift ---------- */
      let zug: { ecke: string | undefined; x: number; y: number; start: Ausschnitt } | null = null;

      /** Zeigerlage in Anteilen des Fotos */
      const lage = (e: PointerEvent) => {
        const box = buehne.getBoundingClientRect();
        return { x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height };
      };

      buehne.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        const p = lage(e);
        const ecke = (e.target as HTMLElement).dataset.ecke;
        /* Ein Klick neben den Rahmen holt ihn mit seiner Mitte dorthin */
        if (!ecke && e.target !== rahmenEl && !rahmenEl.contains(e.target as Node)) {
          a = umMitte(a.breite, a.format, p.x, p.y);
          zeichnen();
        }
        zug = { ecke, x: p.x, y: p.y, start: { ...a } };
        buehne.setPointerCapture(e.pointerId);
        buehne.dataset.zieht = '';
        rahmenEl.focus({ preventScroll: true });
        e.preventDefault();
      });

      buehne.addEventListener('pointermove', (e) => {
        if (!zug) return;
        const p = lage(e);
        const s = zug.start;
        if (!zug.ecke) {
          a = { ...s, links: begrenzen(s.links + p.x - zug.x, 0, 1 - s.breite), oben: begrenzen(s.oben + p.y - zug.y, 0, 1 - s.hoehe) };
        } else {
          /* Die gegenüberliegende Ecke steht fest; der Rahmen folgt dem
             Zeiger in der Richtung, in der er weiter weg ist */
          const ankerX = zug.ecke[0] === 'l' ? s.links + s.breite : s.links;
          const ankerY = zug.ecke[1] === 'o' ? s.oben + s.hoehe : s.oben;
          const nachLinks = p.x < ankerX;
          const nachOben = p.y < ankerY;
          const umrechnen = s.format / bildFormat;
          const platz = Math.min(nachLinks ? ankerX : 1 - ankerX, (nachOben ? ankerY : 1 - ankerY) * umrechnen);
          const gewuenscht = Math.max(Math.abs(p.x - ankerX), Math.abs(p.y - ankerY) * umrechnen);
          const breite = Math.min(platz, Math.max(gewuenscht, KLEINSTE * groessteBreite(s.format)));
          const hoehe = hoeheZu(breite, s.format);
          a = { links: nachLinks ? ankerX - breite : ankerX, oben: nachOben ? ankerY - hoehe : ankerY, breite, hoehe, format: s.format };
        }
        zeichnen();
      });

      const loslassen = () => {
        if (!zug) return;
        zug = null;
        delete buehne.dataset.zieht;
        ansagen();
      };
      buehne.addEventListener('pointerup', loslassen);
      buehne.addEventListener('pointercancel', loslassen);

      /* ---------- Tastatur ---------- */
      rahmenEl.addEventListener('keydown', (e) => {
        const schritt = e.shiftKey ? 0.1 : 0.01;
        const schieben = (dx: number, dy: number) => {
          a = { ...a, links: begrenzen(a.links + dx, 0, 1 - a.breite), oben: begrenzen(a.oben + dy, 0, 1 - a.hoehe) };
        };
        const anteil = a.breite / groessteBreite(a.format);
        switch (e.key) {
          case 'ArrowLeft': schieben(-schritt, 0); break;
          case 'ArrowRight': schieben(schritt, 0); break;
          case 'ArrowUp': schieben(0, -schritt); break;
          case 'ArrowDown': schieben(0, schritt); break;
          case '+': case '=': groesseSetzen(anteil + 0.05); break;
          case '-': case '_': groesseSetzen(anteil - 0.05); break;
          default: return;
        }
        e.preventDefault();
        zeichnen();
        ansagen();
      });

      zeichnen();
      rahmenEl.focus({ preventScroll: true });
    }
  });
}
