/**
 * Client HTTP comun: cache in SQLite + evidenta requesturilor pe fiecare API.
 * Daca un API nu raspunde sau limita e atinsa, intoarce datele vechi din cache (daca exista)
 * sau arunca o eroare pe care apelantul o logheaza si merge mai departe.
 */
import { getDb } from '../db/db.js';
import { config } from '../config.js';
import { daysLeftInMonth, localDate, utcDate } from '../time.js';
import { logger } from '../log.js';

const log = logger('http');

export type ApiName = 'api-football' | 'the-odds-api' | 'espn-tenis' | 'football-data';
export type Purpose = 'collect' | 'results';

export class BudgetError extends Error {}
export class ApiError extends Error {}

/** Ziua de facturare: API-Football se reseteaza la 00:00 UTC, restul dupa ziua locala. */
function usageDay(api: ApiName) {
  return api === 'api-football' ? utcDate() : localDate();
}

interface UsageRow { used: number; remaining: number | null; lim: number | null }

export function getUsage(api: ApiName, day = usageDay(api)): UsageRow {
  const r = getDb().prepare('SELECT used, remaining, lim FROM api_usage WHERE api=? AND day=?').get(api, day) as UsageRow | undefined;
  return r || { used: 0, remaining: null, lim: null };
}

function addUsage(api: ApiName, cost: number, remaining?: number | null, lim?: number | null) {
  getDb()
    .prepare(
      `INSERT INTO api_usage(api, day, used, remaining, lim, updated_at) VALUES(?,?,?,?,?,?)
       ON CONFLICT(api, day) DO UPDATE SET used = used + excluded.used,
         remaining = COALESCE(excluded.remaining, remaining), lim = COALESCE(excluded.lim, lim), updated_at = excluded.updated_at`,
    )
    .run(api, usageDay(api), cost, remaining ?? null, lim ?? null, new Date().toISOString());
}

/** Ultima valoare "remaining" raportata de The Odds API (e lunara, deci poate fi din zilele trecute). */
function lastOddsRemaining(): number | null {
  const r = getDb()
    .prepare("SELECT remaining FROM api_usage WHERE api='the-odds-api' AND remaining IS NOT NULL ORDER BY updated_at DESC LIMIT 1")
    .get() as { remaining: number } | undefined;
  return r ? r.remaining : null;
}

export interface Quota {
  api: ApiName;
  label: string;
  usedToday: number;
  allowedToday: number | null; // null = nelimitat
  remainingToday: number | null;
  note: string;
}

/** Cate requesturi mai am azi pe fiecare API. */
export function quota(api: ApiName): Quota {
  const u = getUsage(api);
  switch (api) {
    case 'api-football': {
      const lim = u.lim ?? config.apiFootballDailyLimit;
      const remaining = u.remaining ?? Math.max(0, lim - u.used);
      return { api, label: 'API-Football', usedToday: u.used, allowedToday: lim, remainingToday: remaining, note: `limita ${lim}/zi, reset 00:00 UTC; ${config.apiFootballReserve} pastrate pentru rezultate` };
    }
    case 'the-odds-api': {
      // cota lunara impartita egal pe zilele ramase din luna
      const monthRemaining = lastOddsRemaining() ?? Math.max(0, config.oddsApiMonthlyLimit - u.used);
      const allowed = Math.max(1, Math.floor((monthRemaining + u.used) / daysLeftInMonth()));
      return { api, label: 'The Odds API', usedToday: u.used, allowedToday: allowed, remainingToday: Math.max(0, Math.min(allowed - u.used, monthRemaining)), note: `${monthRemaining} credite ramase luna aceasta` };
    }
    case 'football-data':
      return { api, label: 'football-data.org', usedToday: u.used, allowedToday: null, remainingToday: null, note: 'max 10 requesturi/minut' };
    case 'espn-tenis':
      return { api, label: 'ESPN tenis', usedToday: u.used, allowedToday: null, remainingToday: null, note: 'public, fara cheie' };
  }
}

function canSpend(api: ApiName, cost: number, purpose: Purpose): boolean {
  const q = quota(api);
  if (q.remainingToday == null) return true;
  const reserve = api === 'api-football' && purpose === 'collect' ? config.apiFootballReserve : 0;
  return q.remainingToday - cost >= reserve;
}

function readCache(key: string): { body: string; fresh: boolean } | null {
  const r = getDb().prepare('SELECT body, fetched_at, ttl FROM http_cache WHERE key=?').get(key) as { body: string; fetched_at: number; ttl: number } | undefined;
  if (!r) return null;
  return { body: r.body, fresh: Date.now() - r.fetched_at < r.ttl * 1000 };
}

function writeCache(key: string, api: ApiName, body: string, ttlSec: number) {
  getDb()
    .prepare('INSERT INTO http_cache(key, api, body, fetched_at, ttl) VALUES(?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET body=excluded.body, fetched_at=excluded.fetched_at, ttl=excluded.ttl')
    .run(key, api, body, Date.now(), ttlSec);
}

export interface GetOpts {
  url: string;
  headers?: Record<string, string>;
  ttlSec: number;
  /** cheia de cache (fara chei API!) */
  cacheKey?: string;
  cost?: number;
  purpose?: Purpose;
  /** extrage din headere consumul raportat de API */
  readHeaders?: (h: Headers) => { remaining?: number | null; limit?: number | null; cost?: number };
  /** valideaza corpul; daca intoarce un mesaj de eroare, raspunsul nu se cache-uieste */
  check?: (json: any) => string | null;
}

/** Pentru teste: inlocuieste fetch-ul real. */
export let fetchImpl: typeof fetch = (...a) => fetch(...a);
export function setFetchImpl(f: typeof fetch) {
  fetchImpl = f;
}

export async function apiGet<T = any>(api: ApiName, o: GetOpts): Promise<T> {
  const key = `${api}:${o.cacheKey || o.url}`;
  const cached = readCache(key);
  if (cached?.fresh) return JSON.parse(cached.body);

  const cost = o.cost ?? 1;
  if (!canSpend(api, cost, o.purpose || 'collect')) {
    if (cached) {
      log.warn(`${api}: limita atinsa, folosesc date vechi din cache pentru ${o.cacheKey || o.url}`);
      return JSON.parse(cached.body);
    }
    throw new BudgetError(`${api}: limita zilnica atinsa (${o.cacheKey || o.url})`);
  }

  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 25000);
    const res = await fetchImpl(o.url, { headers: o.headers, signal: ctrl.signal });
    clearTimeout(t);
    const h = o.readHeaders?.(res.headers) || {};
    addUsage(api, h.cost ?? cost, h.remaining, h.limit);
    const text = await res.text();
    if (!res.ok) throw new ApiError(`${api} HTTP ${res.status}: ${text.slice(0, 200)}`);
    const json = JSON.parse(text);
    const err = o.check?.(json);
    if (err) throw new ApiError(`${api}: ${err}`);
    writeCache(key, api, text, o.ttlSec);
    return json;
  } catch (e) {
    if (cached) {
      log.warn(`${api}: ${(e as Error).message} - folosesc cache vechi`);
      return JSON.parse(cached.body);
    }
    throw e;
  }
}
