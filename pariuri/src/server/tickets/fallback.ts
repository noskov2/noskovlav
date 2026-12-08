/** Rezerva: genereaza biletele algoritmic din value si le marcheaza "fara analiza AI". */
import fs from 'node:fs';
import path from 'node:path';
import { getDb, setSetting } from '../db/db.js';
import { logger } from '../log.js';
import { localDate } from '../time.js';
import { buildTickets } from './builder.js';
import { importTicketFile, ticketFilePath, toTicketFile } from './store.js';
import type { Candidate } from './types.js';

const log = logger('rezerva');

export function loadCandidates(date: string): Candidate[] {
  const rows = getDb().prepare('SELECT * FROM candidates WHERE run_date=?').all(date) as any[];
  return rows.map((r) => ({
    id: r.id, sport: r.sport, eventId: r.event_id, match: r.match, start: r.start, league: r.league, market: r.market, selection: r.selection,
    label: labelFor(r), line: r.line, odds: r.odds, oddsSource: r.odds_source, prob: r.prob, implied: r.implied, value: r.value, stats: JSON.parse(r.stats || '{}'),
  }));
}

function labelFor(r: any): string {
  if (r.market === 'CORNERE') return `${r.selection === 'PESTE' ? 'Peste' : 'Sub'} ${r.line} cornere`;
  if (r.market === 'GAMEURI') return `${r.selection === 'PESTE' ? 'Peste' : 'Sub'} ${r.line} game-uri`;
  if (r.market === 'CASTIGATOR') return r.match.split(' - ')[r.selection === 'P1' ? 0 : 1];
  return r.selection;
}

/** force=false: nu suprascrie un fisier de bilete deja existent (ex. cel scris de Claude). */
export function generateFallback(date = localDate(), force = false): { file: string | null; tickets: number; reason?: string } {
  const file = ticketFilePath(date);
  if (fs.existsSync(file) && !force) return { file, tickets: 0, reason: 'exista deja un fisier de bilete pentru azi' };
  const cands = loadCandidates(date);
  if (!cands.length) return { file: null, tickets: 0, reason: 'nu exista selectii analizate azi (ruleaza mai intai Pasul 1)' };
  const tickets = buildTickets(cands);
  if (!tickets.length) return { file: null, tickets: 0, reason: 'nu s-au gasit combinatii care sa respecte regulile' };
  const tf = toTicketFile(date, tickets);
  fs.writeFileSync(file, JSON.stringify(tf, null, 2));
  importTicketFile(file);
  setSetting(`import:${path.basename(file)}`, String(fs.statSync(file).mtimeMs)); // deja importat
  log.info(`bilete algoritmice generate: ${tickets.map((t) => `${t.type} @ ${t.totalOdds.toFixed(2)}`).join(', ')}`);
  return { file, tickets: tickets.length };
}
