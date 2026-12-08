/** npm run results  - verifica rezultatele si marcheaza CASTIGAT / PIERDUT / ANULAT */
import { runResults } from '../scheduler/settle.js';
import { settleDemo } from '../scheduler/demoSettle.js';

(async () => {
  if (process.argv.includes('--demo')) console.log(`DEMO: ${settleDemo()} selectii decise aleator`);
  const r = await runResults();
  console.log(`Rezultate: ${r.selections} selectii, ${r.tickets} bilete, ${r.candidates} candidati actualizati.`);
  process.exit(0);
})().catch((e) => {
  console.error('Verificarea rezultatelor a esuat:', e);
  process.exit(1);
});
