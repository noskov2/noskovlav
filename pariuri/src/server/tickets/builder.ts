/**
 * Constructia algoritmica a biletelor (rezerva cand pasul Claude esueaza)
 * dupa regulile din BILETE.md.
 */
import type { BuiltTicket, Candidate } from './types.js';

export const RULES = {
  SIGUR: { min: 2.0, max: 3.0, maxSel: 3, minProb: 0.6, minValue: -0.03, maxValue: 0.5, minOdds: 1.15, maxOdds: 2.3 },
  RISC: { min: 80, max: 130, maxSel: 12, minProb: 0.12, minValue: 0, maxValue: 0.5, minOdds: 1.3, maxOdds: 8 },
};

const product = (xs: number[]) => xs.reduce((a, b) => a * b, 1);

export function summarize(type: BuiltTicket['type'], sels: Candidate[]): BuiltTicket {
  const totalOdds = product(sels.map((s) => s.odds!));
  const prob = product(sels.map((s) => s.prob));
  return { type, selections: sels, totalOdds, prob, ev: prob * totalOdds - 1 };
}

// value peste +50% inseamna aproape sigur o eroare de date/model, nu o ocazie reala
const usable = (c: Candidate) =>
  c.odds != null && c.odds > 1 && c.value != null && c.value <= RULES.RISC.maxValue && new Date(c.start).getTime() > Date.now() && c.stats?.calitate_date !== 'slaba';

export function buildSafe(all: Candidate[], relax = 0): BuiltTicket | null {
  const r = RULES.SIGUR;
  const pool = all
    .filter(usable)
    .filter((c) => c.odds! >= r.minOdds && c.odds! <= r.maxOdds && c.prob >= r.minProb - relax * 0.1 && c.value! >= r.minValue - relax * 0.05)
    .sort((a, b) => b.prob - a.prob)
    .slice(0, 40);
  let best: BuiltTicket | null = null;
  let bestScore = -Infinity;
  const consider = (sels: Candidate[]) => {
    const t = summarize('SIGUR', sels);
    if (t.totalOdds < r.min || t.totalOdds > r.max) return;
    // prioritate: probabilitate mare a biletului, apoi valoarea asteptata
    const score = t.prob * (1 + Math.max(-0.1, Math.min(0.3, t.ev)));
    if (score > bestScore) {
      bestScore = score;
      best = t;
    }
  };
  for (let i = 0; i < pool.length; i++)
    for (let j = i + 1; j < pool.length; j++) {
      if (pool[i].eventId === pool[j].eventId) continue;
      consider([pool[i], pool[j]]);
      for (let k = j + 1; k < pool.length; k++) {
        if (pool[k].eventId === pool[i].eventId || pool[k].eventId === pool[j].eventId) continue;
        consider([pool[i], pool[j], pool[k]]);
      }
    }
  if (!best && relax < 2) return buildSafe(all, relax + 1);
  return best;
}

export function buildRisk(all: Candidate[], relax = 0, exclude: Set<string> = new Set()): BuiltTicket | null {
  const r = RULES.RISC;
  const pool = all
    .filter(usable)
    .filter((c) => !exclude.has(c.id) && c.odds! >= r.minOdds && c.odds! <= r.maxOdds && c.prob >= r.minProb && c.value! > r.minValue - relax * 0.04)
    .sort((a, b) => b.value! - a.value!);
  // cel mai bun value pe fiecare meci (fara doua selectii din acelasi meci)
  const perEvent = new Map<string, Candidate[]>();
  for (const c of pool) {
    const l = perEvent.get(c.eventId) || [];
    if (l.length < 2) l.push(c);
    perEvent.set(c.eventId, l);
  }
  const cands = [...perEvent.values()].flat().slice(0, 40);

  interface State { idx: number; sels: Candidate[]; odds: number; score: number; events: Set<string> }
  let beam: State[] = [{ idx: -1, sels: [], odds: 1, score: 0, events: new Set() }];
  let best: BuiltTicket | null = null;
  for (let depth = 0; depth < r.maxSel && beam.length; depth++) {
    const next: State[] = [];
    for (const s of beam)
      for (let i = s.idx + 1; i < cands.length; i++) {
        const c = cands[i];
        if (s.events.has(c.eventId)) continue;
        const odds = s.odds * c.odds!;
        if (odds > r.max) continue;
        const st: State = { idx: i, sels: [...s.sels, c], odds, score: s.score + Math.log(1 + c.value!) + 0.15 * Math.log(c.prob), events: new Set(s.events).add(c.eventId) };
        if (odds >= r.min) {
          const t = summarize('RISC', st.sels);
          if (!best || t.ev > best.ev) best = t;
        }
        next.push(st);
      }
    next.sort((a, b) => b.score - a.score);
    beam = next.slice(0, 2500);
  }
  if (!best && relax < 2) return buildRisk(all, relax + 1, exclude);
  return best;
}

export function buildTickets(cands: Candidate[]): BuiltTicket[] {
  const out: BuiltTicket[] = [];
  const safe = buildSafe(cands);
  if (safe) out.push(safe);
  const risk = buildRisk(cands);
  if (risk) out.push(risk);
  return out;
}
