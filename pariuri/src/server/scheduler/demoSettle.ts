/** Doar pentru modul DEMO: decide aleator rezultatele (cu probabilitatea modelului) ca sa poti vedea statisticile. */
import { getDb } from '../db/db.js';
import { ticketOutcome } from './settle.js';

export function settleDemo(): number {
  const db = getDb();
  let seed = 12345;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296), seed / 4294967296);
  // rezultat comun pe eveniment+piata+selectie, ca biletele si candidatii sa fie coerente
  const outcome = new Map<string, string>();
  const decide = (key: string, prob: number) => {
    if (!outcome.has(key)) outcome.set(key, rnd() < prob ? 'CASTIGAT' : 'PIERDUT');
    return outcome.get(key)!;
  };
  const cands = db.prepare("SELECT id, run_date, event_id, market, selection, line, prob FROM candidates WHERE status='IN_ASTEPTARE' AND event_id LIKE 'demo:%'").all() as any[];
  for (const c of cands) db.prepare('UPDATE candidates SET status=?, settled_at=? WHERE id=? AND run_date=?').run(decide(c.id, c.prob), new Date().toISOString(), c.id, c.run_date);
  const sels = db.prepare("SELECT id, candidate_id, prob FROM ticket_selections WHERE status='IN_ASTEPTARE' AND event_id LIKE 'demo:%'").all() as any[];
  for (const s of sels) db.prepare('UPDATE ticket_selections SET status=? WHERE id=?').run(decide(s.candidate_id, s.prob), s.id);
  for (const t of db.prepare("SELECT id FROM tickets WHERE status='IN_ASTEPTARE'").all() as { id: number }[]) {
    const o = ticketOutcome(db.prepare('SELECT status, odds FROM ticket_selections WHERE ticket_id=?').all(t.id) as any[]);
    if (o.status !== 'IN_ASTEPTARE') db.prepare('UPDATE tickets SET status=?, settled_odds=? WHERE id=?').run(o.status, o.odds, t.id);
  }
  return cands.length + sels.length;
}
