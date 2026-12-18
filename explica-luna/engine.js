/* Explică-mi luna — motorul de analiză.
   Primește setul de date (balanțe lunare + registru-jurnal opțional) și produce
   raportul lunii: indicatori, comparații, punte de profit, reconcilierea numerarului,
   parteneri, stocuri, activități, constatări, întrebări, recomandări, lecții.
   Fiecare valoare din raport este înregistrată ca „referință” (ref) cu formula,
   conturile și tipul de afirmație, pentru navigarea până la document. */
(function () {
  const EL = (window.EL = window.EL || {});
  const r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;
  const abs = Math.abs;
  const sum = (a, f) => a.reduce((s, x) => s + (f ? f(x) : x), 0);
  const deacc = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const syn = (c) => String(c).split('.')[0];
  const m = (c, p) => (p.includes('.') ? c === p || c.startsWith(p + '.') : syn(c).startsWith(p));
  EL.util = { r2, sum, deacc, syn, m };

  const MONTHS = ['ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie', 'iulie', 'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie'];
  const monthName = (k) => MONTHS[+k.slice(5, 7) - 1] + ' ' + k.slice(0, 4);
  const addM = (k, n) => { let y = +k.slice(0, 4), mo = +k.slice(5, 7) - 1 + n; y += Math.floor(mo / 12); mo = ((mo % 12) + 12) % 12; return y + '-' + String(mo + 1).padStart(2, '0'); };
  EL.monthName = monthName; EL.addM = addM; EL.MONTHS = MONTHS;

  const KINDS = {
    fapt: 'Fapt confirmat prin date', calcul: 'Calcul matematic', estimare: 'Estimare', ipoteza: 'Ipoteză',
    explicatie: 'Posibilă explicație', verificare: 'Necesită verificare',
  };
  EL.KINDS = KINDS;

  // ------------------------------------------------------------------ Clasificări
  const REV = [
    ['pf', 'Vânzarea produselor finite', (c) => m(c, '701') || m(c, '702') || m(c, '703')],
    ['marf', 'Vânzarea mărfurilor', (c) => m(c, '707')],
    ['serv', 'Prestări servicii și alte activități', (c) => ['704', '705', '706', '708'].some((p) => m(c, p))],
    ['red', 'Reduceri comerciale acordate', (c) => m(c, '709')],
    ['stoc', 'Variația stocurilor (producție stocată)', (c) => m(c, '711') || m(c, '712')],
    ['imob', 'Producția de imobilizări', (c) => m(c, '72')],
    ['subv', 'Subvenții de exploatare', (c) => m(c, '74')],
    ['nerec', 'Venituri nerecurente (active vândute, despăgubiri)', (c) => ['7581', '7582', '7583'].some((p) => m(c, p))],
    ['altexp', 'Alte venituri din exploatare', (c) => m(c, '75') || m(c, '781') || m(c, '79')],
    ['fin', 'Venituri financiare', (c) => m(c, '76') || m(c, '786')],
    ['alte', 'Alte venituri', (c) => m(c, '7')],
  ];
  const EXP = [
    ['carb', 'Carburanți', (c, n) => m(c, '6022') || (m(c, '602') && /carbur|combust/.test(n))],
    ['mp', 'Materii prime', (c) => m(c, '601')],
    ['mat', 'Materiale consumabile și ambalaje', (c) => ['602', '603', '604', '606', '608'].some((p) => m(c, p))],
    ['marf', 'Mărfuri', (c) => m(c, '607') || m(c, '609')],
    ['sal', 'Salarii și contribuții', (c) => m(c, '64')],
    ['en', 'Energie electrică', (c, n) => m(c, '605') && /energ|electr/.test(n)],
    ['gaz', 'Gaze naturale', (c, n) => m(c, '605') && /gaz/.test(n)],
    ['apa', 'Apă și alte utilități', (c) => m(c, '605')],
    ['transp', 'Transport', (c) => m(c, '624')],
    ['rep', 'Reparații și întreținere', (c) => m(c, '611')],
    ['leas', 'Leasing', (c, n) => m(c, '612') && /leasing/.test(n)],
    ['chirii', 'Chirii', (c) => m(c, '612')],
    ['dob', 'Dobânzi', (c) => m(c, '666')],
    ['bank', 'Comisioane bancare', (c) => m(c, '627')],
    ['prot', 'Protocol', (c, n) => m(c, '6231') || (m(c, '623') && /protocol/.test(n))],
    ['mkt', 'Marketing și publicitate', (c) => m(c, '623')],
    ['serv', 'Servicii prestate de terți', (c) => ['621', '622', '625', '626', '628', '614'].some((p) => m(c, p))],
    ['amort', 'Amortizare', (c) => m(c, '6811') || m(c, '6813')],
    ['tax', 'Impozite și taxe', (c) => m(c, '635')],
    ['it', 'Impozit pe profit / venit', (c) => ['691', '694', '697', '698'].some((p) => m(c, p))],
    ['alte', 'Alte cheltuieli', (c) => m(c, '6')],
  ];
  EL.REV = REV; EL.EXP = EXP;
  const isFinExp = (c) => m(c, '66') || m(c, '686');
  const isFinRev = (c) => m(c, '76') || m(c, '786');
  const isTax = (c) => ['691', '694', '697', '698'].some((p) => m(c, p));

  // ------------------------------------------------------------------ Set de date
  // ds = { company, names, demo, activities, months: { 'YYYY-MM': { bal:[row], jrn:[entry]|null, src, at, ver } } }
  // row = { code, name, od, oc, rcd, rcc, fd, fc }  (o = sold la începutul lunii, f = sold final)
  EL.fromDemo = function (d) {
    const ds = { company: d.company, names: d.names, demo: true, activities: d.activities, months: {} };
    const bal = Object.assign({}, d.opening);
    d.months.forEach((k) => {
      const mv = {};
      d.journal[k].forEach((e) => {
        (mv[e.d] = mv[e.d] || [0, 0])[0] += e.v;
        (mv[e.c] = mv[e.c] || [0, 0])[1] += e.v;
      });
      const codes = new Set([...Object.keys(bal).filter((c) => abs(bal[c]) > 0.004), ...Object.keys(mv)]);
      const rows = [...codes].sort().map((code) => {
        const o = r2(bal[code] || 0), t = mv[code] || [0, 0];
        const f = r2(o + t[0] - t[1]);
        bal[code] = f;
        return { code, name: d.names[code] || code, od: o > 0 ? o : 0, oc: o < 0 ? -o : 0, rcd: r2(t[0]), rcc: r2(t[1]), fd: f > 0 ? f : 0, fc: f < 0 ? -f : 0 };
      });
      ds.months[k] = { bal: rows, jrn: d.journal[k], src: 'Date demonstrative', at: '2026-12-05T09:00', ver: 1 };
    });
    return ds;
  };

  // ------------------------------------------------------------------ Model lunar
  EL.Model = function (ds) {
    const keys = Object.keys(ds.months).filter((k) => ds.months[k] && ds.months[k].bal && ds.months[k].bal.length).sort();
    const cache = {};
    const nameOf = (code, rowsMap) => (rowsMap && rowsMap[code] && rowsMap[code].name) || (ds.names && ds.names[code]) || code;

    function base(k) {
      if (cache[k]) return cache[k];
      const src = ds.months[k];
      if (!src) return null;
      const rows = {};
      src.bal.forEach((r) => (rows[r.code] = r));
      const codes = Object.keys(rows).sort();
      const leaves = codes.filter((c) => !codes.some((o) => o !== c && o.length > c.length && o.startsWith(c) && (o[c.length] === '.' || /\d/.test(o[c.length]))));
      const isLeaf = new Set(leaves);
      const net = (c) => { const r = rows[c]; return r ? r.fd - r.fc : 0; };
      const onet = (c) => { const r = rows[c]; return r ? r.od - r.oc : 0; };
      const fin = (f) => r2(sum(leaves.filter(f), net));
      const opn = (f) => r2(sum(leaves.filter(f), onet));
      const turn = (f, side) => r2(sum(leaves.filter(f), (c) => rows[c][side]));
      const hasAnalytics = leaves.some((c) => c.includes('.') || /^(4111|401)\d{2,}/.test(c));
      const jrn = src.jrn && src.jrn.length ? src.jrn : null;
      const level = jrn ? 3 : hasAnalytics ? 2 : 1;

      // Mișcarea lunară a conturilor de venituri și cheltuieli (semn natural)
      const mov = {}, method = {};
      const pl = (c) => /^[67]/.test(c);
      const closing = (e) => e.cl || ((syn(e.d) === '121' && pl(e.c)) || (syn(e.c) === '121' && pl(e.d)));
      if (jrn) {
        jrn.forEach((e) => {
          if (closing(e)) return;
          if (pl(e.d)) { mov[e.d] = (mov[e.d] || 0) + (e.d[0] === '6' ? e.v : -e.v); method[e.d] = 'jurnal'; }
          if (pl(e.c)) { mov[e.c] = (mov[e.c] || 0) + (e.c[0] === '6' ? -e.v : e.v); method[e.c] = 'jurnal'; }
        });
      } else {
        leaves.filter(pl).forEach((c) => {
          const r = rows[c];
          const closed = abs(r.fd - r.fc) < 0.01 && abs(r.od - r.oc) < 0.01 && abs(r.rcd - r.rcc) < 0.01 && r.rcd > 0;
          const exp = c[0] === '6';
          if (closed) {
            if (m(c, '609')) { mov[c] = -r.rcc; method[c] = 'balanță închisă'; }
            else if (m(c, '709')) { mov[c] = -r.rcd; method[c] = 'balanță închisă'; }
            else if (m(c, '711') || m(c, '712')) { mov[c] = null; method[c] = 'estimare'; }
            else { mov[c] = exp ? r.rcd : r.rcc; method[c] = 'balanță închisă'; }
          } else { mov[c] = exp ? r.rcd - r.rcc : r.rcc - r.rcd; method[c] = 'rulaj net'; }
        });
      }
      Object.keys(mov).forEach((c) => mov[c] != null && (mov[c] = r2(mov[c])));
      const o = { k, src, rows, codes, leaves, isLeaf, net, onet, fin, opn, turn, jrn, level, mov, method, name: (c) => nameOf(c, rows) };
      cache[k] = o;
      return o;
    }

    function metrics(k) {
      const b = base(k);
      if (!b) return null;
      if (b._mm) return b._mm;
      // estimarea variației stocurilor de produse (711) când balanța este închisă
      const est711 = Object.keys(b.mov).filter((c) => b.mov[c] == null);
      if (est711.length) {
        const g = (c) => /^(33|34|35)/.test(syn(c));
        const v = r2(b.fin(g) - b.opn(g));
        est711.forEach((c, i) => (b.mov[c] = i === 0 ? v : 0));
      }
      const rev = {}, exp = {}, revAcc = {}, expAcc = {};
      REV.forEach(([id]) => { rev[id] = 0; revAcc[id] = []; });
      EXP.forEach(([id]) => { exp[id] = 0; expAcc[id] = []; });
      Object.keys(b.mov).forEach((c) => {
        const v = b.mov[c]; const n = deacc(b.name(c));
        if (c[0] === '7') { const cat = REV.find((x) => x[2](c, n)); rev[cat[0]] += v; revAcc[cat[0]].push(c); }
        else { const cat = EXP.find((x) => x[2](c, n)); exp[cat[0]] += v; expAcc[cat[0]].push(c); }
      });
      Object.keys(rev).forEach((x) => (rev[x] = r2(rev[x])));
      Object.keys(exp).forEach((x) => (exp[x] = r2(exp[x])));
      const S = (f) => r2(sum(Object.keys(b.mov).filter(f), (c) => b.mov[c]));
      const ca = r2(rev.pf + rev.marf + rev.serv + rev.red);
      const finRev = S((c) => c[0] === '7' && isFinRev(c));
      const opRev = S((c) => c[0] === '7' && !isFinRev(c));
      const finExp = S((c) => c[0] === '6' && isFinExp(c));
      const tax = S((c) => c[0] === '6' && isTax(c));
      const opExp = S((c) => c[0] === '6' && !isFinExp(c) && !isTax(c));
      const opRes = r2(opRev - opExp), finRes = r2(finRev - finExp);
      const pbt = r2(opRes + finRes), net = r2(pbt - tax);
      const amort = S((c) => m(c, '6811') || m(c, '6813')) - S((c) => m(c, '7813'));
      const ebitda = r2(opRes + amort);
      const gross = r2(S((c) => m(c, '707')) - S((c) => m(c, '607') || m(c, '609')));
      const isCash = (c) => /^(512|531|532|541)/.test(syn(c));
      const cash = b.fin(isCash);
      const recvCl = b.fin((c) => /^(411|413|418)/.test(syn(c)));
      const g = (re) => b.fin((c) => re.test(syn(c)));
      const furn = -g(/^(401|403|408|404|405)/);
      const salDat = -b.fin((c) => /^(42|43|444|447)/.test(syn(c)) && !/^425/.test(syn(c)));
      const vatPay = -g(/^4423/);
      const taxPay = -g(/^(441|446|448)/);
      const divPay = -g(/^457/);
      const otherPay = -g(/^(462|455)/);
      const loans = -g(/^(16|519)/);
      const payAll = r2(furn + salDat + vatPay + taxPay + divPay + otherPay);
      const isStock = (c) => /^3/.test(syn(c)) && !/^39/.test(syn(c));
      const stock = b.fin(isStock);
      const mm = {
        k, rev, exp, revAcc, expAcc, ca, opRev, opExp, opRes, finRev, finExp, finRes, pbt, tax, net, amort: r2(amort), ebitda, gross,
        revTot: r2(opRev + finRev), expTot: r2(opExp + finExp), cash, recv: recvCl, furn, salDat, vatPay, taxPay, divPay, otherPay, loans, payAll, stock,
        transit: g(/^581/), adv409: g(/^409/), adv419: -g(/^419/), level: b.level,
      };
      b._mm = mm;
      return mm;
    }

    return { ds, keys, base, metrics, nameOf };
  };

  // ------------------------------------------------------------------ Analiza lunii
  EL.analyze = function (model, k, opts) {
    opts = opts || {};
    const { keys, base, metrics } = model;
    const ds = model.ds;
    const B = base(k), M = metrics(k);
    const kPrev = addM(k, -1), kLY = addM(k, -12);
    const P = keys.includes(kPrev) ? metrics(kPrev) : null;
    const LY = keys.includes(kLY) ? metrics(kLY) : null;
    const BP = P ? base(kPrev) : null;
    const before = (n) => keys.filter((x) => x < k).slice(-n);
    const mmOf = (x) => (keys.includes(x) ? metrics(x) : null);
    const fmtL = EL.fmtLei;
    const name = (c) => B.name(c);
    let rid = 0;
    const refs = {};
    const ref = (label, v, o) => { const id = 'r' + ++rid; refs[id] = Object.assign({ id, label, v: v == null ? null : r2(v), kind: 'calcul', fmt: 'lei' }, o || {}); return '⟦' + id + '⟧'; };
    const rv = (tok) => refs[tok.slice(1, -1)];
    const pct = (a, b) => (b && abs(b) > 0.005 ? ((a - b) / abs(b)) * 100 : null);
    const fp = (x) => (x == null ? 'n/a' : (x > 0 ? '+' : '') + x.toLocaleString('ro-RO', { maximumFractionDigits: 1 }) + '%');
    const series = (fn) => (x) => { const mm = mmOf(x); return mm ? fn(mm, x) : null; };
    const R = { k, month: monthName(k), level: B.level, refs, checks: [], company: ds.company, demo: !!ds.demo, src: B.src };
    const accPat = (codes) => [...new Set(codes)];
    const leafMov = (f) => Object.keys(B.mov).filter(f);

    // ---- definiții de indicatori cu serii pentru comparații
    const IND = {
      ca: ['Cifra de afaceri netă', (mm) => mm.ca, 'flow', ['70'], 'Suma veniturilor din vânzări (701–708) minus reducerile comerciale acordate (709).'],
      vt: ['Venituri totale', (mm) => mm.revTot, 'flow', ['7'], 'Toate veniturile lunii (clasa 7), fără închiderile contului 121.'],
      ct: ['Cheltuieli totale', (mm) => mm.expTot + mm.tax, 'flow', ['6'], 'Toate cheltuielile lunii (clasa 6), inclusiv impozitul pe profit, fără închiderile contului 121.'],
      pn: ['Profit net', (mm) => mm.net, 'flow', ['6', '7'], 'Venituri totale − cheltuieli totale (inclusiv impozitul pe profit).'],
      ebitda: ['EBITDA', (mm) => mm.ebitda, 'flow', ['6811', '6813', '7813'], 'Rezultatul din exploatare + amortizare și ajustări de valoare ale imobilizărilor (6811 + 6813 − 7813).'],
      cash: ['Bani disponibili (bănci și casierie)', (mm) => mm.cash, 'stock', ['512', '531', '532', '541'], 'Soldurile finale debitoare ale conturilor 512x, 531x, 532x, 541x.'],
      recv: ['De încasat de la clienți', (mm) => mm.recv, 'stock', ['411', '413', '418'], 'Soldurile finale ale conturilor de clienți 411x, 413, 418.'],
      pay: ['De plătit pe termen scurt', (mm) => mm.payAll, 'stock', ['401', '403', '404', '408', '42', '43', '444', '4423', '441', '446', '457', '462'], 'Furnizori (401, 403, 404, 408) + salarii și contribuții (42x, 43x, 444) + TVA de plată (4423) + impozite (441, 446) + dividende (457) + creditori (462).'],
    };
    const cmp = {};
    Object.entries(IND).forEach(([id, [label, fn, type]]) => {
      const cur = fn(M);
      const av = (n) => { const a = before(n).map((x) => fn(metrics(x))); return a.length ? { v: r2(sum(a) / a.length), n: a.length } : null; };
      const ytd = (y) => { const ks = keys.filter((x) => x.slice(0, 4) === y && x.slice(5) <= k.slice(5)); return ks.length ? { v: r2(sum(ks, (x) => fn(metrics(x)))), n: ks.length } : null; };
      cmp[id] = {
        id, label, type, cur, prev: P ? fn(P) : null, ly: LY ? fn(LY) : null, a3: av(3), a6: av(6), a12: av(12),
        ytd: type === 'flow' ? ytd(k.slice(0, 4)) : null, ytdLY: type === 'flow' ? ytd(String(+k.slice(0, 4) - 1)) : null,
      };
    });
    const sIND = (id) => series((mm) => IND[id][1](mm));
    Object.keys(cmp).forEach((id) => Object.assign(cmp[id], { acc: IND[id][3], f: IND[id][4], s: sIND(id) }));
    const indRef = (id, extra) => ref(IND[id][0], IND[id][1](M), Object.assign({ kind: IND[id][2] === 'stock' ? 'fapt' : 'calcul', f: IND[id][4], acc: IND[id][3], s: sIND(id), ind: id }, extra || {}));
    R.cmp = cmp;

    // ================================================================ 24.4 Profit (calculat înainte pentru punte)
    const bridge = [];
    if (P) {
      REV.forEach(([id, label]) => { const d = r2(M.rev[id] - P.rev[id]); if (abs(d) >= 0.01) bridge.push({ id: 'rev.' + id, label: (d >= 0 ? 'Venituri mai mari: ' : 'Venituri mai mici: ') + label.toLowerCase(), v: d, acc: accPat([...M.revAcc[id], ...P.revAcc[id]]), cat: ['rev', id] }); });
      EXP.forEach(([id, label]) => { const d = r2(M.exp[id] - P.exp[id]); if (abs(d) >= 0.01) bridge.push({ id: 'exp.' + id, label: (d >= 0 ? 'Cheltuieli mai mari: ' : 'Cheltuieli mai mici: ') + label.toLowerCase(), v: -d, acc: accPat([...M.expAcc[id], ...P.expAcc[id]]), cat: ['exp', id] }); });
      bridge.sort((a, b) => abs(b.v) - abs(a.v));
    }
    const bridgeSum = r2(sum(bridge, (x) => x.v));
    const bridgeDiff = P ? r2(M.net - P.net - bridgeSum) : 0;
    if (P) R.checks.push({ label: 'Reconcilierea variației profitului (profit precedent + variații = profit curent)', ok: abs(bridgeDiff) < 0.05, diff: bridgeDiff });
    const maxB = Math.max(1, ...bridge.map((x) => abs(x.v)));
    const big = bridge.filter((x) => abs(x.v) >= maxB * 0.04).slice(0, 9);
    const small = bridge.filter((x) => !big.includes(x));
    R.bridge = P ? {
      start: ref('Profit net ' + monthName(kPrev), P.net, { kind: 'calcul', f: IND.pn[4], acc: ['6', '7'], s: sIND('pn'), mk: kPrev }),
      end: ref('Profit net ' + monthName(k), M.net, { kind: 'calcul', f: IND.pn[4], acc: ['6', '7'], s: sIND('pn') }),
      items: big.map((x) => ({ label: x.label, v: x.v, tok: ref(x.label, x.v, { kind: 'calcul', f: 'Valoarea din ' + monthName(k) + ' minus valoarea din ' + monthName(kPrev) + (x.id.startsWith('exp') ? ', cu semn schimbat (o cheltuială mai mare reduce profitul)' : '') + '.', acc: x.acc, s: series((mm) => (x.cat[0] === 'rev' ? mm.rev[x.cat[1]] : mm.exp[x.cat[1]])), cat: x.cat, delta: true }) })),
      other: small.length ? { label: 'Alte variații (' + small.length + ' elemente)', v: r2(sum(small, (x) => x.v)), list: small.map((x) => ({ label: x.label, v: x.v })) } : null,
      diff: bridgeDiff,
    } : null;
    if (R.bridge && R.bridge.other) R.bridge.other.tok = ref(R.bridge.other.label, R.bridge.other.v, { kind: 'calcul', f: R.bridge.other.list.map((x) => x.label + ': ' + fmtL(x.v)).join('; '), acc: accPat(small.flatMap((x) => x.acc)) });

    const pctOf = (a, b) => (b ? (a / b) * 100 : null);
    R.pl = [
      ['Cifra de afaceri netă', M.ca, P && P.ca, IND.ca[4], ['70'], (mm) => mm.ca],
      ['Alte venituri din exploatare (inclusiv variația stocurilor)', r2(M.opRev - M.ca), P && r2(P.opRev - P.ca), 'Venituri din exploatare minus cifra de afaceri netă: 711, 712, 72x, 74x, 75x, 781x.', ['71', '72', '74', '75', '781'], (mm) => mm.opRev - mm.ca],
      ['Venituri din exploatare', M.opRev, P && P.opRev, 'Clasa 7 fără veniturile financiare (76x, 786).', ['7'], (mm) => mm.opRev],
      ['Cheltuieli de exploatare', M.opExp, P && P.opExp, 'Clasa 6 fără cheltuielile financiare (66x, 686) și impozitul pe profit (691, 698).', ['60', '61', '62', '63', '64', '65', '68'], (mm) => mm.opExp],
      ['Rezultatul din exploatare', M.opRes, P && P.opRes, 'Venituri din exploatare − cheltuieli de exploatare.', ['6', '7'], (mm) => mm.opRes, 1],
      ['Venituri financiare', M.finRev, P && P.finRev, 'Conturile 76x și 786.', ['76', '786'], (mm) => mm.finRev],
      ['Cheltuieli financiare', M.finExp, P && P.finExp, 'Conturile 66x și 686.', ['66', '686'], (mm) => mm.finExp],
      ['Rezultatul financiar', M.finRes, P && P.finRes, 'Venituri financiare − cheltuieli financiare.', ['66', '76'], (mm) => mm.finRes, 1],
      ['Profitul înainte de impozitare', M.pbt, P && P.pbt, 'Rezultatul din exploatare + rezultatul financiar.', ['6', '7'], (mm) => mm.pbt, 1],
      ['Impozit pe profit / venit', M.tax, P && P.tax, 'Conturile 691, 694, 697, 698.', ['691', '694', '697', '698'], (mm) => mm.tax],
      ['Profitul net contabil', M.net, P && P.net, 'Profitul înainte de impozitare − impozitul.', ['6', '7'], (mm) => mm.net, 1],
      ['EBITDA', M.ebitda, P && P.ebitda, IND.ebitda[4], ['6811', '6813', '7813'], (mm) => mm.ebitda, 1],
      ['Profitul comercial brut (707 − 607)', M.gross, P && P.gross, 'Venituri din vânzarea mărfurilor (707) − costul mărfurilor vândute (607, 609).', ['707', '607', '609'], (mm) => mm.gross],
    ].map(([label, v, pv, f, acc, fn, bold]) => ({ label, v, pv, bold, tok: ref(label, v, { f, acc, s: series(fn), kind: 'calcul' }) }));
    R.margins = [
      ['Marja EBITDA', pctOf(M.ebitda, M.ca), P && pctOf(P.ebitda, P.ca), 'EBITDA / cifra de afaceri netă × 100', (mm) => pctOf(mm.ebitda, mm.ca)],
      ['Marja netă', pctOf(M.net, M.ca), P && pctOf(P.net, P.ca), 'Profit net / cifra de afaceri netă × 100', (mm) => pctOf(mm.net, mm.ca)],
      ['Marja comercială (707)', pctOf(M.gross, M.rev.marf), P && pctOf(P.gross, P.rev.marf), 'Profit comercial brut / venituri din mărfuri × 100', (mm) => pctOf(mm.gross, mm.rev.marf)],
      ['Marja de exploatare', pctOf(M.opRes, M.ca), P && pctOf(P.opRes, P.ca), 'Rezultat din exploatare / cifra de afaceri netă × 100', (mm) => pctOf(mm.opRes, mm.ca)],
    ].map(([label, v, pv, f, fn]) => ({ label, v, pv, tok: ref(label, v, { f, fmt: 'pct', s: series(fn), kind: 'calcul' }) }));
    R.ebitdaMethod = 'EBITDA = Rezultatul din exploatare + cheltuieli cu amortizarea și ajustările imobilizărilor (6811, 6813) − venituri din ajustări (7813). Nu include dobânzile (666) și impozitul pe profit (691), deoarece acestea sunt sub rezultatul din exploatare.';
    const methods = [...new Set(Object.values(B.method))];
    R.plMethod = B.jrn
      ? 'Veniturile și cheltuielile lunii sunt calculate din registrul-jurnal, excluzând articolele de închidere 121 = 6xx și 7xx = 121.'
      : 'Veniturile și cheltuielile lunii sunt calculate din rulajele curente ale balanței (' + methods.join(', ') + '). Pentru conturile închise în lună se folosește rulajul pe partea lor naturală, nu închiderea prin 121.';
    if (methods.includes('estimare')) R.plMethod += ' Variația stocurilor (711) nu se poate citi exact dintr-o balanță închisă: a fost estimată din variația soldurilor 33x–35x.';

    // ================================================================ 24.1 Rezumat executiv
    const dNet = P ? M.net - P.net : null;
    const a3 = cmp.pn.a3;
    let score = 0;
    if (P) score += Math.sign(M.net - P.net) * 2;
    if (a3) score += Math.sign(M.net - a3.v);
    if (LY) score += Math.sign(M.net - LY.net);
    const verdict = !P ? 'prima lună disponibilă' : score >= 2 ? 'mai bună' : score <= -2 ? 'mai slabă' : 'mixtă';
    R.verdict = verdict;
    const dCash = BP ? r2(M.cash - P.cash) : null;
    const t = {
      ca: indRef('ca'), ct: indRef('ct'), pn: indRef('pn'), cash: indRef('cash'), recv: indRef('recv'), pay: indRef('pay'), ebitda: indRef('ebitda'),
    };
    R.kpi = [
      { label: 'Cât am vândut', sub: 'Cifra de afaceri netă', tok: t.ca, d: pct(M.ca, P && P.ca) },
      { label: 'Cât am cheltuit', sub: 'Cheltuieli totale', tok: t.ct, d: pct(M.expTot + M.tax, P && P.expTot + P.tax), inv: true },
      { label: 'Cât am câștigat', sub: 'Profit net contabil', tok: t.pn, d: pct(M.net, P && P.net) },
      { label: 'Bani disponibili', sub: 'Bănci și casierie, la final de lună', tok: t.cash, d: pct(M.cash, P && P.cash) },
      { label: 'De încasat', sub: 'Creanțe clienți', tok: t.recv, d: pct(M.recv, P && P.recv), inv: true },
      { label: 'De plătit', sub: 'Datorii pe termen scurt', tok: t.pay, d: pct(M.payAll, P && P.payAll), inv: true },
    ];
    const dir = (a, b, up, down, same) => (b == null ? '' : a > b * 1.005 ? up : a < b * 0.995 ? down : same);
    const N = [];
    if (P) {
      N.push({ kind: 'calcul', t: 'Luna ' + monthName(k) + ' a fost ' + (verdict === 'mixtă' ? 'una mixtă' : verdict) + ' decât luna precedentă: profitul net a fost ' + t.pn + ', față de ' + ref('Profit net ' + monthName(kPrev), P.net, { kind: 'calcul', s: sIND('pn'), acc: ['6', '7'], mk: kPrev }) + ' în ' + monthName(kPrev) + ' (' + fp(pct(M.net, P.net)) + ')' + (a3 && a3.n > 1 ? ' și față de media ultimelor ' + a3.n + ' luni de ' + ref('Media profitului net (' + a3.n + ' luni)', a3.v, { kind: 'calcul', f: 'Media aritmetică a profitului net din lunile ' + before(3).map(monthName).join(', ') }) : '') + '.' });
    } else N.push({ kind: 'fapt', t: 'Aceasta este prima lună încărcată; comparațiile vor apărea după importul lunilor anterioare. Profitul net al lunii: ' + t.pn + '.' });
    N.push({ kind: 'calcul', t: 'Am vândut ' + t.ca + (P ? ' (' + dir(M.ca, P.ca, 'mai mult', 'mai puțin', 'aproape la fel') + ' decât luna trecută, ' + fp(pct(M.ca, P.ca)) + ')' : '') + ' și am înregistrat cheltuieli de ' + t.ct + '. EBITDA (rezultatul din exploatare înainte de amortizare) a fost ' + t.ebitda + '.' });
    if (BP) N.push({ kind: 'fapt', t: 'La sfârșitul lunii aveam ' + t.cash + ' în bănci și casierie, ' + (dCash >= 0 ? 'cu ' + ref('Creșterea disponibilităților', dCash, { kind: 'calcul', f: 'Disponibil final − disponibil inițial', acc: IND.cash[3] }) + ' mai mult' : 'cu ' + ref('Scăderea disponibilităților', -dCash, { kind: 'calcul', f: 'Disponibil inițial − disponibil final', acc: IND.cash[3] }) + ' mai puțin') + ' decât la începutul lunii. Avem de încasat ' + t.recv + ' de la clienți și de plătit ' + t.pay + ' (furnizori, salarii, taxe, TVA, dividende).' });
    if (P && dCash != null && Math.sign(M.net) > 0 && dCash < 0) N.push({ kind: 'calcul', t: 'Deși luna a avut profit, banii au scăzut. Diferența este explicată pas cu pas în secțiunea „De ce am profit, dar nu am bani?”.' });
    R.narrative = N;

    // ================================================================ 24.2 Venituri
    const revRows = REV.filter(([id]) => abs(M.rev[id]) > 0.004 || (P && abs(P.rev[id]) > 0.004)).map(([id, label]) => {
      const v = M.rev[id], pv = P ? P.rev[id] : null;
      return { id, label, v, pv, d: pv == null ? null : r2(v - pv), share: M.ca ? (v / M.ca) * 100 : null, commercial: ['pf', 'marf', 'serv', 'red'].includes(id),
        tok: ref(label, v, { kind: B.jrn ? 'fapt' : 'calcul', f: 'Suma mișcărilor lunii pe conturile: ' + M.revAcc[id].join(', '), acc: M.revAcc[id].length ? M.revAcc[id] : [id], s: series((mm) => mm.rev[id]), cat: ['rev', id] }) };
    });
    // contribuitori la variație (pe analitice)
    const accDelta = (cls) => {
      const all = new Set([...Object.keys(B.mov), ...(BP ? Object.keys(BP.mov) : [])].filter((c) => c[0] === cls));
      return [...all].map((c) => ({ c, name: name(c) !== c ? name(c) : (BP && BP.name(c)) || c, v: r2(B.mov[c] || 0), pv: r2(BP ? BP.mov[c] || 0 : 0) })).map((x) => Object.assign(x, { d: r2(x.v - x.pv) }));
    };
    const revDelta = accDelta('7').sort((a, b) => abs(b.d) - abs(a.d));
    const revDrivers = P ? revDelta.filter((x) => abs(x.d) > 0.005).slice(0, 6) : [];
    R.rev = {
      rows: revRows, total: ref('Venituri totale', M.revTot, { f: IND.vt[4], acc: ['7'], s: sIND('vt') }), ca: t.ca,
      drivers: revDrivers.map((x) => ({ c: x.c, name: x.name, d: x.d, tok: ref('Variație ' + x.name + ' (' + x.c + ')', x.d, { kind: 'fapt', f: 'Mișcarea contului ' + x.c + ' în ' + monthName(k) + ' (' + fmtL(x.v) + ') minus ' + monthName(kPrev) + ' (' + fmtL(x.pv) + ')', acc: [x.c], s: series((mm, kk) => (base(kk).mov[x.c] || 0)), delta: true }) })),
      text: [],
    };
    if (P) {
      const dc = r2(M.ca - P.ca);
      const up = revDrivers.filter((x) => x.d > 0 && /^70/.test(x.c)).slice(0, 3), dn = revDrivers.filter((x) => x.d < 0 && /^70/.test(x.c)).slice(0, 3);
      R.rev.text.push({ kind: 'fapt', t: 'Cifra de afaceri netă a ' + (dc >= 0 ? 'crescut' : 'scăzut') + ' cu ' + ref('Variația cifrei de afaceri', dc, { f: 'CA ' + monthName(k) + ' − CA ' + monthName(kPrev), acc: ['70'], s: sIND('ca'), delta: true }) + ' (' + fp(pct(M.ca, P.ca)) + ').' + (up.length ? ' Creșterile principale vin din: ' + up.map((x) => x.name + ' (' + fmtL(x.d) + ')').join('; ') + '.' : '') + (dn.length ? ' Scăderi: ' + dn.map((x) => x.name + ' (' + fmtL(x.d) + ')').join('; ') + '.' : '') });
      R.rev.text.push({ kind: 'explicatie', t: 'Datele contabile arată unde s-a modificat venitul (pe ce cont și ce activitate), dar nu și de ce: prețuri, cantități, clienți noi sau sezonalitate. Aceste cauze trebuie confirmate cu rapoartele de vânzări.' });
      if (abs(M.rev.stoc) > 0.02 * abs(M.ca)) R.rev.text.push({ kind: 'calcul', t: 'Atenție: veniturile includ ' + ref('Variația stocurilor de produse (711)', M.rev.stoc, { f: 'Producția obținută la cost (345 = 711) minus produsele descărcate din gestiune (711 = 345)', acc: ['711', '345'], s: series((mm) => mm.rev.stoc) }) + ' din variația stocurilor de produse. Aceasta nu este o vânzare și nu aduce bani: arată doar că s-a produs ' + (M.rev.stoc > 0 ? 'mai mult decât s-a vândut' : 'mai puțin decât s-a vândut') + '.' });
    }
    // clienți (facturat)
    // ================================================================ 24.3 Cheltuieli
    const hist = (fn, n) => { const ks = keys.filter((x) => x <= k).slice(-(n || 13)); return ks.map((x) => ({ k: x, v: fn(metrics(x), x) })); };
    const expRows = EXP.filter(([id]) => abs(M.exp[id]) > 0.004 || (P && abs(P.exp[id]) > 0.004)).map(([id, label]) => {
      const v = M.exp[id], pv = P ? P.exp[id] : null, d = pv == null ? null : r2(v - pv);
      const expl = [];
      if (P && d != null && pv) {
        const g = pct(v, pv), gca = pct(M.ca, P.ca);
        if (abs(g) >= 5) {
          if (gca != null && Math.sign(g) === Math.sign(gca) && abs(g - gca) < 8 && ['mp', 'mat', 'marf', 'carb', 'transp'].includes(id)) expl.push({ kind: 'explicatie', t: 'Variație apropiată de cea a vânzărilor (' + fp(gca) + '): poate fi explicată de volumul activității.' });
          const ly = LY ? LY.exp[id] : null, lyp = mmOf(addM(k, -13));
          if (ly && lyp && lyp.exp[id] && Math.sign(pct(ly, lyp.exp[id])) === Math.sign(g) && abs(pct(ly, lyp.exp[id])) >= 5) expl.push({ kind: 'explicatie', t: 'Și anul trecut a existat o variație în același sens între aceleași luni (' + fp(pct(ly, lyp.exp[id])) + '): posibil efect sezonier.' });
          const top = accDelta('6').filter((x) => M.expAcc[id].includes(x.c) || (P.expAcc[id] || []).includes(x.c)).sort((a, b) => abs(b.d) - abs(a.d))[0];
          if (top && abs(top.d) > 0.01) expl.push({ kind: 'fapt', t: 'Cea mai mare variație: ' + top.name + ' (' + top.c + ') ' + fmtL(top.d) + '.' });
          if (!expl.length) expl.push({ kind: 'verificare', t: 'Datele nu explică variația; cereți detalierea operațiunilor.' });
        }
        if (pv === 0 && v > 0) expl.push({ kind: 'fapt', t: 'Cheltuială care nu a existat în luna precedentă.' });
      }
      return { id, label, v, pv, d, dp: pv ? pct(v, pv) : null, shareExp: M.expTot ? (v / (M.expTot + M.tax)) * 100 : null, shareCA: M.ca ? (v / M.ca) * 100 : null,
        hist: hist((mm) => mm.exp[id]), expl, tok: ref(label, v, { kind: B.jrn ? 'fapt' : 'calcul', f: 'Suma mișcărilor lunii pe conturile: ' + (M.expAcc[id].join(', ') || '—'), acc: M.expAcc[id].length ? M.expAcc[id] : [], s: series((mm) => mm.exp[id]), cat: ['exp', id] }) };
    });
    const expDelta = accDelta('6');
    const prior6 = before(6);
    const accHist = (c) => prior6.map((x) => base(x).mov[c] || 0);
    const mk = (x, lab) => Object.assign({}, x, { tok: ref(x.name + ' (' + x.c + ')', lab === 'd' ? x.d : x.v, { kind: 'fapt', f: lab === 'd' ? 'Mișcarea lunii (' + fmtL(x.v) + ') − luna precedentă (' + fmtL(x.pv) + ')' : 'Mișcarea contului în ' + monthName(k), acc: [x.c], s: series((mm, kk) => base(kk).mov[x.c] || 0), delta: lab === 'd' }) });
    const thrJ = Math.max(5000, M.ca * 0.003);
    const seasonal = (x) => {
      const a = mmOf(kLY), b = mmOf(addM(k, -13));
      if (!a || !b || !x.pv) return false;
      const ly = base(kLY).mov[x.c] || 0, lp = base(addM(k, -13)).mov[x.c] || 0;
      return lp > 0 && ly > lp * 1.15 && pct(x.v, x.pv) <= pct(ly, lp) + 15;
    };
    const gCA = P ? pct(M.ca, P.ca) || 0 : 0;
    R.exp = {
      rows: expRows,
      total: ref('Cheltuieli totale', M.expTot + M.tax, { f: IND.ct[4], acc: ['6'], s: sIND('ct') }),
      top: expDelta.filter((x) => x.v > 0).sort((a, b) => b.v - a.v).slice(0, 10).map((x) => mk(x, 'v')),
      up: expDelta.filter((x) => x.d > 0.005).sort((a, b) => b.d - a.d).slice(0, 10).map((x) => mk(x, 'd')),
      down: expDelta.filter((x) => x.d < -0.005).sort((a, b) => a.d - b.d).slice(0, 10).map((x) => mk(x, 'd')),
      fresh: prior6.length >= 3 ? expDelta.filter((x) => x.v > 0 && accHist(x.c).every((v) => abs(v) < 0.01)).sort((a, b) => b.v - a.v).map((x) => mk(x, 'v')) : [],
      missing: prior6.length >= 5 ? expDelta.filter((x) => abs(x.v) < 0.01 && accHist(x.c).filter((v) => v > 0).length >= 5).map((x) => Object.assign(x, { avg: r2(sum(accHist(x.c)) / prior6.length) })).map((x) => mk(x, 'v')) : [],
      justify: P ? expDelta.filter((x) => x.d > thrJ && (x.pv <= 0 || pct(x.v, x.pv) > Math.max(25, gCA + 15)) && !m(x.c, '691') && !seasonal(x)).sort((a, b) => b.d - a.d).slice(0, 10).map((x) => mk(x, 'd')) : [],
    };
    // plăți efective
    const pay = { lines: [], kind: B.jrn ? 'fapt' : 'estimare', inflow: [] };
    const isCashC = (c) => /^(512|531|532|541)/.test(syn(c));
    const payCat = (c) => {
      const s = syn(c);
      if (/^404|^405/.test(s)) return 'Investiții (furnizori de imobilizări)';
      if (/^(401|403|408|409)/.test(s)) return 'Furnizori';
      if (/^(421|423|425|427)/.test(s)) return 'Salarii nete';
      if (/^(43|444)/.test(s)) return 'Contribuții și impozit pe salarii';
      if (/^442/.test(s)) return 'TVA';
      if (/^(441|446|448)/.test(s) || m(c, '635')) return 'Impozite și taxe';
      if (/^(16|519)/.test(s) && !/^167/.test(s)) return 'Rambursări credite';
      if (/^167/.test(s)) return 'Leasing financiar (principal)';
      if (/^666/.test(s)) return 'Dobânzi';
      if (/^457/.test(s)) return 'Dividende';
      if (/^627/.test(s)) return 'Comisioane bancare';
      if (/^6/.test(s)) return 'Alte cheltuieli plătite direct';
      if (/^2/.test(s)) return 'Investiții';
      return 'Alte plăți';
    };
    const inCat = (c) => {
      const s = syn(c);
      if (/^(411|413|418|419)/.test(s)) return 'Încasări de la clienți';
      if (/^70/.test(s) || s === '4427') return 'Vânzări cu numerar (raport Z)';
      if (/^473/.test(s)) return 'Încasări neidentificate (473)';
      if (/^(16|519)/.test(s)) return 'Credite primite';
      if (/^76/.test(s)) return 'Dobânzi încasate';
      if (/^(401|409)/.test(s)) return 'Restituiri de la furnizori';
      return 'Alte încasări';
    };
    const internal = (c) => isCashC(c) || /^581/.test(syn(c));
    if (B.jrn) {
      const o = {}, i = {};
      B.jrn.forEach((e) => {
        if (isCashC(e.c) && !internal(e.d)) { const cat = payCat(e.d); o[cat] = (o[cat] || 0) + e.v; }
        if (isCashC(e.d) && !internal(e.c)) { const cat = inCat(e.c); i[cat] = (i[cat] || 0) + e.v; }
      });
      pay.lines = Object.entries(o).map(([label, v]) => ({ label, v: r2(v) })).sort((a, b) => b.v - a.v);
      pay.inflow = Object.entries(i).map(([label, v]) => ({ label, v: r2(v) })).sort((a, b) => b.v - a.v);
    } else {
      const lines = [['Furnizori', /^(401|403|408)/], ['Investiții (furnizori de imobilizări)', /^(404|405)/], ['Salarii nete', /^421/], ['Contribuții și impozit pe salarii', /^(43|444)/], ['TVA', /^4423/], ['Rambursări credite', /^(162|519)/], ['Leasing financiar (principal)', /^167/], ['Dividende', /^457/]];
      pay.lines = lines.map(([label, re]) => ({ label, v: B.turn((c) => re.test(syn(c)), 'rcd') })).filter((x) => x.v > 0);
      pay.inflow = [{ label: 'Încasări de la clienți (rulaj creditor 411)', v: B.turn((c) => /^411/.test(syn(c)), 'rcc') }];
    }
    pay.lines.forEach((x) => (x.tok = ref('Plăți: ' + x.label, x.v, { kind: pay.kind, f: B.jrn ? 'Suma ieșirilor din conturile de bancă și casă (512x, 531x) cu contrapartida în categoria „' + x.label + '”. Transferurile interne (581, între bănci și casă) sunt excluse.' : 'Estimare: rulajul debitor al conturilor de datorii. Include și compensări sau storno-uri, nu doar plăți. Registrul-jurnal ar permite calculul exact.' })));
    pay.inflow.forEach((x) => (x.tok = ref('Încasări: ' + x.label, x.v, { kind: pay.kind, f: B.jrn ? 'Suma intrărilor în conturile de bancă și casă (fără transferuri interne 581)' : 'Estimare din rulajul creditor 411' })));
    pay.total = ref('Total plăți efective', sum(pay.lines, (x) => x.v), { kind: pay.kind, f: 'Suma plăților pe categorii' });
    R.pay = pay;

    // ================================================================ 24.5 Numerar
    const cfg = (c) => {
      const s = syn(c);
      if (/^(512|531|532|541)/.test(s)) return 'cash';
      if (s === '581') return 'transit';
      if (/^[67]/.test(s) || /^(121|129|117)/.test(s)) return 'res';
      if (/^(28|29|39|49|59)/.test(s)) return 'amort';
      if (/^15/.test(s)) return 'prov';
      if (/^2/.test(s) || /^(404|405)/.test(s)) return 'inv';
      if (/^3/.test(s)) return 'stoc';
      if (/^(411|413|418)/.test(s)) return 'recv';
      if (/^409/.test(s)) return 'avd';
      if (/^(401|403|408)/.test(s)) return 'furn';
      if (/^419/.test(s)) return 'avp';
      if (/^442/.test(s)) return 'tva';
      if (/^(42|43|444|447)/.test(s) && !/^425/.test(s)) return 'sal';
      if (/^(441|446|448)/.test(s)) return 'taxe';
      if (s === '457') return 'div';
      if (/^167/.test(s)) return 'leas';
      if (/^(16|519)/.test(s)) return 'cred';
      if (/^455/.test(s)) return 'asoc';
      if (/^10/.test(s)) return 'cap';
      if (s === '473') return 'clar';
      return 'alte';
    };
    const CFL = {
      res: ['Repartizări și închideri ale rezultatului (ex. dividende declarate) – fără numerar', 'fin'],
      amort: ['+ Amortizare și ajustări de valoare (cheltuieli fără plată)', 'op'],
      prov: ['± Provizioane (fără plată)', 'op'],
      recv: ['± Creanțe clienți (creștere = bani neîncasați încă)', 'op'],
      avd: ['± Avansuri acordate furnizorilor (409)', 'op'],
      stoc: ['± Stocuri (creștere = bani blocați în stoc)', 'op'],
      furn: ['± Datorii către furnizori (creștere = plăți amânate)', 'op'],
      avp: ['± Avansuri primite de la clienți (419)', 'op'],
      sal: ['± Salarii și contribuții datorate', 'op'],
      tva: ['± TVA (de plată, de recuperat, neexigibilă)', 'op'],
      taxe: ['± Impozit pe profit și alte impozite datorate', 'op'],
      clar: ['± Sume în curs de clarificare (473)', 'op'],
      alte: ['± Alte creanțe și datorii (461, 462, 471, 472 etc.)', 'op'],
      transit: ['± Numerar în tranzit (581 – depus, neconfirmat de bancă)', 'op'],
      inv: ['− Investiții în imobilizări (inclusiv datorii către furnizorii de imobilizări)', 'inv'],
      cred: ['± Credite bancare (trageri − rambursări de principal)', 'fin'],
      leas: ['− Rambursarea principalului din leasing financiar', 'fin'],
      div: ['± Dividende de plată (declarate − plătite)', 'fin'],
      asoc: ['± Împrumuturi de la asociați (455)', 'fin'],
      cap: ['± Capital și rezerve', 'fin'],
    };
    const cf = { lines: [], level: B.level };
    if (BP || true) {
      const eff = {};
      const all = new Set([...B.leaves]);
      all.forEach((c) => { const g = cfg(c); const d = r2((B.rows[c].fd - B.rows[c].fc) - (B.rows[c].od - B.rows[c].oc)); eff[g] = (eff[g] || 0) - d; });
      const cash0 = B.opn((c) => cfg(c) === 'cash'), cash1 = B.fin((c) => cfg(c) === 'cash');
      const dC = r2(cash1 - cash0);
      eff.res = r2((eff.res || 0) - M.net);
      cf.open = ref('Disponibil la începutul lunii', cash0, { kind: 'fapt', f: 'Soldul inițial (început de lună) al conturilor 512x, 531x, 532x, 541x', acc: ['512', '531', '532', '541'], open: true });
      cf.close = ref('Disponibil la sfârșitul lunii', cash1, { kind: 'fapt', f: 'Soldul final al conturilor 512x, 531x, 532x, 541x', acc: ['512', '531', '532', '541'] });
      cf.delta = dC;
      cf.profit = ref('Profit net contabil', M.net, { kind: 'calcul', f: IND.pn[4], acc: ['6', '7'], s: sIND('pn') });
      const grpAcc = (g) => B.leaves.filter((c) => cfg(c) === g);
      Object.entries(CFL).forEach(([g, [label, sec]]) => {
        const v = r2(eff[g] || 0);
        if (abs(v) < 0.01) return;
        cf.lines.push({ g, label, sec, v, tok: ref(label.replace(/^[+−±]\s*/, ''), v, { kind: 'calcul', f: g === 'res' ? 'Variația conturilor 121, 129, 117 și a claselor 6–7 minus profitul net al lunii. Apare când rezultatul este reportat (121 → 117) sau repartizat (117 → 457).' : 'Efect asupra numerarului = −(sold final − sold inițial) pentru conturile: ' + grpAcc(g).slice(0, 12).join(', ') + (grpAcc(g).length > 12 ? ' …' : '') + '. Se folosesc variațiile de sold, nu rulajele brute.', acc: grpAcc(g), cash: true }) });
      });
      const explained = r2(M.net + sum(cf.lines, (x) => x.v));
      cf.unexplained = r2(dC - explained);
      cf.explainedTok = ref('Variația explicată a disponibilităților', explained, { kind: 'calcul', f: 'Profit net + toate ajustările de mai sus' });
      cf.deltaTok = ref('Variația efectivă a disponibilităților', dC, { kind: 'fapt', f: 'Disponibil final − disponibil inițial', acc: ['512', '531', '532', '541'] });
      cf.unexTok = ref('Diferență neexplicată', cf.unexplained, { kind: abs(cf.unexplained) < 1 ? 'calcul' : 'verificare', f: 'Variația efectivă − variația explicată. Diferența apare doar dacă balanța nu este echilibrată sau lipsesc conturi.' });
      R.checks.push({ label: 'Reconcilierea profit → variația disponibilităților', ok: abs(cf.unexplained) < 1, diff: cf.unexplained });
      const secSum = (s) => r2(sum(cf.lines.filter((x) => x.sec === s), (x) => x.v));
      cf.op = ref('Flux de numerar din exploatare', r2(M.net + secSum('op')), { kind: 'calcul', f: 'Profit net + ajustări de exploatare (amortizare, creanțe, stocuri, datorii, TVA, taxe)' });
      cf.inv = ref('Flux de numerar din investiții', secSum('inv'), { kind: 'calcul', f: 'Variația imobilizărilor brute și a datoriilor către furnizorii de imobilizări' });
      cf.fin = ref('Flux de numerar din finanțare', secSum('fin'), { kind: 'calcul', f: 'Credite, leasing, dividende, capital, repartizări ale rezultatului' });
      cf.lines.sort((a, b) => ['op', 'inv', 'fin'].indexOf(a.sec) - ['op', 'inv', 'fin'].indexOf(b.sec) || abs(b.v) - abs(a.v));
    }
    // fluxuri externe din jurnal
    if (B.jrn) {
      let inn = 0, out = 0, intr = 0;
      B.jrn.forEach((e) => {
        const dc = isCashC(e.d) || syn(e.d) === '581', cc = isCashC(e.c) || syn(e.c) === '581';
        if (dc && cc) intr += e.v; else if (isCashC(e.d)) inn += e.v; else if (isCashC(e.c)) out += e.v;
      });
      cf.ext = { inn: ref('Încasări externe', inn, { kind: 'fapt', f: 'Intrări în 512x/531x din alte conturi decât trezoreria și 581' }), out: ref('Plăți externe', out, { kind: 'fapt', f: 'Ieșiri din 512x/531x către alte conturi decât trezoreria și 581' }), intr: ref('Transferuri interne eliminate', intr, { kind: 'fapt', f: 'Mișcări între conturi de trezorerie (bancă ↔ casă ↔ 581). Nu sunt nici încasări, nici plăți.' }) };
    }
    const clientsBilled = B.turn((c) => /^411/.test(syn(c)), 'rcd'), clientsPaid = B.turn((c) => /^411/.test(syn(c)), 'rcc');
    cf.concepts = [
      ['Venit ≠ încasare', 'Venitul apare când facturăm. Încasarea apare când clientul plătește.', [['Facturat clienților (cu TVA, rulaj debitor 411)', clientsBilled, ['411']], ['Stins din creanțe (rulaj creditor 411: încasări, compensări, reduceri)', clientsPaid, ['411']]]],
      ['Cheltuială ≠ plată', 'Cheltuiala apare la primirea facturii sau la consum. Plata apare la ordinul de plată.', [['Cheltuieli de exploatare', M.opExp, ['6']], ['Datorii stinse către furnizori (rulaj debitor 401)', B.turn((c) => /^40[18]/.test(syn(c)), 'rcd'), ['401', '408']]]],
      ['Profit ≠ disponibil bancar', 'Profitul arată câștigul contabil; disponibilul arată banii din cont.', [['Profit net', M.net, ['6', '7']], ['Variația disponibilităților', cf.delta, ['512', '531']]]],
      ['Investiție ≠ cheltuială', 'O investiție devine cheltuială treptat, prin amortizare, pe durata de folosire.', [['Intrări de imobilizări (rulaj debitor 2xx)', B.turn((c) => /^2[0-3]/.test(syn(c)), 'rcd'), ['20', '21', '22', '23']], ['Amortizarea lunii', M.amort, ['6811']]]],
      ['Amortizare ≠ plată', 'Amortizarea reduce profitul, dar nu scoate bani din cont.', [['Amortizare (fără plată)', M.amort, ['6811', '28']]]],
      ['Credit contractat ≠ venit', 'Banii primiți dintr-un credit sunt o datorie, nu un venit.', [['Credite trase (rulaj creditor 16x, 519)', B.turn((c) => /^(16|519)/.test(syn(c)) && !/^167/.test(syn(c)), 'rcc'), ['16', '519']]]],
      ['Principal ≠ dobândă', 'Rambursarea principalului reduce datoria și nu este cheltuială. Doar dobânda este cheltuială.', [['Principal rambursat (rulaj debitor 16x)', B.turn((c) => /^16/.test(syn(c)), 'rcd'), ['16']], ['Dobânzi (666)', M.exp.dob, ['666']]]],
    ].map(([title, text, vals]) => ({ title, text, vals: vals.map(([l, v, acc]) => ({ l, tok: ref(l, v, { kind: /Estim/.test(l) ? 'estimare' : 'fapt', acc, f: l }) })) }));
    R.cf = cf;

    // ================================================================ 24.6 Clienți și furnizori
    const partners = (re, sign) => B.leaves.filter((c) => re.test(syn(c)) && (c.includes('.') || c.length > 4 || B.level > 1)).map((c) => {
      const v = r2(sign * B.net(c)), pv = BP && BP.rows[c] ? r2(sign * BP.net(c)) : 0;
      const ks = keys.filter((x) => x <= k).slice(-6);
      let same = 0;
      for (let i = ks.length - 1; i >= 0; i--) { const bb = base(ks[i]); if (bb.rows[c] && abs(sign * bb.net(c) - v) < 1) same++; else break; }
      return { c, name: name(c).replace(/^(Clienți|Furnizori|Furnizori debitori|Clienți creditori)\s*[–-]\s*/i, ''), v, pv, d: r2(v - pv), same };
    });
    const cl = partners(/^(411|413|418)/, 1), fu = partners(/^(401|403|408|404)/, -1);
    const tokP = (x, lbl) => Object.assign(x, { tok: ref(lbl + ': ' + x.name, x.v, { kind: 'fapt', f: 'Soldul final al contului ' + x.c, acc: [x.c], s: series((mm, kk) => { const bb = base(kk); return bb.rows[x.c] ? (lbl === 'Client' ? 1 : -1) * bb.net(x.c) : 0; }) }) });
    const clPos = cl.filter((x) => x.v > 0.5), fuPos = fu.filter((x) => x.v > 0.5);
    const topShare = (arr, n) => { const t = sum(arr, (x) => x.v); return t ? (sum(arr.slice(0, n), (x) => x.v) / t) * 100 : null; };
    clPos.sort((a, b) => b.v - a.v); fuPos.sort((a, b) => b.v - a.v);
    const hhi = (arr) => { const t = sum(arr, (x) => x.v); return t ? sum(arr, (x) => ((x.v / t) * 100) ** 2) : null; };
    const avgTurn = (re, side) => { const ks = keys.filter((x) => x <= k).slice(-3); return ks.length ? sum(ks, (x) => base(x).turn((c) => re.test(syn(c)), side)) / ks.length : 0; };
    const billed3 = avgTurn(/^411/, 'rcd'), bought3 = avgTurn(/^(401|408)/, 'rcc');
    const dso = billed3 ? (M.recv / billed3) * 30 : null, dpo = bought3 ? ((-B.fin((c) => /^(401|408)/.test(syn(c)))) / bought3) * 30 : null;
    const dsoP = (() => { if (!BP) return null; const ks = keys.filter((x) => x <= kPrev).slice(-3); const bb = sum(ks, (x) => base(x).turn((c) => /^411/.test(syn(c)), 'rcd')) / ks.length; return bb ? (P.recv / bb) * 30 : null; })();
    const furnOnly = -B.fin((c) => /^(401|403|408)/.test(syn(c)));
    const furnTok = ref('Datorii comerciale (furnizori)', furnOnly, { kind: 'fapt', f: 'Soldurile finale ale conturilor 401, 403, 408', acc: ['401', '403', '408'], s: series((mm, kk) => -base(kk).fin((c) => /^(401|403|408)/.test(syn(c)))) });
    R.part = {
      recv: t.recv, furn: furnTok,
      recvD: P ? r2(M.recv - P.recv) : null, furnD: BP ? r2(furnOnly + BP.fin((c) => /^(401|403|408)/.test(syn(c)))) : null,
      topCl: clPos.slice(0, 10).map((x) => tokP(x, 'Client')), topFu: fuPos.slice(0, 10).map((x) => tokP(x, 'Furnizor')),
      upCl: cl.filter((x) => x.d > Math.max(5000, x.pv * 0.1) && BP).sort((a, b) => b.d - a.d).slice(0, 8).map((x) => tokP(x, 'Client')),
      upFu: fu.filter((x) => x.d > Math.max(5000, x.pv * 0.1) && BP).sort((a, b) => b.d - a.d).slice(0, 8).map((x) => tokP(x, 'Furnizor')),
      same: [...cl.map((x) => Object.assign(x, { t: 'Client' })), ...fu.map((x) => Object.assign(x, { t: 'Furnizor' }))].filter((x) => x.same >= 3 && abs(x.v) > 100).map((x) => tokP(x, x.t)),
      wrongSign: [...cl.filter((x) => x.v < -0.5).map((x) => Object.assign(x, { t: 'Client cu sold creditor' })), ...fu.filter((x) => x.v < -0.5).map((x) => Object.assign(x, { t: 'Furnizor cu sold debitor' }))],
      adv409: ref('Avansuri acordate furnizorilor (409)', M.adv409, { kind: 'fapt', acc: ['409'], f: 'Sold final 409' }),
      adv419: ref('Avansuri primite de la clienți (419)', M.adv419, { kind: 'fapt', acc: ['419'], f: 'Sold final 419' }),
      top1: topShare(clPos, 1), top5: topShare(clPos, 5), hhi: hhi(clPos), nCl: clPos.length,
      dso: dso == null ? null : ref('Durata medie de încasare', dso, { fmt: 'zile', kind: 'estimare', f: 'Creanțe clienți ÷ media facturărilor din ultimele 3 luni (rulaj debitor 411, cu TVA) × 30 zile', acc: ['411'] }),
      dpo: dpo == null ? null : ref('Durata medie de plată', dpo, { fmt: 'zile', kind: 'estimare', f: 'Datorii furnizori ÷ media facturilor primite în ultimele 3 luni (rulaj creditor 401, 408) × 30 zile', acc: ['401', '408'] }),
      dsoV: dso, dpoV: dpo, dsoP,
    };
    R.part.wrongSign.forEach((x) => tokP(x, x.t));
    R.part.fin = dso != null && dpo != null ? (dso > dpo ? { kind: 'calcul', t: 'Societatea finanțează activitatea clienților: încasează în medie în ' + Math.round(dso) + ' zile, dar își plătește furnizorii în ' + Math.round(dpo) + ' zile. Diferența de ' + Math.round(dso - dpo) + ' zile trebuie acoperită din banii proprii sau din credite.' } : { kind: 'calcul', t: 'Societatea beneficiază de finanțare comercială de la furnizori: plătește în medie în ' + Math.round(dpo) + ' zile și încasează în ' + Math.round(dso) + ' zile.' }) : null;
    // restanțe (Nivel 3): alocare FIFO pe factură
    if (B.jrn) {
      const jks = keys.filter((x) => x <= k && ds.months[x].jrn);
      const end = k + '-31';
      const od = { cl: {}, fu: {} };
      const run = (re, side, store) => {
        const inv = {}, payd = {};
        jks.forEach((x) => ds.months[x].jrn.forEach((e) => {
          if (e.cl) return;
          const debitSide = side === 'cl';
          const acc = debitSide ? e.d : e.c, other = debitSide ? e.c : e.d;
          if (re.test(syn(acc)) && acc.includes('.')) (inv[acc] = inv[acc] || []).push({ due: e.due || e.date, v: e.v, date: e.date });
          if (re.test(syn(other)) && other.includes('.')) payd[other] = (payd[other] || 0) + e.v;
        }));
        Object.keys(inv).forEach((acc) => {
          const first = base(jks[0]); const ob = first.rows[acc] ? (side === 'cl' ? 1 : -1) * first.onet(acc) : 0;
          let paid = (payd[acc] || 0) - Math.max(0, ob);
          const list = inv[acc].sort((a, b) => (a.date < b.date ? -1 : 1));
          let tot = 0; const b = { b30: 0, b60: 0, b90: 0, b90p: 0 };
          list.forEach((iv) => {
            const use = Math.min(Math.max(paid, 0), iv.v); paid -= use;
            const rest = iv.v - use;
            if (rest > 0.01 && iv.due < end) {
              const days = Math.round((Date.parse(end.slice(0, 7) + '-01') - Date.parse(iv.due)) / 864e5) + 30;
              tot += rest; if (days <= 30) b.b30 += rest; else if (days <= 60) b.b60 += rest; else if (days <= 90) b.b90 += rest; else b.b90p += rest;
            }
          });
          if (tot > 1) store[acc] = Object.assign({ tot: r2(tot) }, b);
        });
      };
      run(/^411/, 'cl', od.cl); run(/^401/, 'fu', od.fu);
      const mkOd = (o, t) => Object.entries(o).map(([c, x]) => ({ c, name: name(c).replace(/^(Clienți|Furnizori)\s*[–-]\s*/i, ''), v: x.tot, x, tok: ref(t + ' restant: ' + name(c), x.tot, { kind: 'calcul', f: 'Facturi cu scadența depășită la ' + monthName(k) + ', după alocarea încasărilor/plăților pe facturi în ordinea vechimii (FIFO). 1–30 zile: ' + fmtL(x.b30) + '; 31–60: ' + fmtL(x.b60) + '; 61–90: ' + fmtL(x.b90) + '; peste 90: ' + fmtL(x.b90p), acc: [c] }) })).sort((a, b) => b.v - a.v);
      R.part.odCl = mkOd(od.cl, 'Client'); R.part.odFu = mkOd(od.fu, 'Furnizor');
      R.part.odClTot = ref('Creanțe restante', sum(R.part.odCl, (x) => x.v), { kind: 'calcul', f: 'Suma facturilor de vânzare neîncasate cu scadența depășită', acc: ['411'] });
      R.part.odFuTot = ref('Datorii restante', sum(R.part.odFu, (x) => x.v), { kind: 'calcul', f: 'Suma facturilor de achiziție neplătite cu scadența depășită', acc: ['401'] });
    }

    // ================================================================ 24.7 Stocuri
    const SG = [['mp', 'Materii prime', /^301/], ['mat', 'Materiale consumabile', /^30[2-9]/], ['amb', 'Ambalaje', /^381/], ['pc', 'Producție în curs', /^33/], ['pf', 'Produse finite', /^34[5-7]/], ['marf', 'Mărfuri', /^(371|357|378)/], ['alte', 'Alte stocuri', /^3/]];
    const sgOf = (c) => (/^39/.test(syn(c)) ? null : SG.find((g) => g[2].test(syn(c))));
    const stRows = SG.map(([id, label]) => {
      const f = (bb) => bb.fin((c) => { const g = sgOf(c); return g && g[0] === id; });
      const v = f(B), pv = BP ? f(BP) : null;
      const out3 = (() => { const ks = keys.filter((x) => x <= k).slice(-3); return sum(ks, (x) => base(x).turn((c) => { const g = sgOf(c); return g && g[0] === id; }, 'rcc')) / ks.length; })();
      return { id, label, v, pv, d: pv == null ? null : r2(v - pv), days: out3 > 0 ? (v / out3) * 30 : null, tok: ref('Stoc ' + label.toLowerCase(), v, { kind: 'fapt', f: 'Sold final al conturilor de ' + label.toLowerCase(), acc: B.leaves.filter((c) => { const g = sgOf(c); return g && g[0] === id; }), s: series((mm, kk) => f(base(kk))) }) };
    }).filter((x) => abs(x.v) > 0.5 || (x.pv && abs(x.pv) > 0.5));
    stRows.forEach((x) => x.days != null && (x.daysTok = ref('Durata de stocare – ' + x.label.toLowerCase(), x.days, { fmt: 'zile', kind: 'estimare', f: 'Sold final ÷ media ieșirilor din ultimele 3 luni (rulaj creditor) × 30 zile' })));
    const st3 = keys.filter((x) => x <= k).slice(-4)[0];
    const stockG = P ? pct(M.stock, P.stock) : null, saleG = P ? pct(M.ca, P.ca) : null;
    const stock3G = st3 && st3 !== k ? pct(M.stock, metrics(st3).stock) : null, sale3G = st3 && st3 !== k ? pct(M.ca, metrics(st3).ca) : null;
    const gest = B.leaves.filter((c) => sgOf(c) && c.includes('.') || /^(371|345|301)/.test(syn(c))).map((c) => {
      const v = B.net(c), prevs = before(3).map((x) => base(x).rows[c] ? base(x).net(c) : 0);
      const av = prevs.length ? sum(prevs) / prevs.length : 0;
      return { c, name: name(c), v: r2(v), av: r2(av), dp: av ? pct(v, av) : null };
    }).filter((x) => x.dp != null && abs(x.dp) > 25 && abs(x.v - x.av) > 20000).sort((a, b) => abs(b.v - b.av) - abs(a.v - a.av));
    gest.forEach((x) => (x.tok = ref('Stoc ' + x.name, x.v, { kind: 'fapt', f: 'Sold final ' + x.c + '; media ultimelor 3 luni: ' + fmtL(x.av), acc: [x.c], s: series((mm, kk) => (base(kk).rows[x.c] ? base(kk).net(x.c) : 0)) })));
    R.stock = {
      total: ref('Valoarea totală a stocurilor', M.stock, { kind: 'fapt', f: 'Soldurile finale ale conturilor de stocuri 3xx (fără ajustările 39x)', acc: ['3'], s: series((mm) => mm.stock) }),
      d: P ? r2(M.stock - P.stock) : null, rows: stRows, gest, stockG, saleG, stock3G, sale3G,
      blocked: ref('Capital blocat în stocuri (peste media ultimelor 3 luni)', Math.max(0, M.stock - (before(3).length ? sum(before(3), (x) => metrics(x).stock) / before(3).length : M.stock)), { kind: 'calcul', f: 'Stoc curent − media stocurilor din ultimele 3 luni' }),
      hist: hist((mm) => mm.stock), histCA: hist((mm) => mm.ca),
    };

    // ================================================================ 24.8 Activități
    const acts = (ds.activities || []).map((a) => Object.assign({}, a, { pats: String(a.pat || '').split(/[,;\s]+/).filter(Boolean) }));
    const actOwn = (a, c) => a.pats.some((p) => m(c, p));
    const actMatch = (a, c) => actOwn(a, c) || acts.some((ch) => ch.parent === a.id && actOwn(ch, c));
    const actCalc = (a, kk) => {
      const bb = base(kk); if (!bb) return null; metrics(kk);
      let rv = 0, dc = 0, ca = 0;
      Object.keys(bb.mov).forEach((c) => { if (!actMatch(a, c)) return; if (c[0] === '7') { rv += bb.mov[c]; if (/^70/.test(c)) ca += bb.mov[c]; } else if (!isTax(c)) dc += bb.mov[c]; });
      return { rv: r2(rv), dc: r2(dc), cm: r2(rv - dc), ca: r2(ca) };
    };
    const assigned = (c) => acts.some((a) => actOwn(a, c));
    const common = r2(sum(Object.keys(B.mov).filter((c) => c[0] === '6' && !isTax(c) && !assigned(c)), (c) => B.mov[c]));
    const unRev = r2(sum(Object.keys(B.mov).filter((c) => c[0] === '7' && !assigned(c)), (c) => B.mov[c]));
    const keyTot = sum(acts.filter((a) => !a.parent), (a) => +a.key || 0);
    R.act = {
      list: acts.map((a) => {
        const c = actCalc(a, k), p = P ? actCalc(a, kPrev) : null;
        const alloc = a.key != null && a.key !== '' && keyTot > 0 ? r2(common * (+a.key / 100)) : null;
        const pr = alloc != null ? r2(c.cm - alloc) : null;
        const h = keys.filter((x) => x <= k).slice(-6).map((x) => ({ k: x, v: actCalc(a, x).cm }));
        const probs = [];
        if (c.rv > 0 && c.cm < 0) probs.push('Contribuție negativă: cheltuielile directe depășesc veniturile.');
        const mg = c.rv ? (c.cm / c.rv) * 100 : null, pmg = p && p.rv ? (p.cm / p.rv) * 100 : null;
        if (mg != null && pmg != null && mg - pmg < -5) probs.push('Marja a scăzut cu ' + (pmg - mg).toFixed(1) + ' puncte procentuale față de luna precedentă.');
        if (mg != null && pmg != null && mg - pmg > 10) probs.push('Marja a crescut neobișnuit de mult (+' + (mg - pmg).toFixed(1) + ' p.p.). Verificați dacă au fost înregistrate toate costurile, inclusiv descărcarea de gestiune.');
        return Object.assign(a, c, {
          p, alloc, pr, mg, pmg, h, probs, share: M.net ? (c.cm / (sum(acts.filter((x) => !x.parent), (x) => actCalc(x, k).cm) || 1)) * 100 : null,
          tokCa: ref('Cifra de afaceri – ' + a.name, c.ca, { kind: 'calcul', f: 'Doar conturile 70x asociate activității (fără variația stocurilor 711 și producția de imobilizări)', acc: a.pats.concat(acts.filter((x) => x.parent === a.id).flatMap((x) => x.pats)).filter((p) => /^70/.test(p)), s: series((mm, kk) => actCalc(a, kk).ca) }),
          tokRv: ref('Venituri – ' + a.name, c.rv, { kind: 'calcul', f: 'Veniturile din conturile asociate activității: ' + (a.pats.join(', ') || 'subactivitățile sale'), acc: a.pats.concat(acts.filter((x) => x.parent === a.id).flatMap((x) => x.pats)).filter((p) => /^7/.test(p)), s: series((mm, kk) => actCalc(a, kk).rv) }),
          tokDc: ref('Cheltuieli directe – ' + a.name, c.dc, { kind: 'calcul', f: 'Cheltuielile din conturile asociate activității', acc: a.pats.concat(acts.filter((x) => x.parent === a.id).flatMap((x) => x.pats)).filter((p) => /^6/.test(p)), s: series((mm, kk) => actCalc(a, kk).dc) }),
          tokCm: ref('Contribuția activității ' + a.name, c.cm, { kind: 'calcul', f: 'Venituri − cheltuieli directe (înainte de cheltuielile comune)', s: series((mm, kk) => actCalc(a, kk).cm) }),
          tokPr: pr != null ? ref('Profit după repartizare – ' + a.name, pr, { kind: 'estimare', f: 'Contribuție − ' + a.key + '% din cheltuielile comune (cheie de repartizare definită de utilizator)' }) : null,
        });
      }),
      common: ref('Cheltuieli comune nerepartizate', common, { kind: 'fapt', f: 'Cheltuieli din conturi care nu sunt asociate niciunei activități (administrație, amortizare, dobânzi etc.). Nu au fost repartizate arbitrar.', acc: Object.keys(B.mov).filter((c) => c[0] === '6' && !isTax(c) && !assigned(c)) }),
      unRev: ref('Venituri neasociate activităților', unRev, { kind: 'fapt', acc: Object.keys(B.mov).filter((c) => c[0] === '7' && !assigned(c)) }),
      unassigned: Object.keys(B.mov).filter((c) => /^[67]/.test(c) && !assigned(c) && !isTax(c)).sort(),
      keyTot,
    };

    // ================================================================ 24.9 Constatări
    const F = [];
    const lc1 = (t) => String(t).charAt(0).toLowerCase() + String(t).slice(1);
    const find = (o) => F.push(Object.assign({ sev: 2, kind: 'verificare', acc: [], lvl: 1 }, o));
    const P_ = (x) => fmtL(x);
    // erori matematice
    const rowsArr = B.leaves.map((c) => B.rows[c]);
    const tot = (f) => r2(sum(rowsArr, f));
    [['sold inițial', (r) => r.od, (r) => r.oc], ['rulaje curente', (r) => r.rcd, (r) => r.rcc], ['sold final', (r) => r.fd, (r) => r.fc]].forEach(([l, fd, fc]) => {
      const d = r2(tot(fd) - tot(fc));
      R.checks.push({ label: 'Egalitatea debit = credit (' + l + ')', ok: abs(d) < 1, diff: d });
      if (abs(d) >= 1) find({ cat: 'mat', sev: 3, kind: 'fapt', title: 'Balanța nu este echilibrată la ' + l, what: 'Totalul debitor diferă de totalul creditor cu ' + P_(d) + '.', why: 'O balanță corectă are totaluri egale. Diferența indică o eroare de export, conturi lipsă sau o înregistrare incompletă.', value: d, profit: 'Nedeterminat până la corectare.', tax: 'Nedeterminat.', check: 'Exportul balanței și totalurile din programul de contabilitate.', who: 'Contabilul', doc: 'Balanța de verificare generată din nou', q: 'Balanța de verificare pentru ' + monthName(k) + ' are o diferență de ' + P_(d) + ' între totalul debitor și cel creditor la ' + l + '. Puteți verifica și retransmite balanța?' });
    });
    const badRows = rowsArr.filter((r) => abs(r.od - r.oc + r.rcd - r.rcc - (r.fd - r.fc)) > 0.05);
    R.checks.push({ label: 'Sold inițial + rulaje = sold final, pe fiecare cont (' + rowsArr.length + ' conturi)', ok: !badRows.length, diff: badRows.length });
    badRows.slice(0, 5).forEach((r) => find({ cat: 'mat', sev: 3, kind: 'fapt', title: 'Calcul greșit al soldului în contul ' + r.code, what: 'Sold inițial ± rulaje nu dă soldul final raportat (diferență ' + P_(r.od - r.oc + r.rcd - r.rcc - (r.fd - r.fc)) + ').', why: 'Este o eroare matematică certă în balanță.', value: r2(r.od - r.oc + r.rcd - r.rcc - (r.fd - r.fc)), acc: [r.code], profit: /^[67]/.test(r.code) ? 'Poate denatura profitul.' : 'Indirect.', tax: 'Indirect.', check: 'Fișa contului ' + r.code, who: 'Contabilul', doc: 'Fișa contului ' + r.code, q: 'Pentru contul ' + r.code + ' (' + r.name + ') soldul final din balanța ' + monthName(k) + ' nu corespunde cu soldul inițial plus rulajele. Care este explicația?' }));
    const parents = B.codes.filter((c) => !B.isLeaf.has(c));
    parents.forEach((p) => {
      const kids = B.leaves.filter((c) => c.startsWith(p) && c !== p);
      const dd = r2((B.rows[p].fd - B.rows[p].fc) - sum(kids, (c) => B.net(c)));
      if (abs(dd) > 1) find({ cat: 'mat', sev: 3, kind: 'fapt', title: 'Contul sintetic ' + p + ' nu este egal cu suma analiticelor', what: 'Diferență ' + P_(dd) + '.', why: 'Analiticele trebuie să totalizeze contul sintetic.', value: dd, acc: [p], profit: 'Indirect.', tax: 'Indirect.', check: 'Analiticele contului ' + p, who: 'Contabilul', doc: 'Balanța analitică ' + p, q: 'Soldul contului sintetic ' + p + ' nu este egal cu suma analiticelor sale (diferență ' + P_(dd) + ') în ' + monthName(k) + '. Ce analitic lipsește?' });
    });
    // sold anormal
    B.leaves.forEach((c) => {
      const n = B.net(c), s = syn(c);
      if (/^(531|532|541)/.test(s) && n < -0.5) find({ cat: 'mat', sev: 3, kind: 'fapt', title: 'Casa ' + c + ' are sold creditor', what: 'Soldul final este ' + P_(n) + '. O casierie nu poate avea mai puțini bani decât zero.', why: 'Indică plăți înregistrate înaintea încasărilor sau încasări neînregistrate.', value: n, acc: [c], profit: 'Posibil, dacă lipsesc venituri.', tax: 'Posibil risc de venituri nedeclarate.', check: 'Registrul de casă', who: 'Casierul și contabilul', doc: 'Registrul de casă și chitanțele', q: 'Contul de casă ' + c + ' prezintă sold creditor de ' + P_(-n) + ' la finalul lunii ' + monthName(k) + '. Ce operațiuni au generat acest sold?' });
      if (/^3/.test(s) && !/^39/.test(s) && !/^3[0-8]8$/.test(s.slice(0, 3)) && n < -0.5) find({ cat: 'eroare', sev: 3, kind: 'fapt', title: 'Stoc negativ în ' + c, what: name(c) + ' are sold creditor de ' + P_(-n) + '.', why: 'Un stoc nu poate fi negativ: au ieșit bunuri neintrate în gestiune.', value: n, acc: [c], profit: 'Costurile pot fi supraevaluate.', tax: 'Posibil.', check: 'Fișa de magazie', who: 'Gestionarul și contabilul', doc: 'NIR-uri și bonuri de consum', q: 'Contul de stoc ' + c + ' (' + name(c) + ') are sold creditor de ' + P_(-n) + ' în ' + monthName(k) + '. Lipsesc recepții?' });
    });
    R.part.wrongSign.forEach((x) => {
      const isF = x.t.startsWith('Furnizor');
      find({ cat: isF ? 'eroare' : 'neconc', sev: abs(x.v) > 20000 ? 3 : 2, kind: 'fapt', title: (isF ? 'Furnizorul ' : 'Clientul ') + x.name + ' are sold ' + (isF ? 'debitor' : 'creditor'), what: 'Soldul contului ' + x.c + ' este ' + P_(abs(x.v)) + ' pe partea opusă celei obișnuite.', why: isF ? 'Poate fi un avans plătit (ar trebui în 409), o plată dublă sau o factură neînregistrată.' : 'Poate fi un avans încasat (ar trebui în 419), o încasare dublă sau o factură neînregistrată.', value: abs(x.v), acc: [x.c], profit: isF ? 'Dacă există o factură neînregistrată, cheltuielile sunt subevaluate.' : 'Dacă există o factură neemisă, veniturile sunt subevaluate.', tax: isF ? 'TVA deductibilă posibil neînregistrată.' : 'TVA colectată posibil neînregistrată (avansurile încasate generează TVA).', check: 'Fișa partenerului și extrasele de cont', who: 'Contabilul', doc: isF ? 'Factura furnizorului sau contractul pentru avans' : 'Contractul sau comanda pentru avans', tok: x.tok, q: 'Care este motivul pentru care ' + (isF ? 'furnizorul ' : 'clientul ') + x.name + ' (cont ' + x.c + ') prezintă un sold ' + (isF ? 'debitor' : 'creditor') + ' de ' + P_(abs(x.v)) + ' la ' + monthName(k) + '?' });
    });
    // 473, 581, 461 nemodificat, 409
    const s473 = B.fin((c) => syn(c) === '473');
    if (abs(s473) > 0.5) find({ cat: 'doc', sev: 2, kind: 'fapt', title: 'Sumă neclarificată în contul 473', what: 'Contul 473 are sold ' + (s473 < 0 ? 'creditor' : 'debitor') + ' de ' + P_(abs(s473)) + '.', why: 'Contul 473 este temporar și trebuie închis după identificarea operațiunii. Un sold persistent ascunde un venit, o încasare de la client sau o datorie.', value: abs(s473), acc: ['473'], profit: 'Posibil venit neînregistrat.', tax: 'Posibil TVA sau impozit neînregistrat.', check: 'Extrasul de cont și corespondența cu plătitorul', who: 'Contabilul', doc: 'Extrasul de cont și documentul plătitorului', q: 'Din ce operațiuni provine soldul contului 473 în valoare de ' + P_(abs(s473)) + ' la ' + monthName(k) + '?' });
    const s581 = B.fin((c) => syn(c) === '581');
    if (abs(s581) > 0.5) find({ cat: 'eroare', sev: 2, kind: 'fapt', title: 'Viramente interne nefinalizate (581)', what: 'Contul 581 are sold de ' + P_(s581) + ' la final de lună.', why: 'Contul 581 trebuie să fie zero: banii scoși din casă trebuie să apară în bancă. Un sold arată o depunere neînregistrată în extras sau o sumă pe drum.', value: s581, acc: ['581'], profit: 'Fără impact asupra profitului.', tax: 'Fără impact direct.', check: 'Foaia de vărsământ și extrasul băncii', who: 'Casierul și contabilul', doc: 'Foile de vărsământ și extrasul de cont din prima zi a lunii următoare', q: 'Contul 581 (viramente interne) are un sold de ' + P_(s581) + ' la ' + monthName(k) + '. Corespunde unor depuneri de numerar care apar în extrasul lunii următoare?' });
    B.leaves.filter((c) => /^(461|409|542|471)/.test(syn(c))).forEach((c) => {
      const ks = keys.filter((x) => x <= k).slice(-6); let same = 0; const v = B.net(c);
      for (let i = ks.length - 1; i >= 0; i--) { const bb = base(ks[i]); if (bb.rows[c] && abs(bb.net(c) - v) < 1) same++; else break; }
      if (same >= 3 && abs(v) > 100) find({ cat: 'doc', sev: 1, kind: 'fapt', title: 'Sold nemodificat de ' + same + ' luni: ' + name(c), what: 'Contul ' + c + ' are același sold (' + P_(v) + ') de cel puțin ' + same + ' luni.', why: 'Un avans sau o creanță care nu se mișcă poate fi greu de recuperat sau poate fi deja stinsă, dar neînregistrată.', value: abs(v), acc: [c], profit: 'Dacă suma nu mai poate fi recuperată, poate fi necesară o ajustare care reduce profitul.', tax: 'Ajustarea poate fi nedeductibilă fără documente.', check: 'Contractul și corespondența cu partenerul', who: 'Contabilul și administratorul', doc: 'Contract, confirmare de sold', q: 'Soldul contului ' + c + ' (' + name(c) + ') de ' + P_(v) + ' nu s-a modificat din ' + monthName(ks[ks.length - same]) + '. Care este stadiul recuperării sau decontării?' });
    });
    // recurente lipsă / noi / justificare
    R.exp.missing.forEach((x) => find({ cat: 'omis', sev: 2, kind: 'fapt', title: 'Cheltuială recurentă lipsă: ' + x.name, pAdj: -x.avg, what: 'Contul ' + x.c + ' a avut cheltuieli în cel puțin 5 din ultimele 6 luni (în medie ' + P_(x.avg) + '/lună), dar în ' + monthName(k) + ' nu are.', why: 'Poate fi o factură neprimită sau neînregistrată; profitul lunii ar fi supraevaluat.', value: x.avg, acc: [x.c], profit: 'Profitul poate fi supraevaluat cu aproximativ ' + P_(x.avg) + '.', tax: 'Impozitul pe profit poate fi calculat la o bază mai mare.', check: 'Facturile primite și contractul', who: 'Contabilul', doc: 'Factura lunii ' + monthName(k), tok: x.tok, q: 'Cheltuiala recurentă din contul ' + x.c + ' (' + x.name + '), în medie ' + P_(x.avg) + '/lună, nu apare în ' + monthName(k) + '. Factura a fost primită și înregistrată?' }));
    R.exp.justify.forEach((x, i) => i < 6 && find({ cat: 'doc', sev: x.d > thrJ * 5 ? 3 : 2, kind: 'calcul', title: 'Creștere de cheltuială care necesită justificare: ' + x.name, what: 'Contul ' + x.c + ' a crescut cu ' + P_(x.d) + ' (de la ' + P_(x.pv) + ' la ' + P_(x.v) + '), mai repede decât vânzările (' + fp(gCA) + ').', why: 'Creșterea nu se explică prin volumul activității. Poate fi justificată, dar trebuie documentată.', value: x.d, acc: [x.c], profit: 'Reduce profitul lunii cu ' + P_(x.d) + '.', tax: 'Fără documente justificative (contract, situații de lucru), cheltuiala poate fi nedeductibilă.', check: 'Facturile, contractele și dovada prestării', who: 'Contabilul și persoana care a aprobat cheltuiala', doc: 'Contract, factură, raport sau proces-verbal de prestare', tok: x.tok, q: 'Ce operațiuni justifică majorarea cheltuielilor din contul ' + x.c + ' (' + x.name + ') cu ' + P_(x.d) + ' în ' + monthName(k) + ' față de ' + monthName(kPrev) + '?' }));
    // amortizare
    if (P && P.exp.amort > 0) {
      const dA = pct(M.exp.amort, P.exp.amort);
      const gross = (bb) => bb.fin((c) => /^2[0-3]/.test(syn(c)));
      if (dA < -15 && gross(B) >= gross(BP) - 1) find({ cat: 'omis', sev: 3, kind: 'calcul', title: 'Amortizarea a scăzut cu ' + Math.abs(dA).toFixed(0) + '% fără scăderea imobilizărilor', pAdj: -r2(P.exp.amort - M.exp.amort), what: 'Cheltuiala cu amortizarea a fost ' + P_(M.exp.amort) + ', față de ' + P_(P.exp.amort) + ' în luna precedentă, deși valoarea brută a imobilizărilor nu a scăzut.', why: 'Poate lipsi amortizarea unor grupe de mijloace fixe; profitul ar fi supraevaluat.', value: r2(P.exp.amort - M.exp.amort), acc: ['6811', '281'], profit: 'Profitul poate fi supraevaluat cu până la ' + P_(P.exp.amort - M.exp.amort) + '.', tax: 'Amortizarea contabilă și cea fiscală trebuie reconciliate.', check: 'Registrul mijloacelor fixe și calculul amortizării', who: 'Contabilul', doc: 'Registrul mijloacelor fixe și lista de amortizare pe ' + monthName(k), q: 'Care este motivul pentru care cheltuiala cu amortizarea (6811) a scăzut cu ' + Math.abs(dA).toFixed(0) + '% în ' + monthName(k) + ' (de la ' + P_(P.exp.amort) + ' la ' + P_(M.exp.amort) + '), în condițiile în care imobilizările nu au scăzut?' });
    }
    // descărcare de gestiune pe gestiuni
    const pairs = {};
    Object.keys(B.mov).forEach((c) => { if (/^707\./.test(c)) (pairs[c.slice(4)] = pairs[c.slice(4)] || {}).r = c; if (/^607\./.test(c)) (pairs[c.slice(4)] = pairs[c.slice(4)] || {}).e = c; });
    if (BP) Object.keys(BP.mov).forEach((c) => { if (/^607\./.test(c)) (pairs[c.slice(4)] = pairs[c.slice(4)] || {}).e = c; });
    Object.entries(pairs).forEach(([an, p]) => {
      if (!p.r) return;
      const rv = B.mov[p.r] || 0, ex = p.e ? B.mov[p.e] || 0 : 0;
      const hr = before(6).map((x) => { const bb = base(x); const r = bb.mov[p.r] || 0, e = p.e ? bb.mov[p.e] || 0 : 0; return r ? e / r : null; }).filter((x) => x != null);
      const avgR = hr.length ? sum(hr) / hr.length : null;
      const gname = name(p.r).replace(/^Venituri (mărfuri )?[–-]?\s*/i, '');
      if (rv > 1000 && avgR && avgR > 0.2 && ex / rv < avgR * 0.5) {
        const est = r2(rv * avgR - ex);
        find({ cat: 'omis', sev: 3, kind: 'calcul', title: 'Descărcare de gestiune posibil neefectuată: ' + gname, pAdj: -est, what: 'Vânzările gestiunii (' + p.r + ') au fost ' + P_(rv) + ', dar costul mărfurilor vândute (' + (p.e || '607.' + an) + ') este doar ' + P_(ex) + '. În ultimele luni costul a reprezentat în medie ' + (avgR * 100).toFixed(0) + '% din vânzări.', why: 'Fără descărcarea de gestiune, stocul rămâne umflat, iar profitul este supraevaluat.', value: est, acc: [p.r, p.e || '607', '371.' + an], profit: 'Profit supraevaluat cu aproximativ ' + P_(est) + ' (estimare la marja medie istorică).', tax: 'Impozitul pe profit ar fi calculat la o bază supraevaluată.', check: 'Nota de descărcare a gestiunii și raportul de gestiune', who: 'Gestionarul și contabilul', doc: 'Raportul de gestiune și nota de descărcare pentru ' + monthName(k), q: 'A fost efectuată integral descărcarea de gestiune aferentă gestiunii ' + gname + ' pentru ' + monthName(k) + '? Vânzările sunt de ' + P_(rv) + ', iar costul mărfurilor (' + (p.e || '607.' + an) + ') este de ' + P_(ex) + '.' });
      }
    });
    // TVA neregularizat
    const t26 = B.fin((c) => syn(c) === '4426'), t27 = B.fin((c) => syn(c) === '4427');
    if (abs(t26) > 1 || abs(t27) > 1) find({ cat: 'omis', sev: 2, kind: 'fapt', title: 'TVA neregularizată la final de lună', what: 'Conturile 4426 (' + P_(t26) + ') și/sau 4427 (' + P_(-t27) + ') nu sunt închise prin 4423/4424.', why: 'Lunar (sau trimestrial), TVA colectată și deductibilă se compensează. Soldurile rămase pot indica un decont neînregistrat.', value: r2(abs(t26) + abs(t27)), acc: ['4426', '4427', '4423', '4424'], profit: 'Fără impact asupra profitului.', tax: 'Posibilă diferență față de decontul de TVA (D300).', check: 'Decontul de TVA', who: 'Contabilul', doc: 'Decontul de TVA (D300) pentru ' + monthName(k), q: 'Conturile de TVA 4426/4427 au solduri la ' + monthName(k) + '. Perioada fiscală de TVA este trimestrială sau regularizarea nu a fost înregistrată?' });
    // CAM
    const s641 = M.exp.sal ? sum(leafMov((c) => m(c, '641')), (c) => B.mov[c]) : 0, s646 = sum(leafMov((c) => m(c, '646')), (c) => B.mov[c]);
    if (s641 > 0 && abs(s646 / s641 - 0.0225) > 0.002) find({ cat: 'eroare', sev: 1, kind: 'ipoteza', title: 'Contribuția asiguratorie pentru muncă diferă de 2,25%', what: 'CAM (646) reprezintă ' + ((s646 / s641) * 100).toFixed(2) + '% din salariile brute (641).', why: 'Cota generală este 2,25%. Diferențele pot fi justificate (scutiri, indemnizații, regularizări) sau pot fi erori.', value: r2(s641 * 0.0225 - s646), acc: ['641', '646'], profit: 'Impact mic.', tax: 'Posibilă diferență în D112.', check: 'Statul de salarii și declarația D112', who: 'Responsabilul salarizare', doc: 'D112 pentru ' + monthName(k), q: 'Contribuția asiguratorie pentru muncă (646) reprezintă ' + ((s646 / s641) * 100).toFixed(2) + '% din salariile brute în ' + monthName(k) + '. Care este explicația diferenței față de 2,25%?' });
    // protocol
    const ytdKs = keys.filter((x) => x.slice(0, 4) === k.slice(0, 4) && x <= k);
    const ytd = (fn) => sum(ytdKs, (x) => fn(metrics(x)));
    const protY = ytd((mm) => mm.exp.prot), baseP = ytd((mm) => mm.pbt) + protY;
    if (protY > 0 && baseP > 0 && protY > baseP * 0.02) find({ cat: 'fiscal', sev: 2, kind: 'estimare', title: 'Cheltuielile de protocol depășesc limita deductibilă', what: 'Cheltuielile de protocol cumulate în ' + k.slice(0, 4) + ' sunt ' + P_(protY) + ', față de o limită estimată de ' + P_(baseP * 0.02) + ' (2% din profitul contabil înainte de impozit, la care se adaugă protocolul).', why: 'Codul fiscal limitează deducerea cheltuielilor de protocol. Partea peste limită se adaugă la profitul impozabil.', value: r2(protY - baseP * 0.02), acc: ['6231'], profit: 'Fără impact asupra profitului contabil.', tax: 'Impozit suplimentar estimat: ' + P_((protY - baseP * 0.02) * 0.16) + ' (16% din suma nedeductibilă). Calculul exact depinde de veniturile neimpozabile și de alte ajustări fiscale.', check: 'Calculul fiscal trimestrial', who: 'Contabilul', doc: 'Registrul de evidență fiscală', q: 'Cheltuielile de protocol cumulate în ' + k.slice(0, 4) + ' (' + P_(protY) + ' în contul 6231) depășesc limita deductibilă estimată de ' + P_(baseP * 0.02) + '. Au fost tratate ca nedeductibile în calculul impozitului pe profit?' });
    // numerar mare în casă
    B.leaves.filter((c) => /^531/.test(syn(c))).forEach((c) => {
      const v = B.net(c), av = before(6).map((x) => (base(x).rows[c] ? base(x).net(c) : 0));
      const a = av.length ? sum(av) / av.length : 0;
      if (v > 50000 && a > 0 && v > a * 3) find({ cat: 'anom', sev: 2, kind: 'fapt', title: 'Numerar neobișnuit de mare în casierie: ' + name(c), what: 'Soldul la final de lună este ' + P_(v) + ', de ' + (v / a).toFixed(1) + ' ori media ultimelor luni (' + P_(a) + ').', why: 'Numerarul nedepus crește riscul de pierdere și poate indica o depunere neînregistrată.', value: v, acc: [c], profit: 'Fără impact.', tax: 'Verificați respectarea plafoanelor legale de încasări și plăți în numerar.', check: 'Registrul de casă și foile de vărsământ', who: 'Casierul gestiunii', doc: 'Registrul de casă pentru ultimele zile ale lunii', q: 'Contul ' + c + ' (' + name(c) + ') are un sold de ' + P_(v) + ' la ' + monthName(k) + ', mult peste media obișnuită. Au fost efectuate depunerile de numerar la bancă?' });
    });
    // duplicate în jurnal; jurnal vs balanță
    if (B.jrn) {
      const seen = {};
      B.jrn.forEach((e) => {
        if (e.cl || !e.dn || !e.p) return;
        const key = [e.d, e.c, e.dn, e.p, e.v].join('|');
        (seen[key] = seen[key] || []).push(e);
      });
      Object.values(seen).filter((a) => a.length > 1 && /^6/.test(a[0].d)).forEach((a) => {
        const e = a[0];
        find({ cat: 'neconc', sev: 3, kind: 'fapt', lvl: 3, title: 'Document înregistrat de ' + a.length + ' ori: ' + e.dn, pAdj: r2(e.v * (a.length - 1)), what: 'Factura ' + e.dn + ' de la ' + e.p + ', în valoare de ' + P_(e.v) + ', apare de ' + a.length + ' ori în registrul-jurnal (' + e.d + ' = ' + e.c + ').', why: 'Dubla înregistrare umflă cheltuielile și datoria către furnizor.', value: r2(e.v * (a.length - 1)), acc: [e.d, e.c], profit: 'Profit subevaluat cu ' + P_(e.v * (a.length - 1)) + '.', tax: 'TVA deductibilă posibil dublată, ceea ce reprezintă un risc la control.', check: 'Fișa furnizorului și factura originală', who: 'Contabilul', doc: 'Factura ' + e.dn, jid: a.map((x) => x.id), q: 'Factura ' + e.dn + ' de la ' + e.p + ' (' + P_(e.v) + ') apare înregistrată de ' + a.length + ' ori în ' + monthName(k) + ' în contul ' + e.d + '. Este o dublă înregistrare?' });
      });
      // rulaje jurnal vs balanță
      const jm = {};
      B.jrn.forEach((e) => { (jm[e.d] = jm[e.d] || [0, 0])[0] += e.v; (jm[e.c] = jm[e.c] || [0, 0])[1] += e.v; });
      let bad = 0;
      Object.keys(jm).forEach((c) => { const r = B.rows[c]; if (!r) return; if (abs(r.rcd - jm[c][0]) > 1 || abs(r.rcc - jm[c][1]) > 1) { bad++; if (bad <= 3) find({ cat: 'neconc', sev: 2, kind: 'fapt', lvl: 3, title: 'Rulajele contului ' + c + ' diferă între jurnal și balanță', what: 'Jurnal: D ' + P_(jm[c][0]) + ' / C ' + P_(jm[c][1]) + '; balanță: D ' + P_(r.rcd) + ' / C ' + P_(r.rcc) + '.', why: 'Registrul-jurnal și balanța trebuie să provină din aceleași înregistrări.', value: r2(abs(r.rcd - jm[c][0]) + abs(r.rcc - jm[c][1])), acc: [c], profit: 'Posibil.', tax: 'Posibil.', check: 'Perioada exportului și filtrele aplicate', who: 'Contabilul', doc: 'Fișa contului ' + c, q: 'Rulajele contului ' + c + ' din registrul-jurnal nu corespund cu balanța pentru ' + monthName(k) + '. Exporturile au fost făcute pentru aceeași perioadă?' }); } });
      R.checks.push({ label: 'Concordanța rulajelor din registrul-jurnal cu balanța', ok: !bad, diff: bad });
    }
    // închidere 121
    const r121 = B.rows['121'];
    const allClosed = B.leaves.filter((c) => /^[67]/.test(c)).every((c) => abs(B.net(c)) < 0.01);
    if (r121 && allClosed && !B.jrn) {
      const d121 = r2(-(r121.fd - r121.fc) + (r121.od - r121.oc));
      // în ianuarie, rezultatul anului precedent se mută din 121 în 117: acea sumă nu face parte din profitul lunii
      const jan = k.slice(5) === '01';
      const t117 = jan ? r2(sum(B.leaves.filter((c) => /^117/.test(c)), (c) => B.rows[c].rcc - B.rows[c].rcd)) : 0;
      const dd = r2(d121 + t117 - M.net);
      const tr = jan && t117 ? 'S-a ținut cont de reportarea rezultatului anului precedent în contul 117 (' + P_(t117) + ').' : '';
      R.checks.push({ label: 'Variația contului 121 = profitul calculat din conturile de venituri și cheltuieli', ok: abs(dd) < 1, diff: dd, note: tr });
      const rest = jan ? r2(-(r121.od - r121.oc) - t117) : 0;
      if (jan && abs(rest) >= 1) find({ cat: 'omis', sev: 2, kind: 'calcul', title: 'Rezultatul anului precedent nu a fost reportat integral în 117', what: 'La începutul lunii contul 121 avea ' + (rest > 0 ? 'un profit' : 'o pierdere') + ' de ' + P_(Math.abs(-(r121.od - r121.oc))) + ' din anul precedent, iar în 117 au fost reportați ' + P_(t117) + '. Diferența de ' + P_(rest) + ' a rămas în 121, împreună cu rezultatul lunii.', why: 'După închiderea anului, rezultatul trebuie mutat integral în 117 (sau repartizat la rezerve). Altfel, contul 121 amestecă rezultatul anului trecut cu cel al anului curent.', value: rest, acc: ['121', '117', '129'], profit: 'Profitul lunii calculat din venituri și cheltuieli nu este afectat; soldul contului 121 nu mai arată doar rezultatul anului curent.', tax: 'Fără impact direct.', check: 'Nota contabilă de reportare a rezultatului și repartizarea profitului', who: 'Contabilul', doc: 'Hotărârea AGA de repartizare a profitului și nota contabilă 121 = 117', q: 'În ' + monthName(k) + ' au fost reportați în 117 doar ' + P_(t117) + ' din rezultatul anului precedent de ' + P_(-(r121.od - r121.oc)) + '. Unde a fost înregistrată diferența de ' + P_(rest) + '?' });
    }
    // stocuri vs vânzări
    if (stockG != null && saleG != null && stockG - saleG > 10 && M.stock - P.stock > 50000) find({ cat: 'anom', sev: 2, kind: 'calcul', title: 'Stocurile cresc mult mai repede decât vânzările', what: 'Stocurile au crescut cu ' + fp(stockG) + ' (' + P_(M.stock - P.stock) + '), iar vânzările cu ' + fp(saleG) + '.', why: 'Banii se blochează în stocuri, iar stocurile vechi riscă să expire (în special produsele lactate). Poate indica și o descărcare de gestiune lipsă.', value: r2(M.stock - P.stock), acc: ['3'], profit: 'Un stoc umflat poate ascunde costuri neînregistrate.', tax: 'Pierderile din expirare sunt deductibile doar cu documente de casare.', check: 'Situația stocurilor pe gestiuni și vechimea lor', who: 'Gestionarii și directorul de producție', doc: 'Listele de inventar și raportul de vechime a stocurilor', q: 'Stocurile au crescut cu ' + P_(M.stock - P.stock) + ' (' + fp(stockG) + ') în ' + monthName(k) + ', în timp ce vânzările au variat cu ' + fp(saleG) + '. Care sunt gestiunile și produsele cu creșteri?' });
    if (M.rev.stoc > 0.04 * M.ca && M.rev.stoc > 50000) find({ cat: 'anom', sev: 1, kind: 'calcul', title: 'Profitul include producție nevândută', what: 'Variația stocurilor de produse (711) adaugă ' + P_(M.rev.stoc) + ' la venituri.', why: 'Producția stocată crește profitul contabil, dar nu aduce bani până la vânzare.', value: M.rev.stoc, acc: ['711', '345'], profit: 'Profitul conține ' + P_(M.rev.stoc) + ' încă nerealizați.', tax: 'Fără impact direct.', check: 'Raportul de producție și costul standard', who: 'Directorul de producție și contabilul', doc: 'Raportul de producție și fișa de calcul a costului', q: 'Contul 711 are un sold creditor de ' + P_(M.rev.stoc) + ' în ' + monthName(k) + '. Producția stocată corespunde unei creșteri reale a stocului de produse finite și cu ce cost unitar a fost evaluată?' });
    // creanțe
    if (R.part.odCl && R.part.odCl.length) {
      const o = R.part.odCl[0];
      if (o.v > 100000) find({ cat: 'anom', sev: o.v > 500000 || o.x.b90p + o.x.b90 > 50000 ? 3 : 2, kind: 'calcul', lvl: 3, title: 'Creanțe restante mari: ' + o.name, what: 'Clientul are facturi neîncasate cu scadența depășită de ' + P_(o.v) + ' (peste 60 de zile: ' + P_(o.x.b90 + o.x.b90p) + ').', why: 'Întârzierile cresc necesarul de finanțare și riscul de neîncasare.', value: o.v, acc: [o.c], profit: 'Dacă creanța devine incertă, poate fi necesară o ajustare care reduce profitul.', tax: 'Ajustările pentru creanțe incerte sunt deductibile doar în anumite condiții.', check: 'Corespondența cu clientul și confirmarea soldului', who: 'Departamentul comercial', doc: 'Confirmarea de sold și scadențarul', tok: o.tok, q: 'Clientul ' + o.name + ' (' + o.c + ') are facturi restante de ' + P_(o.v) + ' la ' + monthName(k) + '. Ce demersuri de încasare au fost făcute și există litigii?' });
    }
    if (R.part.top1 != null && R.part.top1 > 30 && clPos[0]) find({ cat: 'anom', sev: 1, kind: 'calcul', title: 'Concentrare ridicată a creanțelor', what: 'Cel mai mare client (' + clPos[0].name + ') reprezintă ' + R.part.top1.toFixed(0) + '% din creanțe; primii 5 reprezintă ' + (R.part.top5 || 0).toFixed(0) + '%.', why: 'Dependența de un singur client crește riscul: o întârziere a lui afectează direct lichiditatea.', value: clPos[0].v, acc: [clPos[0].c], profit: 'Indirect.', tax: 'Fără impact.', check: 'Limitele de credit pe client', who: 'Administratorul și departamentul comercial', doc: 'Contractele cu principalii clienți', tok: clPos[0].tok, q: null });
    if (dso && dsoP && dso - dsoP > 5) find({ cat: 'anom', sev: 2, kind: 'estimare', title: 'Clienții plătesc mai încet', what: 'Durata medie de încasare a crescut de la ' + Math.round(dsoP) + ' la ' + Math.round(dso) + ' zile.', why: 'Fiecare zi în plus blochează bani în creanțe.', value: r2(billed3 / 30 * (dso - dsoP)), acc: ['411'], profit: 'Fără impact direct.', tax: 'Fără impact.', check: 'Scadențarul clienților', who: 'Departamentul comercial', doc: 'Scadențarul clienților', q: null });
    // 691 lipsă la trimestru
    if (+k.slice(5) % 3 === 0 && M.pbt > 0 && M.tax === 0 && !before(12).some((x) => metrics(x).exp.it === 0 && +x.slice(5) % 3 === 0 && metrics(x).pbt > 0)) find({ cat: 'omis', sev: 2, kind: 'ipoteza', title: 'Impozitul pe profit nu este înregistrat la sfârșit de trimestru', pAdj: -r2(M.pbt * 0.16), what: 'Luna ' + monthName(k) + ' încheie un trimestru, are profit înainte de impozitare, dar contul 691 este zero.', why: 'La plătitorii de impozit pe profit, impozitul se calculează trimestrial.', value: r2(M.pbt * 0.16), acc: ['691', '441'], profit: 'Profit net supraevaluat cu aproximativ ' + P_(M.pbt * 0.16) + '.', tax: 'Risc de nedeclarare (D100/D101).', check: 'Calculul impozitului', who: 'Contabilul', doc: 'Declarația D100', q: 'Pentru trimestrul încheiat la ' + monthName(k) + ' nu există cheltuială cu impozitul pe profit (691). Societatea este plătitoare de impozit pe profit sau pe venit?' });
    // cheltuieli noi mari
    R.exp.fresh.filter((x) => x.v > thrJ).slice(0, 3).forEach((x) => find({ cat: 'doc', sev: 2, kind: 'fapt', title: 'Cheltuială nouă: ' + x.name, what: 'Contul ' + x.c + ' are ' + P_(x.v) + ' în ' + monthName(k) + ' și nu a avut mișcări în ultimele 6 luni.', why: 'O cheltuială nouă trebuie înțeleasă: este o decizie nouă, o reclasificare sau o eroare de cont?', value: x.v, acc: [x.c], profit: 'Reduce profitul cu ' + P_(x.v) + '.', tax: 'Deductibilitatea depinde de documentele justificative.', check: 'Factura și contractul', who: 'Contabilul', doc: 'Factura și contractul', tok: x.tok, q: 'Ce reprezintă cheltuiala nouă de ' + P_(x.v) + ' înregistrată în contul ' + x.c + ' (' + x.name + ') în ' + monthName(k) + '?' }));
    // nivel
    if (B.level < 3) find({ cat: 'doc', sev: 1, kind: 'fapt', title: 'Analiză limitată la Nivelul ' + B.level, what: B.level === 1 ? 'A fost importată doar balanța sintetică.' : 'A fost importată balanța analitică, fără registrul-jurnal.', why: 'Fără registrul-jurnal nu se pot verifica documentele, dublurile, restanțele pe facturi și plățile efective exacte.', value: null, profit: '—', tax: '—', check: 'Exportul registrului-jurnal', who: 'Contabilul', doc: 'Registrul-jurnal pe ' + monthName(k) + (B.level === 1 ? ' și balanța analitică' : ''), q: 'Ne puteți transmite registrul-jurnal' + (B.level === 1 ? ' și balanța analitică' : '') + ' pentru ' + monthName(k) + ' (export CSV sau Excel)?' });
    for (let i = F.length - 1; i >= 0; i--) if (F[i].title.startsWith('Cheltuială recurentă lipsă') && F.some((g) => g.title.startsWith('Descărcare') && g.acc.includes(F[i].acc[0]))) F.splice(i, 1);
    const CATS = { mat: 'Erori matematice certe', neconc: 'Neconcordanțe între documente', eroare: 'Posibile erori contabile', omis: 'Posibile omisiuni', fiscal: 'Riscuri fiscale', anom: 'Anomalii financiare', doc: 'Situații care necesită documente suplimentare' };
    F.forEach((f, i) => { f.id = 'f' + (i + 1); if (!f.tok && f.value != null) f.tok = ref(f.title, f.value, { kind: f.kind, f: f.what, acc: f.acc, profit: f.profit, taxImp: f.tax, check: f.check, jid: f.jid }); });
    F.sort((a, b) => b.sev - a.sev || (b.value || 0) - (a.value || 0));
    R.findings = F; R.CATS = CATS;

    // ================================================================ 24.10 Întrebări
    R.questions = F.filter((f) => f.q).map((f) => ({ id: 'q-' + k + '-' + f.id, fid: f.id, t: f.q, sev: f.sev, acc: f.acc, v: f.value }));

    // ================================================================ 24.11 Recomandări
    const RC = [];
    const rec = (o) => RC.push(Object.assign({ cert: 'medie' }, o));
    F.filter((f) => f.sev === 3).slice(0, 4).forEach((f) => rec({ grp: 'Acțiuni urgente', t: 'Clarificați: ' + lc1(f.title), why: f.why, pr: 'Ridicată', data: f.what, impact: f.profit, cert: f.kind === 'fapt' ? 'ridicată' : 'medie', term: '5 zile lucrătoare', kpi: 'Constatarea închisă în raportul lunii următoare', fid: f.id }));
    F.filter((f) => ['mat', 'eroare', 'omis', 'neconc'].includes(f.cat) && f.sev < 3).slice(0, 4).forEach((f) => rec({ grp: 'Verificări contabile', t: f.check + ' – ' + lc1(f.title), why: f.why, pr: 'Medie', data: f.what, impact: f.profit, cert: f.kind === 'fapt' ? 'ridicată' : 'medie', term: 'Înainte de închiderea lunii următoare', kpi: 'Sold corectat / document primit', fid: f.id }));
    if (dCash != null && dCash < 0 && M.net > 0) rec({ grp: 'Îmbunătățirea lichidității', t: 'Urmăriți săptămânal disponibilul și plățile mari', why: 'Profitul nu s-a transformat în bani: disponibilul a scăzut cu ' + P_(-dCash) + '.', pr: 'Ridicată', data: 'Profit net ' + P_(M.net) + '; variația disponibilului ' + P_(dCash), impact: 'Evitarea lipsei de lichidități', cert: 'ridicată', term: 'Imediat', kpi: 'Disponibil la final de săptămână' });
    if (dso && dpo && dso > dpo + 10) rec({ grp: 'Îmbunătățirea lichidității', t: 'Reduceți decalajul dintre încasări (' + Math.round(dso) + ' zile) și plăți (' + Math.round(dpo) + ' zile)', why: 'Societatea finanțează clienții.', pr: 'Medie', data: 'Creanțe ' + P_(M.recv) + '; facturare medie lunară ' + P_(billed3), impact: 'Fiecare zi câștigată eliberează aproximativ ' + P_(billed3 / 30), cert: 'medie', term: '30–60 zile', kpi: 'Durata medie de încasare' });
    R.exp.justify.slice(0, 3).forEach((x) => rec({ grp: 'Reducerea cheltuielilor', t: 'Analizați necesitatea creșterii: ' + x.name, why: 'Creștere de ' + P_(x.d) + ' fără o creștere corespunzătoare a vânzărilor.', pr: 'Medie', data: P_(x.pv) + ' → ' + P_(x.v), impact: 'Până la ' + P_(x.d) + '/lună', cert: 'scăzută – necesită confirmarea cauzei', term: '30 zile', kpi: 'Cheltuiala lunară în contul ' + x.c }));
    if (stockG != null && saleG != null && stockG - saleG > 10) rec({ grp: 'Optimizarea stocurilor', t: 'Reduceți stocurile care cresc mai repede decât vânzările', why: 'Stocurile au crescut cu ' + fp(stockG) + ', iar vânzările cu ' + fp(saleG) + '.', pr: 'Medie', data: 'Stoc total ' + P_(M.stock), impact: 'Eliberarea a până la ' + P_(M.stock - P.stock) + ' blocați în stoc', cert: 'medie', term: '30 zile', kpi: 'Durata de stocare pe gestiune' });
    gest.slice(0, 2).forEach((x) => rec({ grp: 'Optimizarea stocurilor', t: 'Verificați gestiunea ' + x.name, why: 'Stoc ' + P_(x.v) + ', față de media de ' + P_(x.av) + ' (' + fp(x.dp) + ').', pr: 'Medie', data: 'Cont ' + x.c, impact: 'Capital blocat ' + P_(x.v - x.av), cert: 'ridicată pentru variație, necunoscută pentru cauză', term: '15 zile', kpi: 'Sold ' + x.c }));
    (R.part.odCl || []).slice(0, 3).forEach((x) => rec({ grp: 'Recuperarea creanțelor', t: 'Plan de încasare pentru ' + x.name, why: 'Facturi restante de ' + P_(x.v) + '.', pr: x.v > 200000 ? 'Ridicată' : 'Medie', data: 'Peste 60 zile: ' + P_(x.x.b90 + x.x.b90p), impact: 'Încasare potențială de ' + P_(x.v), cert: 'ridicată', term: '15 zile', kpi: 'Sold restant ' + x.c }));
    if (!R.part.odCl && R.part.upCl.length) R.part.upCl.slice(0, 2).forEach((x) => rec({ grp: 'Recuperarea creanțelor', t: 'Urmăriți soldul clientului ' + x.name, why: 'Soldul a crescut cu ' + P_(x.d) + '.', pr: 'Medie', data: P_(x.pv) + ' → ' + P_(x.v), impact: 'Până la ' + P_(x.d), cert: 'medie', term: '15 zile', kpi: 'Sold ' + x.c }));
    R.act.list.filter((a) => a.probs.length && !a.parent).concat(R.act.list.filter((a) => a.parent && a.probs.length)).slice(0, 3).forEach((a) => rec({ grp: 'Îmbunătățirea profitabilității', t: 'Analizați activitatea ' + a.name, why: a.probs.join(' '), pr: 'Medie', data: 'Venituri ' + P_(a.rv) + '; contribuție ' + P_(a.cm), impact: 'Depinde de cauză', cert: 'medie', term: '30 zile', kpi: 'Marja de contribuție a activității' }));
    F.filter((f) => f.cat === 'fiscal').forEach((f) => rec({ grp: 'Monitorizarea riscurilor', t: f.title, why: f.why, pr: 'Medie', data: f.what, impact: f.tax, cert: 'medie (estimare)', term: 'La următorul calcul fiscal', kpi: 'Sumă nedeductibilă cumulată', fid: f.id }));
    if (R.part.top1 > 30) rec({ grp: 'Monitorizarea riscurilor', t: 'Stabiliți limite de credit pentru clienții mari', why: 'Primul client reprezintă ' + R.part.top1.toFixed(0) + '% din creanțe.', pr: 'Scăzută', data: 'HHI ' + Math.round(R.part.hhi), impact: 'Reducerea riscului de concentrare', cert: 'medie', term: '60 zile', kpi: 'Ponderea primului client în creanțe' });
    if (!R.act.keyTot) rec({ grp: 'Decizii care necesită informații suplimentare', t: 'Definiți chei de repartizare pentru cheltuielile comune', why: 'Cheltuielile comune (' + P_(common) + ') nu sunt repartizate pe activități, deci profitul complet pe activitate nu poate fi calculat.', pr: 'Scăzută', data: 'Cheltuieli comune ' + P_(common), impact: 'Decizii corecte despre activitățile nerentabile', cert: '—', term: 'Când este disponibilă', kpi: 'Profit pe activitate după repartizare' });
    if (B.level < 3) rec({ grp: 'Decizii care necesită informații suplimentare', t: 'Importați registrul-jurnal', why: 'Permite verificarea documentelor, a restanțelor și a plăților exacte.', pr: 'Medie', data: 'Nivel curent: ' + B.level, impact: 'Analiză completă (Nivel 3)', cert: '—', term: 'La următorul import', kpi: 'Nivelul de verificare' });
    R.recs = RC;
    R.recGroups = ['Acțiuni urgente', 'Verificări contabile', 'Îmbunătățirea lichidității', 'Reducerea cheltuielilor', 'Optimizarea stocurilor', 'Recuperarea creanțelor', 'Îmbunătățirea profitabilității', 'Monitorizarea riscurilor', 'Decizii care necesită informații suplimentare'];

    // ================================================================ 24.12 Lecții
    R.lessons = EL.lessons(B, k, opts.studied || [], name);

    // ================================================================ Rezumat: schimbări și probleme
    const ch = [];
    if (R.bridge) R.bridge.items.slice(0, 4).forEach((x) => ch.push({ kind: 'calcul', t: x.label.replace(/:\s*$/, '') + ' — efect asupra profitului ' + x.tok + '.' }));
    if (R.stock.d && abs(R.stock.d) > Math.max(50000, 0.1 * (P ? P.stock : 0))) ch.push({ kind: 'fapt', t: 'Stocurile s-au modificat cu ' + ref('Variația stocurilor', R.stock.d, { f: 'Stoc final − stoc inițial', acc: ['3'] }) + '.' });
    if (P && abs(M.recv - P.recv) > 0.05 * P.recv) ch.push({ kind: 'fapt', t: 'Creanțele clienților s-au modificat cu ' + ref('Variația creanțelor', M.recv - P.recv, { f: 'Creanțe finale − creanțe inițiale', acc: ['411'] }) + '.' });
    R.changes = ch;
    R.problems = F.filter((f) => f.sev >= 2).slice(0, 5);
    const adjF = F.filter((f) => f.pAdj && !(f.title.startsWith('Cheltuială recurentă lipsă') && F.some((g) => g.title.startsWith('Descărcare') && g.acc.includes(f.acc[0]))));
    const pAdj = r2(sum(adjF, (f) => f.pAdj));
    if (abs(pAdj) > 0.01 * Math.max(1, abs(M.net))) {
      R.pAdj = ref('Ajustare potențială a profitului din constatări', pAdj, { kind: 'estimare', f: adjF.map((f) => f.title + ': ' + fmtL(f.pAdj)).join('; '), acc: [...new Set(adjF.flatMap((f) => f.acc))] });
      R.narrative.push({ kind: 'estimare', t: 'Atenție: constatările din secțiunea „Ce greșeli au fost identificate?” arată că profitul raportat poate fi ' + (pAdj < 0 ? 'supraevaluat' : 'subevaluat') + ' cu aproximativ ' + ref('Ajustare potențială a profitului', abs(pAdj), { kind: 'estimare', f: adjF.map((f) => f.title + ': ' + fmtL(f.pAdj)).join('; ') }) + '. Profitul estimat după corecții ar fi ' + ref('Profit net estimat după corecții', M.net + pAdj, { kind: 'estimare', f: 'Profit net raportat + ajustările estimate din constatări' }) + '. Concluzia „lună ' + verdict + '” trebuie confirmată după clarificări.' });
    }
    R.priority = R.questions.slice(0, 3);
    R.headline = (() => {
      if (!P) return 'Raportul pentru ' + monthName(k);
      const s = M.ca >= P.ca ? 'Vânzări în creștere' : 'Vânzări în scădere';
      const p = M.net >= P.net ? 'profit în creștere' : 'profit în scădere';
      const c = dCash != null ? (dCash >= 0 ? 'bani în creștere' : 'bani în scădere') : '';
      return s + ', ' + p + (c ? ', ' + c : '');
    })();
    R.hist = hist((mm) => ({ ca: mm.ca, net: mm.net, cash: mm.cash }), 13);
    R.summary = { ca: M.ca, net: M.net, cash: M.cash, recv: M.recv, pay: M.payAll, exp: r2(M.expTot + M.tax), ebitda: M.ebitda, stock: M.stock, nF: F.length, nF3: F.filter((f) => f.sev === 3).length };
    return R;
  };

  // ------------------------------------------------------------------ Lecții contabile
  const LT = [
    { id: 'vanzare', test: (d, c) => /^411/.test(d) && /^70/.test(c), title: 'Vânzarea pe factură', op: 'Societatea a vândut bunuri sau servicii unui client și a emis o factură. Clientul va plăti mai târziu.', why: '4111 „Clienți” arată că avem de primit bani; contul 70x arată venitul câștigat.', profit: 'Crește profitul cu valoarea fără TVA.', cash: 'Nu aduce bani acum. Banii vin la încasare (5121 = 4111).', miss: 'Venitul și creanța ar fi subevaluate, iar TVA colectată ar lipsi din decont (risc fiscal).', err: 'Confuzia dintre data facturii și data livrării; înregistrarea TVA la o cotă greșită; venituri înregistrate în contul de mărfuri (707) în loc de produse (701).' },
    { id: 'incasare', test: (d, c) => /^512/.test(d) && /^411/.test(c), title: 'Încasarea de la client', op: 'Clientul a plătit o factură emisă anterior.', why: '5121 crește (avem bani în bancă), 4111 scade (clientul nu mai datorează).', profit: 'Nu influențează profitul: venitul a fost recunoscut la facturare.', cash: 'Crește disponibilul bancar.', miss: 'Clientul ar figura în continuare ca datornic, iar banii din bancă nu s-ar regăsi în contabilitate.', err: 'Alocarea încasării pe alt client; încasări neidentificate lăsate mult timp în 473.' },
    { id: 'z', test: (d, c) => /^531/.test(d) && /^70/.test(c), title: 'Vânzarea cu amănuntul (raport Z)', op: 'Magazinul sau stația a vândut cu numerar sau card, iar casa de marcat a emis raportul Z.', why: '531x „Casa” primește banii; 707 înregistrează venitul din mărfuri.', profit: 'Crește profitul cu marja dintre preț și costul mărfii (costul apare la descărcarea de gestiune).', cash: 'Crește numerarul din casierie imediat.', miss: 'Venituri nedeclarate: risc fiscal major.', err: 'Plățile cu cardul înregistrate ca numerar; lipsa descărcării de gestiune pentru mărfurile vândute.' },
    { id: 'descarcare', test: (d, c) => /^607/.test(d) && /^371/.test(c), title: 'Descărcarea de gestiune', op: 'Mărfurile vândute sunt scoase din stoc la costul de achiziție.', why: '607 este costul mărfurilor vândute; 371 scade pentru că marfa nu mai este în magazin.', profit: 'Reduce profitul cu costul mărfurilor vândute.', cash: 'Nu influențează banii: marfa fusese deja cumpărată.', miss: 'Profitul ar fi supraevaluat, iar stocul scriptic ar fi mai mare decât cel faptic.', err: 'Descărcare la preț de vânzare în loc de cost; omiterea unei gestiuni; neînregistrarea adaosului comercial.' },
    { id: 'achizitie', test: (d, c) => /^(371|301|302|381)/.test(d) && /^401/.test(c), title: 'Achiziția de stocuri', op: 'S-au cumpărat mărfuri sau materii prime pe factură.', why: 'Contul de stoc (3xx) crește; 401 „Furnizori” arată datoria.', profit: 'Nu influențează profitul la cumpărare. Devine cheltuială la consum sau la vânzare.', cash: 'Nu scoate bani până la plată.', miss: 'Stocul și datoria ar fi subevaluate; o vânzare ulterioară ar duce la stoc negativ.', err: 'Înregistrarea directă pe cheltuială a stocurilor; recepția (NIR) fără factură.' },
    { id: 'consum', test: (d, c) => /^60[1-8]/.test(d) && /^3/.test(c), title: 'Consumul de materii prime și materiale', op: 'Materiile prime și ambalajele au fost date în consum pentru producție.', why: 'Contul de cheltuială (60x) crește; stocul (3xx) scade.', profit: 'Reduce profitul.', cash: 'Fără impact asupra banilor.', miss: 'Profit supraevaluat, stoc scriptic umflat.', err: 'Consumuri fără bon de consum; norme de consum nereactualizate.' },
    { id: 'productie', test: (d, c) => /^345/.test(d) && /^711/.test(c), title: 'Obținerea produselor finite', op: 'Fabrica a produs lactate, care intră în depozit la costul de producție.', why: '345 „Produse finite” crește; 711 este un venit „tehnic” care compensează costurile de producție.', profit: 'Crește profitul doar cu partea nevândută (producția stocată).', cash: 'Fără impact asupra banilor.', miss: 'Costurile de producție ar reduce profitul fără să apară valoarea produselor obținute.', err: 'Evaluare la preț de vânzare în loc de cost; lipsa descărcării produselor vândute (711 = 345).' },
    { id: 'salarii', test: (d, c) => /^641/.test(d) && /^421/.test(c), title: 'Înregistrarea salariilor', op: 'S-au calculat salariile brute ale lunii.', why: '641 este cheltuiala cu salariile; 421 este datoria față de angajați.', profit: 'Reduce profitul cu salariul brut și cu CAM.', cash: 'Banii ies luna următoare: salariul net și contribuțiile.', miss: 'Cheltuieli și datorii subevaluate; neconcordanță cu D112.', err: 'Salarii înregistrate la plată, nu în luna în care s-a muncit; CAM omisă.' },
    { id: 'amortizare', test: (d, c) => /^681/.test(d) && /^28/.test(c), title: 'Amortizarea', op: 'O parte din valoarea utilajelor și clădirilor trece pe cheltuială în fiecare lună.', why: '6811 este cheltuiala; 281x reduce valoarea netă a activelor.', profit: 'Reduce profitul.', cash: 'Nu scoate bani: plata s-a făcut la cumpărarea activului.', miss: 'Profitul ar fi supraevaluat, iar activele ar figura la o valoare prea mare.', err: 'Oprirea amortizării unor active; durate de viață greșite; amortizare începută înainte de punerea în funcțiune.' },
    { id: 'credit', test: (d, c) => /^16/.test(d) && /^512/.test(c), title: 'Rambursarea creditului sau a leasingului', op: 'Am plătit o rată de principal la bancă sau la societatea de leasing.', why: '162x sau 167 scade (datorăm mai puțin); 5121 scade.', profit: 'Principalul NU este cheltuială. Doar dobânda (666) reduce profitul.', cash: 'Scoate bani din cont.', miss: 'Datoria ar figura mai mare decât este, iar banca nu s-ar reconcilia.', err: 'Înregistrarea întregii rate pe cheltuială; confuzia dintre principal și dobândă.' },
    { id: 'investitie', test: (d, c) => /^2[0-3]/.test(d) && /^(404|167|401)/.test(c), title: 'Achiziția unei imobilizări', op: 'S-a cumpărat un utilaj sau un mijloc de transport.', why: '21xx crește (un activ folosit mai mulți ani); 404 sau 167 arată datoria.', profit: 'Nu reduce profitul acum. Se amortizează lunar.', cash: 'Banii ies la plată, de obicei mult înainte ca activul să fie amortizat.', miss: 'Activul nu ar apărea în bilanț și nu s-ar amortiza.', err: 'Înregistrarea pe cheltuială a unui activ; lipsa procesului-verbal de punere în funcțiune.' },
    { id: 'tva', test: (d, c) => /^4427/.test(d) && /^442[36]/.test(c), title: 'Regularizarea TVA', op: 'La final de lună, TVA colectată s-a compensat cu TVA deductibilă; diferența este de plată (4423) sau de recuperat (4424).', why: 'Închide conturile 4426 și 4427 și stabilește suma din decontul D300.', profit: 'Nu influențează profitul: TVA nu este nici venit, nici cheltuială.', cash: 'TVA de plată scoate bani luna următoare.', miss: 'Decontul de TVA nu s-ar regăsi în contabilitate.', err: 'TVA la încasare aplicată greșit; facturi cu TVA nedeductibilă înregistrate în 4426.' },
    { id: 'depunere', test: (d, c) => /^581/.test(d) && /^531/.test(c), title: 'Depunerea numerarului la bancă', op: 'Banii din casierie au fost duși la bancă.', why: '581 „Viramente interne” este un cont de trecere: casa scade, apoi banca crește (5121 = 581).', profit: 'Fără impact.', cash: 'Banii doar își schimbă locul. Nu este încasare și nu este plată, de aceea nu se adună la fluxuri.', miss: 'Casa ar avea un sold scriptic mai mare decât cel faptic.', err: 'Lăsarea unui sold în 581; tratarea transferului ca încasare de la clienți.' },
    { id: 'plata', test: (d, c) => /^401/.test(d) && /^512/.test(c), title: 'Plata unui furnizor', op: 'Am plătit o factură de la un furnizor.', why: '401 scade (datorăm mai puțin); 5121 scade.', profit: 'Nu influențează profitul: cheltuiala a fost înregistrată la primirea facturii.', cash: 'Scoate bani din cont.', miss: 'Datoria ar figura în continuare.', err: 'Plăți fără factură înregistrate în 401 (generează sold debitor); avansurile ar trebui înregistrate în 409.' },
    { id: 'dividende', test: (d, c) => /^(117|457)/.test(d) && /^(457|512|446)/.test(c), title: 'Dividendele', op: 'Asociații au hotărât distribuirea profitului sau dividendele au fost plătite.', why: '117 scade (profit distribuit); 457 este datoria către asociați.', profit: 'Dividendele NU sunt cheltuială. Se distribuie din profitul deja obținut.', cash: 'Banii ies la plată, iar impozitul pe dividende se plătește separat.', miss: 'Datoria față de asociați nu ar apărea.', err: 'Dividende distribuite din profit neaprobat sau din rezultatul curent fără situații interimare.' },
  ];
  EL.lessons = function (B, k, studied, name) {
    const out = [];
    const used = new Set();
    const sorted = LT.slice().sort((a, b) => (studied.includes(a.id) ? 1 : 0) - (studied.includes(b.id) ? 1 : 0));
    if (B.jrn) {
      sorted.forEach((L) => {
        if (out.length >= 8) return;
        const cand = B.jrn.filter((e) => !e.cl && L.test(syn(e.d), syn(e.c))).sort((a, b) => b.v - a.v);
        if (!cand.length || used.has(L.id)) return;
        used.add(L.id);
        const e = cand[0];
        out.push(Object.assign({}, L, { e, studied: studied.includes(L.id), real: true, dn: name(e.d), cn: name(e.c) }));
      });
    }
    if (out.length < 3) {
      sorted.slice(0, 5).forEach((L) => out.length < 5 && !used.has(L.id) && out.push(Object.assign({}, L, { real: false, studied: studied.includes(L.id), e: null })));
    }
    return out;
  };

  // ------------------------------------------------------------------ Formatare
  EL.fmtLei = (v, dec) => (v == null || isNaN(v) ? 'n/a' : (Math.round(v * (dec ? 100 : 1)) / (dec ? 100 : 1)).toLocaleString('ro-RO', { minimumFractionDigits: dec ? 2 : 0, maximumFractionDigits: dec ? 2 : 0 }) + ' lei');
  EL.fmtV = (v, fmt) => {
    if (v == null || isNaN(v)) return 'n/a';
    if (fmt === 'pct') return v.toLocaleString('ro-RO', { maximumFractionDigits: 1, minimumFractionDigits: 1 }) + '%';
    if (fmt === 'zile') return Math.round(v) + ' zile';
    return EL.fmtLei(v);
  };
})();
