/*
  Erster Aufbau einer Seite — und ihr Neuladen.

  Dieses Skript steht blockierend im <head> und läuft VOR dem ersten
  Bild — als eigene Datei, weil die Content-Security-Policy
  (public/_headers) keine eingebetteten Skripte erlaubt. Es setzt zwei
  Kennzeichen an <html>:

  1. `data-neuladen` — Neu laden und Vor/Zurück (Florian, 20. Dezember
     2026: „Beim Reload der Seite oder Unterseite auch mitten in der
     Seite soll nichts aufblitzen, sondern alles genau so geladen werden,
     wie es ist, ohne dass Menüs springen oder wechseln oder das große
     Logo aufblitzt").
     Die gemerkte Scrolltiefe stellt Astro erst wieder her, wenn die
     Skripte laufen (`history.state.scrollY`). Bis dahin zeichnete Safari
     die Seite schon von oben — mit dem großen Logo und den Leisten im
     Zustand des Seitenanfangs — und sprang dann an die gemerkte Stelle.
     Solange das Kennzeichen steht, zeigt die Seite nichts (Safari behält
     so lange das alte Bild) und überblendet nichts (styles/global.css,
     „Neu laden"). Es fällt, sobald alle Skripte gelaufen sind und die
     Bausteine zweimal gezeichnet haben — dann steht alles so da wie
     vorher.

  2. `data-laden` — der erste Aufbau der Startseite (Florian,
     26. September 2026): Nichts blitzt auf. Die Seite beginnt weiß, das
     Logo zeichnet sich ein (Lottie in Startbereich.astro), und erst wenn
     es halb steht, blenden Kontaktzeile, Symbolleiste, Scrollhinweis und
     Hinweis-Karte ein — scharf werdend aus einer Unschärfe
     (styles/global.css, „Erster Seitenaufbau"). Beim Neuladen und bei
     Vor/Zurück nicht: Dann steht das Logo gleich fertig da.

  Zustände von `data-laden`:
    (keins)   alles sichtbar — Unterseiten, Seitenwechsel per Router,
              Neuladen, reduzierte Bewegung, Aufruf mit Sprungmarke,
              ohne JavaScript
    wartet    die Elemente sind unsichtbar und weichgezeichnet
    da        sie blenden ein (setzt Startbereich.astro, wenn das Logo
              halb gezeichnet ist — oder das Sicherheitsnetz hier unten)
*/
(function () {
  /* Läuft nur beim ersten Aufbau des Dokuments. Bei einem Seitenwechsel
     per Router führt Astro dieses Skript nicht erneut aus; falls doch,
     ist das Dokument längst geladen. */
  if (document.readyState !== 'loading') return;

  var wurzel = document.documentElement;

  /* ---------- 1. Neu laden, Vor/Zurück ---------- */
  var art = '';
  try {
    var eintrag = performance.getEntriesByType('navigation')[0];
    art = (eintrag && eintrag.type) || '';
  } catch (fehler) { /* ältere Browser */ }
  if (!art && performance.navigation) {
    art = ['navigate', 'reload', 'back_forward'][performance.navigation.type] || '';
  }
  var wiederholt = art === 'reload' || art === 'back_forward';
  var tiefe = 0;
  try {
    if (history.state && typeof history.state.scrollY === 'number') tiefe = history.state.scrollY;
  } catch (fehler) { /* egal */ }

  if (wiederholt && tiefe > 0) {
    wurzel.setAttribute('data-neuladen', '');
    var gezeigt = false;
    var zeigen = function () {
      if (gezeigt) return;
      gezeigt = true;
      /* Noch einmal genau auf die gemerkte Tiefe: Astro stellt sie her,
         bevor die Bausteine fertig gemessen haben (die Begrüßung wird auf
         Handys noch etwa 15 px höher) — Chromium rückt dann nach, und die
         Seite stand um so viel versetzt. */
      window.scrollTo(0, tiefe);
      wurzel.removeAttribute('data-neuladen');
    };
    /* DOMContentLoaded kommt erst, wenn alle Modul-Skripte gelaufen
       sind — Astro hat die Scrolltiefe dann wiederhergestellt, die
       Leisten kennen ihren Zustand. Im nächsten Bild haben auch die
       Bausteine gezeichnet, die das in `requestAnimationFrame` tun (die
       Parallaxe des Bilderbands) — dann aufdecken. */
    document.addEventListener('DOMContentLoaded', function () {
      /* Die Bilder an der gemerkten Stelle sofort holen (sie tragen
         `loading="lazy"` und kämen sonst erst nach dem ersten Bild an die
         Reihe) — aber nicht auf sie warten: Dauert das Aufdecken zu lange,
         zeigt Safari statt der alten Seite eine leere, weiße (im
         iOS-Simulator gemessen, 20. Dezember 2026). */
      var bilder = document.querySelectorAll('img[loading="lazy"]');
      var fenster = window.innerHeight;
      for (var i = 0; i < bilder.length; i++) {
        var r = bilder[i].getBoundingClientRect();
        if (r.width > 0 && r.bottom > -fenster * 0.5 && r.top < fenster * 1.5) bilder[i].loading = 'eager';
      }
      requestAnimationFrame(zeigen);
    });
    /* Sicherheitsnetz, falls ein Skript nicht lädt */
    window.setTimeout(zeigen, 3000);
  }

  /* ---------- 2. Erster Aufbau der Startseite ---------- */
  if (wiederholt) return;
  /* Nur die Startseite, und nur ohne Sprungmarke — wer bei „#team"
     landet, sieht das Logo gar nicht. */
  if (location.pathname !== '/' || (location.hash && location.hash !== '#start')) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  wurzel.setAttribute('data-laden', 'wartet');

  /* Scrollt der Besucher schon, bevor das Logo steht: sofort alles
     zeigen, ohne Übergang; das Logo übernimmt fertig gezeichnet
     (Startbereich.astro). */
  window.addEventListener('scroll', function () {
    if (wurzel.getAttribute('data-laden') === 'wartet') wurzel.removeAttribute('data-laden');
  }, { once: true, passive: true });

  /* Sicherheitsnetz: Kommt die Logo-Animation nicht in Gang (langsames
     Netz, Fehler im Modulbündel), erscheint nach 2,5 s trotzdem alles —
     dann mit dem statischen Logo. */
  window.setTimeout(function () {
    if (wurzel.getAttribute('data-laden') === 'wartet') wurzel.setAttribute('data-laden', 'da');
  }, 2500);
})();
