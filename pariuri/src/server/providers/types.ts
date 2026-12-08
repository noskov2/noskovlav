/** Formate interne comune; fiecare furnizor isi traduce datele in aceste tipuri. */

export type FixtureStatus = 'PROGRAMAT' | 'IN_DESFASURARE' | 'TERMINAT' | 'AMANAT' | 'ANULAT';

export interface FootballFixture {
  id: string; // ex. "af:1035000"
  providerId: number;
  start: string; // ISO
  leagueId: number;
  league: string;
  season?: number;
  round?: string;
  homeId: number;
  home: string;
  awayId: number;
  away: string;
  status: FixtureStatus;
  hg?: number | null; // goluri la final de timp regulamentar
  ag?: number | null;
}

export interface Injury { teamId: number; player: string; reason: string; type: string }

export interface StandingRow { teamId: number; team: string; rank: number; points: number; played: number; form?: string }

export type Market = '1X2' | 'DC' | 'GG' | 'CORNERE' | 'CASTIGATOR' | 'GAMEURI';

export interface OddsQuote {
  market: Market;
  selection: string; // '1','X','2','1X','X2','12','GG','NG','PESTE','SUB','P1','P2'
  line?: number;
  odds: number; // cota mediana intre case
  implied: number; // probabilitate implicita fara marja
  source: string;
  bookmakers: number;
}

export interface TennisMatch {
  id: string; // "espn:..."
  tour: 'ATP' | 'WTA';
  tournament: string;
  surface: 'hard' | 'clay' | 'grass';
  round?: string;
  start: string;
  p1: string;
  p2: string;
  status: FixtureStatus;
  winner?: 1 | 2 | null;
  sets?: [number, number][];
  retired?: boolean;
  bestOf: 3 | 5;
}

/** Normalizeaza numele pentru potrivire intre furnizori. */
export function normName(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/\b(fc|cf|afc|sc|ac|as|ss|ssc|cd|ud|sd|rc|rcd|fk|sk|bk|if|vfb|vfl|tsg|sv|1\.|club|calcio|de|real club)\b/g, ' ')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const ALIASES: Record<string, string> = {
  'manchester utd': 'manchester united',
  'man united': 'manchester united',
  'man city': 'manchester city',
  'inter milan': 'inter',
  'internazionale': 'inter',
  'internazionale milano': 'inter',
  'paris saint germain': 'psg',
  'paris sg': 'psg',
  'bayern munchen': 'bayern munich',
  'fcsb': 'fcsb',
  'steaua bucuresti': 'fcsb',
  'cfr 1907 cluj': 'cfr cluj',
  'atletico madrid': 'atletico madrid',
  'atl madrid': 'atletico madrid',
  'wolverhampton wanderers': 'wolves',
  'tottenham hotspur': 'tottenham',
  'newcastle united': 'newcastle',
  'brighton and hove albion': 'brighton',
  'west ham united': 'west ham',
  'leeds united': 'leeds',
  'nottingham forest': 'nottingham',
  "nott m forest": 'nottingham',
  'sporting cp': 'sporting',
  'sporting lisbon': 'sporting',
  'borussia monchengladbach': 'monchengladbach',
  'b monchengladbach': 'monchengladbach',
  'borussia dortmund': 'dortmund',
  'bayer leverkusen': 'leverkusen',
  'bayer 04 leverkusen': 'leverkusen',
};

export function teamKey(s: string): string {
  const n = normName(s);
  return ALIASES[n] || n;
}

/** Scor de asemanare intre doua nume de echipa (0..1). */
export function teamSimilarity(a: string, b: string): number {
  const ka = teamKey(a);
  const kb = teamKey(b);
  if (ka === kb) return 1;
  if (ka.includes(kb) || kb.includes(ka)) return 0.85;
  const ta = new Set(ka.split(' ').filter((w) => w.length > 2));
  const tb = new Set(kb.split(' ').filter((w) => w.length > 2));
  if (!ta.size || !tb.size) return 0;
  let common = 0;
  ta.forEach((w) => tb.has(w) && common++);
  return common / Math.max(ta.size, tb.size);
}

/** Cheie jucator tenis: nume de familie + initiala prenumelui ("Carlos Alcaraz" -> "alcaraz c"). */
export function playerKey(name: string): string {
  const n = normName(name.replace(/\./g, ' ')).split(' ').filter(Boolean);
  if (n.length === 1) return n[0];
  // format "Alcaraz C." sau "C. Alcaraz"
  if (n[n.length - 1].length === 1) return `${n.slice(0, -1).join(' ')} ${n[n.length - 1]}`;
  return `${n.slice(1).join(' ')} ${n[0][0]}`;
}

export function samePlayer(a: string, b: string): boolean {
  const ka = playerKey(a);
  const kb = playerKey(b);
  if (ka === kb) return true;
  const la = ka.split(' ').slice(0, -1).join(' ');
  const lb = kb.split(' ').slice(0, -1).join(' ');
  return la.length > 2 && la === lb && ka.slice(-1) === kb.slice(-1);
}
