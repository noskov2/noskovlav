/** Programari in aplicatie: verificarea rezultatelor (seara + la pornire), import bilete, rezerva algoritmica. */
import fs from 'node:fs';
import path from 'node:path';
import cron from 'node-cron';
import { config, DATA_DIR } from '../config.js';
import { getDb } from '../db/db.js';
import { logger } from '../log.js';
import { localDate } from '../time.js';
import { runResults } from './settle.js';
import { importNewTicketFiles } from '../tickets/store.js';
import { generateFallback } from '../tickets/fallback.js';

const log = logger('scheduler');
export const CLAUDE_LOCK = path.join(DATA_DIR, '.claude-running');

/**
 * Daca exista analiza de azi dar nu exista bilete, iar pasul Claude nu ruleaza
 * (sau ruleaza de peste 45 de minute), generam biletele algoritmic.
 */
export function fallbackIfNeeded() {
  const today = localDate();
  const db = getDb();
  const hasCands = db.prepare('SELECT COUNT(*) n FROM candidates WHERE run_date=?').get(today) as { n: number };
  const hasTickets = db.prepare('SELECT COUNT(*) n FROM tickets WHERE date=?').get(today) as { n: number };
  if (!hasCands.n || hasTickets.n) return;
  // inainte de 12:45 lasam loc scriptului zilnic (12:00) cu analiza Claude
  const hm = new Intl.DateTimeFormat('en-GB', { timeZone: config.tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
  if (hm < '12:45') return;
  if (fs.existsSync(CLAUDE_LOCK) && Date.now() - fs.statSync(CLAUDE_LOCK).mtimeMs < 45 * 60e3) return;
  // dam timp scriptului zilnic sa porneasca Claude dupa Pasul 1
  const last = JSON.parse((db.prepare("SELECT value FROM settings WHERE key='ultima_rulare'").get() as { value: string } | undefined)?.value || '{}');
  if (last.at && Date.now() - new Date(last.at).getTime() < 20 * 60e3 && !fs.existsSync(CLAUDE_LOCK)) return;
  try {
    const r = generateFallback(today);
    if (r.tickets) log.warn('Pasul Claude nu a produs bilete: am generat biletele algoritmic (fara analiza AI)');
  } catch (e) {
    log.error('rezerva', e);
  }
}

export function startScheduler() {
  const opts = { timezone: config.tz };
  // verificarea rezultatelor: seara si dupa miezul noptii (si la pornire, mai jos)
  for (const expr of ['30 23 * * *', '30 2 * * *', '0 17 * * *']) cron.schedule(expr, () => void runResults().catch((e) => log.error('rezultate', e)), opts);
  // import automat al fisierelor noi de bilete + rezerva
  cron.schedule('* * * * *', () => {
    try {
      importNewTicketFiles();
      fallbackIfNeeded();
    } catch (e) {
      log.error('import', e);
    }
  }, opts);

  // la pornire
  setTimeout(() => {
    try {
      importNewTicketFiles();
    } catch (e) {
      log.error('import', e);
    }
    runResults().catch((e) => log.error('rezultate la pornire', e));
  }, 3000);
  log.info('programari active: rezultate 17:00, 23:30, 02:30 + la pornire; import bilete la fiecare minut');
}
