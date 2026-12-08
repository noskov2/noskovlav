/**
 * Model fotbal: goluri asteptate din ultimele 5-10 meciuri (separat acasa/deplasare),
 * ajustate cu H2H si absente -> Poisson -> 1X2, sansa dubla, GG/NG.
 * Cornere: mediile echipelor -> distributie negativ binomiala.
 */
import { negBinPmf, probOver, scoreMatrix } from './poisson.js';

export interface HistMatch { date: string; homeKey: string; awayKey: string; hg: number; ag: number; hc?: number | null; ac?: number | null }

export interface TeamSplit { scored: number; conceded: number; n: number; cornersFor: number | null; cornersAgainst: number | null; nCorners: number; form: string }

/** Statisticile unei echipe din ultimele `last` meciuri (acasa / deplasare / toate). */
export function teamSplit(key: string, hist: HistMatch[], venue: 'home' | 'away' | 'all', last = 10): TeamSplit {
  const ms = hist
    .filter((m) => (venue !== 'away' && m.homeKey === key) || (venue !== 'home' && m.awayKey === key))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, last);
  let scored = 0, conceded = 0, cf = 0, ca = 0, nc = 0;
  let form = '';
  for (const m of ms) {
    const isHome = m.homeKey === key;
    const gf = isHome ? m.hg : m.ag;
    const gc = isHome ? m.ag : m.hg;
    scored += gf;
    conceded += gc;
    form += gf > gc ? 'V' : gf === gc ? 'E' : 'I';
    const cFor = isHome ? m.hc : m.ac;
    const cAg = isHome ? m.ac : m.hc;
    if (cFor != null && cAg != null) {
      cf += cFor;
      ca += cAg;
      nc++;
    }
  }
  const n = ms.length;
  return {
    scored: n ? scored / n : 0,
    conceded: n ? conceded / n : 0,
    n,
    cornersFor: nc ? cf / nc : null,
    cornersAgainst: nc ? ca / nc : null,
    nCorners: nc,
    form,
  };
}

export interface LeagueAvg { home: number; away: number; corners: number; n: number }

export function leagueAverages(hist: HistMatch[]): LeagueAvg {
  const def = { home: 1.5, away: 1.2, corners: 10, n: 0 };
  if (!hist.length) return def;
  const n = hist.length;
  const h = hist.reduce((a, m) => a + m.hg, 0) / n;
  const a = hist.reduce((s, m) => s + m.ag, 0) / n;
  const withC = hist.filter((m) => m.hc != null && m.ac != null);
  const c = withC.length >= 10 ? withC.reduce((s, m) => s + (m.hc! + m.ac!), 0) / withC.length : def.corners;
  // amestec cu valorile implicite cand avem putine meciuri
  const w = n / (n + 30);
  return { home: w * h + (1 - w) * def.home, away: w * a + (1 - w) * def.away, corners: c, n };
}

/** Raport micsorat spre 1 (medie) cand avem putine date. */
const shrink = (ratio: number, n: number, k = 4) => (ratio * n + k) / (n + k);

export interface FootballInput {
  homeKey: string;
  awayKey: string;
  hist: HistMatch[]; // istoricul ambelor echipe
  league: LeagueAvg;
  h2h: { homeGoals: number; awayGoals: number; n: number; summary: string } | null;
  absences: { home: number; away: number };
  cornerLines: number[];
}

export interface FootballModel {
  lambdaHome: number;
  lambdaAway: number;
  probs: Record<string, number>; // '1','X','2','1X','X2','12','GG','NG'
  corners: { expected: number | null; lines: { line: number; over: number; under: number }[] };
  stats: Record<string, unknown>;
  dataQuality: 'buna' | 'medie' | 'slaba';
}

