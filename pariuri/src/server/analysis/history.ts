/** Acces la istoricul salvat in SQLite (fotbal + tenis). */
import { getDb } from '../db/db.js';
import type { FootballFixture, TennisMatch } from '../providers/types.js';
import { playerKey, teamKey } from '../providers/types.js';
import type { HistMatch } from './football.js';

export function saveFootballResult(f: FootballFixture, source = 'api-football') {
  if (f.status !== 'TERMINAT' || f.hg == null || f.ag == null) return;
  getDb()
    .prepare(
      `INSERT INTO fb_matches(id, date, league_id, league, home_key, home, away_key, away, home_id, away_id, hg, ag, status, source)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET hg=excluded.hg, ag=excluded.ag, status=excluded.status`,
    )
    .run(f.id, f.start, f.leagueId, f.league, teamKey(f.home), f.home, teamKey(f.away), f.away, f.homeId, f.awayId, f.hg, f.ag, f.status, source);
}

export function saveCorners(id: string, hc: number, ac: number) {
  getDb().prepare('UPDATE fb_matches SET hc=?, ac=? WHERE id=?').run(hc, ac, id);
}

interface Row { id: string; date: string; home_key: string; away_key: string; hg: number; ag: number; hc: number | null; ac: number | null; league_id: number }

/** Elimina dublurile (acelasi meci de la doi furnizori), pastrand varianta cu cornere. */
function dedupe(rows: Row[]): Row[] {
  const m = new Map<string, Row>();
  for (const r of rows) {
    const k = `${r.date.slice(0, 10)}|${r.home_key}|${r.away_key}`;
    const prev = m.get(k);
    if (!prev || (prev.hc == null && r.hc != null)) m.set(k, r);
  }
  return [...m.values()];
}

const toHist = (r: Row): HistMatch => ({ date: r.date, homeKey: r.home_key, awayKey: r.away_key, hg: r.hg, ag: r.ag, hc: r.hc, ac: r.ac });

export function teamHistory(keys: string[], before: string, limit = 60): HistMatch[] {
  const q = keys.map(() => '?').join(',');
  const rows = getDb()
    .prepare(`SELECT * FROM fb_matches WHERE (home_key IN (${q}) OR away_key IN (${q})) AND date < ? AND hg IS NOT NULL ORDER BY date DESC LIMIT ?`)
    .all(...keys, ...keys, before, limit) as Row[];
  return dedupe(rows).map(toHist);
}

export function leagueHistory(leagueId: number, before: string, limit = 300): HistMatch[] {
  const rows = getDb().prepare('SELECT * FROM fb_matches WHERE league_id=? AND date < ? AND hg IS NOT NULL ORDER BY date DESC LIMIT ?').all(leagueId, before, limit) as Row[];
  return dedupe(rows).map(toHist);
}

/** Meciurile recente API-Football ale unei echipe fara cornere (pentru completare). */
export function matchesMissingCorners(key: string, limit: number): string[] {
  return (
    getDb()
      .prepare("SELECT id FROM fb_matches WHERE (home_key=? OR away_key=?) AND id LIKE 'af:%' AND hc IS NULL ORDER BY date DESC LIMIT ?")
      .all(key, key, limit) as { id: string }[]
  ).map((r) => r.id);
}

export function cornerCount(key: string): number {
  return (getDb().prepare('SELECT COUNT(*) n FROM fb_matches WHERE (home_key=? OR away_key=?) AND hc IS NOT NULL').get(key, key) as { n: number }).n;
}

// ---------- tenis ----------

export function saveTennisMatch(m: TennisMatch) {
  const games = m.sets?.reduce((a, [x, y]) => a + x + y, 0) ?? null;
  getDb()
    .prepare(
      `INSERT INTO tn_matches(id, date, start, tour, tournament, surface, p1, p2, winner, sets, games, status, retired)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET winner=excluded.winner, sets=excluded.sets, games=excluded.games, status=excluded.status, retired=excluded.retired, start=excluded.start`,
    )
    .run(m.id, m.start.slice(0, 10), m.start, m.tour, m.tournament, m.surface, m.p1, m.p2, m.winner ?? null, JSON.stringify(m.sets || []), games, m.status, m.retired ? 1 : 0);
}

interface TnRow { id: string; date: string; p1: string; p2: string; winner: number | null; surface: string; tour: string; retired: number; status: string }

export function playerRecent(name: string, limit = 10): { wins: number; n: number; list: string } {
  const k = playerKey(name);
  const rows = (getDb()
    .prepare("SELECT p1, p2, winner FROM tn_matches WHERE status='TERMINAT' AND winner IS NOT NULL ORDER BY start DESC LIMIT 2000")
    .all() as TnRow[])
    .filter((r) => playerKey(r.p1) === k || playerKey(r.p2) === k)
    .slice(0, limit);
  let wins = 0;
  let list = '';
  for (const r of rows) {
    const won = (playerKey(r.p1) === k && r.winner === 1) || (playerKey(r.p2) === k && r.winner === 2);
    if (won) wins++;
    list += won ? 'V' : 'I';
  }
  return { wins, n: rows.length, list };
}

export function tennisH2H(a: string, b: string): { aWins: number; bWins: number } {
  const ka = playerKey(a);
  const kb = playerKey(b);
  const rows = getDb().prepare("SELECT p1, p2, winner FROM tn_matches WHERE status='TERMINAT' AND winner IS NOT NULL").all() as TnRow[];
  let aWins = 0, bWins = 0;
  for (const r of rows) {
    const k1 = playerKey(r.p1), k2 = playerKey(r.p2);
    if (!((k1 === ka && k2 === kb) || (k1 === kb && k2 === ka))) continue;
    const winnerKey = r.winner === 1 ? k1 : k2;
    if (winnerKey === ka) aWins++;
    else bWins++;
  }
  return { aWins, bWins };
}
