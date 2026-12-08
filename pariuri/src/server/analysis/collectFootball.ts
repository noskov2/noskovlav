/** Pasul 1 - fotbal: date -> model -> selectii candidate. */
import { config, LeagueDef } from '../config.js';
import { logger } from '../log.js';
import { addDays, localDate } from '../time.js';
import * as af from '../providers/football/apiFootball.js';
import * as fd from '../providers/football/footballData.js';
import * as oddsApi from '../providers/odds/theOddsApi.js';
import { BudgetError, quota } from '../providers/http.js';
import type { FootballFixture, Injury, OddsQuote, StandingRow } from '../providers/types.js';
import { teamKey, teamSimilarity } from '../providers/types.js';
import { footballModel, leagueAverages } from './football.js';
import { cornerCount, leagueHistory, matchesMissingCorners, saveCorners, saveFootballResult, teamHistory } from './history.js';
import { round, value } from './odds.js';
import type { Candidate } from '../tickets/types.js';
import { getDb } from '../db/db.js';

const log = logger('fotbal');

export interface FixtureBundle {
  fixture: FootballFixture;
  quotes: OddsQuote[];
  injuries: Injury[] | null;
  h2h: FootballFixture[];
  standings: StandingRow[] | null;
}

const leagueDef = (id: number): LeagueDef | undefined => config.leagues.find((l) => l.id === id);

async function safe<T>(label: string, fn: () => Promise<T>, warnings: string[]): Promise<T | null> {
  try {
    return await fn();
  } catch (e) {
    const msg = `${label}: ${(e as Error).message}`;
    if (e instanceof BudgetError) log.warn(msg);
    else log.error(label, e);
    warnings.push(msg);
    return null;
  }
}

/** Istoric goluri gratuit de la football-data.org (un request per competitie). */
async function loadFootballData(leagueIds: number[], warnings: string[]) {
  if (!fd.enabled()) return;
  for (const id of leagueIds) {
    const l = leagueDef(id);
    if (!l?.fdCode) continue;
    const ms = await safe(`football-data ${l.fdCode}`, () => fd.finishedMatches(l.fdCode!), warnings);
    if (!ms) continue;
    const db = getDb();
    const ins = db.prepare(
      `INSERT OR IGNORE INTO fb_matches(id, date, league_id, league, home_key, home, away_key, away, hg, ag, status, source)
       VALUES(?,?,?,?,?,?,?,?,?,?, 'TERMINAT', 'football-data')`,
    );
    db.transaction(() => ms.forEach((m) => ins.run(`fd:${m.id}`, m.date, l.id, l.name, teamKey(m.home), m.home, teamKey(m.away), m.away, m.hg, m.ag)))();
  }
}

