/** npm run collect  (sau: npm run collect -- --demo) */
import { runCollect } from '../analysis/collect.js';

const demo = process.argv.includes('--demo');
runCollect({ demo })
  .then((r) => {
    console.log(`\nAnaliza gata: ${r.matches} meciuri, ${r.candidates} selectii, ${r.positiveValue} cu value pozitiv.`);
    console.log(`Fisier: ${r.file}`);
    if (r.warnings.length) console.log(`Avertismente:\n - ${r.warnings.join('\n - ')}`);
    process.exit(0);
  })
  .catch((e) => {
    console.error('Pasul 1 a esuat:', e);
    process.exit(1);
  });
