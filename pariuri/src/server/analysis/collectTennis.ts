/** Pasul 1 - tenis: program ESPN + istoric local (Elo, forma, H2H) + cote The Odds API. */
import { logger } from '../log.js';
import { addDays, localDate } from '../time.js';
import * as espn from '../providers/tennis/espn.js';
import * as oddsApi from '../providers/odds/theOddsApi.js';
import { BudgetError, quota } from '../providers/http.js';
import type { OddsQuote, TennisMatch } from '../providers/types.js';
import { samePlayer } from '../providers/types.js';
import { getSetting, setSetting } from '../db/db.js';
import { playerRecent, saveTennisMatch, tennisH2H } from './history.js';
import { rating, setRank, updateElo } from './elo.js';
import { gamesModel, winProbability } from './tennis.js';
import { round, value } from './odds.js';
import type { Candidate } from '../tickets/types.js';

const log = logger('tenis');
const TOURS: ('ATP' | 'WTA')[] = ['ATP', 'WTA'];
const BACKFILL_DAYS = 60;

export interface TennisBundle { match: TennisMatch; quotes: OddsQuote[] }

async function safe<T>(label: string, fn: () => Promise<T>, warnings: string[]): Promise<T | null> {
  try {
    return await fn();
  } catch (e) {
    if (!(e instanceof BudgetError)) log.error(label, e);
    warnings.push(`${label}: ${(e as Error).message}`);
    return null;
  }
}

/** Completeaza istoricul (ultimele 60 de zile la prima rulare, apoi doar zilele lipsa). */
async function backfill(warnings: string[]) {
  const today = localDate();
  for (const tour of TOURS) {
    const last = getSetting(`tenis:backfill:${tour}`, '');
    let d = last && last >= addDays(today, -BACKFILL_DAYS) ? addDays(last, 1) : addDays(today, -BACKFILL_DAYS);
    let failures = 0;
    while (d < addDays(today, -1) && failures < 3) {
      const ms = await safe(`istoric ${tour} ${d}`, () => espn.matchesByDate(tour, d, 30 * 86400), warnings);
      if (ms) {
        ms.forEach(saveTennisMatch);
        setSetting(`tenis:backfill:${tour}`, d);
      } else failures++;
      d = addDays(d, 1);
    }
    // ieri se reverifica mereu (rezultatele se actualizeaza)
    const y = await safe(`rezultate ${tour} ieri`, () => espn.matchesByDate(tour, addDays(today, -1), 3600), warnings);
    y?.forEach(saveTennisMatch);
  }
  const n = updateElo();
  if (n) log.info(`Elo actualizat cu ${n} meciuri`);
}

export async function gatherTennis(warnings: string[]): Promise<TennisBundle[]> {
  const today = localDate();
  const now = Date.now();
  await backfill(warnings);

  for (const tour of TOURS) {
    const r = await safe(`clasament ${tour}`, () => espn.rankings(tour), warnings);
    r?.forEach((x) => setRank(x.name, tour, x.rank));
  }

  const matches: TennisMatch[] = [];
  for (const tour of TOURS) {
    const ms = await safe(`program ${tour} azi`, () => espn.matchesByDate(tour, today, 3600), warnings);
    ms?.forEach((m) => {
      saveTennisMatch(m);
      if (m.status === 'PROGRAMAT' && new Date(m.start).getTime() > now && localDate(new Date(m.start)) === today) matches.push(m);
    });
  }

  // cote: un request per turneu activ (h2h + totals cand bugetul permite)
  const bundles: TennisBundle[] = matches.map((m) => ({ match: m, quotes: [] }));
  if (oddsApi.enabled()) {
    const sports = (await safe('lista sporturi The Odds API', () => oddsApi.sports(), warnings)) || [];
    const keys = sports.filter((s) => s.active && /^tennis_(atp|wta)/.test(s.key));
    for (const s of keys) {
      const rem = quota('the-odds-api').remainingToday ?? 0;
      if (rem < 1) {
        warnings.push('The Odds API: bugetul zilei s-a terminat (tenis)');
        break;
      }
      const markets = rem >= 2 * keys.length ? 'h2h,totals' : 'h2h';
      const evs = await safe(`cote ${s.title}`, () => oddsApi.oddsForSport(s.key, markets), warnings);
      for (const ev of evs || []) {
        if (localDate(new Date(ev.start)) !== today || new Date(ev.start).getTime() <= now) continue;
        let b = bundles.find((x) => (samePlayer(x.match.p1, ev.home) && samePlayer(x.match.p2, ev.away)) || (samePlayer(x.match.p1, ev.away) && samePlayer(x.match.p2, ev.home)));
        if (!b) {
          // meci care lipseste din ESPN: il analizam doar pe baza clasamentului/istoricului
          const tour = s.key.startsWith('tennis_wta') ? 'WTA' : 'ATP';
          b = {
            match: { id: `odds:${ev.id}`, tour, tournament: s.title, surface: espn.surfaceFor(s.title), start: ev.start, p1: ev.home, p2: ev.away, status: 'PROGRAMAT', bestOf: tour === 'ATP' && /open|wimbledon|roland/i.test(s.title) ? 5 : 3 },
            quotes: [],
          };
          bundles.push(b);
        }
        const swapped = !samePlayer(b.match.p1, ev.home);
        b.quotes = ev.quotes.map((q) => (swapped && q.market === 'CASTIGATOR' ? { ...q, selection: q.selection === 'P1' ? 'P2' : 'P1' } : q));
      }
    }
  } else warnings.push('ODDS_API_KEY lipseste: tenisul nu are cote.');
  return bundles;
}

