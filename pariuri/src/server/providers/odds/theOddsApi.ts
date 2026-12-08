/**
 * The Odds API, plan Free: 500 credite/luna.
 * Cost: 1 credit per piata per regiune la /odds. /sports si /events sunt gratuite.
 * Documentatie: https://the-odds-api.com/liveapi/guides/v4/
 */
import { apiGet } from '../http.js';
import { config } from '../../config.js';
import type { OddsQuote } from '../types.js';
import { marketsToQuotes } from '../football/apiFootball.js';

const BASE = 'https://api.the-odds-api.com/v4';

export const enabled = () => !!config.oddsApiKey;

function readHeaders(h: Headers) {
  const rem = h.get('x-requests-remaining');
  const last = h.get('x-requests-last');
  return { remaining: rem != null ? Number(rem) : null, cost: last != null ? Number(last) : undefined };
}

export interface OddsEvent {
  id: string;
  sportKey: string;
  sportTitle: string;
  start: string;
  home: string;
  away: string;
  quotes: OddsQuote[];
}

export interface SportInfo { key: string; group: string; title: string; active: boolean }

/** Lista sporturilor active (gratuit, nu consuma credite). */
export async function sports(): Promise<SportInfo[]> {
  const j = await apiGet<any[]>('the-odds-api', {
    url: `${BASE}/sports?apiKey=${config.oddsApiKey}`,
    cacheKey: '/sports',
    ttlSec: 6 * 3600,
    cost: 0,
    readHeaders: (h) => ({ ...readHeaders(h), cost: 0 }),
  });
  return j.map((s) => ({ key: s.key, group: s.group, title: s.title, active: s.active }));
}

const median = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export function parseEvents(j: any[], sportKey: string): OddsEvent[] {
  return j.map((ev) => {
    const prices = new Map<string, { market: OddsQuote['market']; selection: string; line?: number; prices: number[] }>();
    const isTennis = sportKey.startsWith('tennis');
    for (const bm of ev.bookmakers || []) {
      for (const mk of bm.markets || []) {
        for (const o of mk.outcomes || []) {
          let market: OddsQuote['market'];
          let sel: string;
          let line: number | undefined;
          if (mk.key === 'h2h') {
            market = isTennis ? 'CASTIGATOR' : '1X2';
            sel = o.name === 'Draw' ? 'X' : o.name === ev.home_team ? (isTennis ? 'P1' : '1') : isTennis ? 'P2' : '2';
          } else if (mk.key === 'totals' && isTennis) {
            market = 'GAMEURI';
            sel = o.name === 'Over' ? 'PESTE' : 'SUB';
            line = o.point;
          } else continue;
          const k = `${market}|${sel}|${line ?? ''}`;
          if (!prices.has(k)) prices.set(k, { market, selection: sel, line, prices: [] });
          prices.get(k)!.prices.push(o.price);
        }
      }
    }
    const rows = [...prices.values()].map((p) => ({ ...p, odds: median(p.prices), n: p.prices.length }));
    return {
      id: ev.id,
      sportKey,
      sportTitle: ev.sport_title,
      start: ev.commence_time,
      home: ev.home_team,
      away: ev.away_team,
      quotes: marketsToQuotes(rows, 'The Odds API'),
    };
  });
}

/** Cote pentru un sport/liga. markets: 'h2h' (1 credit) sau 'h2h,totals' (2 credite). */
export async function oddsForSport(sportKey: string, markets = 'h2h'): Promise<OddsEvent[]> {
  const nMarkets = markets.split(',').length;
  const j = await apiGet<any[]>('the-odds-api', {
    url: `${BASE}/sports/${sportKey}/odds?apiKey=${config.oddsApiKey}&regions=eu&markets=${markets}&oddsFormat=decimal&dateFormat=iso`,
    cacheKey: `/odds/${sportKey}/${markets}`,
    ttlSec: 4 * 3600,
    cost: nMarkets,
    readHeaders,
  });
  return parseEvents(j, sportKey);
}

/** Cote pentru un eveniment (folosit la verificarea liniei de game-uri). */
export async function oddsForEvent(sportKey: string, eventId: string, markets: string): Promise<OddsEvent | null> {
  const j = await apiGet<any>('the-odds-api', {
    url: `${BASE}/sports/${sportKey}/events/${eventId}/odds?apiKey=${config.oddsApiKey}&regions=eu&markets=${markets}&oddsFormat=decimal`,
    cacheKey: `/event/${eventId}/${markets}`,
    ttlSec: 4 * 3600,
    cost: markets.split(',').length,
    readHeaders,
  });
  return j ? parseEvents([j], sportKey)[0] : null;
}
