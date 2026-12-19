/**
 * Zugangsschutz für die Redaktion.
 *
 * Alles unter /admin und alles unter /api verlangt eine Anmeldung über
 * Cloudflare Access — mit einer Ausnahme: das Kontaktformular
 * (/api/kontakt) ist öffentlich. Eine neue Schnittstelle ist damit von
 * selbst geschützt; soll eine öffentlich sein, gehört sie hier zu
 * OEFFENTLICH.
 *
 * Cloudflare Access selbst ist die erste Hürde (eingerichtet im
 * Zero-Trust-Dashboard). Diese Prüfung ist die zweite: Sie verifiziert
 * das Access-Token kryptografisch (src/server/access.ts). Unter den
 * Einzeladressen jeder Fassung (<kennung>.dres-nold.pages.dev) ist sie
 * die einzige — vor denen steht Access nicht.
 *
 * Geprüft wird der Pfad entschlüsselt, ohne doppelte Schrägstriche und in
 * Kleinbuchstaben. Der Router von Cloudflare Pages achtet nicht auf Groß-
 * und Kleinschreibung: /api/SAVE landet bei save.ts. Bis Dezember 2026
 * kannte diese Prüfung nur die kleingeschriebenen Namen, und /api/ALLES
 * lieferte alle Inhalte ohne Anmeldung aus (docs/entscheidungen.md,
 * „Sicherheitsprüfung vor der Übergabe").
 *
 * Schreibende Anfragen (alles außer GET und HEAD) müssen außerdem von der
 * Seite selbst kommen (Origin-Kopf, den jeder Browser mitschickt). Sonst
 * könnte eine fremde Seite im Namen einer angemeldeten Person speichern,
 * weil der Browser das Anmelde-Cookie mitsendet (CSRF).
 */
import { angemeldetePerson, type AccessUmgebung } from '../src/server/access';

type Kontext = {
  request: Request;
  env: AccessUmgebung;
  next: () => Promise<Response>;
  data: Record<string, unknown>;
};

const GESCHUETZT = /^\/(admin|api)(\/|$)/;
const OEFFENTLICH = /^\/api\/kontakt\/?$/;

/** Der Pfad, wie ihn die Prüfung vergleicht — im Zweifel strenger als der Router */
export function pfadFuerPruefung(url: string): string {
  let pfad = new URL(url).pathname;
  try {
    pfad = decodeURIComponent(pfad);
  } catch {
    /* ungültig verschlüsselt: so lassen, wie er ist */
  }
  return pfad.replace(/\/{2,}/g, '/').toLowerCase();
}

export function istGeschuetzt(pfad: string): boolean {
  return GESCHUETZT.test(pfad) && !OEFFENTLICH.test(pfad);
}

const abweisen = (text: string, status: number) =>
  new Response(text, {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
  });

export async function onRequest({ request, env, next, data }: Kontext): Promise<Response> {
  if (!istGeschuetzt(pfadFuerPruefung(request.url))) return next();

  const schreibend = request.method !== 'GET' && request.method !== 'HEAD';
  if (schreibend && request.headers.get('Origin') !== new URL(request.url).origin) {
    return abweisen('Speichern und Hochladen gehen nur aus der Redaktion selbst heraus.', 403);
  }

  const person = await angemeldetePerson(request, env);
  if (!person) return abweisen('Anmeldung erforderlich. Bitte über /login anmelden.', 401);

  data.person = person;
  return next();
}
