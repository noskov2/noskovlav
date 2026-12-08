/**
 * Date DEMO (fara internet, fara chei) - pentru a vedea aplicatia functionand si pentru teste.
 * Rulare: npm run collect -- --demo
 */
import { getDb } from '../db/db.js';
import { addDays, localDate } from '../time.js';
import type { FixtureBundle } from '../analysis/collectFootball.js';
import type { TennisBundle } from '../analysis/collectTennis.js';
import { saveTennisMatch } from '../analysis/history.js';
import { setRank, updateElo } from '../analysis/elo.js';
import { teamKey } from './types.js';
import type { OddsQuote } from './types.js';
import { removeMargin } from '../analysis/odds.js';
import { scoreMatrix } from '../analysis/poisson.js';

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const TEAMS: [string, number, number][] = [
  // nume, atac, aparare (multiplicatori)
  ['Dinamo Demo', 1.3, 0.8], ['Rapid Demo', 1.1, 0.9], ['Steaua Demo', 1.5, 0.7], ['Craiova Demo', 1.2, 0.85],
  ['Cluj Demo', 1.35, 0.75], ['Arad Demo', 0.8, 1.2], ['Iasi Demo', 0.75, 1.3], ['Sibiu Demo', 0.9, 1.1],
  ['Londra Demo', 1.6, 0.7], ['Madrid Demo', 1.55, 0.72], ['Milano Demo', 1.3, 0.8], ['Munchen Demo', 1.7, 0.75],
  ['Paris Demo', 1.45, 0.8], ['Lisabona Demo', 1.2, 0.9], ['Amsterdam Demo', 1.25, 0.95], ['Torino Demo', 0.95, 1.05],
];

const pois = (r: () => number, l: number) => {
  let k = 0, p = Math.exp(-l), s = p;
  const u = r();
  while (u > s && k < 12) {
    k++;
    p *= l / k;
    s += p;
  }
  return k;
};

const withMargin = (probs: number[], m = 0.06) => probs.map((p) => Math.round((1 / (p * (1 + m))) * 100) / 100);

function quotes(market: OddsQuote['market'], sels: string[], probs: number[], line?: number, total = 1): OddsQuote[] {
  const odds = withMargin(probs.map((p) => p / total)).map((o) => o / total);
  const fair = removeMargin(odds, total);
  return sels.map((s, i) => ({ market, selection: s, line, odds: Math.round(odds[i] * 100) / 100, implied: fair[i], source: 'DEMO', bookmakers: 8 }));
}

/** Ore de start pentru azi, dupa ora curenta. */
function startTimes(n: number): string[] {
  const now = Date.now();
  const endOfDay = new Date(localDate() + 'T23:30:00');
  const span = Math.max(endOfDay.getTime() - now, n * 5 * 60e3);
  return Array.from({ length: n }, (_, i) => new Date(now + 10 * 60e3 + (span * i) / n).toISOString());
}

