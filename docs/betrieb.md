# Betrieb der Seite

Für alle, die die Seite betreuen — die Praxis oder wer ihr hilft.
Technische Vorkenntnisse sind nicht nötig; wo Befehle stehen, sind sie
zum Kopieren gedacht.

## Die Bausteine

| Baustein | Konto | Wofür |
|---|---|---|
| **GitHub** (`github.com/brownsugarwhite/dres-nold`) | Florian, später Praxis | Speichert Code und Inhalte. Jede Änderung ist ein Eintrag im Verlauf und lässt sich wiederherstellen. |
| **Cloudflare Pages** (Projekt `dres-nold`) | Praxis | Baut die Seite und liefert sie aus. Kostenlos. |
| **Cloudflare Access** (Zero Trust) | dasselbe Konto | Die Anmeldung unter `/login` per E-Mail-Code. Kostenlos bis 50 Personen. |
| **Cloudflare DNS** | dasselbe Konto | Verwaltet die Domain `dres-nold.de`. **MX-Einträge nie anfassen** — sonst kommt keine Praxis-E-Mail mehr an. |
| **Resend** | Praxis | Versendet die Nachrichten aus dem Kontaktformular an info@dres-nold.de. Kostenlos bis 3 000 im Monat. |

## Wie eine Änderung online geht

1. Anmelden unter **dres-nold.de/login** (E-Mail-Adresse, Code aus der E-Mail).
2. Im Seitenplan links einen Block wählen, ändern — beliebig viele
   Blöcke nacheinander —, dann unten **Veröffentlichen**.
