/** npm run validate -- data/bilete-AAAA-LL-ZZ.json   (cod iesire 0 = valid) */
import fs from 'node:fs';
import { validateTicketFile } from '../tickets/store.js';

const file = process.argv[2];
if (!file || !fs.existsSync(file)) {
  console.error(`Fisierul nu exista: ${file}`);
  process.exit(2);
}
try {
  const errs = validateTicketFile(JSON.parse(fs.readFileSync(file, 'utf8')));
  if (errs.length) {
    console.error(`INVALID:\n - ${errs.join('\n - ')}`);
    process.exit(1);
  }
  console.log('VALID');
  process.exit(0);
} catch (e) {
  console.error('JSON invalid:', (e as Error).message);
  process.exit(1);
}
