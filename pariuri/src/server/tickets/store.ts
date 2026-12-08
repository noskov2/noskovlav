/** Validarea fisierelor de bilete (schema/bilet.json) si importul lor in SQLite. */
import fs from 'node:fs';
import path from 'node:path';
import AjvModule from 'ajv';
import { DATA_DIR, ROOT } from '../config.js';
import { getDb, getSetting, setSetting } from '../db/db.js';
import { logger } from '../log.js';
import { localTime } from '../time.js';
import { RULES } from './builder.js';
import type { BuiltTicket, Candidate } from './types.js';
import { MARKET_LABEL } from './types.js';

const log = logger('bilete');
const Ajv = (AjvModule as any).default || AjvModule;
const ajv = new Ajv({ allErrors: true });
const schema = JSON.parse(fs.readFileSync(path.join(ROOT, 'schema', 'bilet.json'), 'utf8'));
const validateFn = ajv.compile(schema);

export interface TicketFile {
  data: string;
  generat_la: string;
  sursa: 'claude' | 'algoritmic';
  analiza_ai: boolean;
  observatii?: string;
  bilete: {
    tip: 'SIGUR' | 'RISC';
    cota_totala: number;
    prob_estimata: number;
    valoare_asteptata: number;
    rezumat: string;
    selectii: {
      id_candidat: string; meci: string; ora: string; liga: string; sport: 'fotbal' | 'tenis'; piata: string; selectie: string;
      cota: number; prob_proprie: number; prob_ajustata: number; value: number; incredere: number;
      analiza: { de_ce: string; riscuri: string }; surse?: string[];
    }[];
  }[];
}

export function validateTicketFile(obj: unknown): string[] {
  if (validateFn(obj)) return [];
  return (validateFn.errors || []).map((e: any) => `${e.instancePath || '/'} ${e.message}`);
}

export const ticketFilePath = (date: string) => path.join(DATA_DIR, `bilete-${date}.json`);

const r2 = (x: number) => Math.round(x * 100) / 100;
const r4 = (x: number) => Math.round(x * 10000) / 10000;

function confidence(c: Candidate): number {
  const v = c.value ?? 0;
  if (c.prob >= 0.75 && v >= 0) return 5;
  if (c.prob >= 0.6 && v >= -0.02) return 4;
  if (v >= 0.1 && c.prob >= 0.3) return 3;
  if (v >= 0) return 2;
  return 1;
}

