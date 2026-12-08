import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.DB_FILE = ':memory:';
process.env.QUIET = '1';
process.env.API_FOOTBALL_KEY = 'k1';
process.env.ODDS_API_KEY = 'k2';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'pariuri-'));

const http = await import('../src/server/providers/http');
const { gatherFootball, analyzeFootball } = await import('../src/server/analysis/collectFootball');
const { gatherTennis, analyzeTennis } = await import('../src/server/analysis/collectTennis');
const { writeAziJson } = await import('../src/server/analysis/collect');
const { localDate, addDays } = await import('../src/server/time');

const today = localDate();
const later = new Date(Date.now() + 3 * 3600e3).toISOString();
const fx = (id: number, date: string, short: string, h: number | null, a: number | null, league = 39, teams = [33, 'Manchester United', 34, 'Newcastle'] as [number, string, number, string]) => ({
  fixture: { id, date, status: { short } },
  league: { id: league, name: league === 39 ? 'Premier League' : 'Alta liga', season: 2026 },
  teams: { home: { id: teams[0], name: teams[1] }, away: { id: teams[2], name: teams[3] } },
  goals: { home: h, away: a },
  score: { fulltime: { home: h, away: a } },
});
const bets = [{ bets: [
  { name: 'Match Winner', values: [{ value: 'Home', odd: '1.80' }, { value: 'Draw', odd: '3.80' }, { value: 'Away', odd: '4.50' }] },
  { name: 'Double Chance', values: [{ value: 'Home/Draw', odd: '1.25' }, { value: 'Home/Away', odd: '1.28' }, { value: 'Draw/Away', odd: '2.05' }] },
  { name: 'Both Teams Score', values: [{ value: 'Yes', odd: '1.70' }, { value: 'No', odd: '2.10' }] },
  { name: 'Corners Over Under', values: [{ value: 'Over 9.5', odd: '1.85' }, { value: 'Under 9.5', odd: '1.90' }] },
] }];

const requested: string[] = [];
http.setFetchImpl((async (url: string) => {
  const u = String(url);
  requested.push(u);
  const ok = (body: unknown, h: Record<string, string> = {}) => new Response(JSON.stringify(body), { headers: h });
  const afH = { 'x-ratelimit-requests-remaining': String(100 - requested.filter((x) => x.includes('api-sports')).length) };
  if (u.includes('api-sports.io')) {
    if (u.includes(`/fixtures?date=${today}`)) return ok({ errors: [], response: [fx(100, later, 'NS', null, null), fx(101, later, 'NS', null, null, 999), fx(102, '2026-01-01T10:00:00Z', 'FT', 1, 0)] }, afH);
    if (u.includes('/fixtures?date=')) {
      const d = u.match(/date=([\d-]+)/)![1];
      return ok({ errors: [], response: [fx(Number(d.replace(/-/g, '')), `${d}T18:00:00Z`, 'FT', 2, 1)] }, afH);
    }
    if (u.includes('/odds?fixture=100')) return ok({ errors: [], response: [{ bookmakers: bets }] }, afH);
    if (u.includes('/injuries')) return ok({ errors: [], response: [{ team: { id: 34 }, player: { name: 'X', reason: 'Knee', type: 'Missing Fixture' } }] }, afH);
    if (u.includes('/headtohead')) return ok({ errors: [], response: [] }, afH);
    if (u.includes('/standings')) return ok({ errors: { plan: 'Free plans do not have access to this season' }, response: [] }, afH);
    if (u.includes('/fixtures/statistics')) return ok({ errors: [], response: [{ statistics: [{ type: 'Corner Kicks', value: 6 }] }, { statistics: [{ type: 'Corner Kicks', value: 4 }] }] }, afH);
  }
  if (u.includes('the-odds-api.com')) {
    if (u.includes('/v4/sports?')) return ok([{ key: 'tennis_atp_test', group: 'Tennis', title: 'ATP Test Open', active: true }]);
    if (u.includes('/sports/tennis_atp_test/odds')) return ok([{
      id: 't1', sport_title: 'ATP Test Open', commence_time: later, home_team: 'Jannik Sinner', away_team: 'Carlos Alcaraz',
      bookmakers: [{ markets: [
        { key: 'h2h', outcomes: [{ name: 'Jannik Sinner', price: 1.8 }, { name: 'Carlos Alcaraz', price: 2.05 }] },
        { key: 'totals', outcomes: [{ name: 'Over', price: 1.9, point: 22.5 }, { name: 'Under', price: 1.9, point: 22.5 }] },
      ] }],
    }], { 'x-requests-remaining': '480', 'x-requests-last': '2' });
    return ok([], { 'x-requests-remaining': '479', 'x-requests-last': '1' });
  }
  if (u.includes('espn.com')) {
    if (u.includes('rankings')) return ok({ rankings: [{ ranks: [{ current: 1, athlete: { displayName: 'Carlos Alcaraz' } }, { current: 2, athlete: { displayName: 'Jannik Sinner' } }] }] });
    if (u.includes(`dates=${today.replace(/-/g, '')}`) && u.includes('/atp/'))
      return ok({ events: [{ name: 'ATP Test Open', groupings: [{ grouping: { slug: 'mens-singles' }, competitions: [{ id: '55', date: later, status: { type: { state: 'pre' } },
        competitors: [{ order: 1, athlete: { displayName: 'Carlos Alcaraz' } }, { order: 2, athlete: { displayName: 'Jannik Sinner' } }] }] }] }] });
    return ok({ events: [] });
  }
  return new Response('not found', { status: 404 });
}) as any);

