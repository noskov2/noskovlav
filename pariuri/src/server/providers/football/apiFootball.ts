/**
 * API-Football (api-sports.io), plan Free: 100 requesturi/zi.
 * Documentatie: https://www.api-football.com/documentation-v3
 */
import { apiGet, Purpose } from '../http.js';
import { config } from '../../config.js';
import type { FootballFixture, FixtureStatus, Injury, OddsQuote, StandingRow } from '../types.js';
import { removeMargin } from '../../analysis/odds.js';

const BASE = 'https://v3.football.api-sports.io';

function headers() {
  return { 'x-apisports-key': config.apiFootballKey };
}

function readHeaders(h: Headers) {
  const rem = h.get('x-ratelimit-requests-remaining');
  const lim = h.get('x-ratelimit-requests-limit');
  return { remaining: rem != null ? Number(rem) : null, limit: lim != null ? Number(lim) : null };
}

/** API-Football intoarce erorile in corpul raspunsului (HTTP 200). */
function check(json: any): string | null {
  const e = json?.errors;
  if (!e) return null;
  if (Array.isArray(e) && e.length === 0) return null;
  if (typeof e === 'object' && Object.keys(e).length === 0) return null;
  return JSON.stringify(e);
}

export const enabled = () => !!config.apiFootballKey;

async function get(path: string, ttlSec: number, purpose: Purpose = 'collect') {
  return apiGet('api-football', { url: BASE + path, headers: headers(), ttlSec, readHeaders, check, purpose });
}

const STATUS: Record<string, FixtureStatus> = {
  TBD: 'PROGRAMAT', NS: 'PROGRAMAT', '1H': 'IN_DESFASURARE', HT: 'IN_DESFASURARE', '2H': 'IN_DESFASURARE', ET: 'IN_DESFASURARE',
  BT: 'IN_DESFASURARE', P: 'IN_DESFASURARE', SUSP: 'IN_DESFASURARE', INT: 'IN_DESFASURARE', LIVE: 'IN_DESFASURARE',
  FT: 'TERMINAT', AET: 'TERMINAT', PEN: 'TERMINAT', PST: 'AMANAT', CANC: 'ANULAT', ABD: 'ANULAT', AWD: 'ANULAT', WO: 'ANULAT',
};

export function parseFixture(f: any): FootballFixture {
  const ft = f.score?.fulltime;
  return {
    id: `af:${f.fixture.id}`,
    providerId: f.fixture.id,
    start: f.fixture.date,
    leagueId: f.league.id,
    league: f.league.name,
    season: f.league.season,
    round: f.league.round,
    homeId: f.teams.home.id,
    home: f.teams.home.name,
    awayId: f.teams.away.id,
    away: f.teams.away.name,
    status: STATUS[f.fixture.status?.short] || 'PROGRAMAT',
    // scorul dupa 90 de minute (pariurile se deconteaza pe timp regulamentar)
    hg: ft?.home ?? (f.fixture.status?.short === 'FT' ? f.goals?.home : null) ?? null,
    ag: ft?.away ?? (f.fixture.status?.short === 'FT' ? f.goals?.away : null) ?? null,
  };
}

/** Toate meciurile dintr-o zi (un singur request pentru toata lumea). */
export async function fixturesByDate(date: string, opts: { ttlSec: number; purpose?: Purpose }): Promise<FootballFixture[]> {
  const j = await get(`/fixtures?date=${date}&timezone=${encodeURIComponent(config.tz)}`, opts.ttlSec, opts.purpose);
  return (j.response || []).map(parseFixture);
}

export async function headToHead(homeId: number, awayId: number): Promise<FootballFixture[]> {
  const j = await get(`/fixtures/headtohead?h2h=${homeId}-${awayId}`, 7 * 86400);
  return (j.response || []).map(parseFixture).filter((f: FootballFixture) => f.status === 'TERMINAT');
}

export async function injuriesByFixture(fixtureId: number): Promise<Injury[]> {
  const j = await get(`/injuries?fixture=${fixtureId}`, 6 * 3600);
  return (j.response || []).map((r: any) => ({ teamId: r.team.id, player: r.player.name, reason: r.player.reason, type: r.player.type }));
}

export async function standings(leagueId: number, season: number): Promise<StandingRow[]> {
  const j = await get(`/standings?league=${leagueId}&season=${season}`, 20 * 3600);
  const groups: any[] = j.response?.[0]?.league?.standings || [];
  return groups.flat().map((r: any) => ({ teamId: r.team.id, team: r.team.name, rank: r.rank, points: r.points, played: r.all?.played, form: r.form }));
}

