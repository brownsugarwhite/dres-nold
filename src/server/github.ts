/**
 * Zugriff auf das GitHub-Repo — das „Speichern" der Redaktion.
 *
 * Jede Änderung wird ein Commit auf dem Zweig, der online geht. Damit ist
 * jede Änderung versioniert und rückgängig zu machen; das Repo ist
 * zugleich das Backup (siehe CLAUDE.md).
 *
 * Zwei Wege zu GitHub:
 *   • die Contents-API für einzelne Dateien (Hochladen von Bildern und
 *     Dokumenten) — https://docs.github.com/rest/repos/contents
 *   • die Git-Data-API für das Speichern aus der Redaktion: Mehrere
 *     Inhaltsdateien gehen in EINEM Commit ins Repo, die Seite wird also
 *     nur einmal neu gebaut, und es gibt nie einen halben Stand
 *     (Oktober 2026) — https://docs.github.com/rest/git
 */

export type GithubUmgebung = {
  GITHUB_TOKEN?: string;
  GITHUB_REPO?: string;
  GITHUB_BRANCH?: string;
};

const API = 'https://api.github.com';

function kopf(env: GithubUmgebung): HeadersInit {
  return {
    Authorization: `Bearer ${env.GITHUB_TOKEN ?? ''}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'dres-nold-redaktion',
  };
}

function einstellungen(env: GithubUmgebung) {
  const fehlt = !env.GITHUB_TOKEN ? 'GITHUB_TOKEN' : !env.GITHUB_REPO ? 'GITHUB_REPO' : '';
  if (fehlt) {
    throw new Error(`Die Redaktion ist nicht fertig eingerichtet: In den Einstellungen bei Cloudflare fehlt ${fehlt}. `
      + 'Bitte an die Betreuung der Seite wenden.');
  }
  return { repo: env.GITHUB_REPO!, zweig: env.GITHUB_BRANCH || 'main' };
}

/**
 * Was eine Antwort von GitHub für die Redaktion heißt — in Sätzen, die
 * die Praxis versteht, mit dem, was zu tun ist (Dezember 2026). Vorher
 * stand dort „GitHub: Stand des Zweigs nicht lesbar (401)"; so kam der
 * Ablauf des GitHub-Tokens bei der Praxis an. In Klammern dahinter das
 * Technische für die Betreuung. `status` 0: GitHub war nicht erreichbar.
 */
export function githubFehler(status: number, was: string): Error {
  const technisch = ` (Technisch: GitHub ${status ? `antwortete ${status}` : 'nicht erreichbar'} beim ${was}.)`;
  const betreuung = 'Bitte an die Betreuung der Seite wenden.';
  let satz: string;
  if (status === 401) {
    satz = 'Der Zugang der Redaktion zu GitHub, wo die Inhalte gespeichert werden, ist abgelaufen oder wurde gelöscht. '
      + `Die Seite selbst läuft normal weiter. ${betreuung} Die Anleitung steht in docs/betrieb.md unter „GitHub-Token erneuern".`;
  } else if (status === 403 || status === 429) {
    satz = 'GitHub, wo die Inhalte gespeichert werden, lässt die Redaktion gerade nicht zu — meist nach sehr vielen '
      + `Anfragen kurz hintereinander. Bitte in ein paar Minuten noch einmal versuchen. Bleibt es dabei: ${betreuung}`;
  } else if (status === 404) {
    satz = 'GitHub findet die Inhalte der Seite nicht. Vermutlich wurde das Verzeichnis umbenannt oder verschoben, '
      + `oder der Zugang der Redaktion gilt nicht dafür. ${betreuung}`;
  } else if (status === 0 || status >= 500) {
    satz = 'GitHub, wo die Inhalte gespeichert werden, ist gerade nicht erreichbar oder gestört. '
      + 'Bitte in ein paar Minuten noch einmal versuchen — es geht nichts verloren.';
  } else {
    satz = `GitHub hat die Anfrage nicht angenommen. Bitte noch einmal versuchen. Bleibt es dabei: ${betreuung}`;
  }
  return new Error(satz + technisch);
}

/** `fetch` zu GitHub — ist GitHub nicht erreichbar, eine verständliche Meldung statt eines Netzwerkfehlers */
async function holen(url: string, init: RequestInit, was: string): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch {
    throw githubFehler(0, was);
  }
}

/** Base64 für beliebige Bytes (die GitHub-API erwartet Base64) */
export function alsBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(s);
}

function ausBase64(text: string): Uint8Array {
  const roh = atob(text.replace(/\n/g, ''));
  const bytes = new Uint8Array(roh.length);
  for (let i = 0; i < roh.length; i++) bytes[i] = roh.charCodeAt(i);
  return bytes;
}