export function footballModel(inp: FootballInput): FootballModel {
  const { league } = inp;
  let hs = teamSplit(inp.homeKey, inp.hist, 'home');
  let as = teamSplit(inp.awayKey, inp.hist, 'away');
  // prea putine meciuri pe teren propriu/deplasare: folosim toate meciurile
  if (hs.n < 4) hs = teamSplit(inp.homeKey, inp.hist, 'all');
  if (as.n < 4) as = teamSplit(inp.awayKey, inp.hist, 'all');
  const hAll = teamSplit(inp.homeKey, inp.hist, 'all');
  const aAll = teamSplit(inp.awayKey, inp.hist, 'all');

  const attH = shrink(hs.n ? hs.scored / league.home : 1, hs.n);
  const defA = shrink(as.n ? as.conceded / league.home : 1, as.n);
  const attA = shrink(as.n ? as.scored / league.away : 1, as.n);
  const defH = shrink(hs.n ? hs.conceded / league.away : 1, hs.n);

  let lh = league.home * attH * defA;
  let la = league.away * attA * defH;

  // H2H: pondere mica (15%), doar cu minim 3 meciuri directe
  if (inp.h2h && inp.h2h.n >= 3) {
    lh = 0.85 * lh + 0.15 * inp.h2h.homeGoals;
    la = 0.85 * la + 0.15 * inp.h2h.awayGoals;
  }

  // absente: -3% atac pe jucator absent (max -15%), +1.5% pentru adversar (max +8%)
  const ah = Math.min(inp.absences.home, 5);
  const aa = Math.min(inp.absences.away, 5);
  lh *= (1 - 0.03 * ah) * (1 + Math.min(0.015 * aa, 0.08));
  la *= (1 - 0.03 * aa) * (1 + Math.min(0.015 * ah, 0.08));

  lh = Math.min(Math.max(lh, 0.2), 4.5);
  la = Math.min(Math.max(la, 0.2), 4.5);

  const m = scoreMatrix(lh, la);
  const probs: Record<string, number> = {
    '1': m.home,
    X: m.draw,
    '2': m.away,
    '1X': m.home + m.draw,
    X2: m.draw + m.away,
    '12': m.home + m.away,
    GG: m.gg,
    NG: 1 - m.gg,
  };

  // cornere: (cornere obtinute de gazde + cornere cedate de oaspeti)/2 + invers
  let expected: number | null = null;
  const hc = teamSplit(inp.homeKey, inp.hist, 'all');
  const ac = teamSplit(inp.awayKey, inp.hist, 'all');
  if (hc.nCorners >= 3 && ac.nCorners >= 3) {
    const homeC = (hc.cornersFor! + ac.cornersAgainst!) / 2;
    const awayC = (ac.cornersFor! + hc.cornersAgainst!) / 2;
    const raw = homeC + awayC;
    const n = Math.min(hc.nCorners, ac.nCorners);
    expected = (raw * n + league.corners * 3) / (n + 3);
  }
  const lines = expected == null ? [] : inp.cornerLines.map((line) => {
    const over = probOver(line, (k) => negBinPmf(k, expected!, 12));
    return { line, over, under: 1 - over };
  });

  const minN = Math.min(hs.n, as.n);
  return {
    lambdaHome: lh,
    lambdaAway: la,
    probs,
    corners: { expected, lines },
    dataQuality: minN >= 6 ? 'buna' : minN >= 3 ? 'medie' : 'slaba',
    stats: {
      goluri_asteptate: `${lh.toFixed(2)} - ${la.toFixed(2)}`,
      gazde_acasa: hs.n ? `${hs.scored.toFixed(2)} marcate / ${hs.conceded.toFixed(2)} primite (${hs.n} meciuri)` : 'fara date',
      oaspeti_deplasare: as.n ? `${as.scored.toFixed(2)} marcate / ${as.conceded.toFixed(2)} primite (${as.n} meciuri)` : 'fara date',
      forma_gazde: hAll.form || '-',
      forma_oaspeti: aAll.form || '-',
      h2h: inp.h2h ? inp.h2h.summary : 'fara date',
      absente: `gazde ${inp.absences.home}, oaspeti ${inp.absences.away}`,
      cornere_asteptate: expected == null ? 'date insuficiente' : expected.toFixed(1),
      peste_2_5: `${(m.over25 * 100).toFixed(0)}%`,
    },
  };
}
