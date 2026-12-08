import fs from 'node:fs';
import path from 'node:path';
import { LOGS_DIR } from './config.js';
import { localDate } from './time.js';

type Level = 'INFO' | 'WARN' | 'EROARE';

function write(level: Level, scope: string, msg: string) {
  const line = `${new Date().toISOString()} [${level}] [${scope}] ${msg}`;
  if (level === 'EROARE') console.error(line);
  else if (process.env.QUIET !== '1') console.log(line);
  try {
    fs.mkdirSync(LOGS_DIR, { recursive: true });
    fs.appendFileSync(path.join(LOGS_DIR, `app-${localDate()}.log`), line + '\n');
  } catch {
    /* logul nu trebuie sa opreasca aplicatia */
  }
}

export const logger = (scope: string) => ({
  info: (m: string) => write('INFO', scope, m),
  warn: (m: string) => write('WARN', scope, m),
  error: (m: string, e?: unknown) => write('EROARE', scope, e ? `${m}: ${e instanceof Error ? e.message : String(e)}` : m),
});
