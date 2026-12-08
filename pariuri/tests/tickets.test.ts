import { beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.DB_FILE = ':memory:';
process.env.DATA_DIR = process.env.DATA_DIR || require('node:fs').mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 'pariuri-'));
process.env.QUIET = '1';

const { buildRisk, buildSafe, RULES } = await import('../src/server/tickets/builder');
const { settleFootball, settleTennis, ticketOutcome } = await import('../src/server/scheduler/settle');
const { validateTicketFile, toTicketFile, importTicketFile } = await import('../src/server/tickets/store');
const { getDb } = await import('../src/server/db/db');
import type { Candidate } from '../src/server/tickets/types';

const later = new Date(Date.now() + 3 * 3600e3).toISOString();
let n = 0;
function cand(p: Partial<Candidate>): Candidate {
  n++;
  return {
    id: `c${n}`, sport: 'fotbal', eventId: `e${n}`, match: `A${n} - B${n}`, start: later, league: 'L', market: '1X2', selection: '1', label: '1',
    line: null, odds: 2, oddsSource: 'test', prob: 0.5, implied: 0.48, value: 0, stats: { calitate_date: 'buna' }, ...p,
  };
}

describe('constructor bilete', () => {
  const pool: Candidate[] = [];
  beforeAll(() => {
    for (let i = 0; i < 12; i++) pool.push(cand({ odds: 1.45 + i * 0.02, prob: 0.72 - i * 0.005, value: 0.02 }));
    for (let i = 0; i < 20; i++) pool.push(cand({ odds: 2.2 + (i % 5) * 0.4, prob: 0.5 - (i % 5) * 0.05, value: 0.05 + (i % 4) * 0.03 }));
    // selectie din acelasi meci ca prima, cu value mare
    pool.push(cand({ eventId: pool[12].eventId, odds: 3, prob: 0.45, value: 0.35 }));
    // value suspect (eroare de date) si date slabe: excluse
    pool.push(cand({ odds: 5, prob: 0.5, value: 1.5 }));
    pool.push(cand({ odds: 3, prob: 0.5, value: 0.4, stats: { calitate_date: 'slaba' } }));
  });

  it('SIGUR: cota 2-3, max 3 selectii, meciuri diferite', () => {
    const t = buildSafe(pool)!;
    expect(t).not.toBeNull();
    expect(t.totalOdds).toBeGreaterThanOrEqual(RULES.SIGUR.min);
    expect(t.totalOdds).toBeLessThanOrEqual(RULES.SIGUR.max);
    expect(t.selections.length).toBeLessThanOrEqual(3);
    expect(new Set(t.selections.map((s) => s.eventId)).size).toBe(t.selections.length);
    t.selections.forEach((s) => expect(s.prob).toBeGreaterThanOrEqual(0.6));
  });

  it('RISC: cota 80-130, fara doua selectii din acelasi meci, value pozitiv', () => {
    const t = buildRisk(pool)!;
    expect(t).not.toBeNull();
    expect(t.totalOdds).toBeGreaterThanOrEqual(80);
    expect(t.totalOdds).toBeLessThanOrEqual(130);
    expect(new Set(t.selections.map((s) => s.eventId)).size).toBe(t.selections.length);
    t.selections.forEach((s) => {
      expect(s.value!).toBeGreaterThan(0);
      expect(s.value!).toBeLessThanOrEqual(0.5);
      expect(s.stats.calitate_date).not.toBe('slaba');
    });
    expect(t.ev).toBeCloseTo(t.prob * t.totalOdds - 1, 8);
  });

  it('fara candidati -> null', () => {
    expect(buildSafe([])).toBeNull();
    expect(buildRisk([])).toBeNull();
  });

  it('fisierul algoritmic respecta schema si se importa', () => {
    const t = buildSafe(pool)!;
    const tf = toTicketFile('2026-12-08', [t]);
    expect(validateTicketFile(tf)).toEqual([]);
    expect(tf.analiza_ai).toBe(false);
    const db = getDb();
    const ins = db.prepare('INSERT INTO candidates(id, run_date, sport, event_id, match, start, league, market, selection, prob) VALUES(?,?,?,?,?,?,?,?,?,?)');
    t.selections.forEach((s) => ins.run(s.id, '2026-12-08', s.sport, s.eventId, s.match, s.start, s.league, s.market, s.selection, s.prob));
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bilete-')), 'bilete-2026-12-08.json');
    fs.writeFileSync(f, JSON.stringify(tf));
    const r = importTicketFile(f);
    expect(r.imported).toBe(1);
    const row = db.prepare("SELECT * FROM tickets WHERE date='2026-12-08'").get() as any;
    expect(row.source).toBe('algoritmic');
    expect((db.prepare('SELECT COUNT(*) n FROM ticket_selections WHERE event_id IS NOT NULL').get() as any).n).toBe(t.selections.length);

    // un fisier Claude inlocuieste biletul algoritmic; unul algoritmic nu inlocuieste biletul Claude
    fs.writeFileSync(f, JSON.stringify({ ...tf, sursa: 'claude', analiza_ai: true }));
    importTicketFile(f);
    expect((db.prepare("SELECT source FROM tickets WHERE date='2026-12-08'").get() as any).source).toBe('claude');
    fs.writeFileSync(f, JSON.stringify(tf));
    const r2 = importTicketFile(f);
    expect(r2.imported).toBe(0);
  });

  it('schema respinge fisiere gresite', () => {
    expect(validateTicketFile({ data: 'azi' }).length).toBeGreaterThan(0);
    const bad = { data: '2026-12-08', generat_la: 'x', sursa: 'claude', analiza_ai: true, bilete: [{ tip: 'MEDIU', cota_totala: 2, prob_estimata: 0.5, valoare_asteptata: 0, rezumat: '', selectii: [] }] };
    expect(validateTicketFile(bad).length).toBeGreaterThan(0);
  });
});

