/** npm run fallback  [-- --force]  - bilete algoritmice "fara analiza AI" */
import { generateFallback } from '../tickets/fallback.js';

try {
  const r = generateFallback(undefined, process.argv.includes('--force'));
  console.log(r.tickets ? `Bilete algoritmice generate: ${r.file}` : `Nu am generat bilete: ${r.reason}`);
  process.exit(0);
} catch (e) {
  console.error('Rezerva a esuat:', e);
  process.exit(1);
}