export function analyzeTennis(bundles: TennisBundle[]): Candidate[] {
  const out: Candidate[] = [];
  for (const { match: m, quotes } of bundles) {
    const ra = rating(m.p1, m.surface);
    const rb = rating(m.p2, m.surface);
    const fa = playerRecent(m.p1);
    const fb = playerRecent(m.p2);
    const h2h = tennisH2H(m.p1, m.p2);
    const wp = winProbability({ a: ra, b: rb, formA: fa, formB: fb, h2h });
    const gm = gamesModel(wp.p, m.tour, m.surface, m.bestOf);
    const stats: Record<string, unknown> = {
      clasament: `${m.p1} #${ra.rank ?? '?'} / ${m.p2} #${rb.rank ?? '?'}`,
      elo: `${Math.round(wp.ra)} vs ${Math.round(wp.rb)}`,
      suprafata: m.surface,
      forma: `${m.p1}: ${fa.list || '-'} | ${m.p2}: ${fb.list || '-'}`,
      h2h: `${h2h.aWins}-${h2h.bWins}`,
      game_uri_asteptate: gm.expectedGames.toFixed(1),
      meciuri_in_baza: `${ra.n} / ${rb.n}`,
      calitate_date: Math.min(ra.n, rb.n) >= 10 ? 'buna' : ra.rank && rb.rank ? 'medie' : 'slaba',
    };
    const base = { sport: 'tenis' as const, eventId: m.id, match: `${m.p1} - ${m.p2}`, start: m.start, league: `${m.tour} ${m.tournament}`, stats };
    const idBase = `tn-${m.id.replace(':', '')}`;
    const mk = (market: OddsQuote['market'], sel: string, label: string, prob: number, line?: number): Candidate => {
      const q = quotes.find((x) => x.market === market && x.selection === sel && (line == null || x.line === line));
      return {
        ...base, id: `${idBase}-${market}-${sel}${line != null ? '-' + line : ''}`, market, selection: sel, label, line: line ?? null,
        odds: q?.odds ?? null, oddsSource: q?.source ?? null, prob: round(prob), implied: q ? round(q.implied) : null, value: q ? round(value(prob, q.odds)) : null,
      };
    };
    out.push(mk('CASTIGATOR', 'P1', m.p1, wp.p), mk('CASTIGATOR', 'P2', m.p2, 1 - wp.p));
    const lines = [...new Set(quotes.filter((q) => q.market === 'GAMEURI').map((q) => q.line!))];
    for (const line of lines) {
      const o = gm.over(line);
      out.push(mk('GAMEURI', 'PESTE', `Peste ${line} game-uri`, o, line), mk('GAMEURI', 'SUB', `Sub ${line} game-uri`, 1 - o, line));
    }
  }
  return out;
}
