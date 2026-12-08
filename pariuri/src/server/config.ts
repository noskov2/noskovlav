import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data');
export const LOGS_DIR = path.join(ROOT, 'logs');

const num = (v: string | undefined, d: number) => (v && !Number.isNaN(Number(v)) ? Number(v) : d);

export interface LeagueDef {
  id: number; // id API-Football
  name: string;
  tier: number; // 1 = cea mai importanta
  oddsKey?: string; // cheie The Odds API
  fdCode?: string; // cod football-data.org
  cup?: boolean;
}

/** Ligile prioritizate (planurile gratuite nu permit tot). */
export const DEFAULT_LEAGUES: LeagueDef[] = [
  { id: 2, name: 'Liga Campionilor', tier: 1, oddsKey: 'soccer_uefa_champs_league', fdCode: 'CL', cup: true },
  { id: 3, name: 'Europa League', tier: 1, oddsKey: 'soccer_uefa_europa_league', cup: true },
  { id: 848, name: 'Conference League', tier: 2, oddsKey: 'soccer_uefa_europa_conference_league', cup: true },
  { id: 39, name: 'Premier League', tier: 1, oddsKey: 'soccer_epl', fdCode: 'PL' },
  { id: 140, name: 'La Liga', tier: 1, oddsKey: 'soccer_spain_la_liga', fdCode: 'PD' },
  { id: 135, name: 'Serie A', tier: 1, oddsKey: 'soccer_italy_serie_a', fdCode: 'SA' },
  { id: 78, name: 'Bundesliga', tier: 1, oddsKey: 'soccer_germany_bundesliga', fdCode: 'BL1' },
  { id: 61, name: 'Ligue 1', tier: 1, oddsKey: 'soccer_france_ligue_one', fdCode: 'FL1' },
  { id: 283, name: 'Liga 1 Romania', tier: 1 },
  { id: 88, name: 'Eredivisie', tier: 2, oddsKey: 'soccer_netherlands_eredivisie', fdCode: 'DED' },
  { id: 94, name: 'Primeira Liga', tier: 2, oddsKey: 'soccer_portugal_primeira_liga', fdCode: 'PPL' },
  { id: 40, name: 'Championship', tier: 3, oddsKey: 'soccer_efl_champ', fdCode: 'ELC' },
  { id: 203, name: 'Super Lig', tier: 3, oddsKey: 'soccer_turkey_super_league' },
  { id: 144, name: 'Jupiler Pro League', tier: 3, oddsKey: 'soccer_belgium_first_div' },
  { id: 45, name: 'FA Cup', tier: 2, oddsKey: 'soccer_fa_cup', cup: true },
  { id: 143, name: 'Copa del Rey', tier: 2, oddsKey: 'soccer_spain_copa_del_rey', cup: true },
  { id: 137, name: 'Coppa Italia', tier: 2, oddsKey: 'soccer_italy_coppa_italia', cup: true },
  { id: 81, name: 'DFB Pokal', tier: 2, oddsKey: 'soccer_germany_dfb_pokal', cup: true },
];

function leagues(): LeagueDef[] {
  const ids = (process.env.FOOTBALL_LEAGUES || '').split(',').map((s) => Number(s.trim())).filter(Boolean);
  if (!ids.length) return DEFAULT_LEAGUES;
  return ids.map((id) => DEFAULT_LEAGUES.find((l) => l.id === id) || { id, name: `Liga ${id}`, tier: 3 });
}

export const config = {
  port: num(process.env.PORT, 3000),
  tz: process.env.TZ_APP || 'Europe/Bucharest',
  apiFootballKey: process.env.API_FOOTBALL_KEY || '',
  oddsApiKey: process.env.ODDS_API_KEY || '',
  footballDataKey: process.env.FOOTBALL_DATA_KEY || '',
  apiFootballDailyLimit: num(process.env.API_FOOTBALL_DAILY_LIMIT, 100),
  apiFootballReserve: num(process.env.API_FOOTBALL_RESERVE, 12),
  oddsApiMonthlyLimit: num(process.env.ODDS_API_MONTHLY_LIMIT, 500),
  leagues: leagues(),
  dbFile: process.env.DB_FILE || path.join(DATA_DIR, 'pariuri.db'),
};
