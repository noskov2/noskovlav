import { describe, expect, it } from 'vitest';

process.env.DB_FILE = ':memory:';
process.env.DATA_DIR = process.env.DATA_DIR || require('node:fs').mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 'pariuri-'));
process.env.QUIET = '1';
process.env.API_FOOTBALL_KEY = 'test';
process.env.API_FOOTBALL_DAILY_LIMIT = '100';
process.env.API_FOOTBALL_RESERVE = '12';

const af = await import('../src/server/providers/football/apiFootball');
const odds = await import('../src/server/providers/odds/theOddsApi');
const espn = await import('../src/server/providers/tennis/espn');
const fd = await import('../src/server/providers/football/footballData');
const http = await import('../src/server/providers/http');
const types = await import('../src/server/providers/types');

const afFixture = (id: number, short: string, ft: [number | null, number | null]) => ({
  fixture: { id, date: '2026-12-08T20:00:00+02:00', status: { short } },
  league: { id: 39, name: 'Premier League', season: 2026, round: 'R15' },
  teams: { home: { id: 33, name: 'Manchester United' }, away: { id: 34, name: 'Newcastle' } },
  goals: { home: ft[0], away: ft[1] },
  score: { fulltime: { home: ft[0], away: ft[1] } },
});

describe('API-Football', () => {
  it('parseaza meciurile si statusul', () => {
    const f = af.parseFixture(afFixture(1, 'FT', [2, 1]));
    expect(f).toMatchObject({ id: 'af:1', status: 'TERMINAT', hg: 2, ag: 1, home: 'Manchester United' });
    expect(af.parseFixture(afFixture(2, 'NS', [null, null])).status).toBe('PROGRAMAT');
    expect(af.parseFixture(afFixture(3, 'PST', [null, null])).status).toBe('AMANAT');
  });
  it('parseaza cotele si scoate marja', () => {
    const bm = (h: string, d: string, a: string) => ({
      bets: [
        { name: 'Match Winner', values: [{ value: 'Home', odd: h }, { value: 'Draw', odd: d }, { value: 'Away', odd: a }] },
        { name: 'Double Chance', values: [{ value: 'Home/Draw', odd: '1.20' }, { value: 'Home/Away', odd: '1.30' }, { value: 'Draw/Away', odd: '1.80' }] },
        { name: 'Both Teams Score', values: [{ value: 'Yes', odd: '1.75' }, { value: 'No', odd: '2.00' }] },
        { name: 'Corners Over Under', values: [{ value: 'Over 9.5', odd: '1.85' }, { value: 'Under 9.5', odd: '1.90' }, { value: 'Over 10.5', odd: '2.20' }] },
      ],
    });
    const q = af.parseOddsBookmakers([bm('1.90', '3.60', '4.00'), bm('2.00', '3.50', '3.90'), bm('1.95', '3.40', '4.20')]);
    const one = q.find((x) => x.market === '1X2' && x.selection === '1')!;
    expect(one.odds).toBe(1.95); // mediana
    expect(one.bookmakers).toBe(3);
    const sum1x2 = q.filter((x) => x.market === '1X2').reduce((a, x) => a + x.implied, 0);
    expect(sum1x2).toBeCloseTo(1, 8);
    const sumDc = q.filter((x) => x.market === 'DC').reduce((a, x) => a + x.implied, 0);
    expect(sumDc).toBeCloseTo(2, 8);
    expect(q.filter((x) => x.market === 'GG')).toHaveLength(2);
    // linia 10.5 are doar "Over" -> ignorata (nu putem scoate marja)
    expect(q.filter((x) => x.market === 'CORNERE').map((x) => x.line)).toEqual([9.5, 9.5]);
  });
});

describe('The Odds API', () => {
  it('parseaza h2h fotbal si tenis (inclusiv totals)', () => {
    const ev = {
      id: 'x', sport_title: 'EPL', commence_time: '2026-12-08T20:00:00Z', home_team: 'Arsenal', away_team: 'Chelsea',
      bookmakers: [{ markets: [{ key: 'h2h', outcomes: [{ name: 'Arsenal', price: 2.1 }, { name: 'Chelsea', price: 3.5 }, { name: 'Draw', price: 3.4 }] }] }],
    };
    const [e] = odds.parseEvents([ev], 'soccer_epl');
    expect(e.quotes.map((q) => q.selection).sort()).toEqual(['1', '2', 'X']);
    const tn = {
      ...ev, home_team: 'Carlos Alcaraz', away_team: 'Jannik Sinner',
      bookmakers: [{ markets: [
        { key: 'h2h', outcomes: [{ name: 'Carlos Alcaraz', price: 1.9 }, { name: 'Jannik Sinner', price: 1.95 }] },
        { key: 'totals', outcomes: [{ name: 'Over', price: 1.87, point: 22.5 }, { name: 'Under', price: 1.93, point: 22.5 }] },
      ] }],
    };
    const [t] = odds.parseEvents([tn], 'tennis_atp_finals');
    expect(t.quotes.find((q) => q.selection === 'P1')!.odds).toBe(1.9);
    expect(t.quotes.find((q) => q.market === 'GAMEURI' && q.selection === 'PESTE')!.line).toBe(22.5);
  });
});

