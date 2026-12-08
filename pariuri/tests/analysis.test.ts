import { describe, expect, it } from 'vitest';
import { margin, removeMargin, value } from '../src/server/analysis/odds';
import { negBinPmf, poissonPmf, probOver, scoreMatrix } from '../src/server/analysis/poisson';
import { footballModel, HistMatch, leagueAverages } from '../src/server/analysis/football';
import { eloFromRank, gamesModel, matchDistribution, winProbability } from '../src/server/analysis/tennis';

describe('cote', () => {
  it('scoate marja proportional', () => {
    const fair = removeMargin([1.9, 3.5, 4.2]);
    expect(fair.reduce((a, b) => a + b)).toBeCloseTo(1, 10);
    expect(margin([1.9, 1.9])).toBeCloseTo(2 / 1.9 - 1, 10);
    expect(removeMargin([1.25, 1.3, 1.6], 2).reduce((a, b) => a + b)).toBeCloseTo(2, 10);
  });
  it('value', () => {
    expect(value(0.55, 2)).toBeCloseTo(0.1);
  });
});

describe('poisson', () => {
  it('pmf insumeaza 1', () => {
    let s = 0;
    for (let k = 0; k < 30; k++) s += poissonPmf(k, 1.7);
    expect(s).toBeCloseTo(1, 8);
    let nb = 0;
    for (let k = 0; k < 80; k++) nb += negBinPmf(k, 10, 12);
    expect(nb).toBeCloseTo(1, 6);
  });
  it('probabilitati 1X2 coerente', () => {
    const m = scoreMatrix(1.6, 1.1);
    expect(m.home + m.draw + m.away).toBeCloseTo(1, 8);
    expect(m.home).toBeGreaterThan(m.away);
    const eq = scoreMatrix(1.3, 1.3);
    expect(eq.home).toBeCloseTo(eq.away, 8);
  });
  it('peste/sub', () => {
    const o = probOver(9.5, (k) => negBinPmf(k, 10, 12));
    expect(o).toBeGreaterThan(0.4);
    expect(o).toBeLessThan(0.6);
  });
});

describe('model fotbal', () => {
  const hist: HistMatch[] = [];
  for (let i = 0; i < 10; i++) {
    hist.push({ date: `2026-10-${10 + i}`, homeKey: 'tare', awayKey: `x${i}`, hg: 3, ag: 0, hc: 8, ac: 3 });
    hist.push({ date: `2026-10-${10 + i}`, homeKey: `y${i}`, awayKey: 'slab', hg: 2, ag: 0, hc: 7, ac: 2 });
  }
  const league = leagueAverages(hist);
  it('echipa in forma e favorita', () => {
    const r = footballModel({ homeKey: 'tare', awayKey: 'slab', hist, league, h2h: null, absences: { home: 0, away: 0 }, cornerLines: [9.5] });
    expect(r.probs['1']).toBeGreaterThan(0.6);
    expect(r.probs['1'] + r.probs['X'] + r.probs['2']).toBeCloseTo(1, 6);
    expect(r.probs['1X']).toBeCloseTo(r.probs['1'] + r.probs['X'], 8);
    expect(r.probs.GG + r.probs.NG).toBeCloseTo(1, 8);
    expect(r.corners.expected).not.toBeNull();
    expect(r.dataQuality).toBe('buna');
  });
  it('absentele scad sansele', () => {
    const base = footballModel({ homeKey: 'tare', awayKey: 'slab', hist, league, h2h: null, absences: { home: 0, away: 0 }, cornerLines: [] });
    const abs = footballModel({ homeKey: 'tare', awayKey: 'slab', hist, league, h2h: null, absences: { home: 4, away: 0 }, cornerLines: [] });
    expect(abs.probs['1']).toBeLessThan(base.probs['1']);
  });
  it('fara date -> probabilitati rezonabile', () => {
    const r = footballModel({ homeKey: 'a', awayKey: 'b', hist: [], league: leagueAverages([]), h2h: null, absences: { home: 0, away: 0 }, cornerLines: [9.5] });
    expect(r.probs['1']).toBeGreaterThan(0.35);
    expect(r.dataQuality).toBe('slaba');
    expect(r.corners.lines).toHaveLength(0);
  });
});

describe('model tenis', () => {
  it('jucatorul mai bine clasat e favorit', () => {
    const r = winProbability({
      a: { elo: null, surfElo: null, n: 0, nSurf: 0, rank: 3 },
      b: { elo: null, surfElo: null, n: 0, nSurf: 0, rank: 80 },
      formA: { wins: 0, n: 0 }, formB: { wins: 0, n: 0 }, h2h: { aWins: 0, bWins: 0 },
    });
    expect(r.p).toBeGreaterThan(0.75);
    expect(eloFromRank(1)).toBeGreaterThan(eloFromRank(100));
  });
  it('distributie meci simetrica la egalitate', () => {
    const d = matchDistribution(0.8, 0.8, 3);
    expect(d.pA).toBeCloseTo(0.5, 6);
    let s = 0;
    for (const [, p] of d.games) s += p;
    expect(s).toBeCloseTo(1, 6);
  });
  it('model game-uri calibrat pe probabilitate', () => {
    const g = gamesModel(0.8, 'ATP', 'hard', 3);
    expect(matchDistribution(g.holdA, g.holdB, 3).pA).toBeCloseTo(0.8, 3);
    expect(g.expectedGames).toBeGreaterThan(18);
    expect(g.expectedGames).toBeLessThan(26);
    const even = gamesModel(0.5, 'ATP', 'hard', 3);
    expect(even.over(22.5)).toBeGreaterThan(g.over(22.5)); // meciurile echilibrate au mai multe game-uri
    const bo5 = gamesModel(0.6, 'ATP', 'grass', 5);
    expect(bo5.expectedGames).toBeGreaterThan(33);
  });
});
