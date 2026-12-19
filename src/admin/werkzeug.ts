/**
 * Kleine Werkzeuge der Redaktion: Elemente bauen, Kennungen bilden,
 * Anfragen an die Schnittstellen.
 */

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  eigenschaften: Partial<HTMLElementTagNameMap[K]> & { class?: string; text?: string; [attr: `data-${string}` | `aria-${string}`]: string } = {},
  kinder: (Node | string | null | undefined | false)[] = [],
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  const { class: klasse, text, ...rest } = eigenschaften as Record<string, unknown>;
  if (klasse) e.className = String(klasse);
  if (text) e.textContent = String(text);
  for (const [name, wert] of Object.entries(rest)) {
    if (name.startsWith('data-') || name.startsWith('aria-')) e.setAttribute(name, String(wert));
    else (e as unknown as Record<string, unknown>)[name] = wert;
  }
  for (const k of kinder) if (k != null && k !== false) e.append(k);
  return e;
}

let zaehler = 0;
export const neueId = () => `f${++zaehler}`;

/** „Zahnärztliche Prophylaxe" → „zahnaerztliche-prophylaxe" */
export function kennungAus(text: string): string {
  return text
    .toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '');
}

/** Eine Kennung, die es in `vergeben` noch nicht gibt: name, name-2 … */
export function freieKennung(wunsch: string, vergeben: Iterable<string>, ersatz = 'abschnitt'): string {
  const belegt = new Set(vergeben);
  const stamm = kennungAus(wunsch) || ersatz;
  let k = stamm;
  for (let n = 2; belegt.has(k); n++) k = `${stamm}-${n}`;
  return k;
}

/** Tiefe Kopie eines JSON-Werts */
export const kopie = <T>(wert: T): T => JSON.parse(JSON.stringify(wert)) as T;

/* ------------------------------------------------------------------ */
/* Anfragen an die Schnittstellen                                      */
/* ------------------------------------------------------------------ */

/**
 * Sagt, warum eine Anfrage abgewiesen wurde — die drei Fälle sehen für
 * den Bediener gleich aus, verlangen aber ganz Verschiedenes.
 *
 *   Umleitung   Cloudflare Access hat die Anfrage abgefangen: nicht (mehr)
 *               angemeldet. Hilft: neu anmelden.
 *   401         Access hat durchgelassen, aber die eigene Prüfung in
 *               functions/_middleware.ts erkennt das Token nicht an.
 *               Neu anmelden hilft dann NICHT — meist stimmt ACCESS_AUD
 *               oder ACCESS_TEAM in den Pages-Einstellungen nicht mehr
 *               mit der Access-Anwendung überein (docs/betrieb.md).
 *   403         Angemeldet, aber nicht berechtigt.
 */
export function abweisungErklaeren(antwort: Response): string {
  const weiter = ' Ihre Eingaben stehen noch hier — es geht nichts verloren.';
  if (antwort.status === 401) {
    return 'Die Anmeldung wird gerade nicht anerkannt, und neu anmelden hilft hier nicht. '
      + 'Bitte an die Betreuung der Seite wenden. (Technisch: 401 — ACCESS_AUD oder '
      + 'ACCESS_TEAM in den Einstellungen bei Cloudflare passen nicht zur Access-Anwendung.)' + weiter;
  }
  if (antwort.status === 403) {
    return 'Mit dieser Anmeldung lässt sich die Redaktion nicht ändern. Bitte an die '
      + 'Betreuung der Seite wenden. (Technisch: 403.)' + weiter;
  }
  return 'Die Anmeldung ist abgelaufen. Bitte in einem neuen Tab /login öffnen, '
    + 'anmelden — und dann hier noch einmal auf „Veröffentlichen" drücken.' + weiter;
}

