/** Pasul 1 complet: colectare -> model -> data/azi.json + tabela candidates. */
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from '../config.js';
import { getDb } from '../db/db.js';
import { logger } from '../log.js';
import { localDate, localTime } from '../time.js';
import { quota } from '../providers/http.js';
import { analyzeFootball, gatherFootball, FixtureBundle } from './collectFootball.js';
import { analyzeTennis, gatherTennis, TennisBundle } from './collectTennis.js';
import { demoFootball, demoTennis } from '../providers/demo.js';
import type { Candidate } from '../tickets/types.js';
import { MARKET_LABEL } from '../tickets/types.js';

const log = logger('collect');

export interface CollectResult {
  date: string;
  matches: number;
  candidates: number;
  withOdds: number;
  positiveValue: number;
  warnings: string[];
  file: string;
}

export const AZI_FILE = path.join(DATA_DIR, 'azi.json');

function saveCandidates(date: string, cands: Candidate[]) {
  const db = getDb();
  const ins = db.prepare(
    `INSERT INTO candidates(id, run_date, sport, event_id, match, start, league, market, selection, line, odds, odds_source, prob, implied, value, stats)
     VALUES(@id,@run_date,@sport,@eventId,@match,@start,@league,@market,@selection,@line,@odds,@oddsSource,@prob,@implied,@value,@stats)
     ON CONFLICT(id, run_date) DO UPDATE SET odds=excluded.odds, odds_source=excluded.odds_source, prob=excluded.prob,
       implied=excluded.implied, value=excluded.value, stats=excluded.stats, start=excluded.start`,
  );
  db.transaction(() => cands.forEach((c) => ins.run({ ...c, line: c.line ?? null, run_date: date, stats: JSON.stringify(c.stats) })))();
}

/** Scrie data/azi.json: fiecare meci cu pietele lui (cota, prob_proprie, prob_implicita, value) si statisticile cheie. */
export function writeAziJson(date: string, cands: Candidate[], warnings: string[]): string {
  const byEvent = new Map<string, Candidate[]>();
  cands.forEach((c) => byEvent.set(c.eventId, [...(byEvent.get(c.eventId) || []), c]));
  const meciuri = [...byEvent.values()]
    .map((cs) => {
      const c0 = cs[0];
      return {
        id_eveniment: c0.eventId,
        sport: c0.sport,
        meci: c0.match,
        ora: localTime(new Date(c0.start)),
        start: c0.start,
        liga: c0.league,
        statistici: c0.stats,
        piete: cs.map((c) => ({
          id: c.id,
          piata: MARKET_LABEL[c.market],
          selectie: c.label,
          linie: c.line ?? null,
          cota: c.odds,
          sursa_cota: c.oddsSource,
          prob_proprie: c.prob,
          prob_implicita: c.implied,
          value: c.value,
        })),
      };
    })
    .sort((a, b) => a.start.localeCompare(b.start));
  const out = {
    data: date,
    generat_la: new Date().toISOString(),
    ora_rularii: localTime(new Date()),
    explicatie:
      'prob_proprie = probabilitatea modelului (Poisson la fotbal, Elo la tenis); prob_implicita = probabilitatea din cota, fara marja casei; value = prob_proprie * cota - 1. Selectiile fara cota nu pot intra pe bilete.',
    observatii: warnings,
    limite_api: (['api-football', 'the-odds-api', 'espn-tenis', 'football-data'] as const).map((a) => quota(a)),
    numar_meciuri: meciuri.length,
    meciuri,
  };
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(AZI_FILE, JSON.stringify(out, null, 2));
  return AZI_FILE;
}

let running: Promise<CollectResult> | null = null;
export const isCollectRunning = () => running != null;

export function runCollect(opts: { demo?: boolean } = {}): Promise<CollectResult> {
  if (running) return running;
  running = doCollect(opts).finally(() => (running = null));
  return running;
}

async function doCollect({ demo }: { demo?: boolean }): Promise<CollectResult> {
  const date = localDate();
  const warnings: string[] = [];
  log.info(`Pasul 1 pornit pentru ${date}${demo ? ' (DEMO)' : ''}`);

  let fb: FixtureBundle[] = [];
  let tn: TennisBundle[] = [];
  if (demo) {
    fb = demoFootball();
    tn = demoTennis();
  } else {
    try {
      fb = await gatherFootball(warnings);
    } catch (e) {
      log.error('fotbal', e);
      warnings.push(`fotbal: ${(e as Error).message}`);
    }
    try {
      tn = await gatherTennis(warnings);
    } catch (e) {
      log.error('tenis', e);
      warnings.push(`tenis: ${(e as Error).message}`);
    }
  }

  const { candidates: fc } = analyzeFootball(fb);
  const tc = analyzeTennis(tn);
  const all = [...fc, ...tc].filter((c) => new Date(c.start).getTime() > Date.now());
  saveCandidates(date, all);
  const file = writeAziJson(date, all, warnings);
  const res: CollectResult = {
    date,
    matches: new Set(all.map((c) => c.eventId)).size,
    candidates: all.length,
    withOdds: all.filter((c) => c.odds != null).length,
    positiveValue: all.filter((c) => (c.value ?? -1) > 0).length,
    warnings,
    file,
  };
  getDb().prepare("INSERT INTO settings(key,value) VALUES('ultima_rulare', ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(JSON.stringify({ ...res, at: new Date().toISOString() }));
  log.info(`Pasul 1 gata: ${res.matches} meciuri, ${res.candidates} selectii (${res.withOdds} cu cota, ${res.positiveValue} cu value pozitiv), ${warnings.length} avertismente`);
  return res;
}