/** Aduce datele reale de la furnizori (cu limitele planurilor gratuite). */
export async function gatherFootball(warnings: string[]): Promise<FixtureBundle[]> {
  const today = localDate();
  const now = Date.now();
  const leagueIds = new Set(config.leagues.map((l) => l.id));
  let fixtures: FootballFixture[] = [];

  if (af.enabled()) {
    // rezultatele de ieri (si alaltaieri) -> istoric; un request acopera toate ligile
    for (const d of [addDays(today, -1), addDays(today, -2)]) {
      const past = await safe(`rezultate ${d}`, () => af.fixturesByDate(d, { ttlSec: 7 * 86400 }), warnings);
      past?.filter((f) => leagueIds.has(f.leagueId)).forEach((f) => saveFootballResult(f));
    }
    const all = await safe('meciurile de azi', () => af.fixturesByDate(today, { ttlSec: 3 * 3600 }), warnings);
    fixtures = (all || []).filter((f) => leagueIds.has(f.leagueId) && f.status === 'PROGRAMAT' && new Date(f.start).getTime() > now);
  } else {
    warnings.push('API_FOOTBALL_KEY lipseste: fotbalul se bazeaza doar pe The Odds API (fara statistici detaliate).');
  }

  // prioritizare: ligile importante intai
  const tier = (f: FootballFixture) => leagueDef(f.leagueId)?.tier ?? 9;
  fixtures.sort((a, b) => tier(a) - tier(b) || a.start.localeCompare(b.start));

  // cote The Odds API (1 credit / liga) - folosite cand lipsesc cotele API-Football sau ca rezerva de meciuri
  const oddsEvents: oddsApi.OddsEvent[] = [];
  if (oddsApi.enabled()) {
    const wanted = fixtures.length
      ? [...new Set(fixtures.map((f) => f.leagueId))]
      : config.leagues.filter((l) => l.tier <= 2).map((l) => l.id);
    for (const id of wanted) {
      const l = leagueDef(id);
      if (!l?.oddsKey) continue;
      if ((quota('the-odds-api').remainingToday ?? 0) < 1) {
        warnings.push('The Odds API: bugetul zilei s-a terminat');
        break;
      }
      const evs = await safe(`cote ${l.name}`, () => oddsApi.oddsForSport(l.oddsKey!, 'h2h'), warnings);
      evs?.forEach((e) => oddsEvents.push({ ...e, sportTitle: l.name, sportKey: String(l.id) }));
    }
  }

  // rezerva: fara API-Football, construim meciurile din evenimentele The Odds API
  if (!fixtures.length && oddsEvents.length) {
    fixtures = oddsEvents
      .filter((e) => localDate(new Date(e.start)) === today && new Date(e.start).getTime() > now)
      .map((e) => ({
        id: `odds:${e.id}`, providerId: 0, start: e.start, leagueId: Number(e.sportKey), league: e.sportTitle,
        homeId: 0, home: e.home, awayId: 0, away: e.away, status: 'PROGRAMAT' as const,
      }));
  }

  await loadFootballData([...new Set(fixtures.map((f) => f.leagueId))], warnings);

  const standingsCache = new Map<string, StandingRow[] | null>();
  const bundles: FixtureBundle[] = [];
  let budgetOut = false;
  for (const fx of fixtures) {
    const t = tier(fx);
    const b: FixtureBundle = { fixture: fx, quotes: [], injuries: null, h2h: [], standings: null };
    const isAf = fx.id.startsWith('af:');
    const affordable = () => !budgetOut && (quota('api-football').remainingToday ?? 0) > config.apiFootballReserve;

    if (isAf && affordable()) {
      const q = await safe(`cote ${fx.home}-${fx.away}`, () => af.oddsByFixture(fx.providerId), warnings);
      if (q) b.quotes = q;
      else if (!affordable()) budgetOut = true;
    }
    if (isAf && t <= 2 && affordable()) b.injuries = await safe(`absente ${fx.home}-${fx.away}`, () => af.injuriesByFixture(fx.providerId), warnings);
    const localH2H = teamHistory([teamKey(fx.home)], fx.start, 200).filter((m) => [m.homeKey, m.awayKey].includes(teamKey(fx.away)));
    if (isAf && t <= 1 && localH2H.length < 3 && affordable())
      b.h2h = (await safe(`h2h ${fx.home}-${fx.away}`, () => af.headToHead(fx.homeId, fx.awayId), warnings)) || [];
    if (isAf && fx.season && !leagueDef(fx.leagueId)?.cup) {
      const k = `${fx.leagueId}-${fx.season}`;
      if (!standingsCache.has(k)) standingsCache.set(k, affordable() ? await safe(`clasament ${fx.league}`, () => af.standings(fx.leagueId, fx.season!), warnings) : null);
      b.standings = standingsCache.get(k) || null;
    }

    // cotele 1X2 de la The Odds API cand API-Football nu le are
    if (!b.quotes.some((q) => q.market === '1X2')) {
      const ev = oddsEvents.find(
        (e) => teamSimilarity(e.home, fx.home) >= 0.6 && teamSimilarity(e.away, fx.away) >= 0.6 && Math.abs(new Date(e.start).getTime() - new Date(fx.start).getTime()) < 3 * 3600e3,
      );
      if (ev) b.quotes.push(...ev.quotes.filter((q) => q.market === '1X2'));
    }
    bundles.push(b);
  }

  // completam cornerele din meciurile recente (statistici pe meci: 1 request / meci)
  if (af.enabled()) {
    let fetched = 0;
    outer: for (const b of bundles.slice(0, 15)) {
      for (const team of [b.fixture.home, b.fixture.away]) {
        const key = teamKey(team);
        if (cornerCount(key) >= 6) continue;
        for (const id of matchesMissingCorners(key, 3)) {
          if ((quota('api-football').remainingToday ?? 0) <= config.apiFootballReserve + 5 || fetched >= 25) break outer;
          const c = await safe(`cornere ${id}`, () => af.fixtureCorners(Number(id.slice(3))), warnings);
          fetched++;
          if (c) saveCorners(id, c.home, c.away);
        }
      }
    }
    if (fetched) log.info(`cornere completate pentru ${fetched} meciuri`);
  }
  return bundles;
}

const SEL_LABEL: Record<string, string> = { '1': '1', X: 'X', '2': '2', '1X': '1X', X2: 'X2', '12': '12', GG: 'GG', NG: 'NG' };

