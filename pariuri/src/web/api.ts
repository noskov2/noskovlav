export type Status = 'IN_ASTEPTARE' | 'CASTIGAT' | 'PIERDUT' | 'ANULAT';

export interface Quota { api: string; label: string; usedToday: number; allowedToday: number | null; remainingToday: number | null; note: string }
export interface AppStatus {
  today: string;
  collectRunning: boolean;
  lastRun: { at: string; matches: number; candidates: number; positiveValue: number; warnings: string[] } | null;
  quotas: Quota[];
  keys: { apiFootball: boolean; oddsApi: boolean; footballData: boolean };
  lan: string[];
}
export interface Selection {
  id: number; candidate_id: string; sport: string; event_id: string | null; match: string; start: string | null; league: string; market: string;
  selection: string; line: number | null; odds: number; prob: number; prob_adj: number; value: number; confidence: number; why: string; risks: string; sources: string[]; status: Status;
}
export interface Ticket {
  id: number; date: string; type: 'SIGUR' | 'RISC'; source: string; ai: number; total_odds: number; prob: number; ev: number; summary: string;
  status: Status; settled_odds: number | null; warnings: string[]; selections: Selection[];
}
export interface MatchRow {
  id: string; run_date: string; sport: string; event_id: string; match: string; start: string; league: string; market: string; selection: string;
  line: number | null; odds: number | null; odds_source: string | null; prob: number; implied: number | null; value: number | null; stats: Record<string, string>; status: Status;
}
export interface Perf { key: string; n: number; won: number; lost: number; void: number; winRate: number | null; staked: number; profit: number; roi: number | null; avgOdds: number | null }
export interface Calib { buckets: { bucket: string; n: number; estimat: number; real: number }[]; brier: number | null; n: number }
export interface Stats {
  stake: number;
  tickets: { total: Perf; byType: Perf[]; bySource: Perf[] };
  selections: { bySport: Perf[]; byMarket: Perf[]; byLeague: Perf[] };
  valueBets: { total: Perf; byMarket: Perf[]; bySport: Perf[] };
  timeline: { date: string; SIGUR: number; RISC: number }[];
  calibration: { candidates: Calib; selections: Calib };
}

async function req<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...init });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `Eroare ${r.status}`);
  return r.json();
}

export const api = {
  status: () => req<AppStatus>('/api/status'),
  collect: () => req<{ started: boolean; message?: string }>('/api/collect', { method: 'POST', body: '{}' }),
  results: () => req<{ selections: number; tickets: number; candidates: number }>('/api/results', { method: 'POST' }),
  fallback: () => req<{ file: string | null; tickets: number; reason?: string }>('/api/fallback', { method: 'POST' }),
  tickets: (q: Record<string, string>) => req<Ticket[]>('/api/tickets?' + new URLSearchParams(Object.entries(q).filter(([, v]) => v))),
  matches: (date: string) => req<MatchRow[]>(`/api/matches?date=${date}`),
  stats: (from?: string, to?: string) => req<Stats>('/api/stats?' + new URLSearchParams(Object.entries({ from: from || '', to: to || '' }).filter(([, v]) => v))),
  settings: () => req<{ miza: number }>('/api/settings'),
  saveSettings: (miza: number) => req<{ miza: number }>('/api/settings', { method: 'PUT', body: JSON.stringify({ miza }) }),
};

export const pct = (x: number | null | undefined, d = 1) => (x == null ? '-' : `${(x * 100).toFixed(d)}%`);
export const num = (x: number | null | undefined, d = 2) => (x == null ? '-' : x.toFixed(d));
export const hour = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' }) : '-');
export const MARKETS: Record<string, string> = { '1X2': 'Final 1X2', DC: 'Sansa dubla', GG: 'GG/NG', CORNERE: 'Cornere', CASTIGATOR: 'Castigator', GAMEURI: 'Game-uri' };
export const STATUS_LABEL: Record<Status, string> = { IN_ASTEPTARE: 'In asteptare', CASTIGAT: 'Castigat', PIERDUT: 'Pierdut', ANULAT: 'Anulat' };

export function selLabel(m: { market: string; selection: string; line: number | null; match: string }): string {
  if (m.market === 'CORNERE') return `${m.selection === 'PESTE' ? 'Peste' : 'Sub'} ${m.line} cornere`;
  if (m.market === 'GAMEURI') return `${m.selection === 'PESTE' ? 'Peste' : 'Sub'} ${m.line} game-uri`;
  if (m.market === 'CASTIGATOR') return m.match.split(' - ')[m.selection === 'P1' ? 0 : 1] || m.selection;
  return m.selection;
}
