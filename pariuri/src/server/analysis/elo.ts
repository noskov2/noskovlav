/** Actualizarea ratingurilor Elo de tenis din meciurile terminate (in ordine cronologica). */
import { getDb } from '../db/db.js';
import { playerKey } from '../providers/types.js';
import { eloFromRank, expectedScore, kFactor, PlayerRating } from './tennis.js';
import type { Surface } from './tennis.js';

interface P { key: string; name: string; tour: string | null; elo: number | null; elo_hard: number | null; elo_clay: number | null; elo_grass: number | null; n: number; n_hard: number; n_clay: number; n_grass: number; rank: number | null }

function load(key: string, name: string, tour: string): P {
  const r = getDb().prepare('SELECT * FROM tn_players WHERE key=?').get(key) as P | undefined;
  return r || { key, name, tour, elo: null, elo_hard: null, elo_clay: null, elo_grass: null, n: 0, n_hard: 0, n_clay: 0, n_grass: 0, rank: null };
}

function save(p: P) {
  getDb()
    .prepare(
      `INSERT INTO tn_players(key, name, tour, elo, elo_hard, elo_clay, elo_grass, n, n_hard, n_clay, n_grass, rank, updated_at)
       VALUES(@key,@name,@tour,@elo,@elo_hard,@elo_clay,@elo_grass,@n,@n_hard,@n_clay,@n_grass,@rank,@updated_at)
       ON CONFLICT(key) DO UPDATE SET name=excluded.name, tour=excluded.tour, elo=excluded.elo, elo_hard=excluded.elo_hard, elo_clay=excluded.elo_clay,
         elo_grass=excluded.elo_grass, n=excluded.n, n_hard=excluded.n_hard, n_clay=excluded.n_clay, n_grass=excluded.n_grass, rank=excluded.rank, updated_at=excluded.updated_at`,
    )
    .run({ ...p, updated_at: new Date().toISOString() });
}

/** Proceseaza meciurile noi; intoarce cate meciuri au fost luate in calcul. */
export function updateElo(): number {
  const db = getDb();
  const rows = db
    .prepare("SELECT id, p1, p2, winner, surface, tour, retired FROM tn_matches WHERE status='TERMINAT' AND winner IS NOT NULL AND elo_done=0 ORDER BY start")
    .all() as { id: string; p1: string; p2: string; winner: number; surface: Surface; tour: string; retired: number }[];
  const done = db.prepare('UPDATE tn_matches SET elo_done=1 WHERE id=?');
  const tx = db.transaction(() => {
    for (const m of rows) {
      done.run(m.id);
      const a = load(playerKey(m.p1), m.p1, m.tour);
      const b = load(playerKey(m.p2), m.p2, m.tour);
      const sa = m.winner === 1 ? 1 : 0;
      // abandonurile conteaza pe jumatate
      const w = m.retired ? 0.5 : 1;
      const ea = a.elo ?? eloFromRank(a.rank);
      const eb = b.elo ?? eloFromRank(b.rank);
      const exp = expectedScore(ea, eb);
      a.elo = ea + w * kFactor(a.n) * (sa - exp);
      b.elo = eb + w * kFactor(b.n) * (1 - sa - (1 - exp));
      a.n++;
      b.n++;
      const sk = `elo_${m.surface}` as 'elo_hard';
      const nk = `n_${m.surface}` as 'n_hard';
      const sA = a[sk] ?? ea;
      const sB = b[sk] ?? eb;
      const expS = expectedScore(sA, sB);
      a[sk] = sA + w * kFactor(a[nk]) * (sa - expS);
      b[sk] = sB + w * kFactor(b[nk]) * (1 - sa - (1 - expS));
      a[nk]++;
      b[nk]++;
      save(a);
      save(b);
    }
  });
  tx();
  return rows.length;
}

export function setRank(name: string, tour: string, rank: number) {
  const p = load(playerKey(name), name, tour);
  p.rank = rank;
  save(p);
}

export function rating(name: string, surface: Surface): PlayerRating {
  const r = getDb().prepare('SELECT * FROM tn_players WHERE key=?').get(playerKey(name)) as P | undefined;
  if (!r) return { elo: null, surfElo: null, n: 0, nSurf: 0, rank: null };
  return { elo: r.elo, surfElo: r[`elo_${surface}` as 'elo_hard'], n: r.n, nSurf: r[`n_${surface}` as 'n_hard'], rank: r.rank };
}