describe('verificare rezultate', () => {
  const ft = (hg: number, ag: number, corners: number | null = null) => ({ status: 'TERMINAT' as const, hg, ag, corners });
  it('fotbal', () => {
    expect(settleFootball('1X2', '1', null, ft(2, 1))).toBe('CASTIGAT');
    expect(settleFootball('1X2', 'X', null, ft(2, 1))).toBe('PIERDUT');
    expect(settleFootball('DC', '1X', null, ft(1, 1))).toBe('CASTIGAT');
    expect(settleFootball('DC', '12', null, ft(1, 1))).toBe('PIERDUT');
    expect(settleFootball('GG', 'GG', null, ft(1, 1))).toBe('CASTIGAT');
    expect(settleFootball('GG', 'NG', null, ft(3, 0))).toBe('CASTIGAT');
    expect(settleFootball('CORNERE', 'PESTE', 9.5, ft(1, 0, 11))).toBe('CASTIGAT');
    expect(settleFootball('CORNERE', 'SUB', 9.5, ft(1, 0, 11))).toBe('PIERDUT');
    expect(settleFootball('CORNERE', 'PESTE', 9.5, ft(1, 0, null))).toBeNull();
    expect(settleFootball('1X2', '1', null, { status: 'AMANAT', hg: null, ag: null, corners: null })).toBe('ANULAT');
    expect(settleFootball('1X2', '1', null, { status: 'IN_DESFASURARE', hg: 1, ag: 0, corners: null })).toBeNull();
  });
  it('tenis', () => {
    const r = { status: 'TERMINAT' as const, winner: 2 as const, games: 23, retired: false };
    expect(settleTennis('CASTIGATOR', 'P2', null, r)).toBe('CASTIGAT');
    expect(settleTennis('CASTIGATOR', 'P1', null, r)).toBe('PIERDUT');
    expect(settleTennis('GAMEURI', 'PESTE', 22.5, r)).toBe('CASTIGAT');
    expect(settleTennis('CASTIGATOR', 'P1', null, { ...r, retired: true })).toBe('ANULAT');
  });
  it('bilet', () => {
    expect(ticketOutcome([{ status: 'CASTIGAT', odds: 2 }, { status: 'PIERDUT', odds: 2 }]).status).toBe('PIERDUT');
    expect(ticketOutcome([{ status: 'CASTIGAT', odds: 2 }, { status: 'IN_ASTEPTARE', odds: 2 }]).status).toBe('IN_ASTEPTARE');
    expect(ticketOutcome([{ status: 'CASTIGAT', odds: 2 }, { status: 'ANULAT', odds: 3 }])).toEqual({ status: 'CASTIGAT', odds: 2 });
    expect(ticketOutcome([{ status: 'ANULAT', odds: 2 }]).status).toBe('ANULAT');
  });
});