/** Liest eine Datei aus dem Repo: Inhalt (als Text) und ihre `sha`. */
export async function dateiLesen(
  env: GithubUmgebung,
  pfad: string,
): Promise<{ text: string; sha: string } | null> {
  const { repo, zweig } = einstellungen(env);
  const antwort = await holen(`${API}/repos/${repo}/contents/${pfad}?ref=${encodeURIComponent(zweig)}`, {
    headers: kopf(env),
  }, `Lesen von ${pfad}`);
  if (antwort.status === 404) return null;
  if (!antwort.ok) throw githubFehler(antwort.status, `Lesen von ${pfad}`);
  const daten = (await antwort.json()) as { content: string; sha: string; encoding: string };
  const text = new TextDecoder().decode(ausBase64(daten.content));
  return { text, sha: daten.sha };
}

/**
 * Liest eine Datei unverändert (Bytes) aus dem Repo — für die Vorschau
 * hochgeladener Bilder, die noch nicht veröffentlicht sind
 * (functions/api/bild.ts). `null`, wenn es sie nicht gibt.
 */
export async function rohLesen(env: GithubUmgebung, pfad: string): Promise<ArrayBuffer | null> {
  const { repo, zweig } = einstellungen(env);
  const was = `Lesen von ${pfad}`;
  const antwort = await holen(`${API}/repos/${repo}/contents/${pfad}?ref=${encodeURIComponent(zweig)}`, {
    headers: { ...kopf(env), Accept: 'application/vnd.github.raw' },
  }, was);
  if (antwort.status === 404) return null;
  if (!antwort.ok) throw githubFehler(antwort.status, was);
  return antwort.arrayBuffer();
}

/**
 * Schreibt eine Datei ins Repo (neu oder geändert) als eigenen Commit.
 * `sha` ist die Kennung des bisherigen Standes — GitHub verweigert das
 * Schreiben, wenn sich die Datei inzwischen geändert hat. So gehen
 * keine Änderungen verloren, wenn zwei Personen gleichzeitig arbeiten.
 */
export async function dateiSchreiben(
  env: GithubUmgebung,
  pfad: string,
  inhalt: Uint8Array,
  nachricht: string,
  sha?: string,
): Promise<{ commit: string }> {
  const { repo, zweig } = einstellungen(env);
  const antwort = await holen(`${API}/repos/${repo}/contents/${pfad}`, {
    method: 'PUT',
    headers: { ...kopf(env), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: nachricht,
      content: alsBase64(inhalt),
      branch: zweig,
      ...(sha ? { sha } : {}),
      committer: { name: 'Redaktion dres-nold.de', email: 'redaktion@dres-nold.de' },
    }),
  }, `Schreiben von ${pfad}`);
  if (antwort.status === 409 || antwort.status === 422) {
    throw new Error('Die Datei wurde inzwischen von jemand anderem geändert. Bitte die Seite neu laden und es noch einmal versuchen.');
  }
  if (!antwort.ok) throw githubFehler(antwort.status, `Schreiben von ${pfad}`);
  const daten = (await antwort.json()) as { commit: { sha: string } };
  return { commit: daten.commit.sha };
}

/* ---------- Git-Data-API: mehrere Dateien in einem Commit ---------- */