/**
 * Anfrage an /api/… — mit `redirect: 'manual'`.
 *
 * Läuft die Anmeldung ab, antwortet Cloudflare Access nicht mit einem
 * Fehler, sondern mit einer Umleitung auf seine Anmeldeseite. Die liegt
 * auf einem anderen Server; folgt der Browser ihr, bricht er die
 * Anfrage aus Sicherheitsgründen ab — in der Redaktion kam dann
 * „Keine Verbindung" an, obwohl die Verbindung stand (Florian,
 * 17. September 2026). Mit `redirect: 'manual'` kommt die Umleitung als
 * `opaqueredirect` zurück und ist erkennbar.
 */
export async function anfrage(pfad: string, optionen: RequestInit = {}): Promise<Response> {
  try {
    return await fetch(pfad, { redirect: 'manual', ...optionen });
  } catch {
    /* Ohne Netz meldet der Browser nur „Failed to fetch" bzw. „Load
       failed" — auf Englisch und ohne Hinweis, was zu tun ist */
    throw new Error('Keine Verbindung zum Server. Bitte die Internetverbindung prüfen und es dann noch einmal versuchen.');
  }
}

/** Steht die Anmeldung noch? */
export function angemeldet(antwort: Response): boolean {
  return antwort.type !== 'opaqueredirect' && antwort.status !== 401 && antwort.status !== 403;
}

/**
 * Antwort als JSON lesen. Kommt kein JSON — etwa eine Fehlerseite des
 * Servers —, sagt die Meldung wenigstens, welcher Status kam.
 */
export async function alsJson<T>(antwort: Response): Promise<T> {
  const text = await antwort.text();
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error('Der Server hat nicht wie erwartet geantwortet. Bitte in ein paar Minuten noch einmal versuchen; '
      + `bleibt es dabei, an die Betreuung der Seite wenden. (Technisch: Antwort ohne JSON, Status ${antwort.status || 'unbekannt'}.)`);
  }
}

/**
 * Lädt eine Datei hoch (functions/api/hochladen.ts) und liefert ihren
 * Pfad. Bis die Seite neu gebaut ist, gibt es die Datei unter diesem
 * Pfad noch nicht — die Vorschau nimmt so lange die Datei aus dem
 * Browser (`vorschauVon`), auch im Zuschneide-Dialog.
 */
const lokaleVorschau = new Map<string, string>();
const lokaleMasse = new Map<string, { breite: number; hoehe: number }>();
export const vorschauVon = (pfad: string) => lokaleVorschau.get(pfad) ?? pfad;
/** Breite und Höhe des Originals eines eben hochgeladenen Bildes — die Vorschau ist verkleinert */
export const masseVon = (pfad: string) => lokaleMasse.get(pfad);

/** Ein Bild direkt aus dem Repo (functions/api/bild.ts) */
export const ausDemRepo = (pfad: string) => `/api/bild?pfad=${encodeURIComponent(pfad)}`;

/**
 * Zeigt ein Bild der Seite in einem `<img>`. In dieser Sitzung
 * hochgeladen: die Vorschau aus dem Browser. Sonst die Datei der Seite —
 * und gibt es die noch nicht (hochgeladen, aber noch nicht
 * veröffentlicht), dieselbe Datei direkt aus dem Repo. Vorher stand an
 * dieser Stelle ein kaputtes Bild (Florian, 19. Dezember 2026).
 */
export function bildZeigen(bild: HTMLImageElement, pfad: string): void {
  bild.onerror = null;
  const lokal = lokaleVorschau.get(pfad);
  if (lokal) {
    bild.src = lokal;
    return;
  }
  bild.onerror = () => {
    bild.onerror = null;
    bild.src = ausDemRepo(pfad);
  };
  bild.src = pfad;
}

/** Eine Datei als data:-Adresse */
const alsDataUrl = (datei: Blob) => new Promise<string>((fertig, fehler) => {
  const leser = new FileReader();
  leser.onload = () => fertig(String(leser.result));
  leser.onerror = () => fehler(leser.error);
  leser.readAsDataURL(datei);
});

