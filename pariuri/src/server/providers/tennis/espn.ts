/**
 * Tenis: ESPN (JSON public, fara cheie, fara limita oficiala).
 * Alternative evaluate: AcesAPI (500 credite/luna gratuit, actualizare zilnica),
 * Jeff Sackmann tennis_atp/tennis_wta (CSV istoric; repo-urile nu mai raspund stabil).
 * ESPN e singura sursa gratuita cu program zilnic + rezultate + clasament fara cont.
 * Forma, H2H si Elo pe suprafata le calculam local din rezultatele salvate in SQLite.
 * Endpoint-urile sunt neoficiale: parserul e defensiv si orice camp lipsa e ignorat.
 */
import { apiGet, Purpose } from '../http.js';
import type { FixtureStatus, TennisMatch } from '../types.js';

const BASE = 'https://site.api.espn.com/apis/site/v2/sports/tennis';

const SURFACES: [RegExp, TennisMatch['surface']][] = [
  [/roland|french open|monte|madrid|rome|internazionali|barcelona|hamburg|rio|buenos|santiago|estoril|munich|geneva|lyon|bastad|gstaad|kitzbuhel|umag|bucharest|bucuresti|cagliari|marrakech|houston|charleston|bogota|palermo|prague|parma|rabat|strasbourg|lausanne|budapest|warsaw|iasi|clay/i, 'clay'],
  [/wimbledon|queen|halle|eastbourne|s-hertogenbosch|hertogenbosch|stuttgart|mallorca|newport|nottingham|berlin|bad homburg|birmingham|grass/i, 'grass'],
];

export function surfaceFor(tournament: string): TennisMatch['surface'] {
  for (const [re, s] of SURFACES) if (re.test(tournament)) return s;
  return 'hard';
}

const GRAND_SLAM = /australian open|roland garros|french open|wimbledon|us open/i;

function status(st: any): { status: FixtureStatus; retired: boolean } {
  const t = st?.type || {};
  const txt = `${t.description || ''} ${t.detail || ''} ${t.name || ''}`.toLowerCase();
  if (/walkover|w\/o/.test(txt)) return { status: 'ANULAT', retired: true };
  if (/cancel|postpon|abandon/.test(txt)) return { status: /postpon/.test(txt) ? 'AMANAT' : 'ANULAT', retired: false };
  if (/retire/.test(txt)) return { status: 'TERMINAT', retired: true };
  if (t.completed || t.state === 'post') return { status: 'TERMINAT', retired: false };
  if (t.state === 'in') return { status: 'IN_DESFASURARE', retired: false };
  return { status: 'PROGRAMAT', retired: false };
}

export function parseScoreboard(j: any, tour: 'ATP' | 'WTA'): TennisMatch[] {
  const out: TennisMatch[] = [];
  for (const ev of j?.events || []) {
    const tournament: string = ev.name || ev.shortName || 'Turneu';
    const groups: any[] = ev.groupings?.length ? ev.groupings : [{ grouping: { slug: 'singles' }, competitions: ev.competitions || [] }];
    for (const g of groups) {
      const slug = `${g.grouping?.slug || ''} ${g.grouping?.displayName || ''}`.toLowerCase();
      if (slug.includes('doubles') || slug.includes('mixed')) continue;
      for (const c of g.competitions || []) {
        const comps: any[] = c.competitors || [];
        if (comps.length !== 2) continue;
        const sorted = [...comps].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
        const name = (x: any) => x.athlete?.displayName || x.athlete?.fullName || x.displayName || '';
        const p1 = name(sorted[0]);
        const p2 = name(sorted[1]);
        if (!p1 || !p2 || p1.includes('/') || p2.includes('/')) continue; // dublu
        const { status: s, retired } = status(c.status || ev.status);
        const l1: any[] = sorted[0].linescores || [];
        const l2: any[] = sorted[1].linescores || [];
        const sets: [number, number][] = l1.map((x, i) => [Number(x.value ?? 0), Number(l2[i]?.value ?? 0)] as [number, number]).filter(([a, b]) => a + b > 0);
        const winner = sorted[0].winner ? 1 : sorted[1].winner ? 2 : null;
        out.push({
          id: `espn:${c.id}`,
          tour,
          tournament,
          surface: surfaceFor(tournament + ' ' + (c.venue?.fullName || '')),
          round: c.round?.displayName || c.notes?.[0]?.text,
          start: c.date || c.startDate || ev.date,
          p1,
          p2,
          status: s,
          winner,
          sets,
          retired,
          bestOf: tour === 'ATP' && GRAND_SLAM.test(tournament) ? 5 : 3,
        });
      }
    }
  }
  return out;
}

export async function matchesByDate(tour: 'ATP' | 'WTA', date: string, ttlSec: number, purpose: Purpose = 'collect'): Promise<TennisMatch[]> {
  const d = date.replace(/-/g, '');
  const j = await apiGet('espn-tenis', { url: `${BASE}/${tour.toLowerCase()}/scoreboard?dates=${d}`, ttlSec, cost: 1, purpose });
  return parseScoreboard(j, tour);
}

export function parseRankings(j: any): { name: string; rank: number }[] {
  const ranks: any[] = j?.rankings?.[0]?.ranks || j?.ranks || [];
  return ranks
    .map((r) => ({ name: r.athlete?.displayName || r.athlete?.fullName || '', rank: Number(r.current ?? r.rank) }))
    .filter((r) => r.name && r.rank > 0);
}

export async function rankings(tour: 'ATP' | 'WTA'): Promise<{ name: string; rank: number }[]> {
  const j = await apiGet('espn-tenis', { url: `${BASE}/${tour.toLowerCase()}/rankings`, ttlSec: 24 * 3600 });
  return parseRankings(j);
}