export function demoFootball(): FixtureBundle[] {
  const r = rng(42);
  const db = getDb();
  const today = localDate();
  const has = db.prepare("SELECT COUNT(*) n FROM fb_matches WHERE source='demo'").get() as { n: number };
  if (!has.n) {
    const ins = db.prepare(
      `INSERT OR IGNORE INTO fb_matches(id, date, league_id, league, home_key, home, away_key, away, hg, ag, hc, ac, status, source)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?,'TERMINAT','demo')`,
    );
    db.transaction(() => {
      for (let d = 1; d <= 70; d++) {
        const ts = TEAMS.map((t) => t).sort(() => r() - 0.5);
        for (let i = 0; i < ts.length; i += 2) {
          const [h, a] = [ts[i], ts[i + 1]];
          const hg = pois(r, 1.45 * h[1] * a[2]);
          const ag = pois(r, 1.15 * a[1] * h[2]);
          const lg = TEAMS.indexOf(h) < 8 ? 283 : 2;
          ins.run(`demo:${d}-${i}`, addDays(today, -d * 3) + 'T18:00:00Z', lg, lg === 283 ? 'Liga 1 Romania' : 'Liga Campionilor', teamKey(h[0]), h[0], teamKey(a[0]), a[0], hg, ag, pois(r, 5.5 * h[1]), pois(r, 4.5 * a[1]));
        }
      }
    })();
  }
  const starts = startTimes(8);
  const bundles: FixtureBundle[] = [];
  for (let i = 0; i < 8; i++) {
    const h = TEAMS[i * 2], a = TEAMS[i * 2 + 1];
    const lh = 1.45 * h[1] * a[2] * (0.85 + r() * 0.3);
    const la = 1.15 * a[1] * h[2] * (0.85 + r() * 0.3);
    const m = scoreMatrix(lh, la);
    const leagueId = i < 4 ? 283 : 2;
    const q: OddsQuote[] = [
      ...quotes('1X2', ['1', 'X', '2'], [m.home, m.draw, m.away]),
      ...quotes('DC', ['1X', 'X2', '12'], [m.home + m.draw, m.draw + m.away, m.home + m.away], undefined, 2),
      ...quotes('GG', ['GG', 'NG'], [m.gg, 1 - m.gg]),
      ...(() => {
        const p = 0.4 + r() * 0.2;
        return quotes('CORNERE', ['PESTE', 'SUB'], [p, 1 - p], 9.5);
      })(),
    ];
    bundles.push({
      fixture: { id: `demo:${today}-${i}`, providerId: i, start: starts[i], leagueId, league: leagueId === 283 ? 'Liga 1 Romania' : 'Liga Campionilor', homeId: i * 2, home: h[0], awayId: i * 2 + 1, away: a[0], status: 'PROGRAMAT' },
      quotes: q,
      injuries: i % 3 === 0 ? [{ teamId: i * 2, player: 'Jucator Demo', reason: 'Accidentare', type: 'Missing Fixture' }] : [],
      h2h: [],
      standings: null,
    });
  }
  return bundles;
}

const PLAYERS: [string, number][] = [
  ['Andrei Demov', 3], ['Bogdan Testescu', 12], ['Carlos Demoz', 25], ['Dan Probescu', 48], ['Emil Exemplu', 75], ['Florin Model', 110],
  ['Gabriel Sample', 8], ['Horia Mock', 33], ['Ion Fictiv', 60], ['Jan Placeholder', 140], ['Karl Proba', 18], ['Liviu Simulat', 95],
];

export function demoTennis(): TennisBundle[] {
  const r = rng(7);
  const today = localDate();
  const db = getDb();
  PLAYERS.forEach(([n, rk]) => setRank(n, 'ATP', rk));
  const has = db.prepare("SELECT COUNT(*) n FROM tn_matches WHERE id LIKE 'demo:%'").get() as { n: number };
  if (!has.n) {
    for (let d = 1; d <= 40; d++) {
      const a = PLAYERS[Math.floor(r() * PLAYERS.length)], b = PLAYERS[Math.floor(r() * PLAYERS.length)];
      if (a === b) continue;
      const pa = 1 / (1 + (a[1] / b[1]) ** 0.8);
      const aWins = r() < pa;
      saveTennisMatch({
        id: `demo:${d}`, tour: 'ATP', tournament: 'Demo Open', surface: 'hard', start: addDays(today, -d) + 'T12:00:00Z', p1: a[0], p2: b[0],
        status: 'TERMINAT', winner: aWins ? 1 : 2, sets: aWins ? [[6, 4], [7, 5]] : [[4, 6], [3, 6]], bestOf: 3,
      });
    }
    updateElo();
  }
  const starts = startTimes(6);
  return Array.from({ length: 6 }, (_, i) => {
    const a = PLAYERS[i * 2], b = PLAYERS[i * 2 + 1];
    const pa = 1 / (1 + (a[1] / b[1]) ** 0.8) * (0.9 + r() * 0.2);
    const line = 21.5 + (i % 2);
    return {
      match: { id: `demo:t${today}-${i}`, tour: 'ATP' as const, tournament: 'Demo Open', surface: 'hard' as const, start: starts[i], p1: a[0], p2: b[0], status: 'PROGRAMAT' as const, bestOf: 3 as const },
      quotes: [...quotes('CASTIGATOR', ['P1', 'P2'], [Math.min(0.95, pa), 1 - Math.min(0.95, pa)]), ...quotes('GAMEURI', ['PESTE', 'SUB'], [0.5, 0.5], line)],
    };
  });
}