/** Cornere dintr-un meci terminat. */
export async function fixtureCorners(fixtureId: number, purpose: Purpose = 'collect'): Promise<{ home: number; away: number } | null> {
  const j = await get(`/fixtures/statistics?fixture=${fixtureId}`, 30 * 86400, purpose);
  const teams: any[] = j.response || [];
  if (teams.length < 2) return null;
  const c = (t: any) => {
    const s = (t.statistics || []).find((x: any) => x.type === 'Corner Kicks');
    return s?.value == null ? null : Number(s.value);
  };
  const home = c(teams[0]);
  const away = c(teams[1]);
  return home == null || away == null ? null : { home, away };
}

/** Un singur meci (pentru verificarea rezultatelor). */
export async function fixtureById(id: number, purpose: Purpose = 'results'): Promise<FootballFixture | null> {
  const j = await get(`/fixtures?id=${id}`, 1800, purpose);
  const f = j.response?.[0];
  return f ? parseFixture(f) : null;
}

const median = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * Cotele pentru un meci: 1X2, sansa dubla, GG/NG, cornere peste/sub.
 * Pentru fiecare selectie se ia mediana intre case; marja se scoate pe fiecare piata.
 */
export async function oddsByFixture(fixtureId: number): Promise<OddsQuote[]> {
  const j = await get(`/odds?fixture=${fixtureId}`, 3 * 3600);
  const bms: any[] = j.response?.[0]?.bookmakers || [];
  return parseOddsBookmakers(bms);
}

export function parseOddsBookmakers(bms: any[]): OddsQuote[] {
  const acc = new Map<string, { market: OddsQuote['market']; selection: string; line?: number; prices: number[] }>();
  const add = (market: OddsQuote['market'], selection: string, price: number, line?: number) => {
    if (!(price > 1)) return;
    const k = `${market}|${selection}|${line ?? ''}`;
    if (!acc.has(k)) acc.set(k, { market, selection, line, prices: [] });
    acc.get(k)!.prices.push(price);
  };
  for (const bm of bms) {
    for (const bet of bm.bets || []) {
      const name: string = bet.name;
      for (const v of bet.values || []) {
        const val = String(v.value);
        const odd = Number(v.odd);
        if (name === 'Match Winner') add('1X2', val === 'Home' ? '1' : val === 'Draw' ? 'X' : '2', odd);
        else if (name === 'Double Chance') {
          const m: Record<string, string> = { 'Home/Draw': '1X', 'Draw/Away': 'X2', 'Home/Away': '12' };
          if (m[val]) add('DC', m[val], odd);
        } else if (name === 'Both Teams Score') add('GG', val === 'Yes' ? 'GG' : 'NG', odd);
        else if (name === 'Corners Over Under' || name === 'Total Corners') {
          const mm = val.match(/^(Over|Under)\s+([\d.]+)/i);
          if (mm) add('CORNERE', mm[1].toLowerCase() === 'over' ? 'PESTE' : 'SUB', odd, Number(mm[2]));
        }
      }
    }
  }
  return marketsToQuotes([...acc.values()].map((x) => ({ ...x, odds: median(x.prices), n: x.prices.length })), 'API-Football');
}

/** Grupeaza pe piete si scoate marja. */
export function marketsToQuotes(
  rows: { market: OddsQuote['market']; selection: string; line?: number; odds: number; n: number }[],
  source: string,
): OddsQuote[] {
  const groups = new Map<string, typeof rows>();
  for (const r of rows) {
    const g = `${r.market}|${r.line ?? ''}`;
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g)!.push(r);
  }
  const out: OddsQuote[] = [];
  for (const [, g] of groups) {
    const market = g[0].market;
    const expected = market === '1X2' || market === 'DC' ? 3 : 2;
    if (g.length !== expected) continue; // piata incompleta: nu putem scoate marja corect
    const total = market === 'DC' ? 2 : 1; // la sansa dubla probabilitatile insumeaza 2
    const fair = removeMargin(g.map((r) => r.odds), total);
    g.forEach((r, i) => out.push({ market, selection: r.selection, line: r.line, odds: Math.round(r.odds * 100) / 100, implied: fair[i], source, bookmakers: r.n }));
  }
  return out;
}