3. Das Veröffentlichen legt **einen** Eintrag im GitHub-Verlauf an
   („Redaktion: … geändert"), auch wenn mehrere Dateien betroffen sind.
4. GitHub baut die Seite neu und spielt sie auf Cloudflare auf (Workflow
   „Veröffentlichen", etwa eine Minute).
5. Der Build schreibt `/stand.json` (Commit und Zeit). Die Redaktion
   fragt sie ab und meldet „Online ✓", sobald der neue Stand ausgeliefert
   wird.

**Hochladen allein baut nicht neu.** Bilder und Dateien landen sofort im
Repo, aber mit `[skip ci]` im Commit — online gehen sie mit dem nächsten
Veröffentlichen. So löst nicht jedes Bild einen eigenen Neubau aus.

Außerdem baut GitHub die Seite **jede Nacht um 03:00 UTC** neu — nur so
schaltet die Hinweis-Blase am Stichtag um.

## Zugangsdaten, die es gibt

Alle liegen als „Secrets" in den jeweiligen Konten, nirgends im Code.

| Wo | Name | Was |
|---|---|---|
| GitHub → Settings → Secrets → Actions | `CLOUDFLARE_API_TOKEN` | erlaubt dem Workflow das Aufspielen |
| GitHub → Settings → Secrets → Actions | `CLOUDFLARE_ACCOUNT_ID` | Konto-Kennung |
| Cloudflare Pages → Settings → Variables and Secrets | `GITHUB_TOKEN` | erlaubt der Redaktion das Lesen und Speichern im Repo (läuft nicht ab, siehe unten) |
| Cloudflare Pages → Settings → Variables and Secrets | `RESEND_API_KEY` | Versand des Kontaktformulars |
| Cloudflare Pages → Settings → Variables and Secrets | `ACCESS_AUD` | Kennung der Access-Anwendung (Zero Trust → Access → Applications → „Redaktion dres-nold" → Overview → Application Audience Tag) |
| Cloudflare Pages → Settings → Variables and Secrets | `ACCESS_TEAM`, `GITHUB_REPO`, `GITHUB_BRANCH`, `KONTAKT_EMPFAENGER`, `KONTAKT_ABSENDER` | schlichte Einstellungen, stehen auch in `wrangler.toml` |

### GitHub-Token erneuern

Das erste Token (14. September 2026) lief nach 90 Tagen ab; die
Redaktion meldete am 19. Dezember 2026 „GitHub: Stand des Zweigs nicht
lesbar (401)" und lud nicht mehr. Seitdem ist das Token **ohne Ablauf**
(„No expiration", Florian, 19. Dezember 2026): Es darf nur dieses eine
Repo und nur dessen Inhalte, und ein Ablaufdatum hätte die Redaktion
jedes Jahr ohne Vorwarnung stillgelegt.

Erneuern also nur, wenn das Token gelöscht wurde, versehentlich
herausgegeben wurde oder das Repo in ein anderes Konto umzieht. Die
Redaktion meldet dann: „Der Zugang der Redaktion zu GitHub … ist
abgelaufen oder wurde gelöscht" — die Seite selbst läuft weiter.

1. GitHub → Settings → Developer settings → Personal access tokens →
   **Fine-grained tokens** → beim Token „dres-nold Redaktion" auf
   **Regenerate token** (behält Repo und Rechte) — oder neu: Generate new
   token, Repository access **Only select repositories** → `dres-nold`,
   Repository permissions → **Contents: Read and write**
2. Laufzeit: **No expiration**
3. Token kopieren (GitHub zeigt es nur einmal) und in Cloudflare Pages als
   Secret `GITHUB_TOKEN` (Production) einsetzen — oder im Terminal:
   `npx wrangler pages secret put GITHUB_TOKEN --project-name dres-nold`
4. **Neu aufspielen**, sonst gilt noch das alte: GitHub → Actions →
   „Veröffentlichen" → Run workflow (oder `gh workflow run veroeffentlichen.yml`).
   Ein geändertes Secret gilt erst ab dem nächsten Aufspielen.
5. Das Token nirgends sonst ablegen — kommt es heraus, bleibt es gültig,
   bis jemand es löscht.

## Wer sich anmelden darf

Cloudflare → Zero Trust → Access → Applications → „Redaktion dres-nold" →
Policies → Regel „E-Mail-Adressen": Adressen ergänzen oder entfernen.
Fertig, keine Passwörter, nichts weiter.

## Einen alten Stand wiederherstellen

Jede Änderung ist ein Commit im GitHub-Repo. Auf github.com unter
„Commits" den gewünschten Stand suchen, die betroffene Datei in
`src/content/` öffnen und ihren Inhalt in der Redaktion übernehmen — oder
(wer mit Git umgehen kann) `git revert <commit>` und pushen.

## Wenn etwas nicht geht

| Symptom | Ursache | Abhilfe |
|---|---|---|
| Redaktion meldet „Inzwischen hat jemand anderes dasselbe geändert" (409) | Seit dem Laden wurde **dieselbe** Inhaltsdatei geändert — von einer anderen Person oder direkt im Repo. Uploads und andere Dateien lösen das nicht aus | eigene Texte kopieren, Seite neu laden, Änderung erneut vornehmen |
| Redaktion meldet „Die Anmeldung ist abgelaufen" | Access-Sitzung abgelaufen | in einem neuen Tab `/login` öffnen, anmelden, in der Redaktion noch einmal „Veröffentlichen" — die Eingaben stehen noch da |
| Redaktion meldet „Redaktion wurde erneuert – bitte neu laden" (410) | ein Tab mit der Redaktion von vor Oktober 2026 | Seite neu laden |
| „Online ✓" kommt nicht, obwohl der Workflow grün ist | `/stand.json` wird zwischengespeichert | `public/_headers` muss für `/stand.json` `no-store` setzen |
| Nach dem Anmelden wirft der erste Klick zurück auf den Anmeldebildschirm | Ein Verweis auf `/cdn-cgi/access/logout` wird vorgeholt und meldet dabei ab | Alle Verweise der Redaktion brauchen `data-astro-prefetch="false"` (siehe `src/layouts/Redaktion.astro`) |
| Redaktion meldet „Der Zugang der Redaktion zu GitHub … ist abgelaufen oder wurde gelöscht" (technisch: 401) | `GITHUB_TOKEN` abgelaufen oder gelöscht | Token erneuern (oben) |
| „GitHub findet die Inhalte der Seite nicht" (404) | Repo umbenannt oder umgezogen, `GITHUB_REPO` stimmt nicht, oder das Token gilt nicht für das Repo | `GITHUB_REPO` in Cloudflare prüfen, sonst Token für das richtige Repo anlegen |
| „GitHub … lässt die Redaktion gerade nicht zu" (403/429) oder „… nicht erreichbar oder gestört" (5xx) | zu viele Anfragen oder Störung bei GitHub | ein paar Minuten warten; Störungen meldet githubstatus.com |
| „Die Redaktion ist nicht fertig eingerichtet: … fehlt …" | Secret oder Variable in Cloudflare fehlt | in Cloudflare Pages setzen, neu aufspielen |
| Änderung nach 5 Minuten nicht online | Workflow fehlgeschlagen | GitHub → Actions → letzten Lauf öffnen; meist eine kaputte Inhaltsdatei (steht dort im Klartext) |
| Kontaktformular: „Der Versand ist noch nicht eingerichtet" | `RESEND_API_KEY` fehlt | in Cloudflare Pages setzen |
| Hinweis-Blase erscheint nicht am Stichtag | nächtlicher Neubau lief nicht | GitHub → Actions → „Veröffentlichen" → Run workflow |

## Regelmäßig

- **Alle paar Monate (Technik-Helfer):** Abhängigkeiten aktualisieren —
  `npm audit` und `npm outdated` ansehen, `npm update` einspielen, dann
  `npm run build`, `npm test`, `npm run pruefen`,
  `node tests/verhalten.mjs` und `node tests/redaktion.mjs`; erst wenn
  alles grün ist, pushen. Bricht der Build nach einer Aktualisierung ab,
  bleibt online zwar der letzte gute Stand — aber auch die Änderungen der
  Redaktion gehen dann nicht mehr online, bis der Fehler behoben ist.
  Hinweise auf Sicherheitslücken schickt GitHub nur, wenn unter Settings →
  Code security die „Dependabot alerts" eingeschaltet sind (Stand
  Dezember 2026: aus).
- **Was `npm audit` noch meldet (Dezember 2026):** nur Lücken in Astro 5
  selbst und in Paketen, die Astro mitbringt. Sie betreffen
  Server-Rendering, `define:vars`, den Entwicklungsserver unter Windows und
  Astros eigene Bildoptimierung mit fremden Bildern — nichts davon nutzt
  diese Seite: Sie wird rein statisch gebaut, und hochgeladene Bilder
  verarbeitet `scripts/bilder-varianten.mjs` mit dem eigenen, aktuellen
  sharp. Behoben sind sie erst in Astro 7; der Umstieg ist ein eigenes
  Vorhaben, mit gründlichem Test der Übergänge.
- **wrangler** (das Aufspiel-Werkzeug) ist im Workflow auf eine genaue
  Fassung festgelegt (`wrangler@4.176.0`): Beim Aufspielen liegt das
  Cloudflare-Token in der Umgebung, und eine kompromittierte neue Fassung
  von npm soll es nie zu sehen bekommen. Etwa einmal im Jahr — oder wenn
  das Aufspielen mit einer Meldung über eine veraltete Fassung abbricht —
  die Zahl in `.github/workflows/veroeffentlichen.yml` auf die aktuelle
  Fassung setzen (`npm view wrangler version`) und den nächsten Lauf unter
  GitHub → Actions beobachten.
- **Die Actions von GitHub** im selben Workflow (`actions/checkout`,
  `actions/setup-node`) stehen auf ihrer Hauptversion, seit Dezember 2026
  `@v7`. Zeigt ein Lauf unter GitHub → Actions den Hinweis, dass sie auf
  einer veralteten Node-Fassung laufen („Node.js … is deprecated"), die
  Zahl auf die neueste Hauptversion setzen (Releases unter
  github.com/actions/checkout und github.com/actions/setup-node; vorher
  die Hinweise zu „Breaking Changes" lesen) und den nächsten Lauf
  beobachten.
- **Jährlich:** Resend-Konto und Domain-Rechnung im Blick behalten. Das
  GitHub-Token läuft seit Dezember 2026 nicht mehr ab (siehe oben).

## Lokal arbeiten (für Technik-Helfer)

```bash
npm install
npm run dev                  # Vorschau der Seite unter http://localhost:4321
npm run build                # Produktionsbuild nach dist/
npx wrangler pages dev dist  # Seite samt Functions unter http://localhost:8788
```

Für die Functions lokal eine `.dev.vars` anlegen (Vorlage `.dev.vars.example`).
Mit `ENTWICKLUNG=1` ist die Redaktion lokal ohne Anmeldung erreichbar;
`GITHUB_BRANCH=redaktion-test` sorgt dafür, dass Testspeicherungen nicht
auf `main` landen.

**Die Redaktion ohne GitHub ausprobieren:**

```bash
npm run build
npm run redaktion -- --kopie    # http://localhost:4400/admin/ — schreibt in eine Kopie
```

`scripts/redaktion-lokal.mjs` liefert die gebaute Seite aus und spielt
die Schnittstellen nach, mit denselben Prüfregeln wie der Server. Ohne
`--kopie` schreibt es direkt in `src/content/`. `KONFLIKT=1` bzw.
`ABGEMELDET=1` stellen einen Konflikt oder eine abgelaufene Anmeldung
nach. Die Browser-Prüfungen dazu: `node tests/redaktion.mjs` und
`node tests/verhalten.mjs` (Playwright, nur Chromium).
