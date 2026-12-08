import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';

let db: Database.Database | null = null;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);

-- consum API pe zi
CREATE TABLE IF NOT EXISTS api_usage (
  api TEXT NOT NULL, day TEXT NOT NULL, used INTEGER NOT NULL DEFAULT 0,
  remaining INTEGER, lim INTEGER, updated_at TEXT,
  PRIMARY KEY (api, day)
);

-- cache raspunsuri HTTP (nu cerem de doua ori aceleasi date)
CREATE TABLE IF NOT EXISTS http_cache (
  key TEXT PRIMARY KEY, api TEXT NOT NULL, body TEXT NOT NULL,
  fetched_at INTEGER NOT NULL, ttl INTEGER NOT NULL
);

-- istoric meciuri fotbal (goluri, cornere)
CREATE TABLE IF NOT EXISTS fb_matches (
  id TEXT PRIMARY KEY, date TEXT NOT NULL, league_id INTEGER, league TEXT,
  home_key TEXT NOT NULL, home TEXT NOT NULL, away_key TEXT NOT NULL, away TEXT NOT NULL,
  home_id INTEGER, away_id INTEGER,
  hg INTEGER, ag INTEGER, hc INTEGER, ac INTEGER, status TEXT, source TEXT
);
CREATE INDEX IF NOT EXISTS ix_fb_home ON fb_matches(home_key, date);
CREATE INDEX IF NOT EXISTS ix_fb_away ON fb_matches(away_key, date);

-- tenis: meciuri si rating Elo
CREATE TABLE IF NOT EXISTS tn_matches (
  id TEXT PRIMARY KEY, date TEXT NOT NULL, start TEXT, tour TEXT, tournament TEXT, surface TEXT,
  p1 TEXT NOT NULL, p2 TEXT NOT NULL, winner INTEGER, sets TEXT, games INTEGER,
  status TEXT, retired INTEGER DEFAULT 0, elo_done INTEGER DEFAULT 0
);
CREATE INDEX IF NOT EXISTS ix_tn_date ON tn_matches(date);
CREATE TABLE IF NOT EXISTS tn_players (
  key TEXT PRIMARY KEY, name TEXT NOT NULL, tour TEXT,
  elo REAL, elo_hard REAL, elo_clay REAL, elo_grass REAL,
  n INTEGER DEFAULT 0, n_hard INTEGER DEFAULT 0, n_clay INTEGER DEFAULT 0, n_grass INTEGER DEFAULT 0,
  rank INTEGER, updated_at TEXT
);

-- toate selectiile analizate (Pasul 1)
CREATE TABLE IF NOT EXISTS candidates (
  id TEXT NOT NULL, run_date TEXT NOT NULL, sport TEXT NOT NULL, event_id TEXT NOT NULL,
  match TEXT NOT NULL, start TEXT NOT NULL, league TEXT, market TEXT NOT NULL, selection TEXT NOT NULL,
  line REAL, odds REAL, odds_source TEXT, prob REAL NOT NULL, implied REAL, value REAL,
  stats TEXT, status TEXT NOT NULL DEFAULT 'IN_ASTEPTARE', settled_at TEXT,
  PRIMARY KEY (id, run_date)
);
CREATE INDEX IF NOT EXISTS ix_cand_date ON candidates(run_date);

CREATE TABLE IF NOT EXISTS tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, type TEXT NOT NULL,
  source TEXT NOT NULL, ai INTEGER NOT NULL, total_odds REAL NOT NULL, prob REAL, ev REAL,
  summary TEXT, status TEXT NOT NULL DEFAULT 'IN_ASTEPTARE', settled_odds REAL,
  file TEXT, created_at TEXT NOT NULL, warnings TEXT,
  UNIQUE (date, type)
);
CREATE TABLE IF NOT EXISTS ticket_selections (
  id INTEGER PRIMARY KEY AUTOINCREMENT, ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  candidate_id TEXT, sport TEXT, event_id TEXT, match TEXT, start TEXT, league TEXT,
  market TEXT, selection TEXT, line REAL, odds REAL, prob REAL, prob_adj REAL, value REAL,
  confidence INTEGER, why TEXT, risks TEXT, sources TEXT,
  status TEXT NOT NULL DEFAULT 'IN_ASTEPTARE'
);
`;

export function getDb(): Database.Database {
  if (db) return db;
  if (config.dbFile !== ':memory:') fs.mkdirSync(path.dirname(config.dbFile), { recursive: true });
  db = new Database(config.dbFile);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(SCHEMA);
  return db;
}

/** Doar pentru teste. */
export function resetDbForTests() {
  db?.close();
  db = null;
}

export function getSetting(key: string, def: string): string {
  const r = getDb().prepare('SELECT value FROM settings WHERE key=?').get(key) as { value: string } | undefined;
  return r ? r.value : def;
}

export function setSetting(key: string, value: string) {
  getDb().prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key, value);
}
