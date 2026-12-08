/**
 * Verificarea rezultatelor (in cod, fara AI): marcheaza selectiile, candidatii si biletele
 * ca CASTIGAT / PIERDUT / ANULAT.
 */
import { getDb } from '../db/db.js';
import { logger } from '../log.js';
import { addDays, localDate } from '../time.js';
import * as af from '../providers/football/apiFootball.js';
import * as espn from '../providers/tennis/espn.js';
import { saveCorners, saveFootballResult, saveTennisMatch } from '../analysis/history.js';
import type { FootballFixture, TennisMatch } from '../providers/types.js';

const log = logger('rezultate');

export type Outcome = 'CASTIGAT' | 'PIERDUT' | 'ANULAT' | null;

export interface FootballResult { status: FootballFixture['status']; hg: number | null; ag: number | null; corners: number | null }
export interface TennisResult { status: TennisMatch['status']; winner: 1 | 2 | null; games: number | null; retired: boolean }

const overUnder = (sel: string, total: number, line: number): Outcome => {
  if (total === line) return 'ANULAT';
  return (sel === 'PESTE') === total > line ? 'CASTIGAT' : 'PIERDUT';
};

export function settleFootball(market: string, sel: string, line: number | null, r: FootballResult): Outcome {
  if (r.status === 'ANULAT') return 'ANULAT';
  if (r.status === 'AMANAT') return 'ANULAT';
  if (r.status !== 'TERMINAT' || r.hg == null || r.ag == null) return null;
  const res = r.hg > r.ag ? '1' : r.hg === r.ag ? 'X' : '2';
  const win = (b: boolean): Outcome => (b ? 'CASTIGAT' : 'PIERDUT');
  switch (market) {
    case '1X2':
      return win(sel === res);
    case 'DC':
      return win(sel.includes(res));
    case 'GG':
      return win((r.hg > 0 && r.ag > 0) === (sel === 'GG'));
    case 'CORNERE':
      return r.corners == null || line == null ? null : overUnder(sel, r.corners, line);
  }
  return null;
}

export function settleTennis(market: string, sel: string, line: number | null, r: TennisResult): Outcome {
  if (r.status === 'ANULAT' || r.status === 'AMANAT') return 'ANULAT';
  if (r.status !== 'TERMINAT') return null;
  // abandon: anulat (regula celor mai multe case pentru piete nedecise la abandon)
  if (r.retired) return 'ANULAT';
  if (market === 'CASTIGATOR') return r.winner == null ? null : (sel === 'P1') === (r.winner === 1) ? 'CASTIGAT' : 'PIERDUT';
  if (market === 'GAMEURI') return r.games == null || line == null ? null : overUnder(sel, r.games, line);
  return null;
}

/** Statusul biletului din statusurile selectiilor; cota se recalculeaza fara selectiile anulate. */
export function ticketOutcome(sels: { status: string; odds: number }[]): { status: string; odds: number | null } {
  if (sels.some((s) => s.status === 'PIERDUT')) return { status: 'PIERDUT', odds: null };
  if (sels.some((s) => s.status === 'IN_ASTEPTARE')) return { status: 'IN_ASTEPTARE', odds: null };
  const live = sels.filter((s) => s.status === 'CASTIGAT');
  if (!live.length) return { status: 'ANULAT', odds: 1 };
  return { status: 'CASTIGAT', odds: live.reduce((a, s) => a * s.odds, 1) };
}

const fbCache = new Map<string, FootballResult | null>();
const tnCache = new Map<string, TennisResult | null>();

async function footballResult(eventId: string, needCorners: boolean, date: string): Promise<FootballResult | null> {
  const ck = `${eventId}|${needCorners}`;
  if (fbCache.has(ck)) return fbCache.get(ck)!;
  const db = getDb();
  let row = db.prepare('SELECT hg, ag, hc, ac, status FROM fb_matches WHERE id=?').get(eventId) as { hg: number; ag: number; hc: number | null; ac: number | null; status: string } | undefined;
  let res: FootballResult | null = row ? { status: 'TERMINAT', hg: row.hg, ag: row.ag, corners: row.hc != null && row.ac != null ? row.hc + row.ac : null } : null;
  if (eventId.startsWith('af:') && af.enabled()) {
    const id = Number(eventId.slice(3));
    if (!res) {
      // un request pe zi acopera toate meciurile; altfel meciul individual
      try {
        const day = await af.fixturesByDate(date, { ttlSec: date < localDate() ? 7 * 86400 : 1800, purpose: 'results' });
        day.forEach((f) => saveFootballResult(f));
        const f = day.find((x) => x.id === eventId) || (await af.fixtureById(id));
        if (f) res = { status: f.status, hg: f.hg ?? null, ag: f.ag ?? null, corners: null };
      } catch (e) {
        log.error(`rezultat ${eventId}`, e);
      }
    }
    if (res?.status === 'TERMINAT' && needCorners && res.corners == null) {
      try {
        const c = await af.fixtureCorners(id, 'results');
        if (c) {
          saveCorners(eventId, c.home, c.away);
          res.corners = c.home + c.away;
        }
      } catch (e) {
        log.error(`cornere ${eventId}`, e);
      }
    }
  }
  fbCache.set(ck, res);
  return res;
}