/**
 * Die Vorschau eines Bildes, das gerade hochgeladen wird: als
 * data:-Adresse und höchstens 2 000 Bildpunkte groß.
 *
 * Nicht als blob:-Adresse — die Sicherheitsregeln der Seite
 * (public/_headers, `img-src 'self' data:`) lassen für Bilder nur eigene
 * Dateien und data: zu; eine blob:-Vorschau blieb deshalb leer
 * (Dezember 2026). Verkleinert, weil ein Handyfoto sonst als Text von
 * gut 7 MB im Speicher läge.
 */
async function bildVorschau(datei: File): Promise<{ url: string; breite: number; hoehe: number } | null> {
  if (!/^image\/(jpeg|png|webp|svg\+xml)$/.test(datei.type)) return null;
  const roh = await alsDataUrl(datei);
  if (datei.type === 'image/svg+xml') return { url: roh, breite: 0, hoehe: 0 };
  const bild = new Image();
  bild.src = roh;
  await bild.decode();
  const breite = bild.naturalWidth;
  const hoehe = bild.naturalHeight;
  const faktor = Math.min(1, 2000 / Math.max(breite, hoehe));
  if (faktor === 1 && datei.size < 1.5e6) return { url: roh, breite, hoehe };
  const leinwand = document.createElement('canvas');
  leinwand.width = Math.round(breite * faktor);
  leinwand.height = Math.round(hoehe * faktor);
  leinwand.getContext('2d')?.drawImage(bild, 0, 0, leinwand.width, leinwand.height);
  /* JPEG bleibt JPEG; PNG und WebP werden WebP, das hält die Transparenz */
  const url = datei.type === 'image/jpeg' ? leinwand.toDataURL('image/jpeg', 0.88) : leinwand.toDataURL('image/webp', 0.9);
  return { url, breite, hoehe };
}

export async function hochladen(datei: File, ordner: string): Promise<string> {
  const form = new FormData();
  form.append('datei', datei);
  form.append('ordner', ordner);
  const [antwort, vorschau] = await Promise.all([
    anfrage('/api/hochladen', { method: 'POST', body: form }),
    bildVorschau(datei).catch(() => null),
  ]);
  if (!angemeldet(antwort)) throw new Error(abweisungErklaeren(antwort));
  const ergebnis = await alsJson<{ ok: boolean; pfad?: string; fehler?: string }>(antwort);
  if (!ergebnis.ok || !ergebnis.pfad) throw new Error(ergebnis.fehler || 'Hochladen fehlgeschlagen.');
  if (vorschau) {
    lokaleVorschau.set(ergebnis.pfad, vorschau.url);
    if (vorschau.breite) lokaleMasse.set(ergebnis.pfad, { breite: vorschau.breite, hoehe: vorschau.hoehe });
  }
  return ergebnis.pfad;
}

/** Was schon hochgeladen ist (functions/api/dateien.ts) */
export async function dateienLesen(ordner: string): Promise<{ pfad: string; name: string; groesse: number }[]> {
  const antwort = await anfrage(`/api/dateien?ordner=${encodeURIComponent(ordner)}`);
  if (!angemeldet(antwort)) throw new Error(abweisungErklaeren(antwort));
  const ergebnis = await alsJson<{ dateien?: { pfad: string; name: string; groesse: number }[]; fehler?: string }>(antwort);
  if (!ergebnis.dateien) throw new Error(ergebnis.fehler || 'Liste nicht lesbar');
  return ergebnis.dateien;
}

/** „1,2 MB" */
export function groesseText(bytes: number): string {
  return bytes > 1e6 ? `${(bytes / 1e6).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(bytes / 1e3))} KB`;
}

/** Eine kurze Ansage für Vorleseprogramme (z. B. nach dem Verschieben) */
export function ansagen(text: string): void {
  const region = document.querySelector<HTMLElement>('[data-ansage]');
  if (!region) return;
  region.textContent = '';
  requestAnimationFrame(() => { region.textContent = text; });
}
