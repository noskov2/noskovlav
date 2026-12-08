/** npm run import  - importa fisierele noi data/bilete-*.json */
import { importNewTicketFiles } from '../tickets/store.js';

console.log(`Fisiere importate: ${importNewTicketFiles()}`);