async function tennisResult(eventId: string, date: string): Promise<TennisResult | null> {
  if (tnCache.has(eventId)) return tnCache.get(eventId)!;
  const db = getDb();
  const read = () => db.prepare('SELECT status, winner, games, retired FROM tn_matches WHERE id=?').get(eventId) as { status: TennisMatch['status']; winner: 1 | 2 | null; games: number | null; retired: number } | undefined;
  let row = read();
  if ((!row || row.status !== 'TERMINAT') && eventId.startsWith('espn:')) {
    for (const tour of ['ATP', 'WTA'] as const) {
      for (const d of [date, addDays(date, 1)]) {
        try {
          (await espn.matchesByDate(tour, d, d < localDate() ? 86400 : 900, 'results')).forEach(saveTennisMatch);
        } catch (e) {
          log.error(`tenis ${tour} ${d}`, e);
        }
      }
      row = read();
      if (row?.status === 'TERMINAT') break;
    }
  }
  const res = row ? { status: row.status, winner: row.winner, games: row.games, retired: !!row.retired } : null;
  tnCache.set(eventId, res);
  return res;
}

async function outcomeFor(sport: string, eventId: string | null, market: string, sel: string, line: number | null, start: string): Promise<Outcome> {
  if (!eventId || eventId.startsWith('demo:') || eventId.startsWith('odds:')) return null;
  // nu verificam meciuri care nu s-au terminat sigur (start + 2.5 ore)
  if (Date.now() < new Date(start).getTime() + 2.5 * 3600e3) return null;
  const date = localDate(new Date(start));
  if (sport === 'fotbal') {
    const r = await footballResult(eventId, market === 'CORNERE', date);
    const out = r ? settleFootball(market, sel, line, r) : null;
    // meci neterminat la 3 zile dupa start -> anulat
    if (!out && Date.now() > new Date(start).getTime() + 3 * 86400e3) return 'ANULAT';
    return out;
  }
  const r = await tennisResult(eventId, date);
  const out = r ? settleTennis(market, sel, line, r) : null;
  if (!out && Date.now() > new Date(start).getTime() + 3 * 86400e3) return 'ANULAT';
  return out;
}

let running = false;

export async function runResults(): Promise<{ selections: number; candidates: number; tickets: number }> {
  if (running) return { selections: 0, candidates: 0, tickets: 0 };
  running = true;
  fbCache.clear();
  tnCache.clear();
  const db = getDb();
  let nSel = 0, nCand = 0, nTk = 0;
  try {
    // 1. selectiile de pe bilete (prioritare)
    const sels = db.prepare("SELECT id, sport, event_id, market, selection, line, start FROM ticket_selections WHERE status='IN_ASTEPTARE' AND start IS NOT NULL").all() as any[];
    for (const s of sels) {
      const o = await outcomeFor(s.sport, s.event_id, s.market, s.selection, s.line, s.start);
      if (o) {
        db.prepare('UPDATE ticket_selections SET status=? WHERE id=?').run(o, s.id);
        nSel++;
      }
    }
    // selectii fara meci identificat: anulate dupa 3 zile
    db.prepare("UPDATE ticket_selections SET status='ANULAT' WHERE status='IN_ASTEPTARE' AND event_id IS NULL AND ticket_id IN (SELECT id FROM tickets WHERE date < ?)").run(addDays(localDate(), -3));

    // 2. biletele
    const tks = db.prepare("SELECT id FROM tickets WHERE status='IN_ASTEPTARE'").all() as { id: number }[];
    for (const t of tks) {
      const ss = db.prepare('SELECT status, odds FROM ticket_selections WHERE ticket_id=?').all(t.id) as { status: string; odds: number }[];
      const o = ticketOutcome(ss);
      if (o.status !== 'IN_ASTEPTARE') {
        db.prepare('UPDATE tickets SET status=?, settled_odds=? WHERE id=?').run(o.status, o.odds, t.id);
        nTk++;
      }
    }

    // 3. toti candidatii (pentru calibrare) - doar din datele deja aduse, fara requesturi in plus pentru cornere
    const cands = db
      .prepare("SELECT id, run_date, sport, event_id, market, selection, line, start FROM candidates WHERE status='IN_ASTEPTARE' AND start < ?")
      .all(new Date(Date.now() - 2.5 * 3600e3).toISOString()) as any[];
    for (const c of cands) {
      const o = c.market === 'CORNERE' && !c.event_id.startsWith('af:') ? null : await outcomeFor(c.sport, c.event_id, c.market, c.selection, c.line, c.start);
      if (o) {
        db.prepare('UPDATE candidates SET status=?, settled_at=? WHERE id=? AND run_date=?').run(o, new Date().toISOString(), c.id, c.run_date);
        nCand++;
      }
    }
    log.info(`rezultate: ${nSel} selectii, ${nTk} bilete, ${nCand} candidati decontati`);
  } finally {
    running = false;
  }
  return { selections: nSel, candidates: nCand, tickets: nTk };
}
