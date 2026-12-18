/* Explică-mi luna — import, stocare și export.
   Stocare: în Claude, baza de date privată a utilizatorului (data/users/<id>);
   în afara Claude, IndexedDB din browser; altfel memorie. */
(function () {
  const EL = (window.EL = window.EL || {});
  const { deacc, r2 } = EL.util;

  // ------------------------------------------------------------------ Biblioteci la cerere
  const libs = {};
  function load(src) {
    if (libs[src]) return libs[src];
    libs[src] = new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => { delete libs[src]; rej(new Error('Nu s-a putut încărca ' + src)); }; document.head.appendChild(s); });
    return libs[src];
  }
  EL.loadXLSX = () => load('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js');
  EL.loadPDF = () => load('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js').then(() => load('https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js'));

  // ------------------------------------------------------------------ Stocare
  const CHUNK = 180000;
  const Store = (EL.Store = {
    mode: 'memorie', mem: {}, db: null, uid: null, idb: null,
    async init() {
      try {
        if (window.claude && typeof window.claude.use === 'function') {
          const tm = (ms) => new Promise((r) => setTimeout(() => r(null), ms));
          const db = await Promise.race([window.claude.use('db'), tm(15000)]);
          const user = db ? await Promise.race([window.claude.use('user'), tm(8000)]) : null;
          const id = user ? await Promise.race([user.id(), tm(8000)]) : null;
          if (db && id) { this.db = db; this.uid = id; this.mode = 'cont Claude (privat)'; return this.mode; }
        }
      } catch (e) { /* continuă cu IndexedDB */ }
      try {
        this.idb = await new Promise((res, rej) => { const r = indexedDB.open('explica-luna', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
        this.mode = 'acest browser';
      } catch (e) { this.mode = 'memorie (datele se pierd la închidere)'; }
      return this.mode;
    },
    col() { return this.db.collection('data/users/' + this.uid); },
    async get(key) {
      if (this.db) {
        const s = await this.col().doc(key).get();
        if (!s.exists) return null;
        const d = s.data(); let txt = d.s || '';
        for (let i = 1; i < (d.n || 1); i++) { const p = await this.col().doc(key + '~' + i).get(); txt += p.exists ? p.data().s : ''; }
        try { return JSON.parse(txt); } catch (e) { return null; }
      }
      if (this.idb) return new Promise((res) => { const r = this.idb.transaction('kv').objectStore('kv').get(key); r.onsuccess = () => res(r.result == null ? null : r.result); r.onerror = () => res(null); });
      return this.mem[key] == null ? null : JSON.parse(this.mem[key]);
    },
    async set(key, val) {
      const txt = JSON.stringify(val);
      if (this.db) {
        const n = Math.max(1, Math.ceil(txt.length / CHUNK));
        for (let i = n - 1; i >= 0; i--) { const part = txt.slice(i * CHUNK, (i + 1) * CHUNK); await this.col().doc(i ? key + '~' + i : key).set(i ? { s: part } : { s: part, n }); }
        return;
      }
      if (this.idb) return new Promise((res, rej) => { const t = this.idb.transaction('kv', 'readwrite'); t.objectStore('kv').put(val, key); t.oncomplete = res; t.onerror = () => rej(t.error); });
      this.mem[key] = txt;
    },
    async del(key) {
      if (this.db) { const s = await this.col().doc(key).get(); const n = s.exists ? s.data().n || 1 : 1; for (let i = 0; i < n; i++) await this.col().doc(i ? key + '~' + i : key).delete(); return; }
      if (this.idb) return new Promise((res) => { const t = this.idb.transaction('kv', 'readwrite'); t.objectStore('kv').delete(key); t.oncomplete = res; t.onerror = res; });
      delete this.mem[key];
    },
  });

  // ------------------------------------------------------------------ Citire fișiere
  EL.num = function (v) {
    if (v == null || v === '') return 0;
    if (typeof v === 'number') return v;
    let s = String(v).replace(/[\s\u00a0']/g, '').replace(/lei|ron/gi, '');
    let neg = false;
    if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
    if (s.endsWith('-')) { neg = true; s = s.slice(0, -1); }
    const lc = s.lastIndexOf(','), ld = s.lastIndexOf('.');
    if (lc > -1 && ld > -1) { if (lc > ld) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/,/g, ''); }
    else if (lc > -1) { s = /,\d{1,2}$/.test(s) && (s.match(/,/g) || []).length === 1 ? s.replace(',', '.') : s.replace(/,/g, ''); }
    else if (ld > -1 && (s.match(/\./g) || []).length > 1) s = s.replace(/\./g, '');
    const n = parseFloat(s);
    return isNaN(n) ? 0 : neg ? -n : n;
  };
  function parseCSV(text) {
    text = text.replace(/^\ufeff/, '');
    const first = text.split(/\r?\n/).slice(0, 5).join('\n');
    const cnt = (c) => (first.match(new RegExp('\\' + c, 'g')) || []).length;
    const delim = ['\t', ';', ','].sort((a, b) => cnt(b) - cnt(a))[0];
    const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"') q = true;
      else if (ch === delim) { row.push(cur); cur = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
      else cur += ch;
    }
    if (cur || row.length) { row.push(cur); rows.push(row); }
    return rows;
  }
  EL.readFile = async function (file) {
    const name = file.name || 'fișier';
    if (/\.(xlsx|xls|ods)$/i.test(name)) {
      await EL.loadXLSX();
      const buf = await file.arrayBuffer();
      const wb = window.XLSX.read(buf, { type: 'array', cellDates: true });
      const ws = wb.Sheets[wb.SheetNames[0]];
      return window.XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });
    }
    const buf = await file.arrayBuffer();
    let text = new TextDecoder('utf-8').decode(buf);
    if (text.includes('\ufffd')) text = new TextDecoder('windows-1250').decode(buf);
    return parseCSV(text);
  };

  const MONTHS_RO = ['ian', 'feb', 'mar', 'apr', 'mai', 'iun', 'iul', 'aug', 'sep', 'oct', 'noi', 'dec'];
  EL.guessMonth = function (s, nameFirst) {
    s = deacc(s);
    if (nameFirst) { const n = byName(s); if (n) return n; }
    let m = s.match(/(20\d\d)[-_. ]?(0[1-9]|1[0-2])(?!\d)/); if (m) return m[1] + '-' + m[2];
    m = s.match(/(0[1-9]|1[0-2])[-_. ](20\d\d)/); if (m) return m[2] + '-' + m[1];
    return byName(s);
  };
  // „Ianuarie 2025”, „(Februarie 2025)”, „martie-2026”
  const byName = (s) => {
    const m = s.match(/\b(ian|feb|mar|apr|mai|iun|iul|aug|sep|oct|noi|dec)[a-z]*\.?[\s_-]*(20\d\d)/);
    return m ? m[2] + '-' + String(MONTHS_RO.indexOf(m[1]) + 1).padStart(2, '0') : null;
  };

  // ---- Detectare balanță
  EL.detectBalance = function (rows) {
    const out = { ok: false, warnings: [], rows: [] };
    let hi = -1;
    for (let i = 0; i < Math.min(rows.length, 40); i++) {
      const cells = rows[i].map((c) => deacc(c).trim());
      if (cells.some((c) => /^(cont|simbol|simbol cont|nr\.? ?cont|cod cont|contul|cont sintetic|account)$/.test(c)) && cells.some((c) => /sold|rulaj|debit|sume/.test(c))) { hi = i; break; }
    }
    if (hi < 0) { out.err = 'Nu am găsit capul de tabel al balanței (o coloană „Cont” și coloane de solduri și rulaje).'; return out; }
    const h1 = rows[hi].map((c) => deacc(c).trim());
    const next = (rows[hi + 1] || []).map((c) => deacc(c).trim());
    const two = next.filter((c) => /^(debit|credit|d|c|db|cr|debitor|creditor)$/.test(c)).length >= 2;
    const isD = (c) => /^(debit|d|db|debitor)$/.test(c), isC = (c) => /^(credit|c|cr|creditor)$/.test(c);
    // grupuri debit/credit: titlul poate fi într-o singură celulă („Sold inițial”) sau împărțit pe două („Sold” | „inițial”)
    const grpL = h1.slice();
    if (two) for (let j = 0; j < h1.length - 1; j++) if (isD(next[j]) && isC(next[j + 1])) { const g = (h1[j] + ' ' + h1[j + 1]).replace(/\s+/g, ' ').trim() || grpL[j - 1] || ''; grpL[j] = g; grpL[j + 1] = g; j++; }
    let grp = ''; const labels = grpL.map((c, j) => { if (c) grp = c; return two ? ((c || grp) + ' ' + (next[j] || '')).trim() : c; });
    const col = {};
    labels.forEach((l, j) => {
      if (col.code == null && /^(cont|simbol|simbol cont|nr\.? ?cont|cod cont|contul|cont sintetic|account)\b/.test(l) && !/denumire/.test(l)) { col.code = j; return; }
      if (col.name == null && /(denumire|explicatie|descriere|nume)/.test(l)) { col.name = j; return; }
      const side = /(\bdebit|\bdebitor|\bd$|\bdb\b|\bsd\b|^s?[a-z]*d$)/.test(l) && !/credit/.test(l) ? 'd' : /(credit|creditor|\bc$|\bcr\b)/.test(l) ? 'c' : null;
      let per = null;
      if (/(sold.*(final|sfarsit)|^sf ?[dc]$|^sf[dc]$|final)/.test(l)) per = 'sf';
      else if (/(total sume|sume totale|total rulaj|^ts ?[dc]$|^total)/.test(l)) per = 'ts';
      else if (/(precedent|anterior|^rp ?[dc]$)/.test(l)) per = 'rp';
      else if (/cumulat/.test(l)) per = 'cu';
      else if (/(initial|inceput|^si ?[dc]$|^sold an|sold la 1)/.test(l)) per = 'si';
      else if (/(rulaj|curent|lunii|luna|^r ?[dc]$|^rc ?[dc]$|^rul)/.test(l)) per = 'rc';
      if (per && side && col[per + side] == null) col[per + side] = j;
    });
    if (col.code == null) { out.err = 'Nu am identificat coloana cu simbolul contului.'; return out; }
    const hasRC = col.rcd != null && col.rcc != null, hasSF = col.sfd != null && col.sfc != null;
    if (!hasSF && !(col.sid != null && hasRC)) { out.err = 'Nu am găsit coloanele de sold final debitor/creditor.'; return out; }
    out.col = col; out.labels = labels;
    // titlul de deasupra tabelului: denumirea firmei și perioada („Cumulat Firma (Ianuarie 2025)”)
    const above = rows.slice(0, hi).map((r) => r.filter((c) => c !== '' && c != null).join(' ').trim()).filter(Boolean);
    out.title = above.join(' · ');
    out.month = EL.guessMonth(above.join(' '), true);
    const co = above.find((t) => /\b(srl|s\.r\.l|sa|s\.a|pfa|ii|snc|sca)\b\.?/i.test(t) && !/cod fiscal|registr/i.test(t));
    if (co) out.company = co.replace(/^s\.?c\.?\s+/i, '').replace(/\s+/g, ' ').trim();
    const v = (r, k) => (col[k] == null ? 0 : EL.num(r[col[k]]));
    for (let i = hi + (two ? 2 : 1); i < rows.length; i++) {
      const r = rows[i];
      const code = String(r[col.code] == null ? '' : r[col.code]).trim().replace(/\s+/g, '');
      if (!/^\d{3,}/.test(code)) continue;
      const name = col.name != null ? String(r[col.name] || '').trim() : '';
      if (/^total/i.test(deacc(name))) continue;
      let rcd = v(r, 'rcd'), rcc = v(r, 'rcc');
      if (!hasRC && col.tsd != null) { rcd = v(r, 'tsd') - v(r, 'sid') - v(r, 'rpd'); rcc = v(r, 'tsc') - v(r, 'sic') - v(r, 'rpc'); out.derivedRC = true; }
      let fd = v(r, 'sfd'), fc = v(r, 'sfc');
      if (!hasSF) { const n = v(r, 'sid') - v(r, 'sic') + v(r, 'rpd') - v(r, 'rpc') + rcd - rcc; fd = n > 0 ? n : 0; fc = n < 0 ? -n : 0; }
      const on = fd - fc - (rcd - rcc);
      out.rows.push({ code, name: name || code, od: r2(on > 0 ? on : 0), oc: r2(on < 0 ? -on : 0), rcd: r2(rcd), rcc: r2(rcc), fd: r2(fd), fc: r2(fc) });
    }
    if (!hasRC && col.tsd == null) out.warnings.push('Balanța nu conține rulajele lunii; analiza lunară a veniturilor și cheltuielilor nu va fi exactă.');
    if (out.derivedRC) out.warnings.push('Rulajele lunii au fost calculate din „Total sume” − „Sold inițial” − „Rulaje precedente”.');
    out.ok = out.rows.length > 0;
    if (!out.ok) out.err = 'Nu am găsit rânduri cu conturi.';
    return out;
  };

  // ---- Detectare registru-jurnal
  const toDate = (v) => {
    if (v instanceof Date) return v.getFullYear() + '-' + String(v.getMonth() + 1).padStart(2, '0') + '-' + String(v.getDate()).padStart(2, '0');
    if (typeof v === 'number' && v > 30000 && v < 80000) { const d = new Date(Date.UTC(1899, 11, 30) + v * 864e5); return d.toISOString().slice(0, 10); }
    const s = String(v || '').trim();
    let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return m[1] + '-' + m[2] + '-' + m[3];
    m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/); if (m) return m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
    return null;
  };
  EL.detectJournal = function (rows) {
    const out = { ok: false, entries: [], warnings: [] };
    let hi = -1, col = {};
    for (let i = 0; i < Math.min(rows.length, 40); i++) {
      const cells = rows[i].map((c) => deacc(c).trim());
      const has = (re) => cells.findIndex((c) => re.test(c));
      const d = has(/(cont debit|debit|cont d\b|^cd$)/), c = has(/(cont credit|credit|cont c\b|^cc$)/), s = has(/(suma|valoare|valoarea|amount)/), dt = has(/^(data|date|data doc|data document|data inregistrarii)/);
      if (d > -1 && c > -1 && s > -1 && d !== c) {
        hi = i;
        col = { d, c, v: s, date: dt, dn: has(/(nr\.? ?doc|numar doc|document|nr\.?$|numar)/), dt: has(/(tip doc|tip|felul)/), ex: has(/(explicat|descriere|detalii)/), p: has(/(partener|client|furnizor|tert)/), due: has(/(scadent)/) };
        break;
      }
    }
    if (hi < 0) { out.err = 'Nu am găsit coloanele registrului-jurnal (Data, Cont debit, Cont credit, Sumă).'; return out; }
    let id = 0;
    for (let i = hi + 1; i < rows.length; i++) {
      const r = rows[i];
      const d = String(r[col.d] || '').trim().replace(/\s+/g, ''), c = String(r[col.c] || '').trim().replace(/\s+/g, '');
      if (!/^\d{3,}/.test(d) || !/^\d{3,}/.test(c)) continue;
      const date = col.date > -1 ? toDate(r[col.date]) : null;
      const v = EL.num(r[col.v]);
      if (!v || !date) continue;
      out.entries.push({ id: ++id, date, d, c, v: r2(v), dt: col.dt > -1 ? String(r[col.dt] || '') : 'Document', dn: col.dn > -1 ? String(r[col.dn] || '') : '', p: col.p > -1 ? String(r[col.p] || '') : '', ex: col.ex > -1 ? String(r[col.ex] || '') : '', due: col.due > -1 ? toDate(r[col.due]) || undefined : undefined });
    }
    out.ok = out.entries.length > 0;
    if (!out.ok) out.err = 'Nu am găsit articole contabile valide.';
    out.months = [...new Set(out.entries.map((e) => e.date.slice(0, 7)))].sort();
    return out;
  };
  EL.TPL_BAL = 'Cont;Denumire;Sold initial debitor;Sold initial creditor;Rulaj luna debitor;Rulaj luna creditor;Sold final debitor;Sold final creditor\n401.00012;Furnizori - Exemplu SRL;0;12000;8000;9500;0;13500\n5121;Conturi la banci in lei;150000;0;420000;390000;180000;0\n';
  EL.TPL_JRN = 'Data;Tip document;Nr document;Explicatie;Cont debit;Cont credit;Suma;Partener;Scadenta\n05.11.2026;Factura;FV 1024;Vanzare marfa;4111.00023;707;10000;Client Exemplu SRL;05.12.2026\n';

  // ------------------------------------------------------------------ Salvare fișiere
  EL.saveFile = async function (filename, data) {
    try {
      if (window.claude && typeof window.claude.use === 'function') {
        const dl = await window.claude.use('downloads');
        if (dl) { await dl.save({ filename, data }); return 'saved'; }
      }
    } catch (e) {
      if (e && e.code === 'declined') return 'declined';
      if (e && !['unavailable', 'not_granted', 'capability_disabled', 'capability_removed'].includes(e.code)) throw e;
    }
    const blob = data instanceof Blob ? data : new Blob([data]);
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    return 'saved';
  };
})();
