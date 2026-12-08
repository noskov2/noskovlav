import type { Market } from '../providers/types.js';

export type Sport = 'fotbal' | 'tenis';

/** O selectie analizata in Pasul 1 (scrisa in data/azi.json si in tabela candidates). */
export interface Candidate {
  id: string;
  sport: Sport;
  eventId: string;
  match: string;
  start: string;
  league: string;
  market: Market;
  selection: string;
  label: string; // text afisat: "1X", "Peste 9.5 cornere", "Alcaraz"...
  line?: number | null;
  odds: number | null;
  oddsSource: string | null;
  prob: number;
  implied: number | null;
  value: number | null;
  stats: Record<string, unknown>;
}

export interface BuiltTicket {
  type: 'SIGUR' | 'RISC';
  selections: Candidate[];
  totalOdds: number;
  prob: number;
  ev: number;
}

export const MARKET_LABEL: Record<Market, string> = {
  '1X2': 'Final 1X2',
  DC: 'Sansa dubla',
  GG: 'GG/NG',
  CORNERE: 'Total cornere',
  CASTIGATOR: 'Castigator meci',
  GAMEURI: 'Total game-uri',
};