describe('ESPN tenis', () => {
  const sb = {
    events: [{
      name: 'Australian Open',
      groupings: [
        { grouping: { slug: 'mens-singles' }, competitions: [
          { id: '1', date: '2026-12-08T10:00Z', status: { type: { state: 'post', completed: true, description: 'Final' } },
            competitors: [
              { order: 1, winner: true, athlete: { displayName: 'Carlos Alcaraz' }, linescores: [{ value: 6 }, { value: 7 }, { value: 6 }] },
              { order: 2, winner: false, athlete: { displayName: 'Jannik Sinner' }, linescores: [{ value: 4 }, { value: 6 }, { value: 3 }] },
            ] },
          { id: '2', date: '2026-12-08T14:00Z', status: { type: { state: 'post', description: 'Retired' } },
            competitors: [{ order: 1, winner: true, athlete: { displayName: 'A B' } }, { order: 2, athlete: { displayName: 'C D' } }] },
        ] },
        { grouping: { slug: 'mens-doubles' }, competitions: [{ id: '3', competitors: [{ athlete: { displayName: 'X' } }, { athlete: { displayName: 'Y' } }] }] },
      ],
    }],
  };
  it('parseaza scoreboard-ul', () => {
    const ms = espn.parseScoreboard(sb, 'ATP');
    expect(ms).toHaveLength(2);
    expect(ms[0]).toMatchObject({ id: 'espn:1', winner: 1, status: 'TERMINAT', bestOf: 5, surface: 'hard' });
    expect(ms[0].sets).toEqual([[6, 4], [7, 6], [6, 3]]);
    expect(ms[1].retired).toBe(true);
  });
  it('suprafata dupa turneu', () => {
    expect(espn.surfaceFor('Roland Garros')).toBe('clay');
    expect(espn.surfaceFor('Wimbledon')).toBe('grass');
    expect(espn.surfaceFor('Paris Masters')).toBe('hard');
  });
  it('clasament', () => {
    expect(espn.parseRankings({ rankings: [{ ranks: [{ current: 1, athlete: { displayName: 'Jannik Sinner' } }] }] })).toEqual([{ name: 'Jannik Sinner', rank: 1 }]);
  });
});

describe('football-data.org', () => {
  it('foloseste scorul din timpul regulamentar', () => {
    const r = fd.parseMatches({ matches: [{ id: 1, status: 'FINISHED', utcDate: 'x', homeTeam: { shortName: 'A' }, awayTeam: { shortName: 'B' }, score: { fullTime: { home: 3, away: 2 }, regularTime: { home: 2, away: 2 } } }] });
    expect(r[0]).toMatchObject({ hg: 2, ag: 2 });
  });
});

describe('nume', () => {
  it('potriveste echipe si jucatori intre furnizori', () => {
    expect(types.teamKey('Manchester United FC')).toBe(types.teamKey('Man United'));
    expect(types.teamSimilarity('Bayer 04 Leverkusen', 'Bayer Leverkusen')).toBe(1);
    expect(types.teamSimilarity('Arsenal', 'Chelsea')).toBe(0);
    expect(types.samePlayer('Carlos Alcaraz', 'Alcaraz C.')).toBe(true);
    expect(types.samePlayer('Carlos Alcaraz', 'Jannik Sinner')).toBe(false);
  });
});

describe('cache si limite', () => {
  it('nu cere de doua ori aceleasi date si respecta rezerva', async () => {
    let calls = 0;
    http.setFetchImpl((async () => {
      calls++;
      return new Response(JSON.stringify({ errors: [], response: [] }), { headers: { 'x-ratelimit-requests-remaining': String(100 - calls), 'x-ratelimit-requests-limit': '100' } });
    }) as any);
    await af.fixturesByDate('2026-12-01', { ttlSec: 3600 });
    await af.fixturesByDate('2026-12-01', { ttlSec: 3600 });
    expect(calls).toBe(1);
    expect(http.quota('api-football').remainingToday).toBe(99);

    // simulam ca au ramas doar 12 (= rezerva): colectarea se opreste, verificarea rezultatelor nu
    http.setFetchImpl((async () => new Response(JSON.stringify({ errors: [], response: [] }), { headers: { 'x-ratelimit-requests-remaining': '12' } })) as any);
    await af.fixturesByDate('2026-12-02', { ttlSec: 3600 });
    await expect(af.fixturesByDate('2026-12-03', { ttlSec: 3600 })).rejects.toThrow(/limita/);
    await expect(af.fixturesByDate('2026-12-03', { ttlSec: 3600, purpose: 'results' })).resolves.toEqual([]);
  });

  it('eroare API -> foloseste cache vechi; erorile din corp nu se cache-uiesc', async () => {
    // revenim la un buget normal
    http.setFetchImpl((async () => new Response(JSON.stringify({ errors: [], response: [] }), { headers: { 'x-ratelimit-requests-remaining': '90' } })) as any);
    await af.fixturesByDate('2026-12-04', { ttlSec: 3600, purpose: 'results' });
    http.setFetchImpl((async () => new Response(JSON.stringify({ errors: { plan: 'Free plans do not have access to this season' }, response: [] }))) as any);
    await expect(af.standings(39, 2026)).rejects.toThrow(/Free plans/);
    http.setFetchImpl((async () => { throw new Error('ECONNRESET'); }) as any);
    // 2026-12-01 e in cache (proaspat) -> fara request
    await expect(af.fixturesByDate('2026-12-01', { ttlSec: 3600 })).resolves.toEqual([]);
  });
});
