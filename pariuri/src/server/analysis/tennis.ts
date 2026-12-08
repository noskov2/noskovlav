/**
 * Tenis: rating Elo (general + pe suprafata), cu prior din clasament,
 * ajustat cu forma recenta si H2H. Peste/sub game-uri: model Markov pe game-uri
 * (probabilitati de pastrare a serviciului calibrate pe probabilitatea de castig).
 */
import type { TennisMatch } from '../providers/types.js';

export type Surface = TennisMatch['surface'];

export interface PlayerRating {
  elo: number | null;
  surfElo: number | null;
  n: number;
  nSurf: number;
  rank: number | null;
}

export const expectedScore = (ra: number, rb: number) => 1 / (1 + 10 ** ((rb - ra) / 400));

/** Factor K descrescator cu experienta (stil FiveThirtyEight). */
export const kFactor = (n: number) => 250 / (n + 5) ** 0.4;

/** Elo estimat din clasament (pentru jucatori cu putine meciuri in baza de date). */
export function eloFromRank(rank: number | null): number {
  if (!rank || rank <= 0) return 1450;
  return Math.max(1300, 2150 - 115 * Math.log(rank));
}

/** Ratingul folosit la predictie: amestec Elo general / suprafata / clasament. */
export function effectiveRating(p: PlayerRating): number {
  const prior = eloFromRank(p.rank);
  const general = p.elo == null ? prior : (p.elo * p.n + prior * 10) / (p.n + 10);
  if (p.surfElo == null || p.nSurf === 0) return general;
  const ws = Math.min(0.5, p.nSurf / (p.nSurf + 10));
  return (1 - ws) * general + ws * p.surfElo;
}

export interface TennisInput {
  a: PlayerRating;
  b: PlayerRating;
  formA: { wins: number; n: number };
  formB: { wins: number; n: number };
  h2h: { aWins: number; bWins: number };
}

export function winProbability(inp: TennisInput): { p: number; ra: number; rb: number } {
  let ra = effectiveRating(inp.a);
  let rb = effectiveRating(inp.b);
  // forma: +-40 Elo pentru 100% / 0% victorii in ultimele meciuri (minim 4 meciuri)
  const form = (f: { wins: number; n: number }) => (f.n >= 4 ? (f.wins / f.n - 0.5) * 80 * Math.min(1, f.n / 10) : 0);
  ra += form(inp.formA);
  rb += form(inp.formB);
  // H2H: 15 Elo pe victorie neta, maxim 45
  const net = Math.max(-3, Math.min(3, inp.h2h.aWins - inp.h2h.bWins));
  ra += net * 15;
  const p = expectedScore(ra, rb);
  return { p: Math.min(0.97, Math.max(0.03, p)), ra, rb };
}

// ---------- model game-uri ----------

const BASE_HOLD: Record<'ATP' | 'WTA', Record<Surface, number>> = {
  ATP: { hard: 0.8, clay: 0.76, grass: 0.84 },
  WTA: { hard: 0.64, clay: 0.61, grass: 0.67 },
};

type Dist = Map<number, number>; // total game-uri -> probabilitate

interface SetDist { winA: Dist; winB: Dist }

function addTo(d: Dist, k: number, p: number) {
  d.set(k, (d.get(k) || 0) + p);
}

/** Distributia unui set (cine castiga, cate game-uri) pentru probabilitati de pastrare hA, hB. */
export function setDistribution(hA: number, hB: number): SetDist {
  const tb = Math.min(0.95, Math.max(0.05, 0.5 + 0.8 * (hA - hB)));
  const res: SetDist = { winA: new Map(), winB: new Map() };
  const go = (a: number, b: number, serverA: boolean, p: number) => {
    if (p < 1e-12) return;
    if (a >= 6 && a - b >= 2) return addTo(res.winA, a + b, p);
    if (b >= 6 && b - a >= 2) return addTo(res.winB, a + b, p);
    if (a === 6 && b === 6) {
      addTo(res.winA, 13, p * tb);
      addTo(res.winB, 13, p * (1 - tb));
      return;
    }
    const pA = serverA ? hA : 1 - hB;
    go(a + 1, b, !serverA, p * pA);
    go(a, b + 1, !serverA, p * (1 - pA));
  };
  // nu stim cine serveste primul: medie intre cele doua variante
  go(0, 0, true, 0.5);
  go(0, 0, false, 0.5);
  return res;
}

function convolve(x: Dist, y: Dist): Dist {
  const out: Dist = new Map();
  for (const [kx, px] of x) for (const [ky, py] of y) addTo(out, kx + ky, px * py);
  return out;
}

/** Distributia meciului: probabilitatea A si distributia totalului de game-uri. */
export function matchDistribution(hA: number, hB: number, bestOf: 3 | 5): { pA: number; games: Dist } {
  const s = setDistribution(hA, hB);
  const need = bestOf === 5 ? 3 : 2;
  const games: Dist = new Map();
  let pA = 0;
  const go = (wa: number, wb: number, acc: Dist) => {
    if (wa === need || wb === need) {
      for (const [k, p] of acc) {
        addTo(games, k, p);
        if (wa === need) pA += p;
      }
      return;
    }
    go(wa + 1, wb, convolve(acc, s.winA));
    go(wa, wb + 1, convolve(acc, s.winB));
  };
  go(0, 0, new Map([[0, 1]]));
  return { pA, games };
}

/**
 * Gasim diferenta de pastrare a serviciului care reproduce probabilitatea de castig,
 * apoi calculam P(peste linie) pentru totalul de game-uri.
 */
export function gamesModel(pWin: number, tour: 'ATP' | 'WTA', surface: Surface, bestOf: 3 | 5) {
  const base = BASE_HOLD[tour][surface];
  const holds = (d: number): [number, number] => [Math.min(0.98, Math.max(0.2, base + d / 2)), Math.min(0.98, Math.max(0.2, base - d / 2))];
  let lo = -0.7, hi = 0.7;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    const [a, b] = holds(mid);
    if (matchDistribution(a, b, bestOf).pA < pWin) lo = mid;
    else hi = mid;
  }
  const [hA, hB] = holds((lo + hi) / 2);
  const { games } = matchDistribution(hA, hB, bestOf);
  let mean = 0;
  for (const [k, p] of games) mean += k * p;
  const over = (line: number) => {
    let s = 0;
    for (const [k, p] of games) if (k > line) s += p;
    return s;
  };
  return { holdA: hA, holdB: hB, expectedGames: mean, over };
}