/** Bilete algoritmice -> formatul fisierului (marcate "fara analiza AI"). */
export function toTicketFile(date: string, tickets: BuiltTicket[], observatii?: string): TicketFile {
  return {
    data: date,
    generat_la: new Date().toISOString(),
    sursa: 'algoritmic',
    analiza_ai: false,
    observatii: observatii || 'Fara analiza AI: bilete generate algoritmic din value (pasul Claude nu a rulat sau a esuat).',
    bilete: tickets.map((t) => ({
      tip: t.type,
      cota_totala: r2(t.totalOdds),
      prob_estimata: r4(t.prob),
      valoare_asteptata: r4(t.ev),
      rezumat: `${t.selections.length} selectii, cota ${r2(t.totalOdds)}, probabilitate estimata ${(t.prob * 100).toFixed(1)}%. Fara analiza AI.`,
      selectii: t.selections.map((c) => ({
        id_candidat: c.id,
        meci: c.match,
        ora: localTime(new Date(c.start)),
        liga: c.league,
        sport: c.sport,
        piata: MARKET_LABEL[c.market],
        selectie: c.label,
        cota: c.odds!,
        prob_proprie: r4(c.prob),
        prob_ajustata: r4(c.prob),
        value: r4(c.value!),
        incredere: confidence(c),
        analiza: {
          de_ce: `Model: ${(c.prob * 100).toFixed(1)}% fata de ${((c.implied ?? 0) * 100).toFixed(1)}% implicit in cota (value ${((c.value ?? 0) * 100).toFixed(1)}%). ` +
            Object.entries(c.stats).slice(0, 4).map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v}`).join('; '),
          riscuri: 'Fara analiza AI: nu au fost verificate stirile de ultima ora (absente, rotatie, motivatie).',
        },
      })),
    })),
  };
}

interface CandRow { id: string; sport: string; event_id: string; match: string; start: string; league: string; market: string; selection: string; line: number | null }

/** Importa un fisier de bilete. Biletele Claude inlocuiesc biletele algoritmice din aceeasi zi. */
export function importTicketFile(file: string): { imported: number; warnings: string[] } {
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  const errs = validateTicketFile(raw);
  if (errs.length) throw new Error(`Fisier invalid ${path.basename(file)}: ${errs.slice(0, 5).join('; ')}`);
  const tf = raw as TicketFile;
  const db = getDb();
  const findCand = db.prepare('SELECT id, sport, event_id, match, start, league, market, selection, line FROM candidates WHERE id=? AND run_date=?');
  let imported = 0;
  const allWarnings: string[] = [];

  const tx = db.transaction(() => {
    for (const b of tf.bilete) {
      const existing = db.prepare('SELECT id, source FROM tickets WHERE date=? AND type=?').get(tf.data, b.tip) as { id: number; source: string } | undefined;
      if (existing && existing.source === 'claude' && tf.sursa === 'algoritmic') {
        allWarnings.push(`${b.tip}: exista deja bilet Claude, ignor biletul algoritmic`);
        continue;
      }
      const warnings: string[] = [];
      const odds = b.selectii.reduce((a, s) => a * s.cota, 1);
      const prob = b.selectii.reduce((a, s) => a * s.prob_ajustata, 1);
      if (Math.abs(odds - b.cota_totala) / odds > 0.03) warnings.push(`cota totala declarata ${b.cota_totala} difera de produs ${odds.toFixed(2)}`);
      const rule = RULES[b.tip];
      if (odds < rule.min || odds > rule.max) warnings.push(`cota ${odds.toFixed(2)} in afara intervalului ${rule.min}-${rule.max}`);
      if (b.tip === 'SIGUR' && b.selectii.length > rule.maxSel) warnings.push(`prea multe selectii (${b.selectii.length})`);
      const events = new Set<string>();
      const resolved = b.selectii.map((s) => {
        const c = findCand.get(s.id_candidat, tf.data) as CandRow | undefined;
        if (!c) warnings.push(`selectia ${s.id_candidat} nu exista in azi.json (nu va putea fi verificata automat)`);
        else if (events.has(c.event_id)) warnings.push(`doua selectii din acelasi meci: ${c.match}`);
        if (c) events.add(c.event_id);
        return { s, c };
      });
      if (existing) db.prepare('DELETE FROM tickets WHERE id=?').run(existing.id);
      const info = db
        .prepare('INSERT INTO tickets(date, type, source, ai, total_odds, prob, ev, summary, file, created_at, warnings) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
        .run(tf.data, b.tip, tf.sursa, tf.analiza_ai ? 1 : 0, odds, prob, prob * odds - 1, b.rezumat, path.basename(file), new Date().toISOString(), warnings.length ? JSON.stringify(warnings) : null);
      const ins = db.prepare(
        `INSERT INTO ticket_selections(ticket_id, candidate_id, sport, event_id, match, start, league, market, selection, line, odds, prob, prob_adj, value, confidence, why, risks, sources)
         VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      );
      for (const { s, c } of resolved) {
        ins.run(
          info.lastInsertRowid, s.id_candidat, s.sport, c?.event_id ?? null, s.meci, c?.start ?? null, s.liga, c?.market ?? s.piata, c?.selection ?? s.selectie,
          c?.line ?? null, s.cota, s.prob_proprie, s.prob_ajustata, s.value, s.incredere, s.analiza.de_ce, s.analiza.riscuri, JSON.stringify(s.surse || []),
        );
      }
      imported++;
      allWarnings.push(...warnings.map((w) => `${b.tip}: ${w}`));
    }
  });
  tx();
  if (allWarnings.length) log.warn(`${path.basename(file)}: ${allWarnings.join(' | ')}`);
  log.info(`importat ${path.basename(file)} (${tf.sursa}, ${imported} bilete)`);
  return { imported, warnings: allWarnings };
}

/** Cauta fisiere noi/modificate data/bilete-*.json si le importa. */
export function importNewTicketFiles(): number {
  if (!fs.existsSync(DATA_DIR)) return 0;
  let n = 0;
  for (const f of fs.readdirSync(DATA_DIR)) {
    if (!/^bilete-\d{4}-\d{2}-\d{2}\.json$/.test(f)) continue;
    const full = path.join(DATA_DIR, f);
    const mtime = String(fs.statSync(full).mtimeMs);
    if (getSetting(`import:${f}`, '') === mtime) continue;
    try {
      importTicketFile(full);
      n++;
    } catch (e) {
      log.error(`import ${f}`, e);
    }
    setSetting(`import:${f}`, mtime); // nu reincercam acelasi fisier stricat la nesfarsit
  }
  return n;
}