describe('Pasul 1 cu API-uri simulate', () => {
  it('fotbal: filtreaza ligile, ataseaza cote, absente si salveaza istoric', async () => {
    const warnings: string[] = [];
    const b = await gatherFootball(warnings);
    expect(b.map((x) => x.fixture.id)).toEqual(['af:100']); // doar liga prioritara, doar meciuri viitoare
    expect(b[0].quotes.length).toBe(10);
    expect(b[0].injuries).toHaveLength(1);
    expect(warnings.some((w) => w.includes('clasament'))).toBe(true); // eroarea de plan e logata, nu opreste analiza
    expect(requested.some((u) => u.includes(`date=${addDays(today, -1)}`))).toBe(true);
    const { candidates } = analyzeFootball(b);
    const ids = candidates.map((c) => c.id);
    expect(ids).toContain('fb-af100-1X2-1');
    expect(ids).toContain('fb-af100-DC-1X');
    expect(ids).toContain('fb-af100-GG-NG');
    const c = candidates.find((x) => x.id === 'fb-af100-1X2-1')!;
    expect(c.odds).toBe(1.8);
    expect(c.value).toBeCloseTo(c.prob * 1.8 - 1, 3);
    expect(c.implied).toBeGreaterThan(0.5);
  });

  it('tenis: potriveste cotele (ordine inversata) si calculeaza game-uri', async () => {
    const warnings: string[] = [];
    const b = await gatherTennis(warnings);
    expect(b).toHaveLength(1);
    const cands = analyzeTennis(b);
    const p1 = cands.find((c) => c.market === 'CASTIGATOR' && c.selection === 'P1')!;
    expect(p1.label).toBe('Carlos Alcaraz');
    expect(p1.odds).toBe(2.05); // cota lui Alcaraz, desi la The Odds API era "away"
    expect(p1.prob).toBeGreaterThan(0.5); // locul 1 vs locul 2
    expect(cands.filter((c) => c.market === 'GAMEURI')).toHaveLength(2);
  });

  it('scrie azi.json cu campurile cerute', async () => {
    const fb = analyzeFootball(await gatherFootball([])).candidates;
    const file = writeAziJson(today, fb, ['test']);
    const j = JSON.parse(fs.readFileSync(file, 'utf8'));
    expect(j.meciuri[0]).toHaveProperty('statistici');
    expect(j.meciuri[0].piete[0]).toEqual(expect.objectContaining({ id: expect.any(String), cota: expect.any(Number), prob_proprie: expect.any(Number), prob_implicita: expect.any(Number), value: expect.any(Number) }));
    expect(j.limite_api.find((q: any) => q.api === 'api-football').usedToday).toBeGreaterThan(0);
  });
});
