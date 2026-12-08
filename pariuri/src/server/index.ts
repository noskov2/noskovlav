/** Serverul aplicatiei: API + interfata web, asculta pe 0.0.0.0 (accesibil si de pe telefon). */
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { config, ROOT } from './config.js';
import { getDb, getSetting, setSetting } from './db/db.js';
import { logger } from './log.js';
import { localDate } from './time.js';
import { quota } from './providers/http.js';
import { isCollectRunning, runCollect } from './analysis/collect.js';
import { runResults } from './scheduler/settle.js';
import { startScheduler } from './scheduler/cron.js';
import { generateFallback } from './tickets/fallback.js';
import { computeStats } from './stats.js';

const log = logger('server');
const app = express();
app.use(express.json());

function lanAddresses(): string[] {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal)
    .map((i) => i!.address);
}

app.get('/api/status', (_req, res) => {
  const last = getSetting('ultima_rulare', '');
  res.json({
    today: localDate(),
    collectRunning: isCollectRunning(),
    lastRun: last ? JSON.parse(last) : null,
    quotas: (['api-football', 'the-odds-api', 'espn-tenis', 'football-data'] as const).map(quota),
    keys: { apiFootball: !!config.apiFootballKey, oddsApi: !!config.oddsApiKey, footballData: !!config.footballDataKey },
    lan: lanAddresses().map((ip) => `http://${ip}:${config.port}`),
  });
});

app.post('/api/collect', (req, res) => {
  if (isCollectRunning()) return res.json({ started: false, message: 'Analiza ruleaza deja' });
  runCollect({ demo: !!req.body?.demo }).catch((e) => log.error('collect', e));
  res.json({ started: true });
});

app.post('/api/results', async (_req, res) => {
  try {
    res.json(await runResults());
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

app.post('/api/fallback', (_req, res) => {
  try {
    res.json(generateFallback(localDate(), false));
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

function ticketsWithSelections(where: string, params: unknown[]) {
  const db = getDb();
  const tickets = db.prepare(`SELECT * FROM tickets ${where} ORDER BY date DESC, type DESC`).all(...params) as any[];
  const sel = db.prepare('SELECT * FROM ticket_selections WHERE ticket_id=? ORDER BY start, id');
  return tickets.map((t) => ({
    ...t,
    warnings: t.warnings ? JSON.parse(t.warnings) : [],
    selections: (sel.all(t.id) as any[]).map((s) => ({ ...s, sources: s.sources ? JSON.parse(s.sources) : [] })),
  }));
}

app.get('/api/tickets', (req, res) => {
  const q = req.query as Record<string, string>;
  const conds: string[] = [];
  const params: unknown[] = [];
  if (q.date) conds.push('date = ?'), params.push(q.date);
  if (q.from) conds.push('date >= ?'), params.push(q.from);
  if (q.to) conds.push('date <= ?'), params.push(q.to);
  if (q.status) conds.push('status = ?'), params.push(q.status);
  if (q.type) conds.push('type = ?'), params.push(q.type);
  res.json(ticketsWithSelections(conds.length ? `WHERE ${conds.join(' AND ')}` : '', params));
});

app.get('/api/matches', (req, res) => {
  const date = (req.query.date as string) || localDate();
  const rows = getDb().prepare('SELECT * FROM candidates WHERE run_date=? ORDER BY start, match, market').all(date) as any[];
  res.json(rows.map((r) => ({ ...r, stats: JSON.parse(r.stats || '{}') })));
});

app.get('/api/stats', (req, res) => {
  res.json(computeStats(req.query.from as string | undefined, req.query.to as string | undefined));
});

app.get('/api/settings', (_req, res) => res.json({ miza: Number(getSetting('miza', '10')) }));
app.put('/api/settings', (req, res) => {
  const miza = Number(req.body?.miza);
  if (!(miza > 0)) return res.status(400).json({ error: 'Miza trebuie sa fie un numar pozitiv' });
  setSetting('miza', String(miza));
  res.json({ miza });
});

// interfata construita (npm run build)
const webDir = path.join(ROOT, 'dist', 'web');
if (fs.existsSync(webDir)) {
  app.use(express.static(webDir));
  app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(path.join(webDir, 'index.html')));
}

export function start() {
  getDb();
  const server = app.listen(config.port, '0.0.0.0', () => {
    const urls = [`http://localhost:${config.port}`, ...lanAddresses().map((ip) => `http://${ip}:${config.port}`)];
    console.log('\n=== Analiza pariuri pornita ===');
    console.log(`Pe acest PC:     ${urls[0]}`);
    for (const u of urls.slice(1)) console.log(`Pe telefon (Wi-Fi): ${u}`);
    if (!fs.existsSync(webDir)) console.log('(Interfata nu e construita: ruleaza "npm run build" sau foloseste "npm run dev" -> http://localhost:5173)');
    console.log('');
  });
  startScheduler();
  return server;
}

if (process.env.NO_AUTOSTART !== '1') start();

export { app };