/** Model + cote -> selectii candidate. */
export function analyzeFootball(bundles: FixtureBundle[]): { candidates: Candidate[]; stats: Map<string, Record<string, unknown>> } {
  const candidates: Candidate[] = [];
  const statsByEvent = new Map<string, Record<string, unknown>>();
  for (const b of bundles) {
    const fx = b.fixture;
    const hk = teamKey(fx.home);
    const ak = teamKey(fx.away);
    const hist = teamHistory([hk, ak], fx.start, 80);
    const league = leagueAverages(leagueHistory(fx.leagueId, fx.start));

    // H2H: din API + local, din perspectiva gazdelor de azi
    const h2hAll = new Map<string, { date: string; hk: string; hg: number; ag: number }>();
    for (const m of b.h2h) if (m.hg != null && m.ag != null) h2hAll.set(m.start.slice(0, 10), { date: m.start, hk: teamKey(m.home), hg: m.hg, ag: m.ag });
    for (const m of hist) if ([m.homeKey, m.awayKey].includes(hk) && [m.homeKey, m.awayKey].includes(ak)) h2hAll.set(m.date.slice(0, 10), { date: m.date, hk: m.homeKey, hg: m.hg, ag: m.ag });
    const h2hList = [...h2hAll.values()].sort((x, y) => y.date.localeCompare(x.date)).slice(0, 6);
    let h2h = null;
    if (h2hList.length) {
      let hg = 0, ag = 0, w = 0, d = 0, l = 0;
      for (const m of h2hList) {
        const our = m.hk === hk ? m.hg : m.ag;
        const their = m.hk === hk ? m.ag : m.hg;
        hg += our;
        ag += their;
        if (our > their) w++;
        else if (our === their) d++;
        else l++;
      }
      h2h = { homeGoals: hg / h2hList.length, awayGoals: ag / h2hList.length, n: h2hList.length, summary: `${h2hList.length} meciuri: ${w}V ${d}E ${l}I (gazde), goluri ${hg}-${ag}` };
    }

    // absente: "Missing Fixture" = 1, "Questionable" = 0.5
    const abs = { home: 0, away: 0 };
    for (const i of b.injuries || []) {
      const wgt = /missing/i.test(i.type) ? 1 : 0.5;
      if (i.teamId === fx.homeId) abs.home += wgt;
      else if (i.teamId === fx.awayId) abs.away += wgt;
    }

    const cornerLines = [...new Set(b.quotes.filter((q) => q.market === 'CORNERE').map((q) => q.line!))];
    const model = footballModel({ homeKey: hk, awayKey: ak, hist, league, h2h, absences: abs, cornerLines: cornerLines.length ? cornerLines : [9.5] });

    const stats: Record<string, unknown> = { ...model.stats, calitate_date: model.dataQuality };
    if (b.injuries) stats.jucatori_absenti = b.injuries.slice(0, 8).map((i) => `${i.player} (${i.teamId === fx.homeId ? fx.home : fx.away}: ${i.reason})`).join(', ') || 'niciunul raportat';
    if (b.standings) {
      const pos = (id: number) => b.standings!.find((r) => r.teamId === id);
      const ph = pos(fx.homeId), pa = pos(fx.awayId);
      if (ph && pa) stats.clasament = `${fx.home} locul ${ph.rank} (${ph.points}p), ${fx.away} locul ${pa.rank} (${pa.points}p)`;
    }
    statsByEvent.set(fx.id, stats);

    const quoteFor = (market: OddsQuote['market'], sel: string, line?: number) =>
      b.quotes.find((q) => q.market === market && q.selection === sel && (line == null || q.line === line));
    const push = (market: OddsQuote['market'], sel: string, label: string, prob: number, line?: number) => {
      const q = quoteFor(market, sel, line);
      candidates.push({
        id: `fb-${fx.id.replace(':', '')}-${market}-${sel}${line != null ? '-' + line : ''}`,
        sport: 'fotbal',
        eventId: fx.id,
        match: `${fx.home} - ${fx.away}`,
        start: fx.start,
        league: fx.league,
        market,
        selection: sel,
        label,
        line: line ?? null,
        odds: q?.odds ?? null,
        oddsSource: q?.source ?? null,
        prob: round(prob),
        implied: q ? round(q.implied) : null,
        value: q ? round(value(prob, q.odds)) : null,
        stats,
      });
    };
    for (const s of ['1', 'X', '2']) push('1X2', s, SEL_LABEL[s], model.probs[s]);
    for (const s of ['1X', 'X2', '12']) push('DC', s, SEL_LABEL[s], model.probs[s]);
    for (const s of ['GG', 'NG']) push('GG', s, s, model.probs[s]);
    for (const l of model.corners.lines) {
      push('CORNERE', 'PESTE', `Peste ${l.line} cornere`, l.over, l.line);
      push('CORNERE', 'SUB', `Sub ${l.line} cornere`, l.under, l.line);
    }
  }
  return { candidates, stats: statsByEvent };
}
