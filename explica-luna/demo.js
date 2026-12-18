/* Explică-mi luna — date demonstrative.
   Generează un registru-jurnal fictiv (ian. 2025 – nov. 2026) pentru o societate
   cu fabrică de lactate, distribuție, rețele mari, magazine proprii și stație PECO.
   Balanțele lunare se calculează din jurnal, deci sunt consistente cu articolele. */
(function () {
  const EL = (window.EL = window.EL || {});

  function rng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const r2 = (x) => Math.round(x * 100) / 100;
  const pad = (n) => String(n).padStart(2, '0');

  const NAMES = {
    '1012': 'Capital subscris vărsat', '1061': 'Rezerve legale', '117': 'Rezultatul reportat', '121': 'Profit sau pierdere',
    '1621': 'Credite bancare pe termen lung', '167': 'Alte împrumuturi și datorii asimilate (leasing financiar)',
    '212': 'Construcții', '2131': 'Echipamente tehnologice', '2133': 'Mijloace de transport',
    '2812': 'Amortizarea construcțiilor', '2813': 'Amortizarea instalațiilor și mijloacelor de transport',
    '301': 'Materii prime – lapte', '302.01': 'Materiale auxiliare fabrică', '381': 'Ambalaje',
    '331': 'Produse în curs de execuție', '345': 'Produse finite – lactate',
    '371.01': 'Mărfuri – depozit distribuție', '371.02': 'Mărfuri – depozit rețele', '371.03': 'Mărfuri – Magazin Focșani',
    '371.04': 'Mărfuri – Magazin Bacău', '371.05': 'Mărfuri – PECO motorină', '371.06': 'Mărfuri – PECO benzină',
    '371.07': 'Mărfuri – magazin stație PECO', '371.08': 'Mărfuri – bistro PECO',
    '404.F40': 'Furnizori imobilizări – Echipamente Lactate Industriale SRL',
    '409.F40': 'Furnizori debitori – Echipamente Lactate Industriale SRL',
    '421': 'Personal – salarii datorate', '4315': 'Contribuția de asigurări sociale', '4316': 'Contribuția de asigurări sociale de sănătate',
    '436': 'Contribuția asiguratorie pentru muncă', '441': 'Impozitul pe profit', '444': 'Impozitul pe venituri de natura salariilor',
    '446': 'Alte impozite (impozit pe dividende)', '4423': 'TVA de plată', '4424': 'TVA de recuperat', '4426': 'TVA deductibilă',
    '4427': 'TVA colectată', '457': 'Dividende de plată', '461.01': 'Debitori diverși – dosar daună asigurare',
    '473': 'Decontări din operații în curs de clarificare', '5121': 'Conturi la bănci în lei',
    '5311.01': 'Casa – sediu', '5311.03': 'Casa – Magazin Focșani', '5311.04': 'Casa – Magazin Bacău', '5311.05': 'Casa – stație PECO',
    '581': 'Viramente interne',
    '601': 'Cheltuieli cu materiile prime', '602.01': 'Cheltuieli cu materialele auxiliare', '6022': 'Cheltuieli privind combustibilii (carburanți flotă)',
    '607.01': 'Cheltuieli mărfuri – distribuție', '607.02': 'Cheltuieli mărfuri – rețele', '607.03': 'Cheltuieli mărfuri – Magazin Focșani',
    '607.04': 'Cheltuieli mărfuri – Magazin Bacău', '607.05': 'Cheltuieli mărfuri – PECO motorină', '607.06': 'Cheltuieli mărfuri – PECO benzină',
    '607.07': 'Cheltuieli mărfuri – magazin stație PECO', '607.08': 'Cheltuieli mărfuri – bistro PECO',
    '608': 'Cheltuieli privind ambalajele',
    '605.01': 'Energie electrică fabrică', '605.02': 'Gaze naturale fabrică', '605.03': 'Apă și canalizare fabrică',
    '605.04': 'Energie electrică Magazin Focșani', '605.05': 'Energie electrică stație PECO', '605.06': 'Energie electrică Magazin Bacău',
    '611': 'Cheltuieli cu întreținerea și reparațiile', '612.03': 'Chirie Magazin Focșani', '612.04': 'Chirie Magazin Bacău',
    '612.10': 'Leasing operațional autoturisme', '613': 'Cheltuieli cu primele de asigurare', '622': 'Cheltuieli privind comisioanele și onorariile',
    '6231': 'Cheltuieli de protocol', '6232.01': 'Reclamă și publicitate', '6232.02': 'Taxe de listare și marketing rețele',
    '624': 'Cheltuieli cu transportul de bunuri', '626': 'Cheltuieli poștale și telecomunicații', '627': 'Cheltuieli cu serviciile bancare',
    '628': 'Alte cheltuieli cu serviciile executate de terți', '635': 'Cheltuieli cu alte impozite și taxe', '658': 'Alte cheltuieli de exploatare',
    '641.01': 'Salarii – fabrică', '641.02': 'Salarii – distribuție', '641.03': 'Salarii – Magazin Focșani', '641.04': 'Salarii – Magazin Bacău',
    '641.05': 'Salarii – stație PECO', '641.09': 'Salarii – administrativ',
    '646.01': 'CAM – fabrică', '646.02': 'CAM – distribuție', '646.03': 'CAM – Magazin Focșani', '646.04': 'CAM – Magazin Bacău',
    '646.05': 'CAM – stație PECO', '646.09': 'CAM – administrativ',
    '666': 'Cheltuieli privind dobânzile', '6811': 'Cheltuieli de exploatare privind amortizarea', '691': 'Cheltuieli cu impozitul pe profit',
    '701.01': 'Venituri produse finite – distribuție', '701.02': 'Venituri produse finite – rețele mari', '704': 'Venituri din servicii de transport',
    '707.01': 'Venituri mărfuri – distribuție', '707.02': 'Venituri mărfuri – rețele mari', '707.03': 'Venituri mărfuri – Magazin Focșani',
    '707.04': 'Venituri mărfuri – Magazin Bacău', '707.05': 'Venituri PECO – motorină', '707.06': 'Venituri PECO – benzină',
    '707.07': 'Venituri magazin stație PECO', '707.08': 'Venituri bistro PECO (alimentație publică)',
    '709': 'Reduceri comerciale acordate', '711': 'Venituri aferente costurilor stocurilor de produse', '766': 'Venituri din dobânzi',
  };
  const CLIENTS = {
    C01: ['Magazin Livada SRL', 'd', 30], C02: ['Bistro Gamma SRL', 'd', 30], C03: ['Alimentara Nord SRL', 'd', 30],
    C04: ['Hotel Siret SRL', 'd', 30], C05: ['Cofetăria Dulce SRL', 'd', 30], C06: ['Market Vale SRL', 'd', 30],
    C10: ['Rețeaua Alfa Market SRL', 'k', 60], C11: ['Rețeaua Beta Retail SA', 'k', 45], C12: ['Lanțul Delta Hiper SRL', 'k', 60],
  };
  const SUPP = {
    F01: 'Ferma Valea Verde SRL', F02: 'Agro Lapte Coop', F03: 'Ferma Dealul Mare SRL', F04: 'Cooperativa Lăptarilor Est',
    F10: 'Distribuție Brânzeturi SRL', F11: 'Depozitul Central Alimente SRL', F12: 'Petrol Trade Regional SA', F13: 'Gastro Furnizor SRL',
    F14: 'Ambalaje Prim SRL', F15: 'Materiale Tehnice SRL', F20: 'Energie Furnizare SA', F21: 'Gaz Est Furnizare SRL',
    F22: 'Apa Servicii Județene SA', F23: 'Transport Rapid SRL', F24: 'Utilaje Service Est SRL', F25: 'Imobiliare Focșani SRL',
    F26: 'Spații Comerciale Bacău SRL', F27: 'Leasing Auto Operațional IFN SA', F28: 'Asigurări Generale SA', F29: 'Servicii IT și Pază SRL',
    F30: 'Cabinet Contabilitate Expert SRL', F31: 'Telecom Mobil SA', F32: 'Agenție Publicitate Nord SRL', F33: 'Restaurant Eveniment SRL',
    F34: 'Consult Strategic SRL', F35: 'Carburant Flotă SRL', F36: 'Rețeaua Alfa Market SRL (servicii listare)',
  };
  Object.entries(CLIENTS).forEach(([k, v]) => (NAMES['4111.' + k] = 'Clienți – ' + v[0]));
  Object.entries(SUPP).forEach(([k, v]) => (NAMES['401.' + k] = 'Furnizori – ' + v));

  const ACTIVITIES = [
    { id: 'fab', name: 'Fabrica de produse lactate', pat: '701, 711, 601, 602, 608, 301, 302, 381, 345, 641.01, 646.01, 605.01, 605.02, 605.03' },
    { id: 'dist', name: 'Distribuție', pat: '707.01, 607.01, 371.01, 704, 624, 6022, 641.02, 646.02' },
    { id: 'ka', name: 'Rețele mari', pat: '707.02, 607.02, 371.02, 709, 6232.02' },
    { id: 'mag', name: 'Magazine proprii', pat: '' },
    { id: 'mfoc', name: 'Magazin Focșani', parent: 'mag', pat: '707.03, 607.03, 371.03, 612.03, 641.03, 646.03, 605.04' },
    { id: 'mbac', name: 'Magazin Bacău', parent: 'mag', pat: '707.04, 607.04, 371.04, 612.04, 641.04, 646.04, 605.06' },
    { id: 'peco', name: 'Stația PECO', pat: '641.05, 646.05, 605.05' },
    { id: 'mot', name: 'Motorină', parent: 'peco', pat: '707.05, 607.05, 371.05' },
    { id: 'benz', name: 'Benzină', parent: 'peco', pat: '707.06, 607.06, 371.06' },
    { id: 'mpeco', name: 'Magazinul din stația PECO', parent: 'peco', pat: '707.07, 607.07, 371.07' },
    { id: 'bistro', name: 'Alimentație publică (bistro)', parent: 'peco', pat: '707.08, 607.08, 371.08' },
  ];

  EL.demo = function () {
    const R = rng(20261130);
    const rnd = (a, b) => a + (b - a) * R();
    const months = [];
    for (let y = 2025; y <= 2026; y++) for (let m = 1; m <= 12; m++) { if (y === 2026 && m > 11) break; months.push(y + '-' + pad(m)); }
    const J = {}; months.forEach((k) => (J[k] = []));
    const bal = {}; // sold curent (debit +)
    let id = 0, nr = 1000;
    const pend = []; // operațiuni programate (încasări / plăți)
    const dim = (k) => new Date(Date.UTC(+k.slice(0, 4), +k.slice(5, 7), 0)).getUTCDate();
    const addDays = (ds, n) => { const d = new Date(ds + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
    const nm = (code) => NAMES[code] || code;

    function E(k, day, d, c, v, doc, ex, extra) {
      v = r2(v); if (!(v > 0.004)) return;
      const date = k + '-' + pad(Math.min(day, dim(k)));
      const e = Object.assign({ id: ++id, date, d, c, v, dt: doc.t, dn: doc.n, p: doc.p || '', ex }, extra || {});
      (J[k] || (J[k] = [])).push(e);
      bal[d] = (bal[d] || 0) + v; bal[c] = (bal[c] || 0) - v;
      return e;
    }
    function schedule(date, d, c, v, doc, ex, extra) { pend.push({ date, d, c, v, doc, ex, extra }); }
    function flush(k) {
      for (let i = pend.length - 1; i >= 0; i--) {
        const p = pend[i];
        if (p.date.slice(0, 7) === k) { E(k, +p.date.slice(8, 10), p.d, p.c, p.v, p.doc, p.ex, p.extra); pend.splice(i, 1); }
      }
      J[k].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id - b.id));
    }
    const vatStd = (k) => (k < '2025-08' ? 0.19 : 0.21);
    const vatRed = (k) => (k < '2025-08' ? 0.09 : 0.11);

    // ---- Solduri inițiale 01.01.2025
    const open = {
      '1012': -500000, '1061': -100000, '1621': -2400000, '167': 0,
      '212': 2200000, '2131': 4500000, '2133': 800000, '2812': -520000, '2813': -1640000,
      '301': 150000, '302.01': 40000, '381': 60000, '345': 400000,
      '371.01': 180000, '371.02': 120000, '371.03': 140000, '371.04': 110000, '371.05': 160000, '371.06': 90000, '371.07': 60000, '371.08': 15000,
      '4111.C01': 120000, '4111.C02': 18000, '4111.C03': 90000, '4111.C04': 60000, '4111.C05': 30000, '4111.C06': 85000,
      '4111.C10': 820000, '4111.C11': 600000, '4111.C12': 560000,
      '401.F01': -160000, '401.F02': -140000, '401.F03': -120000, '401.F04': -90000, '401.F10': -280000, '401.F11': -150000, '401.F12': -350000,
      '401.F14': -150000, '401.F15': -40000, '401.F20': -95000, '401.F21': -70000,
      '421': -290000, '4315': -120000, '4316': -48000, '444': -32000, '436': -11000, '4423': -140000,
      '5121': 900000, '5311.01': 5000, '5311.03': 8000, '5311.04': 6000, '5311.05': 25000,
    };
    let s = 0; Object.values(open).forEach((v) => (s += v));
    open['117'] = -r2(s); // rezultat reportat (închide balanța)
    Object.assign(bal, open);

    const invCount = {};
    const docNo = (pfx) => pfx + ' ' + ++nr;
    let fixedBase = { '2812': 2200000, '2813': 5300000 };
    let leaseLeft = 0;
    let loan = 2400000;
    const target371 = { '371.01': 180000, '371.02': 120000, '371.03': 140000, '371.04': 110000, '371.05': 160000, '371.06': 90000, '371.07': 60000, '371.08': 15000 };

    months.forEach((k, mi) => {
      const y = +k.slice(0, 4), mo = +k.slice(5, 7), last = dim(k);
      const nov26 = k === '2026-11';
      const growth = Math.pow(1.075, mi / 12);
      const sea = 1 + 0.06 * Math.sin(((mo - 3) / 12) * 2 * Math.PI);
      const winter = [11, 12, 1, 2].includes(mo) ? 1 : [3, 10].includes(mo) ? 0.5 : 0;
      const g = (x) => x * growth * rnd(0.95, 1.05);

      if (k === '2026-01') { const p = -bal['121']; if (p > 0) E(k, 2, '121', '117', p, { t: 'Notă contabilă', n: 'NC 2026-001' }, 'Reportarea rezultatului exercițiului 2025'); }

      // ---- Vânzări către clienți (facturi)
      function invoice(client, revAcc, net, rate, day) {
        const [cname, , terms] = CLIENTS[client];
        const n = docNo('FV');
        const vat = net * rate;
        const due = addDays(k + '-' + pad(day), terms);
        E(k, day, '4111.' + client, revAcc, net, { t: 'Factură', n, p: cname }, 'Vânzare ' + nm(revAcc).replace(/^Venituri /, '').toLowerCase(), { due });
        E(k, day, '4111.' + client, '4427', vat, { t: 'Factură', n, p: cname }, 'TVA colectată factura ' + n, { due });
        let delay = Math.round(rnd(-3, 9));
        if (client === 'C11' && k >= '2026-08') delay = 35 + (mi - 19) * 10;
        if (client === 'C02' && k === '2026-11') return;
        const pay = addDays(due, delay);
        schedule(pay, '5121', '4111.' + client, r2(net) + r2(vat), { t: 'Extras de cont', n: 'EXT ' + pay.replace(/-/g, ''), p: cname }, 'Încasare factura ' + n);
      }
      const dClients = ['C01', 'C02', 'C03', 'C04', 'C05', 'C06'];
      const dShare = [0.24, 0.06, 0.2, 0.14, 0.1, 0.26];
      const kClients = ['C10', 'C11', 'C12'];
      const kShare = [0.42, 0.33, 0.25];
      const p701d = g(1250000 * sea), p701k = g(1600000 * sea) * (nov26 ? 1.05 : 1), m707d = g(420000), m707k = g(300000);
      [5, 12, 19, 26].forEach((day) => {
        dClients.forEach((c, i) => { invoice(c, '701.01', (p701d * dShare[i]) / 4, vatRed(k), day); invoice(c, '707.01', (m707d * dShare[i]) / 4, vatRed(k), day + 1); });
      });
      [8, 22].forEach((day) => {
        kClients.forEach((c, i) => { invoice(c, '701.02', (p701k * kShare[i]) / 2, vatRed(k), day); invoice(c, '707.02', (m707k * kShare[i]) / 2, vatRed(k), day); });
      });
      // reduceri comerciale (rețele) – factură storno de discount
      kClients.forEach((c, i) => {
        const v = (p701k + m707k) * kShare[i] * 0.03; const n = docNo('FV-D');
        E(k, last, '709', '4111.' + c, v, { t: 'Factură reducere', n, p: CLIENTS[c][0] }, 'Discount de volum trimestrial rețea');
        E(k, last, '4427', '4111.' + c, v * vatRed(k), { t: 'Factură reducere', n, p: CLIENTS[c][0] }, 'TVA aferentă discount ' + n);
      });
      // servicii transport
      invoice('C03', '704', g(25000), vatStd(k), 15);

      // ---- Vânzări cu amănuntul (rapoarte Z) și depuneri numerar
      const retail = [
        ['707.03', '5311.03', 260000 * (mo === 12 ? 1.15 : 1), vatRed(k), 0.76],
        ['707.04', '5311.04', 190000 * (mo === 12 ? 1.15 : 1), vatRed(k), 0.76],
        ['707.05', '5311.05', 900000 * (1 + 0.08 * Math.sin(((mo - 4) / 12) * 2 * Math.PI)), vatStd(k), 0.91],
        ['707.06', '5311.05', 520000 * (1 + 0.12 * Math.sin(((mo - 4) / 12) * 2 * Math.PI)), vatStd(k), 0.9],
        ['707.07', '5311.05', 110000, vatStd(k), 0.72],
        ['707.08', '5311.05', 70000, vatRed(k), 0.42],
      ];
      const costOf = {};
      const zw = {};
      retail.forEach(([acc, cash, base, rate, cr]) => {
        const tot = g(base); costOf[acc] = tot * cr;
        [7, 14, 21, 28].forEach((day, wi) => {
          const n = 'Z ' + acc.slice(4) + '-' + k.replace('-', '') + '-' + (wi + 1);
          const net = tot / 4;
          E(k, day, cash, acc, net, { t: 'Raport Z', n }, 'Vânzări cu amănuntul ' + nm(acc).replace(/^Venituri (mărfuri – )?/, ''));
          E(k, day, cash, '4427', net * rate, { t: 'Raport Z', n }, 'TVA colectată ' + n);
          zw[cash] = zw[cash] || [0, 0, 0, 0]; zw[cash][wi] += r2(net) + r2(net * rate);
        });
      });
      // depuneri numerar (transferuri interne) – suma din raportul Z al săptămânii
      ['5311.03', '5311.04', '5311.05'].forEach((cash) => {
        [8, 15, 22, 29].forEach((day, wi) => {
          const amt = r2(zw[cash][wi]);
          if (nov26 && cash === '5311.05' && wi === 3) return; // depunere neefectuată
          const n = 'DN ' + cash.slice(5) + '-' + k.replace('-', '') + '-' + (wi + 1);
          E(k, day, '581', cash, amt, { t: 'Foaie de vărsământ', n }, 'Depunere numerar la bancă');
          if (nov26 && cash === '5311.04' && wi === 3) return; // nu a ajuns în extras
          E(k, Math.min(day + 1, last), '5121', '581', amt, { t: 'Extras de cont', n: 'EXT DN' + n.slice(3) }, 'Încasare depunere numerar');
        });
      });

      // ---- Mărfuri: achiziții și descărcare de gestiune
      const cost607 = {
        '607.01': m707d * 0.82, '607.02': m707k * 0.85, '607.03': costOf['707.03'], '607.04': costOf['707.04'],
        '607.05': costOf['707.05'], '607.06': costOf['707.06'], '607.07': costOf['707.07'], '607.08': costOf['707.08'],
      };
      const suppOf = { '371.01': 'F10', '371.02': 'F10', '371.03': 'F11', '371.04': 'F11', '371.05': 'F12', '371.06': 'F12', '371.07': 'F11', '371.08': 'F13' };
      Object.entries(cost607).forEach(([exp, cost]) => {
        const st = '371.' + exp.slice(4);
        const sup = suppOf[st];
        const isFuel = sup === 'F12';
        let need = cost + (target371[st] * growth - bal[st]);
        if (nov26 && st === '371.03') need = cost; // achiziții normale
        const parts = isFuel ? 4 : 2;
        for (let i = 0; i < parts; i++) {
          const day = isFuel ? 3 + i * 7 : 4 + i * 13;
          const net = Math.max(0, need / parts);
          const n = docNo('FF');
          const rate = isFuel || st === '371.07' ? vatStd(k) : vatRed(k);
          E(k, day, st, '401.' + sup, net, { t: 'Factură furnizor', n, p: SUPP[sup] }, 'Achiziție mărfuri ' + nm(st).replace(/^Mărfuri – /, ''), { due: addDays(k + '-' + pad(day), isFuel ? 10 : 30) });
          E(k, day, '4426', '401.' + sup, net * rate, { t: 'Factură furnizor', n, p: SUPP[sup] }, 'TVA deductibilă ' + n, { due: addDays(k + '-' + pad(day), isFuel ? 10 : 30) });
          schedule(addDays(k + '-' + pad(day), (isFuel ? 10 : 30) + Math.round(rnd(-2, 4))), '401.' + sup, '5121', r2(net) + r2(net * rate), { t: 'Ordin de plată', n: 'OP ' + ++nr, p: SUPP[sup] }, 'Plată factura ' + n);
        }
        if (nov26 && exp === '607.03') return; // descărcare de gestiune neefectuată
        E(k, last, exp, st, cost, { t: 'Notă de descărcare gestiune', n: 'NDG ' + st.slice(4) + '-' + k.replace('-', '') }, 'Descărcare gestiune ' + nm(st).replace(/^Mărfuri – /, ''));
      });

      // ---- Fabrica: lapte, consum, producție
      const discharge = (p701d + p701k) * 0.7;
      const milk = (p701d + p701k) * 0.48;
      const adj301 = (150000 * growth - bal['301']) / 8;
      ['F01', 'F02', 'F03', 'F04'].forEach((f, i) => {
        const share = [0.32, 0.28, 0.24, 0.16][i];
        [6, 21].forEach((day) => {
          const net = (milk * share) / 2 + adj301;
          const n = docNo('FF');
          E(k, day, '301', '401.' + f, net, { t: 'Factură furnizor', n, p: SUPP[f] }, 'Achiziție lapte materie primă', { due: addDays(k + '-' + pad(day), 15) });
          E(k, day, '4426', '401.' + f, net * vatRed(k), { t: 'Factură furnizor', n, p: SUPP[f] }, 'TVA deductibilă ' + n, { due: addDays(k + '-' + pad(day), 15) });
          schedule(addDays(k + '-' + pad(day), 15 + Math.round(rnd(0, 4))), '401.' + f, '5121', r2(net) + r2(net * vatRed(k)), { t: 'Ordin de plată', n: 'OP ' + ++nr, p: SUPP[f] }, 'Plată lapte factura ' + n);
        });
      });
      const supInv = (acc, sup, net, rate, day, terms, ex, extra) => {
        const n = docNo('FF');
        const due = addDays(k + '-' + pad(Math.min(day, last)), terms);
        E(k, day, acc, '401.' + sup, net, { t: 'Factură furnizor', n, p: SUPP[sup] }, ex, { due });
        if (rate) E(k, day, '4426', '401.' + sup, net * rate, { t: 'Factură furnizor', n, p: SUPP[sup] }, 'TVA deductibilă ' + n, { due });
        if (!(extra && extra.noPay)) schedule(addDays(due, Math.round(rnd(-2, 5))), '401.' + sup, '5121', r2(net) + r2(net * (rate || 0)), { t: 'Ordin de plată', n: 'OP ' + ++nr, p: SUPP[sup] }, 'Plată factura ' + n);
        return n;
      };
      supInv('302.01', 'F15', g(85000) + (40000 * growth - bal['302.01']) / 3, vatStd(k), 9, 30, 'Achiziție materiale auxiliare');
      supInv('381', 'F14', (p701d + p701k) * 0.07 + (60000 * growth - bal['381']) / 3, vatStd(k), 10, 30, 'Achiziție ambalaje');
      E(k, last, '601', '301', milk, { t: 'Bon de consum', n: 'BC MP-' + k.replace('-', '') }, 'Consum lapte în producție');
      E(k, last, '602.01', '302.01', g(85000), { t: 'Bon de consum', n: 'BC MAT-' + k.replace('-', '') }, 'Consum materiale auxiliare');
      E(k, last, '608', '381', (p701d + p701k) * 0.07, { t: 'Bon de consum', n: 'BC AMB-' + k.replace('-', '') }, 'Consum ambalaje');
      const prodExtra = nov26 ? 180000 : (400000 * growth - bal['345']) / 2;
      E(k, last, '345', '711', discharge + prodExtra, { t: 'Raport de producție', n: 'RP ' + k.replace('-', '') }, 'Obținere produse finite (cost standard)');
      E(k, last, '711', '345', discharge, { t: 'Notă de descărcare gestiune', n: 'NDG PF-' + k.replace('-', '') }, 'Descărcare gestiune produse finite vândute');

      // ---- Salarii
      const sal = { '641.01': 260000, '641.02': 90000, '641.03': 30000, '641.04': 25000, '641.05': 55000, '641.09': 60000 };
      let gross = 0;
      Object.entries(sal).forEach(([a, v]) => {
        const val = g(v) * (k >= '2026-11' ? 1.06 : 1) * (k >= '2026-01' ? 1.04 : 1);
        gross += r2(val);
        E(k, last, a, '421', val, { t: 'Stat de salarii', n: 'SS ' + k.replace('-', '') }, 'Salarii brute ' + nm(a).replace(/^Salarii – /, ''));
        E(k, last, '646.' + a.slice(4), '436', val * 0.0225, { t: 'Stat de salarii', n: 'SS ' + k.replace('-', '') }, 'Contribuția asiguratorie pentru muncă');
      });
      const cas = gross * 0.25, cass = gross * 0.1, imp = gross * 0.065;
      E(k, last, '421', '4315', cas, { t: 'Stat de salarii', n: 'SS ' + k.replace('-', '') }, 'Reținere CAS 25%');
      E(k, last, '421', '4316', cass, { t: 'Stat de salarii', n: 'SS ' + k.replace('-', '') }, 'Reținere CASS 10%');
      E(k, last, '421', '444', imp, { t: 'Stat de salarii', n: 'SS ' + k.replace('-', '') }, 'Reținere impozit pe salarii');
      const nk = mi + 1 < months.length ? months[mi + 1] : null;
      const net = r2(gross) - r2(cas) - r2(cass) - r2(imp);
      const nextK = nk || (y + '-' + pad(mo + 1));
      schedule(nextK + '-10', '421', '5121', net, { t: 'Ordin de plată', n: 'OP SAL-' + k.replace('-', '') }, 'Plată salarii nete ' + k);
      [['4315', cas], ['4316', cass], ['444', imp], ['436', gross * 0.0225]].forEach(([a, v]) =>
        schedule(nextK + '-25', a, '5121', r2(v), { t: 'Ordin de plată', n: 'OP D112-' + k.replace('-', '') }, 'Plată contribuții și impozit salarii ' + k));

      // ---- Utilități și servicii
      supInv('605.01', 'F20', g(95000) * (1 + 0.2 * winter) * (nov26 ? 1.06 : 1), vatStd(k), 12, 15, 'Energie electrică fabrică');
      supInv('605.02', 'F21', g(60000) * (0.5 + 1.3 * winter), vatStd(k), 12, 15, 'Gaze naturale fabrică');
      supInv('605.03', 'F22', g(14000), vatRed(k), 14, 15, 'Apă și canalizare fabrică');
      supInv('605.04', 'F20', g(6000) * (1 + 0.2 * winter), vatStd(k), 12, 15, 'Energie electrică Magazin Focșani');
      supInv('605.06', 'F20', g(5000) * (1 + 0.2 * winter), vatStd(k), 12, 15, 'Energie electrică Magazin Bacău');
      supInv('605.05', 'F20', g(9000) * (1 + 0.2 * winter), vatStd(k), 12, 15, 'Energie electrică stație PECO');
      supInv('6022', 'F35', g(55000), vatStd(k), 16, 20, 'Carburanți flotă distribuție');
      const tr = g(40000);
      const trN = supInv('624', 'F23', tr, vatStd(k), 17, 30, 'Servicii de transport marfă');
      if (nov26) { // factură înregistrată de două ori
        E(k, 18, '624', '401.F23', tr, { t: 'Factură furnizor', n: trN, p: SUPP.F23 }, 'Servicii de transport marfă', { due: addDays(k + '-18', 30) });
        E(k, 18, '4426', '401.F23', tr * vatStd(k), { t: 'Factură furnizor', n: trN, p: SUPP.F23 }, 'TVA deductibilă ' + trN, { due: addDays(k + '-18', 30) });
      }
      supInv('611', 'F24', g(30000) * rnd(0.6, 1.5), vatStd(k), 18, 30, 'Reparații și întreținere utilaje');
      supInv('612.03', 'F25', 12000 * (k >= '2026-01' ? 1.05 : 1), vatStd(k), 2, 10, 'Chirie Magazin Focșani');
      supInv('612.04', 'F26', 9000 * (k >= '2026-01' ? 1.05 : 1), vatStd(k), 2, 10, 'Chirie Magazin Bacău');
      supInv('612.10', 'F27', 18000, vatStd(k), 3, 10, 'Rată leasing operațional autoturisme');
      if (!nov26) supInv('613', 'F28', 11000, 0, 5, 10, 'Prime de asigurare (CASCO, bunuri)');
      supInv('622', 'F30', 8000, vatStd(k), 20, 15, 'Onorariu contabilitate');
      supInv('6231', 'F33', nov26 ? 38000 : g(6000), vatStd(k), 24, 15, nov26 ? 'Eveniment aniversar parteneri' : 'Protocol – mese de afaceri');
      supInv('6232.01', 'F32', g(15000), vatStd(k), 20, 30, 'Publicitate online și locală');
      supInv('6232.02', 'F36', g(40000), vatStd(k), 25, 30, 'Taxe de listare și promovare la raft');
      supInv('626', 'F31', 7000, vatStd(k), 6, 15, 'Telefonie și internet');
      supInv('628', 'F29', g(75000), vatStd(k), 20, 30, 'Servicii IT, pază și curățenie');
      if (nov26) supInv('628', 'F34', 85000, vatStd(k), 26, 30, 'Servicii de consultanță management');
      E(k, last, '635', '5121', 9000, { t: 'Ordin de plată', n: 'OP TL-' + k.replace('-', '') }, 'Impozite și taxe locale (cotă lunară)');
      E(k, last, '658', '5121', g(3000), { t: 'Ordin de plată', n: 'OP DIV-' + k.replace('-', '') }, 'Alte cheltuieli de exploatare');
      E(k, last, '627', '5121', g(6000), { t: 'Extras de cont', n: 'EXT COM-' + k.replace('-', '') }, 'Comisioane bancare');

      // ---- Finanțare
      const intr = loan * 0.07 / 12;
      E(k, 28, '666', '5121', intr, { t: 'Extras de cont', n: 'EXT CR-' + k.replace('-', ''), p: 'Banca Comercială' }, 'Dobândă credit investiții');
      E(k, 28, '1621', '5121', 50000, { t: 'Extras de cont', n: 'EXT CR-' + k.replace('-', ''), p: 'Banca Comercială' }, 'Rambursare principal credit investiții');
      loan -= 50000;
      if (k === '2025-03') { E(k, 10, '2133', '167', 300000, { t: 'Contract leasing', n: 'CL 4471', p: 'Leasing Financiar IFN SA' }, 'Autoutilitare frigorifice în leasing financiar'); leaseLeft = 300000; fixedBase['2813'] += 300000; }
      if (leaseLeft > 0 && k > '2025-03') {
        const pr = Math.min(leaseLeft, 6250); leaseLeft -= pr;
        E(k, 15, '167', '5121', pr, { t: 'Scadențar leasing', n: 'SL ' + k.replace('-', ''), p: 'Leasing Financiar IFN SA' }, 'Rată leasing financiar – principal');
        E(k, 15, '666', '5121', leaseLeft * 0.09 / 12, { t: 'Scadențar leasing', n: 'SL ' + k.replace('-', ''), p: 'Leasing Financiar IFN SA' }, 'Rată leasing financiar – dobândă');
      }
      E(k, 28, '5121', '766', g(1500), { t: 'Extras de cont', n: 'EXT DOB-' + k.replace('-', '') }, 'Dobândă cont curent');

      // ---- Investiții
      if (k === '2025-09' || k === '2026-06') {
        const v = k === '2025-09' ? 600000 : 450000;
        const n = docNo('FF');
        E(k, 15, '2131', '404.F40', v, { t: 'Factură furnizor', n, p: 'Echipamente Lactate Industriale SRL' }, k === '2025-09' ? 'Linie de îmbuteliere iaurt' : 'Pasteurizator nou');
        E(k, 15, '4426', '404.F40', v * vatStd(k), { t: 'Factură furnizor', n, p: 'Echipamente Lactate Industriale SRL' }, 'TVA deductibilă ' + n);
        schedule(addDays(k + '-15', 30), '404.F40', '5121', r2(v) + r2(v * vatStd(k)), { t: 'Ordin de plată', n: 'OP ' + ++nr, p: 'Echipamente Lactate Industriale SRL' }, 'Plată echipament ' + n);
        fixedBase['2813'] += v;
      }
      if (k === '2026-06') E(k, 20, '409.F40', '5121', 60000, { t: 'Ordin de plată', n: 'OP ' + ++nr, p: 'Echipamente Lactate Industriale SRL' }, 'Avans linie de ambalare (comandă)');
      if (k === '2025-12') E(k, 18, '461.01', '658', 9800, { t: 'Notă contabilă', n: 'NC 2025-118' }, 'Despăgubire de recuperat de la asigurator (dosar daună)');

      // ---- Dividende
      if (k === '2026-06') {
        E(k, 20, '117', '457', 2000000, { t: 'Hotărâre AGA', n: 'HAGA 3/2026' }, 'Dividende repartizate din profitul 2025');
        E(k, 20, '457', '446', 320000, { t: 'Hotărâre AGA', n: 'HAGA 3/2026' }, 'Impozit pe dividende 16%');
        schedule('2026-07-10', '457', '5121', 1680000, { t: 'Ordin de plată', n: 'OP DIV-2026' }, 'Plată dividende nete asociați');
        schedule('2026-07-25', '446', '5121', 320000, { t: 'Ordin de plată', n: 'OP IMPDIV-2026' }, 'Plată impozit pe dividende');
      }

      // ---- Anomalii luna octombrie / noiembrie 2026
      if (k === '2026-10') E(k, 27, '5121', '473', 18500, { t: 'Extras de cont', n: 'EXT 20261027' }, 'Încasare neidentificată – în curs de clarificare');
      if (nov26) {
        E(k, 14, '401.F24', '5121', 75000, { t: 'Ordin de plată', n: 'OP ' + ++nr, p: SUPP.F24 }, 'Avans revizie generală utilaje');
      }

      // ---- Amortizare
      const am2812 = fixedBase['2812'] / 50 / 12, am2813 = fixedBase['2813'] / 8 / 12;
      const af = nov26 ? 0.68 : 1;
      E(k, last, '6811', '2812', am2812 * (nov26 ? 0 : 1), { t: 'Registru mijloace fixe', n: 'AM ' + k.replace('-', '') }, 'Amortizare construcții');
      E(k, last, '6811', '2813', am2813 * (nov26 ? (af * (am2812 + am2813)) / am2813 : 1), { t: 'Registru mijloace fixe', n: 'AM ' + k.replace('-', '') }, 'Amortizare echipamente și mijloace de transport');

      flush(k);
      if (nov26) E(k, 27, '5121', '4111.C02', bal['4111.C02'] + 6200, { t: 'Extras de cont', n: 'EXT 20261127', p: CLIENTS.C02[0] }, 'Încasare sold + avans comandă decembrie');

      // ---- Regularizare TVA
      let c27 = 0, d26 = 0;
      J[k].forEach((e) => { if (e.c === '4427') c27 += e.v; if (e.d === '4427') c27 -= e.v; if (e.d === '4426') d26 += e.v; });
      c27 = r2(c27); d26 = r2(d26);
      E(k, last, '4427', '4426', Math.min(c27, d26), { t: 'Decont TVA', n: 'D300 ' + k.replace('-', '') }, 'Compensare TVA colectată cu TVA deductibilă');
      if (c27 > d26) { E(k, last, '4427', '4423', c27 - d26, { t: 'Decont TVA', n: 'D300 ' + k.replace('-', '') }, 'TVA de plată'); schedule(nextK + '-25', '4423', '5121', r2(c27 - d26), { t: 'Ordin de plată', n: 'OP TVA-' + k.replace('-', '') }, 'Plată TVA ' + k); }
      else E(k, last, '4424', '4426', d26 - c27, { t: 'Decont TVA', n: 'D300 ' + k.replace('-', '') }, 'TVA de recuperat');

      // ---- Impozit pe profit trimestrial
      if (mo % 3 === 0) {
        let q = 0;
        months.slice(Math.max(0, mi - 2), mi + 1).forEach((kk) => J[kk].forEach((e) => {
          if (e.cl) return;
          const cd = e.d.split('.')[0], cc = e.c.split('.')[0];
          if (cd[0] === '7') q -= e.v; if (cc[0] === '7') q += e.v;
          if (cd[0] === '6') q -= e.v; if (cc[0] === '6') q += e.v;
        }));
        const tax = Math.max(0, q * 0.16);
        E(k, last, '691', '441', tax, { t: 'Declarație 101/100', n: 'D100 ' + k.replace('-', '') }, 'Impozit pe profit trimestrial');
        schedule(nextK + '-25', '441', '5121', r2(tax), { t: 'Ordin de plată', n: 'OP IP-' + k.replace('-', '') }, 'Plată impozit pe profit');
      }

      // ---- Închiderea conturilor de venituri și cheltuieli
      const mv = {};
      J[k].forEach((e) => { mv[e.d] = (mv[e.d] || 0) + e.v; mv[e.c] = (mv[e.c] || 0) - e.v; });
      Object.keys(mv).sort().forEach((a) => {
        const cl = a[0];
        if (cl !== '6' && cl !== '7') return;
        const v = r2(mv[a]);
        if (Math.abs(v) < 0.005) return;
        if (v > 0) E(k, last, '121', a, v, { t: 'Notă contabilă închidere', n: 'NC INCH-' + k.replace('-', '') }, 'Închidere ' + a, { cl: 1 });
        else E(k, last, a, '121', -v, { t: 'Notă contabilă închidere', n: 'NC INCH-' + k.replace('-', '') }, 'Închidere ' + a, { cl: 1 });
      });
      J[k].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id - b.id));
    });

    const names = Object.assign({}, NAMES);
    return { company: 'Lactate & Carburanți Demo SRL', demo: true, names, opening: open, journal: J, months, activities: ACTIVITIES.map((a) => Object.assign({}, a)) };
  };
  EL.DEFAULT_ACTIVITIES = ACTIVITIES;
})();
