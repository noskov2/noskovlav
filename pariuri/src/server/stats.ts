/** Statistici: rata de castig, ROI la miza fixa, calibrarea probabilitatilor. */
import { getDb, getSetting } from './db/db.js';

export interface Perf { key: string; n: number; won: number; lost: number; void: number; winRate: number | null; staked: number; profit: number; roi: number | null; avgOdds: number | null }

function perf(key: string, rows: { status: string; odds: number }[], stake: number): Perf {
  const settled = rows.filter((r) => r.status === 'CASTIGAT' || r.status === 'PIERDUT');
  const won = settled.filter((r) => r.status === 'CASTIGAT');
  const profit = won.reduce((a, r) => a + stake * (r.odds - 1), 0) - (settled.length - won.length) * stake;
  const staked = settled.length * stake;
  return {
    key,
    n: settled.length,
    won: won.length,
    lost: settled.length - won.length,
    void: rows.filter((r) => r.status === 'ANULAT').length,
    winRate: settled.length ? won.length / settled.length : null,
    staked,
    profit: Math.round(profit * 100) / 100,
    roi: staked ? profit / staked : null,
    avgOdds: settled.length ? settled.reduce((a, r) => a + r.odds, 0) / settled.length : null,
  };
}

function groupPerf<T extends { status: string; odds: number }>(rows: T[], keyOf: (r: T) => string, stake: number): Perf[] {
  const m = new Map<string, T[]>();
  rows.forEach((r) => m.set(keyOf(r), [...(m.get(keyOf(r)) || []), r]));
  return [...m.entries()].map(([k, rs]) => perf(k, rs, stake)).sort((a, b) => b.n - a.n);
}

const MARKET: Record<string, string> = { '1X2': 'Final 1X2', DC: 'Sansa dubla', GG: 'GG/NG', CORNERE: 'Cornere', CASTIGATOR: 'Castigator (tenis)', GAMEURI: 'Game-uri (tenis)' };

export function computeStats(from?: string, to?: string) {
  const db = getDb();
  const stake = Number(getSetting('miza', '10'));
  const f = from || '0000-00-00';
  const t = to || '9999-99-99';

  const tickets = db
    .prepare("SELECT id, date, type, ai, status, COALESCE(settled_odds, total_odds) odds, prob FROM tickets WHERE date BETWEEN ? AND ? ORDER BY date")
    .all(f, t) as { id: number; date: string; type: string; ai: number; status: string; odds: number; prob: number }[];
  const sels = db
    .prepare(
      `SELECT s.sport, s.market, s.league, s.status, s.odds, s.prob_adj prob, t.type FROM ticket_selections s JOIN tickets t ON t.id = s.ticket_id
       WHERE t.date BETWEEN ? AND ?`,
    )
    .all(f, t) as { sport: string; market: string; league: string; status: string; odds: number; prob: number; type: string }[];
  const cands = db
    .prepare("SELECT sport, market, league, status, odds, prob, value FROM candidates WHERE run_date BETWEEN ? AND ? AND status != 'IN_ASTEPTARE'")
    .all(f, t) as { sport: string; market: string; league: string; status: string; odds: number | null; prob: number; value: number | null }[];

  // profit cumulat pe tip de bilet (pentru grafic)
  const timeline: { date: string; SIGUR: number; RISC: number }[] = [];
  const cum = { SIGUR: 0, RISC: 0 };
  for (const tk of tickets) {
    if (tk.status !== 'CASTIGAT' && tk.status !== 'PIERDUT') continue;
    cum[tk.type as 'SIGUR'] += tk.status === 'CASTIGAT' ? stake * (tk.odds - 1) : -stake;
    const last = timeline[timeline.length - 1];
    if (last && last.date === tk.date) Object.assign(last, { SIGUR: cum.SIGUR, RISC: cum.RISC });
    else timeline.push({ date: tk.date, SIGUR: Math.round(cum.SIGUR * 100) / 100, RISC: Math.round(cum.RISC * 100) / 100 });
  }

  // calibrare: probabilitatea estimata vs rata reala, pe intervale de 10%
  const calib = (rows: { prob: number; status: string }[]) => {
    const b = Array.from({ length: 10 }, (_, i) => ({ bucket: `${i * 10}-${i * 10 + 10}%`, n: 0, sumProb: 0, won: 0 }));
    for (const r of rows) {
      if (r.status !== 'CASTIGAT' && r.status !== 'PIERDUT') continue;
      const i = Math.min(9, Math.floor(r.prob * 10));
      b[i].n++;
      b[i].sumProb += r.prob;
      if (r.status === 'CASTIGAT') b[i].won++;
    }
    const settled = rows.filter((r) => r.status === 'CASTIGAT' || r.status === 'PIERDUT');
    const brier = settled.length ? settled.reduce((a, r) => a + (r.prob - (r.status === 'CASTIGAT' ? 1 : 0)) ** 2, 0) / settled.length : null;
    return {
      buckets: b.filter((x) => x.n).map((x) => ({ bucket: x.bucket, n: x.n, estimat: x.sumProb / x.n, real: x.won / x.n })),
      brier,
      n: settled.length,
    };
  };

  const valueBets = cands.filter((c) => c.odds != null && (c.value ?? 0) > 0) as { sport: string; market: string; league: string; status: string; odds: number; prob: number }[];

  return {
    stake,
    tickets: {
      total: perf('Toate biletele', tickets, stake),
      byType: groupPerf(tickets, (r) => r.type, stake),
      bySource: groupPerf(tickets, (r) => (r.ai ? 'Cu analiza AI' : 'Fara analiza AI'), stake),
    },
    selections: {
      bySport: groupPerf(sels, (r) => r.sport, stake),
      byMarket: groupPerf(sels, (r) => MARKET[r.market] || r.market, stake),
      byLeague: groupPerf(sels, (r) => r.league || '-', stake),
    },
    valueBets: {
      total: perf('Toate selectiile cu value > 0', valueBets, stake),
      byMarket: groupPerf(valueBets, (r) => MARKET[r.market] || r.market, stake),
      bySport: groupPerf(valueBets, (r) => r.sport, stake),
    },
    timeline,
    calibration: { candidates: calib(cands), selections: calib(sels) },
  };
}
