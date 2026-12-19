/**
 * Ein hochgeladenes Bild direkt aus dem Repo — für die Vorschau in der
 * Redaktion (19. Dezember 2026).
 *
 *   GET /api/bild?pfad=/bilder/team/muster.jpg   → die Bilddatei
 *
 * Hochladen baut die Seite nicht neu (`[skip ci]`, hochladen.ts): Bis zum
 * nächsten Veröffentlichen liegt ein neues Bild nur im Repo, unter seiner
 * Adresse auf der Seite gibt es es noch nicht. Die Redaktion zeigte dann
 * statt der Vorschau ein kaputtes Bild — in der Liste „Schon hochgeladen",
 * im Bildfeld und im Zuschneide-Dialog. Jetzt fragt sie in dem Fall hier
 * nach (`bildZeigen` in src/admin/werkzeug.ts).
 *
 * Nur Bilder unter /bilder/ und /icons/eigene/, nur angemeldet
 * (functions/_middleware.ts). SVGs laufen hier nie als Seite: eigene
 * Sicherheitsregel ohne Skripte, und als Bild eingebunden führt der
 * Browser ohnehin nichts aus.
 */
import { rohLesen, type GithubUmgebung } from '../../src/server/github';
import { ohneAnmeldung } from '../../src/server/access';

type Kontext = { request: Request; env: GithubUmgebung; data: { person?: string } };

const TYPEN: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml',
};

/** Erlaubte Pfade: ein Bild unter /bilder/ oder /icons/eigene/, ohne Umwege */
export function bildPfadErlaubt(pfad: string): boolean {
  return /^\/(bilder|icons\/eigene)\/[a-z0-9._\-/]+\.(jpe?g|png|webp|gif|svg)$/i.test(pfad) && !pfad.includes('..');
}

export async function onRequestGet({ request, env, data }: Kontext): Promise<Response> {
  const abgewiesen = ohneAnmeldung(data);
  if (abgewiesen) return abgewiesen;
  const pfad = new URL(request.url).searchParams.get('pfad') ?? '';
  if (!bildPfadErlaubt(pfad)) return new Response('Kein erlaubter Bildpfad', { status: 400 });
  try {
    const bytes = await rohLesen(env, `public${pfad}`);
    if (!bytes) return new Response('Nicht gefunden', { status: 404 });
    const endung = (/\.([a-z]+)$/i.exec(pfad)?.[1] ?? '').toLowerCase();
    return new Response(bytes, {
      headers: {
        'Content-Type': TYPEN[endung] ?? 'application/octet-stream',
        'Cache-Control': 'private, max-age=300',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      },
    });
  } catch (e) {
    return new Response(e instanceof Error ? e.message : 'Lesen fehlgeschlagen', { status: 502 });
  }
}