/** Eine Anfrage an die API; `was` steht in der Meldung, falls GitHub nicht erreichbar ist */
async function anfrage<T>(env: GithubUmgebung, pfad: string, was: string, init: RequestInit = {}): Promise<{ status: number; daten: T | null }> {
  const antwort = await holen(`${API}${pfad}`, {
    ...init,
    headers: { ...kopf(env), ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
  }, was);
  const daten = antwort.status === 204 ? null : ((await antwort.json().catch(() => null)) as T | null);
  return { status: antwort.status, daten };
}

/** Der Commit, auf dem der Zweig gerade steht */
export async function standLesen(env: GithubUmgebung): Promise<string> {
  const { repo, zweig } = einstellungen(env);
  const was = 'Lesen des Stands';
  const { status, daten } = await anfrage<{ object: { sha: string } }>(env, `/repos/${repo}/git/ref/heads/${encodeURIComponent(zweig)}`, was);
  if (status !== 200 || !daten) throw githubFehler(status, was);
  return daten.object.sha;
}

/** Die Dateien eines Ordners (ohne Inhalt) */
export async function ordnerLesen(
  env: GithubUmgebung,
  pfad: string,
  ref?: string,
): Promise<{ name: string; path: string; sha: string; size: number; type: string }[]> {
  const { repo, zweig } = einstellungen(env);
  const { status, daten } = await anfrage<{ name: string; path: string; sha: string; size: number; type: string }[]>(
    env,
    `/repos/${repo}/contents/${pfad}?ref=${encodeURIComponent(ref ?? zweig)}`,
    `Lesen des Ordners ${pfad}`,
  );
  if (status === 404) return [];
  if (status !== 200 || !Array.isArray(daten)) throw githubFehler(status, `Lesen des Ordners ${pfad}`);
  return daten;
}

/** Eine Textdatei in einem bestimmten Stand */
export async function textLesen(env: GithubUmgebung, pfad: string, ref: string): Promise<string | null> {
  const { repo } = einstellungen(env);
  const { status, daten } = await anfrage<{ content: string }>(env, `/repos/${repo}/contents/${pfad}?ref=${encodeURIComponent(ref)}`, `Lesen von ${pfad}`);
  if (status === 404) return null;
  if (status !== 200 || !daten) throw githubFehler(status, `Lesen von ${pfad}`);
  return new TextDecoder().decode(ausBase64(daten.content));
}

/** Welche Dateien sich zwischen zwei Ständen geändert haben */
export async function geaenderteDateien(env: GithubUmgebung, von: string, bis: string): Promise<string[]> {
  if (von === bis) return [];
  const { repo } = einstellungen(env);
  const was = 'Vergleichen der Stände';
  const { status, daten } = await anfrage<{ files?: { filename: string }[] }>(env, `/repos/${repo}/compare/${encodeURIComponent(von)}...${encodeURIComponent(bis)}`, was);
  if (status !== 200 || !daten) throw githubFehler(status, was);
  return (daten.files ?? []).map((f) => f.filename);
}

export class Konflikt extends Error {}

/**
 * Schreibt mehrere Textdateien in EINEM Commit auf den Zweig.
 * `inhalt: null` löscht eine Datei.
 *
 * Der Zweig wird nur vorwärts bewegt (`force: false`). Hat ihn in der
 * Zwischenzeit jemand anderes bewegt — etwa ein Bild-Upload —, wird
 * einmal auf dem neuen Stand wiederholt; die Prüfung, ob dabei eine
 * fremde Änderung an DENSELBEN Dateien überschrieben würde, macht der
 * Aufrufer vorher (functions/api/save.ts).
 */
export async function dateienSchreiben(
  env: GithubUmgebung,
  dateien: { pfad: string; inhalt: string | null }[],
  nachricht: string,
): Promise<{ commit: string }> {
  const { repo, zweig } = einstellungen(env);
  for (let versuch = 0; versuch < 2; versuch++) {
    const kopfStand = await standLesen(env);
    const basis = await anfrage<{ tree: { sha: string } }>(env, `/repos/${repo}/git/commits/${kopfStand}`, 'Lesen des Commits');
    if (basis.status !== 200 || !basis.daten) throw githubFehler(basis.status, 'Lesen des Commits');

    const baum = await anfrage<{ sha: string }>(env, `/repos/${repo}/git/trees`, 'Anlegen des Dateibaums', {
      method: 'POST',
      body: JSON.stringify({
        base_tree: basis.daten.tree.sha,
        tree: dateien.map((d) =>
          d.inhalt === null
            ? { path: d.pfad, mode: '100644', type: 'blob', sha: null }
            : { path: d.pfad, mode: '100644', type: 'blob', content: d.inhalt },
        ),
      }),
    });
    if (baum.status !== 201 || !baum.daten) throw githubFehler(baum.status, 'Anlegen des Dateibaums');

    const commit = await anfrage<{ sha: string }>(env, `/repos/${repo}/git/commits`, 'Anlegen des Commits', {
      method: 'POST',
      body: JSON.stringify({
        message: nachricht,
        tree: baum.daten.sha,
        parents: [kopfStand],
        committer: { name: 'Redaktion dres-nold.de', email: 'redaktion@dres-nold.de' },
      }),
    });
    if (commit.status !== 201 || !commit.daten) throw githubFehler(commit.status, 'Anlegen des Commits');

    const ref = await anfrage(env, `/repos/${repo}/git/refs/heads/${encodeURIComponent(zweig)}`, 'Weitersetzen des Zweigs', {
      method: 'PATCH',
      body: JSON.stringify({ sha: commit.daten.sha, force: false }),
    });
    if (ref.status === 200) return { commit: commit.daten.sha };
    // 422: Der Zweig ist inzwischen weiter — einmal auf dem neuen Stand
    if (ref.status !== 422) throw githubFehler(ref.status, 'Weitersetzen des Zweigs');
  }
  throw new Konflikt('Die Inhalte wurden gerade gleichzeitig an anderer Stelle geändert. Bitte noch einmal auf „Veröffentlichen" drücken.');
}
