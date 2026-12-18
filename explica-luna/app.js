/* Explică-mi luna — interfața. */
{
  const EL = window.EL;
  const { r2, sum, deacc, syn, m } = EL.util;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const L = EL.fmtLei, V = EL.fmtV, MN = EL.monthName;
  const fp = (x) => (x == null || !isFinite(x) ? 'n/a' : (x > 0 ? '+' : '') + x.toLocaleString('ro-RO', { maximumFractionDigits: 1 }) + '%');
  const pct = (a, b) => (b == null || !b ? null : ((a - b) / Math.abs(b)) * 100);
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  const inClaude = !!(window.claude && typeof window.claude.use === 'function');

  const S = { src: 'demo', mode: 'management', k: null, R: null, model: null, ds: null, demoDs: null, userDs: null, meta: { months: [], q: {}, reports: {}, studied: [], demo: {} }, fcat: null, store: 'memorie', ready: false };

  // ------------------------------------------------------------------ utilitare de afișare
  const kb = (kind) => '<span class="kb ' + kind + '" title="' + esc(EL.KINDS[kind] || '') + '">' + esc((EL.KINDS[kind] || kind).replace(' confirmat prin date', '').replace('Informație care necesită verificare', 'De verificat')) + '</span>';
  const nb = (id) => { const r = S.R.refs[id]; if (!r) return ''; return '<button type="button" class="n' + (r.v < 0 ? ' neg' : '') + '" data-r="' + id + '">' + esc(V(r.v, r.fmt)) + '</button>'; };
  const T = (s) => esc(s).replace(/⟦(r\d+)⟧/g, (x, id) => nb(id));
  const tokId = (tok) => (tok ? tok.slice(1, -1) : null);
  const NB = (tok) => (tok ? nb(tokId(tok)) : '—');
  const plain = (s, R) => String(s || '').replace(/⟦(r\d+)⟧/g, (x, id) => V((R || S.R).refs[id].v, (R || S.R).refs[id].fmt));
  const dlt = (a, b, inv) => { const p = pct(a, b); if (p == null) return ''; const good = inv ? p < 0 : p > 0; return '<small class="' + (Math.abs(p) < 0.05 ? '' : good ? 'up' : 'dn') + '">' + fp(p) + '</small>'; };
  const toast = (t) => { const e = $('toast'); e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (e.hidden = true), 3200); };
  const safe = (fn, el) => { try { fn(); } catch (e) { console.error(e); if (el) $(el).innerHTML = '<p class="warn">Secțiunea nu a putut fi generată: ' + esc(e.message) + '</p>'; } };

  // ------------------------------------------------------------------ setul de date activ
  function activeDs() { return S.src === 'user' && S.userDs ? S.userDs : S.demoDs; }
  function setDs() {
    S.ds = activeDs();
    const cfg = S.src === 'user' ? S.meta.activities : S.meta.demo && S.meta.demo.activities;
    if (cfg) S.ds.activities = cfg;
    S.model = EL.Model(S.ds);
    if (!S.k || !S.model.keys.includes(S.k)) S.k = S.model.keys[S.model.keys.length - 1];
  }
  function qState() { const key = (S.src === 'demo' ? 'demo:' : '') + S.k; S.meta.q[key] = S.meta.q[key] || { removed: [], edits: {}, added: [] }; return S.meta.q[key]; }
  async function saveMeta() { try { await EL.Store.set('meta', S.meta); } catch (e) { console.warn(e); } }

  // ------------------------------------------------------------------ randare
  function render() {
    S.R = EL.analyze(S.model, S.k, { studied: S.meta.studied });
    const R = S.R;
    document.title = 'Explică-mi luna – ' + R.month;
    $('company').textContent = (S.ds.company || 'Societatea mea') + (S.src === 'demo' ? ' · date demonstrative' : '');
    $('month').innerHTML = S.model.keys.slice().reverse().map((k) => '<option value="' + k + '"' + (k === S.k ? ' selected' : '') + '>' + esc(MN(k)) + '</option>').join('');
    const lvl = ['', 'Nivel 1 · balanță sintetică', 'Nivel 2 · balanță analitică', 'Nivel 3 · balanță analitică și registru-jurnal'][R.level];
    $('meta').textContent = R.month.charAt(0).toUpperCase() + R.month.slice(1) + ' · ' + lvl + ' · versiunea ' + (S.ds.months[S.k].ver || 1);
    $('headline').textContent = R.headline;
    $('verdict').innerHTML = T(R.narrative[0].t.replace(/^Luna [a-zăâîșț]+ \d{4} a fost /i, 'Luna a fost '));
    $('kpis').innerHTML = R.kpi.map((x) => '<div class="kpi"><span class="l">' + esc(x.label) + '</span><span class="v">' + NB(x.tok) + '</span><span class="d' + (x.d != null && (x.inv ? x.d > 0 : x.d < 0) ? ' bad' : '') + '">' + (x.d == null ? esc(x.sub) : fp(x.d) + ' față de luna trecută') + '</span></div>').join('');
    safe(drawTrend);
    safe(renderRapid, 'rNarr');
    safe(renderSummary, 'narr');
    safe(renderRevenue, 'revText');
    safe(renderExpenses, 'expTbl');
    safe(renderProfit, 'wf');
    safe(renderCash, 'cfIntro');
    safe(renderPartners, 'partKpi');
    safe(renderStocks, 'stKpi');
    safe(renderActivities, 'actTbl');
    safe(renderFindings, 'findings');
    safe(renderQuestions, 'qList');
    safe(renderRecs, 'recs');
    safe(renderLessons, 'lessons');
    safe(renderChecks, 'checks');
    $('foot').textContent = 'Sursa: ' + (S.ds.months[S.k].src || '') + ' · Raport generat automat la ' + today() + ' · Date stocate în: ' + S.store + '. Fiecare cifră subliniată se poate deschide pentru calcul, conturi și documente.';
  }

  // ------------------------------------------------------------------ grafic tendință (antet)
  function drawTrend() {
    const svg = $('trend'); const W = svg.clientWidth || 600, H = svg.clientHeight || 300;
    const d = S.R.hist; if (!d.length) { svg.innerHTML = ''; return; }
    const pl = 8, pr = 8, pt = 18, pb = 26;
    const maxCA = Math.max(...d.map((x) => x.v.ca), 1);
    const nets = d.map((x) => x.v.net); const nmax = Math.max(...nets, 0), nmin = Math.min(...nets, 0);
    const bw = (W - pl - pr) / d.length;
    const y1 = (v) => pt + (H - pt - pb) * (1 - v / maxCA);
    const y2 = (v) => pt + (H - pt - pb) * (1 - (v - nmin) / (nmax - nmin || 1)) * 0.55 + (H - pt - pb) * 0.05;
    let s = '';
    d.forEach((x, i) => {
      const cur = x.k === S.k;
      s += '<g data-k="' + x.k + '"><rect x="' + (pl + i * bw) + '" y="' + pt + '" width="' + bw + '" height="' + (H - pt - pb) + '" fill="transparent"/>';
      s += '<rect x="' + (pl + i * bw + bw * 0.16) + '" y="' + y1(x.v.ca) + '" width="' + bw * 0.68 + '" height="' + Math.max(1, H - pb - y1(x.v.ca)) + '" rx="3" fill="' + (cur ? '#1b1a17' : '#cbbfa6') + '"/>';
      s += '<text x="' + (pl + i * bw + bw / 2) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="12" fill="' + (cur ? '#1b1a17' : '#6b6458') + '"' + (cur ? ' font-weight="700"' : '') + '>' + EL.MONTHS[+x.k.slice(5) - 1].slice(0, 3) + (i === 0 || x.k.slice(5) === '01' ? ' ' + x.k.slice(2, 4) : '') + '</text></g>';
    });
    const pts = d.map((x, i) => (pl + i * bw + bw / 2) + ',' + y2(x.v.net)).join(' ');
    s += '<polyline points="' + pts + '" fill="none" stroke="#b4532a" stroke-width="3" stroke-linejoin="round"/>';
    d.forEach((x, i) => (s += '<circle cx="' + (pl + i * bw + bw / 2) + '" cy="' + y2(x.v.net) + '" r="' + (x.k === S.k ? 5 : 3) + '" fill="#b4532a" stroke="#f7f2e8" stroke-width="2"/>'));
    const c = d.findIndex((x) => x.k === S.k);
    if (c > -1) s += '<text x="' + Math.min(W - 4, Math.max(4, pl + c * bw + bw / 2)) + '" y="12" text-anchor="' + (c > d.length - 3 ? 'end' : c < 2 ? 'start' : 'middle') + '" font-size="12" fill="#1b1a17">' + esc(L(d[c].v.ca)) + '</text>';
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.innerHTML = s;
  }
  $('trend').addEventListener('click', (e) => { const g = e.target.closest('g[data-k]'); if (g) selectMonth(g.dataset.k); });
  $('trend').addEventListener('mousemove', (e) => {
    const g = e.target.closest('g[data-k]'); const tip = $('tip');
    if (!g) { tip.hidden = true; return; }
    const x = S.R.hist.find((h) => h.k === g.dataset.k);
    tip.innerHTML = '<b>' + esc(MN(x.k)) + '</b><br>Cifra de afaceri: ' + esc(L(x.v.ca)) + '<br>Profit net: ' + esc(L(x.v.net)) + '<br>Bani disponibili: ' + esc(L(x.v.cash));
    tip.hidden = false; tip.style.left = Math.min(innerWidth - 270, e.clientX + 12) + 'px'; tip.style.top = e.clientY + 12 + 'px';
  });
  $('trend').addEventListener('mouseleave', () => ($('tip').hidden = true));
  const roT = new ResizeObserver(() => S.R && safe(drawTrend)); roT.observe($('trend'));

  // ------------------------------------------------------------------ 24.1 rezumat
  function renderRapid() {
    const R = S.R;
    $('rNarr').innerHTML = R.narrative.map((n) => '<p>' + kb(n.kind) + T(n.t) + '</p>').join('');
    $('rProb').innerHTML = R.problems.slice(0, 3).map((f) => '<li class="sev' + f.sev + '">' + esc(f.title) + (f.tok ? ' — ' + NB(f.tok) : '') + '</li>').join('') || '<li>Nu au fost identificate probleme majore.</li>';
    $('rAct').innerHTML = R.recs.slice(0, 3).map((r) => '<li><b>' + esc(r.t) + '</b><br><span class="note">' + esc(r.term) + ' · indicator: ' + esc(r.kpi) + '</span></li>').join('');
  }
  function renderSummary() {
    const R = S.R;
    $('narr').innerHTML = R.narrative.map((n) => '<p>' + kb(n.kind) + T(n.t) + '</p>').join('') + R.rev.text.slice(0, 1).map((n) => '<p>' + kb(n.kind) + T(n.t) + '</p>').join('');
    $('changes').innerHTML = R.changes.map((c) => '<li>' + T(c.t) + '</li>').join('') || '<li>Nicio schimbare semnificativă.</li>';
    $('problems').innerHTML = R.problems.map((f) => '<li class="sev' + f.sev + '"><a href="#' + f.id + '" data-f="' + f.id + '">' + esc(f.title) + '</a>' + (f.tok ? ' — ' + NB(f.tok) : '') + '</li>').join('') || '<li>Nu au fost identificate probleme.</li>';
    $('priority').innerHTML = R.priority.map((q) => '<li>' + esc(q.t) + '</li>').join('') || '<li>Nimic urgent.</li>';
    const c = R.cmp;
    const cols = [['cur', 'Luna curentă'], ['prev', 'Luna precedentă'], ['ly', 'Aceeași lună, anul trecut'], ['a3', 'Media 3 luni'], ['a6', 'Media 6 luni'], ['a12', 'Media 12 luni'], ['ytd', 'Cumulat ' + S.k.slice(0, 4)], ['ytdLY', 'Cumulat ' + (+S.k.slice(0, 4) - 1) + ' (aceeași perioadă)']];
    const need = { a3: 3, a6: 6, a12: 12 };
    const inv = { ct: 1, pay: 1, recv: 1 };
    const cell = (id, col, colLabel) => {
      const x = c[id];
      if (x.type === 'stock' && (col === 'ytd' || col === 'ytdLY')) return '<td><small>nu se cumulează</small></td>';
      const raw = x[col];
      if (raw == null) return '<td>—</td>';
      const v = typeof raw === 'object' ? raw.v : raw, n = typeof raw === 'object' ? raw.n : null;
      const mk = col === 'prev' ? EL.addM(S.k, -1) : col === 'ly' ? EL.addM(S.k, -12) : null;
      const tok = addRef(x.label + ' – ' + colLabel.toLowerCase(), v, { kind: col === 'cur' || col === 'prev' || col === 'ly' ? (x.type === 'stock' ? 'fapt' : 'calcul') : 'calcul', f: (n ? 'Calculat din ' + n + ' luni disponibile. ' : '') + x.f, acc: x.acc, s: x.s, mk });
      let d = '';
      if (col === 'ytd' && x.ytdLY) d = dlt(v, x.ytdLY.v, inv[id]);
      else if (col !== 'cur' && col !== 'ytd' && col !== 'ytdLY') d = dlt(x.cur, v, inv[id]);
      return '<td>' + NB(tok) + (n && need[col] && n < need[col] ? '<small>' + n + ' luni disponibile</small>' : '') + d + '</td>';
    };
    $('cmp').innerHTML = '<thead><tr><th>Indicator</th>' + cols.map((x) => '<th>' + esc(x[1]) + '</th>').join('') + '</tr></thead><tbody>' + Object.keys(c).map((id) => '<tr><td>' + esc(c[id].label) + (c[id].type === 'stock' ? '<small>sold la final de lună</small>' : '') + '</td>' + cols.map(([col, cl]) => cell(id, col, cl)).join('') + '</tr>').join('') + '</tbody><tfoot><tr><td colspan="9" class="l"><small>Procentele arată luna curentă față de valoarea din coloană; la „Cumulat” se compară anul curent cu anul precedent.</small></td></tr></tfoot>';
  }
  function addRef(label, v, o) { const R = S.R; const id = 'u' + (Object.keys(R.refs).length + 1); R.refs[id] = Object.assign({ id, label, v: v == null ? null : r2(v), kind: 'calcul', fmt: 'lei' }, o || {}); return '⟦' + id + '⟧'; }

  // ------------------------------------------------------------------ 24.2 venituri
  function bars(rows, total, opt) {
    const mx = Math.max(...rows.map((r) => Math.abs(r.v)), 1);
    return rows.map((r) => '<div class="r"><span' + (r.child ? ' class="actname child"' : '') + '>' + esc(r.label) + (r.share != null ? ' <small class="note">' + r.share.toFixed(1) + '%</small>' : '') + '</span><span>' + (r.tok ? NB(r.tok) : esc(L(r.v))) + '</span><span class="tr' + (r.child ? ' child' : '') + '"><i class="' + (r.v < 0 ? 'neg' : '') + '" style="width:' + ((Math.abs(r.v) / mx) * 100).toFixed(1) + '%"></i></span></div>').join('');
  }
  function renderRevenue() {
    const R = S.R;
    $('revText').innerHTML = '<p class="lede">Cifra de afaceri netă: ' + NB(R.rev.ca) + '. Venituri totale: ' + NB(R.rev.total) + '.</p>' + R.rev.text.map((n) => '<p>' + kb(n.kind) + T(n.t) + '</p>').join('') + '<h3>Structura veniturilor</h3>';
    const com = R.rev.rows.filter((r) => r.commercial), oth = R.rev.rows.filter((r) => !r.commercial);
    $('revBars').innerHTML = '<p class="note">Venituri comerciale (intră în cifra de afaceri)</p>' + bars(com) + (oth.length ? '<p class="note">Alte elemente care influențează rezultatul contabil (nu sunt vânzări)</p>' + bars(oth) : '');
    const acts = R.act.list.filter((a) => a.rv > 0);
    const caV = R.refs[tokId(R.rev.ca)].v || 1;
    $('revAct').innerHTML = bars(acts.map((a) => ({ label: a.name, v: a.ca, tok: a.tokCa, share: (a.ca / caV) * 100, child: !!a.parent }))) + '<p class="note">Se iau în calcul doar veniturile din vânzări (70x), fără variația stocurilor și producția de imobilizări. Procentele sunt raportate la cifra de afaceri netă; activitățile-părinte includ subactivitățile. Veniturile neasociate: ' + NB(R.act.unRev) + '.</p>';
    $('revDrv').innerHTML = R.rev.drivers.length ? '<thead><tr><th>Cont</th><th>Variație față de luna trecută</th></tr></thead><tbody>' + R.rev.drivers.map((x) => '<tr><td>' + esc(x.name) + '<small>' + esc(x.c) + '</small></td><td>' + NB(x.tok) + '</td></tr>').join('') + '</tbody>' : '<tbody><tr><td>Nu există luna precedentă pentru comparație.</td></tr></tbody>';
    $('revTbl').innerHTML = '<thead><tr><th>Categorie</th><th>Luna curentă</th><th>Luna precedentă</th><th>Diferență</th><th>% din CA</th></tr></thead><tbody>' + R.rev.rows.map((r) => '<tr><td>' + esc(r.label) + '</td><td>' + NB(r.tok) + '</td><td>' + esc(L(r.pv)) + '</td><td>' + esc(L(r.d)) + '</td><td>' + (r.share == null ? '' : r.share.toFixed(1) + '%') + '</td></tr>').join('') + '</tbody>';
  }

  // ------------------------------------------------------------------ 24.3 cheltuieli
  const spark = (h) => { const v = h.map((x) => x.v || 0); const mx = Math.max(...v, 0), mn = Math.min(...v, 0); const rg = mx - mn || 1; const pts = v.map((x, i) => ((i / Math.max(1, v.length - 1)) * 88 + 1).toFixed(1) + ',' + (24 - ((x - mn) / rg) * 22).toFixed(1)).join(' '); return '<svg class="spark" viewBox="0 0 90 26" preserveAspectRatio="none" aria-hidden="true"><polyline points="' + pts + '" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="' + pts.split(' ').pop().split(',')[0] + '" cy="' + pts.split(' ').pop().split(',')[1] + '" r="2.4" fill="#b4532a"/></svg>'; };
  function renderExpenses() {
    const R = S.R, E = R.exp;
    $('expTbl').innerHTML = '<thead><tr><th>Categorie</th><th>Luna curentă</th><th>Luna precedentă</th><th>Diferență (lei)</th><th>Diferență (%)</th><th>% din cheltuieli</th><th>% din CA</th><th>Evoluție 13 luni</th><th class="ex">Posibile explicații</th></tr></thead><tbody>' +
      E.rows.map((r) => '<tr><td>' + esc(r.label) + '</td><td>' + NB(r.tok) + '</td><td>' + esc(L(r.pv)) + '</td><td class="' + (r.d > 0 ? 'dn' : r.d < 0 ? 'up' : '') + '">' + esc(L(r.d)) + '</td><td>' + fp(r.dp) + '</td><td>' + (r.shareExp == null ? '' : r.shareExp.toFixed(1) + '%') + '</td><td>' + (r.shareCA == null ? '' : r.shareCA.toFixed(1) + '%') + '</td><td>' + spark(r.hist) + '</td><td class="ex">' + (r.expl.map((x) => '<div>' + kb(x.kind) + esc(x.t) + '</div>').join('') || '<span class="note">Variație nesemnificativă</span>') + '</td></tr>').join('') +
      '<tr class="b"><td>Total cheltuieli</td><td>' + NB(E.total) + '</td><td colspan="7"></td></tr></tbody>';
    const list = (title, arr, val, warn, empty) => '<div class="mini' + (warn ? ' warn' : '') + '"><h4>' + esc(title) + '</h4>' + (arr.length ? '<ol>' + arr.map((x) => '<li>' + esc(x.name) + ' <span class="note">' + esc(x.c) + '</span> — ' + NB(x.tok) + (val === 'avg' ? ' <span class="note">medie ' + esc(L(x.avg)) + '</span>' : '') + '</li>').join('') + '</ol>' : '<p class="em">' + esc(empty) + '</p>') + '</div>';
    const lim = S.mode === 'detaliat' ? 10 : 5;
    $('expLists').innerHTML = [
      list('Top 10 cheltuieli', E.top.slice(0, lim), 'v', false, '—'),
      list('Top 10 creșteri', E.up.slice(0, lim), 'd', false, 'Nicio creștere.'),
      list('Top 10 scăderi', E.down.slice(0, lim), 'd', false, 'Nicio scădere.'),
      list('Cheltuieli noi (fără mișcări în ultimele 6 luni)', E.fresh.slice(0, lim), 'v', true, 'Nu există cheltuieli noi.'),
      list('Cheltuieli recurente care lipsesc', E.missing, 'avg', true, 'Toate cheltuielile recurente sunt prezente.'),
      list('Cheltuieli care necesită justificări', E.justify.slice(0, lim), 'd', true, 'Nu există creșteri nejustificate de volumul activității.'),
    ].join('');
    const P = R.pay;
    $('payOut').innerHTML = '<p>' + kb(P.kind) + 'Total plăți: ' + NB(P.total) + (P.kind === 'estimare' ? ' <span class="note">(estimare din rulajele datoriilor; importați registrul-jurnal pentru plățile exacte)</span>' : ' <span class="note">(din registrul-jurnal, fără transferurile interne)</span>') + '</p>' + bars(P.lines.map((x) => ({ label: x.label, v: x.v, tok: x.tok })));
    $('payIn').innerHTML = bars(P.inflow.map((x) => ({ label: x.label, v: x.v, tok: x.tok })));
  }

  // ------------------------------------------------------------------ cascadă
  function waterfall(el, start, items, end) {
    let cum = S.R.refs[tokId(start.tok)].v; const pts = [0, cum];
    items.forEach((x) => { cum += x.v; pts.push(cum); });
    pts.push(S.R.refs[tokId(end.tok)].v);
    const mn = Math.min(...pts), mx = Math.max(...pts), rg = mx - mn || 1;
    const X = (v) => ((v - mn) / rg) * 100;
    const row = (label, a, b, cls, tok, tt) => '<div class="w' + (tt ? ' tt' : '') + '" data-r="' + tokId(tok) + '" tabindex="0" role="button"><span class="lb">' + esc(label) + '</span><span class="tr">' + (mn < 0 ? '<b style="left:' + X(0) + '%"></b>' : '') + '<i class="' + cls + '" style="left:' + Math.min(X(a), X(b)) + '%;width:' + Math.max(0.6, Math.abs(X(b) - X(a))) + '%"></i></span><span class="vv">' + NB(tok) + '</span></div>';
    let h = row(start.label, 0, S.R.refs[tokId(start.tok)].v, 'tot', start.tok, 1);
    let c = S.R.refs[tokId(start.tok)].v;
    items.forEach((x) => { h += row(x.label, c, c + x.v, x.v < 0 ? 'neg' : '', x.tok); c += x.v; });
    h += row(end.label, 0, S.R.refs[tokId(end.tok)].v, 'tot', end.tok, 1);
    el.innerHTML = h;
  }
  document.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('w')) { e.preventDefault(); openRef(e.target.dataset.r); } });

  // ------------------------------------------------------------------ 24.4 profit
  function renderProfit() {
    const R = S.R, B = R.bridge;
    if (B) {
      const items = B.items.slice(); if (B.other) items.push({ label: B.other.label, v: B.other.v, tok: B.other.tok });
      $('wfNote').textContent = 'Pornim de la profitul net din ' + MN(EL.addM(S.k, -1)) + ' și adăugăm fiecare variație de venit (în verde când crește profitul) și de cheltuială (în roșu când reduce profitul). Apăsați pe un rând pentru detalii.';
      waterfall($('wf'), { label: 'Profit net ' + MN(EL.addM(S.k, -1)), tok: B.start }, items, { label: 'Profit net ' + MN(S.k), tok: B.end });
      $('wfChk').innerHTML = 'Verificare matematică: profitul precedent + suma variațiilor − profitul curent = <span class="' + (Math.abs(B.diff) < 0.05 ? 'ok' : 'bad') + '">' + esc(L(B.diff, 1)) + '</span>' + (Math.abs(B.diff) < 0.05 ? ' (reconciliere completă).' : '.');
    } else { $('wf').innerHTML = '<p>Nu există luna precedentă pentru a construi puntea de profit.</p>'; $('wfChk').textContent = ''; $('wfNote').textContent = ''; }
    $('plTbl').innerHTML = '<thead><tr><th>Indicator</th><th>Luna curentă</th><th>Luna precedentă</th></tr></thead><tbody>' + R.pl.map((x) => '<tr' + (x.bold ? ' class="b"' : '') + '><td>' + esc(x.label) + '</td><td>' + NB(x.tok) + '</td><td>' + esc(L(x.pv)) + dlt(x.v, x.pv) + '</td></tr>').join('') + '</tbody>';
    $('margins').innerHTML = R.margins.map((x) => '<div class="mg"><div class="l">' + esc(x.label) + '</div><div class="v">' + NB(x.tok) + '</div><small>luna trecută: ' + (x.pv == null ? 'n/a' : x.pv.toFixed(1) + '%') + '</small></div>').join('');
    $('ebitdaM').textContent = 'Metodologie EBITDA: ' + R.ebitdaMethod;
    $('plM').textContent = 'Metodă: ' + R.plMethod;
  }

  // ------------------------------------------------------------------ 24.5 numerar
  function renderCash() {
    const R = S.R, C = R.cf, rv = (t) => R.refs[tokId(t)].v;
    const p = R.refs[tokId(C.profit)].v;
    $('cfIntro').innerHTML = '<p>' + kb('calcul') + 'Profitul net al lunii a fost ' + NB(C.profit) + ', iar banii din bănci și casierie s-au ' + (C.delta >= 0 ? 'mărit' : 'micșorat') + ' cu ' + NB(C.deltaTok) + ' (de la ' + NB(C.open) + ' la ' + NB(C.close) + '). ' + (p > 0 && C.delta < p ? 'Diferența de ' + esc(L(p - C.delta)) + ' a rămas în stocuri, în creanțe sau a fost folosită pentru datorii, credite și investiții. Reconcilierea este mai jos.' : 'Reconcilierea de mai jos arată fiecare element.') + '</p><p class="note">Calculul folosește variația soldurilor fiecărui cont, nu rulajele brute ale conturilor de bancă și casă. Astfel transferurile interne (casă → bancă, 581) nu apar ca încasări sau plăți.</p>';
    const items = C.lines.map((x) => ({ label: x.label.replace(/^[+−±]\s*/, ''), v: x.v, tok: x.tok }));
    if (Math.abs(C.unexplained) >= 0.01) items.push({ label: 'Diferență neexplicată', v: C.unexplained, tok: C.unexTok });
    waterfall($('cfWf'), { label: 'Profit net contabil', tok: C.profit }, items, { label: 'Variația disponibilităților', tok: C.deltaTok });
    $('cfChk').innerHTML = 'Verificare: variația explicată ' + NB(C.explainedTok) + ' − variația efectivă ' + NB(C.deltaTok) + ' = diferență neexplicată ' + NB(C.unexTok) + ' <span class="' + (Math.abs(C.unexplained) < 1 ? 'ok">✓' : 'bad">✗') + '</span>';
    $('cfSec').innerHTML = [['Din exploatare', C.op, 'Bani generați de activitatea curentă, după ce au fost finanțați clienții și stocurile.'], ['Din investiții', C.inv, 'Bani folosiți pentru utilaje, clădiri și alte imobilizări.'], ['Din finanțare', C.fin, 'Credite, leasing, dividende și repartizări ale rezultatului.']].map(([t, tok, d]) => '<div class="mg"><div class="l">' + esc(t) + '</div><div class="v">' + NB(tok) + '</div><small>' + esc(d) + '</small></div>').join('');
    $('cfExt').innerHTML = C.ext ? '<h3>Încasări și plăți externe (din registrul-jurnal)</h3><p>' + kb('fapt') + 'Încasări externe ' + NB(C.ext.inn) + ', plăți externe ' + NB(C.ext.out) + '. Au fost eliminate transferurile interne de ' + NB(C.ext.intr) + ' (bancă ↔ casă ↔ 581), care nu sunt fluxuri reale.</p>' : '<p class="note">Fără registrul-jurnal, încasările și plățile externe nu pot fi separate exact de transferurile interne. Reconcilierea de mai sus rămâne valabilă, deoarece folosește soldurile.</p>';
    $('concepts').innerHTML = C.concepts.map((c) => '<div class="concept"><h4>' + esc(c.title) + '</h4><p>' + esc(c.text) + '</p><dl>' + c.vals.map((v) => '<dt>' + esc(v.l) + '</dt><dd>' + NB(v.tok) + '</dd>').join('') + '</dl></div>').join('');
  }

  // ------------------------------------------------------------------ 24.6 parteneri
  function renderPartners() {
    const R = S.R, P = R.part;
    const mg = (l, tok, sub) => '<div class="mg"><div class="l">' + esc(l) + '</div><div class="v">' + (tok ? NB(tok) : 'n/a') + '</div><small>' + sub + '</small></div>';
    $('partKpi').innerHTML = mg('Creanțe clienți', P.recv, P.recvD == null ? '' : 'variație ' + esc(L(P.recvD))) + mg('Datorii comerciale', P.furn, P.furnD == null ? '' : 'variație ' + esc(L(P.furnD))) + mg('Durata medie de încasare', P.dso, P.dsoP ? 'luna trecută ' + Math.round(P.dsoP) + ' zile' : '') + mg('Durata medie de plată', P.dpo, 'estimare') + mg('Avansuri acordate (409)', P.adv409, '') + mg('Avansuri primite (419)', P.adv419, '') + (P.top1 != null ? '<div class="mg"><div class="l">Concentrarea creanțelor</div><div class="v">' + P.top1.toFixed(0) + '%</div><small>primul client; primii 5: ' + (P.top5 || 0).toFixed(0) + '%; HHI ' + Math.round(P.hhi || 0) + ' (' + P.nCl + ' clienți)</small></div>' : '') + (P.odClTot ? mg('Creanțe restante', P.odClTot, 'facturi cu scadența depășită') + mg('Datorii restante', P.odFuTot, 'facturi cu scadența depășită') : '');
    $('partFin').innerHTML = P.fin ? kb(P.fin.kind) + esc(P.fin.t) : '';
    const tb = (arr, empty) => (arr.length ? '<thead><tr><th>Partener</th><th>Sold</th><th>Variație</th></tr></thead><tbody>' + arr.map((x) => '<tr><td>' + esc(x.name) + '<small>' + esc(x.c) + '</small></td><td>' + NB(x.tok) + '</td><td class="' + (x.d > 0 ? 'dn' : '') + '">' + esc(L(x.d)) + '</td></tr>').join('') + '</tbody>' : '<tbody><tr><td>' + esc(empty) + '</td></tr></tbody>');
    const lvl = R.level < 2 ? 'Disponibil de la Nivelul 2 (balanță analitică pe parteneri).' : 'Nu există.';
    $('topCl').innerHTML = tb(P.topCl, lvl); $('topFu').innerHTML = tb(P.topFu, lvl);
    const list = (t, arr, warn, empty) => '<div class="mini' + (warn ? ' warn' : '') + '"><h4>' + esc(t) + '</h4>' + (arr.length ? '<ol>' + arr.map((x) => '<li>' + esc(x.name) + ' — ' + NB(x.tok) + (x.d ? ' <span class="note">(' + esc(L(x.d)) + ')</span>' : '') + (x.same ? ' <span class="note">' + x.same + ' luni</span>' : '') + '</li>').join('') + '</ol>' : '<p class="em">' + esc(empty) + '</p>') + '</div>';
    $('partLists').innerHTML = list('Clienți cu solduri în creștere', P.upCl, false, 'Niciunul.') + list('Furnizori cu solduri în creștere', P.upFu, false, 'Niciunul.') + list('Solduri nemodificate (3+ luni)', P.same.filter((x) => x.same >= 3), true, 'Niciunul.') + list('Solduri pe partea neobișnuită', P.wrongSign, true, 'Niciunul.');
    $('overdue').innerHTML = P.odCl ? '<h3>Restanțe pe scadențe (din registrul-jurnal)</h3><div class="scroll"><table class="t"><thead><tr><th>Client</th><th>Restant</th><th>1–30 zile</th><th>31–60</th><th>61–90</th><th>Peste 90</th></tr></thead><tbody>' + P.odCl.slice(0, S.mode === 'detaliat' ? 50 : 8).map((x) => '<tr><td>' + esc(x.name) + '</td><td>' + NB(x.tok) + '</td><td>' + esc(L(x.x.b30)) + '</td><td>' + esc(L(x.x.b60)) + '</td><td>' + esc(L(x.x.b90)) + '</td><td>' + esc(L(x.x.b90p)) + '</td></tr>').join('') + '</tbody></table></div>' + (P.odFu.length ? '<p class="note">Furnizori cu facturi restante: ' + P.odFu.slice(0, 5).map((x) => esc(x.name) + ' ' + NB(x.tok)).join('; ') + '.</p>' : '') : '<p class="note">Restanțele pe scadențe necesită registrul-jurnal cu datele de scadență (Nivel 3).</p>';
  }

  // ------------------------------------------------------------------ 24.7 stocuri
  function renderStocks() {
    const R = S.R, St = R.stock;
    $('stKpi').innerHTML = '<div class="mg"><div class="l">Valoarea totală a stocurilor</div><div class="v">' + NB(St.total) + '</div><small>' + (St.d == null ? '' : 'variație ' + esc(L(St.d)) + ' (' + fp(St.stockG) + ')') + '</small></div><div class="mg"><div class="l">Capital blocat peste media pe 3 luni</div><div class="v">' + NB(St.blocked) + '</div><small>estimare</small></div>';
    $('stTbl').innerHTML = '<thead><tr><th>Grupa</th><th>Sold final</th><th>Variație</th><th>Durata de stocare</th></tr></thead><tbody>' + St.rows.map((x) => '<tr><td>' + esc(x.label) + '</td><td>' + NB(x.tok) + '</td><td>' + esc(L(x.d)) + '</td><td>' + (x.daysTok ? NB(x.daysTok) : '—') + '</td></tr>').join('') + '</tbody>';
    const t = [];
    if (St.stockG != null) t.push(kb('calcul') + 'Față de luna trecută, stocurile au variat cu ' + fp(St.stockG) + ', iar vânzările cu ' + fp(St.saleG) + '.' + (St.stock3G != null ? ' Pe ultimele 3 luni: stocuri ' + fp(St.stock3G) + ', vânzări ' + fp(St.sale3G) + '.' : ''));
    if (St.stockG != null && St.stockG - St.saleG > 10) t.push(kb('calcul') + 'Stocurile cresc semnificativ mai repede decât vânzările: banii rămân blocați în depozit.');
    $('stText').innerHTML = t.join('<br>');
    $('gest').innerHTML = St.gest.length ? '<thead><tr><th>Gestiune / cont</th><th>Sold final</th><th>Media 3 luni</th><th>Abatere</th></tr></thead><tbody>' + St.gest.map((x) => '<tr><td>' + esc(x.name) + '<small>' + esc(x.c) + '</small></td><td>' + NB(x.tok) + '</td><td>' + esc(L(x.av)) + '</td><td class="dn">' + fp(x.dp) + '</td></tr>').join('') + '</tbody>' : '<tbody><tr><td>Nicio gestiune cu variații neobișnuite (abatere peste 25% și peste 20.000 lei).</td></tr></tbody>';
    drawStock();
  }
  function drawStock() {
    const svg = $('stChart'); const W = svg.clientWidth || 500, H = 220; const St = S.R.stock;
    const a = St.hist.map((x) => x.v), b = St.histCA.map((x) => x.v);
    if (a.length < 2) { svg.innerHTML = ''; return; }
    const ia = a.map((v) => (a[0] ? (v / a[0]) * 100 : 100)), ib = b.map((v) => (b[0] ? (v / b[0]) * 100 : 100));
    const mx = Math.max(...ia, ...ib), mn = Math.min(...ia, ...ib); const rg = mx - mn || 1;
    const X = (i) => 34 + (i / (a.length - 1)) * (W - 44), Y = (v) => 10 + (H - 34) * (1 - (v - mn) / rg);
    const ink = getComputedStyle(svg).color;
    const line = (arr, col) => '<polyline points="' + arr.map((v, i) => X(i) + ',' + Y(v)).join(' ') + '" fill="none" stroke="' + col + '" stroke-width="2.5"/>';
    const dark = matchMedia('(prefers-color-scheme: dark)').matches && document.documentElement.dataset.theme !== 'light' || document.documentElement.dataset.theme === 'dark';
    let s = '<line x1="34" x2="' + (W - 10) + '" y1="' + Y(100) + '" y2="' + Y(100) + '" stroke="' + ink + '" stroke-opacity=".25" stroke-dasharray="3 3"/><text x="2" y="' + (Y(100) + 4) + '" font-size="11" fill="' + ink + '">100</text>';
    s += line(ib, '#1b1a17') + line(ia, '#b4532a');
    St.hist.forEach((x, i) => { if (i === 0 || i === a.length - 1 || x.k.slice(5) === '01') s += '<text x="' + X(i) + '" y="' + (H - 6) + '" font-size="11" text-anchor="' + (i === 0 ? 'start' : i === a.length - 1 ? 'end' : 'middle') + '" fill="' + ink + '">' + EL.MONTHS[+x.k.slice(5) - 1].slice(0, 3) + ' ' + x.k.slice(2, 4) + '</text>'; });
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.innerHTML = s;
  }
  const roS = new ResizeObserver(() => S.R && safe(drawStock)); roS.observe($('stChart'));

  // ------------------------------------------------------------------ 24.8 activități
  function renderActivities() {
    const A = S.R.act;
    const rows = [];
    A.list.filter((a) => !a.parent).forEach((a) => { rows.push(a); A.list.filter((c) => c.parent === a.id).forEach((c) => rows.push(c)); });
    $('actTbl').innerHTML = '<thead><tr><th>Activitate</th><th>Venituri</th><th>Cheltuieli directe</th><th>Contribuție</th><th>Marjă</th><th>Luna trecută</th><th>Repartizat comun</th><th>Profit</th><th>Ultimele 6 luni</th><th>Probleme</th></tr></thead><tbody>' +
      rows.map((a) => '<tr><td class="' + (a.parent ? 'actname child' : '') + '">' + (a.parent ? '↳ ' : '<b>') + esc(a.name) + (a.parent ? '' : '</b>') + '</td><td>' + NB(a.tokRv) + '</td><td>' + NB(a.tokDc) + '</td><td>' + NB(a.tokCm) + '</td><td>' + (a.mg == null ? '—' : a.mg.toFixed(1) + '%') + '</td><td>' + (a.p ? esc(L(a.p.cm)) + (a.pmg != null ? '<small>' + a.pmg.toFixed(1) + '%</small>' : '') : '—') + '</td><td>' + (a.alloc != null ? esc(L(a.alloc)) : '<small>nerepartizat</small>') + '</td><td>' + (a.tokPr ? NB(a.tokPr) : '—') + '</td><td>' + spark(a.h) + '</td><td class="l" style="min-width:200px;font-size:14px">' + (a.probs.map(esc).join('<br>') || '<span class="note">—</span>') + '</td></tr>').join('') + '</tbody>';
    $('actCommon').innerHTML = kb('fapt') + 'Cheltuieli comune nerepartizate: ' + NB(A.common) + '. Veniturile neasociate niciunei activități: ' + NB(A.unRev) + '.' + (A.unassigned.length ? ' <span class="note">Conturi fără activitate: ' + A.unassigned.slice(0, 18).map(esc).join(', ') + (A.unassigned.length > 18 ? '…' : '') + '</span>' : '');
  }

  // ------------------------------------------------------------------ 24.9 constatări
  function renderFindings() {
    const R = S.R;
    const counts = {}; R.findings.forEach((f) => (counts[f.cat] = (counts[f.cat] || 0) + 1));
    $('fCats').innerHTML = '<button type="button" class="chip" data-c="" aria-pressed="' + !S.fcat + '">Toate (' + R.findings.length + ')</button>' + Object.entries(R.CATS).map(([c, l]) => '<button type="button" class="chip" data-c="' + c + '" aria-pressed="' + (S.fcat === c) + '"' + (counts[c] ? '' : ' disabled') + '>' + esc(l) + ' (' + (counts[c] || 0) + ')</button>').join('');
    const list = R.findings.filter((f) => !S.fcat || f.cat === S.fcat);
    $('findings').innerHTML = list.map((f) => '<details class="fd s' + f.sev + '" id="' + f.id + '"' + (f.sev === 3 && S.mode !== 'management' ? ' open' : '') + '><summary><span class="c">' + esc(R.CATS[f.cat]) + ' · ' + ['', 'prioritate scăzută', 'prioritate medie', 'prioritate ridicată'][f.sev] + (f.lvl === 3 ? ' · din registrul-jurnal' : '') + '</span><span class="tt">' + kb(f.kind) + esc(f.title) + '</span><span>' + (f.tok ? NB(f.tok) : '') + '</span></summary><dl class="body">' +
      [['Ce s-a întâmplat', f.what], ['De ce poate fi o problemă', f.why], ['Valoarea implicată', f.value == null ? '—' : L(Math.abs(f.value))], ['Influența asupra profitului', f.profit], ['Influența asupra taxelor', f.tax], ['Ce trebuie verificat', f.check], ['Cine ar trebui să ofere explicații', f.who], ['Ce document trebuie solicitat', f.doc]].map(([a, b]) => '<div><dt>' + esc(a) + '</dt><dd>' + esc(b) + '</dd></div>').join('') +
      '<div class="acts">' + (f.acc && f.acc.length ? '<button type="button" class="btn" data-facc="' + f.id + '">Arată-mi conturile</button>' : '') + (f.q ? '<button type="button" class="btn" data-fq="' + f.id + '">Adaugă la întrebări</button>' : '') + '</div></dl></details>').join('') || '<p>Nu au fost identificate probleme în această lună.</p>';
  }
  $('fCats').addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (!b) return; S.fcat = b.dataset.c || null; renderFindings(); });
  $('findings').addEventListener('click', (e) => {
    const a = e.target.closest('[data-facc]'), q = e.target.closest('[data-fq]');
    if (a) { const f = S.R.findings.find((x) => x.id === a.dataset.facc); openDrill([{ t: 'concl', label: f.title, text: f.what }, { t: 'accs', acc: f.acc, label: 'Conturile implicate', jid: f.jid }]); }
    if (q) { const f = S.R.findings.find((x) => x.id === q.dataset.fq); const st = qState(); st.removed = st.removed.filter((x) => x !== 'q-' + S.k + '-' + f.id); if (!S.R.questions.some((x) => x.fid === f.id)) st.added.push(f.q); saveMeta(); renderQuestions(); toast('Întrebarea este în listă.'); }
  });
  document.addEventListener('click', (e) => { const a = e.target.closest('a[data-f]'); if (a) { const d = $(a.dataset.f); if (d) d.open = true; } });

  // ------------------------------------------------------------------ 24.10 întrebări
  function questions() {
    const st = qState();
    const base = S.R.questions.filter((q) => !st.removed.includes(q.id)).map((q) => ({ id: q.id, t: st.edits[q.id] || q.t }));
    return base.concat(st.added.map((t, i) => ({ id: 'add-' + i, t: st.edits['add-' + i] || t, added: true })));
  }
  function renderQuestions() {
    const qs = questions();
    $('qList').innerHTML = qs.map((q) => '<li><div class="q"><label class="sr" for="q_' + esc(q.id) + '">Întrebare</label><textarea id="q_' + esc(q.id) + '" data-q="' + esc(q.id) + '">' + esc(q.t) + '</textarea><button type="button" class="rm" data-rm="' + esc(q.id) + '" aria-label="Elimină întrebarea">✕</button></div></li>').join('') || '<li>Nu există întrebări pentru această lună.</li>';
    $('qMsg').textContent = '';
  }
  $('qList').addEventListener('change', (e) => { const t = e.target.closest('textarea[data-q]'); if (!t) return; qState().edits[t.dataset.q] = t.value; saveMeta(); });
  $('qList').addEventListener('click', (e) => {
    const b = e.target.closest('[data-rm]'); if (!b) return;
    const id = b.dataset.rm, st = qState();
    if (id.startsWith('add-')) { st.added.splice(+id.slice(4), 1); st.edits = Object.fromEntries(Object.entries(st.edits).filter(([k]) => !k.startsWith('add-'))); } else st.removed.push(id);
    saveMeta(); renderQuestions();
  });
  $('qForm').addEventListener('submit', (e) => { e.preventDefault(); const v = $('qNew').value.trim(); if (!v) return; qState().added.push(v); $('qNew').value = ''; saveMeta(); renderQuestions(); });
  const qText = (wa) => { const qs = questions(); const head = 'Întrebări privind situația contabilă – ' + MN(S.k) + ' – ' + (S.ds.company || ''); return wa ? '*' + head + '*\n\n' + qs.map((q, i) => (i + 1) + '. ' + q.t).join('\n\n') : 'Bună ziua,\n\nVă rog să ne ajutați cu următoarele clarificări pentru ' + MN(S.k) + ':\n\n' + qs.map((q, i) => (i + 1) + '. ' + q.t).join('\n') + '\n\nVă mulțumesc,\n'; };
  async function copy(t) { try { await navigator.clipboard.writeText(t); $('qMsg').textContent = 'Lista a fost copiată.'; } catch (e) { $('qMsg').textContent = 'Copierea a fost refuzată de browser. Selectați textul manual.'; showText(t); } }
  $('qMail').addEventListener('click', () => copy(qText(false)));
  $('qWa').addEventListener('click', () => copy(qText(true)));
  $('qTxt').addEventListener('click', async () => { try { const r = await EL.saveFile('intrebari-contabil-' + S.k + '.txt', qText(false)); $('qMsg').textContent = r === 'declined' ? 'Descărcarea a fost anulată.' : 'Fișierul a fost descărcat.'; } catch (e) { $('qMsg').textContent = 'Descărcarea nu este disponibilă aici.'; showText(qText(false)); } });
  function showText(t) { dlg('<div class="dhd"><h2>Text pentru copiere</h2><button class="x" data-close aria-label="Închide">✕</button></div><label for="cpT" class="sr">Text</label><textarea id="cpT" style="width:100%;min-height:300px;font-size:16px">' + esc(t) + '</textarea>'); }

  // ------------------------------------------------------------------ 24.11 recomandări
  function renderRecs() {
    const R = S.R;
    $('recs').innerHTML = R.recGroups.map((g) => { const l = R.recs.filter((r) => r.grp === g); return l.length ? '<div class="rg"><h3>' + esc(g) + ' <span>' + l.length + '</span></h3>' + l.map((r) => '<dl class="rec"><div class="tt"><span class="pr ' + esc(r.pr) + '">' + esc(r.pr) + '</span>' + esc(r.t) + '</div>' + [['Motivul', r.why], ['Datele care o justifică', r.data], ['Impact financiar potențial', r.impact], ['Grad de certitudine', r.cert], ['Termen recomandat', r.term], ['Indicator de urmărit', r.kpi]].map(([a, b]) => '<div><dt>' + esc(a) + '</dt><dd>' + esc(b) + '</dd></div>').join('') + '</dl>').join('') + '</div>' : ''; }).join('');
  }

  // ------------------------------------------------------------------ 24.12 lecții
  function renderLessons() {
    const R = S.R;
    $('lessNote').textContent = R.level === 3 ? 'Operațiuni reale din registrul-jurnal al lunii, alese automat. Cele pe care nu le-ați studiat apar primele.' : 'Registrul-jurnal nu este disponibil: exemplele sunt ipotetice și sunt marcate ca atare.';
    $('lessons').innerHTML = R.lessons.map((l) => '<article class="ls">' + (l.real ? '' : '<span class="hyp">Exemplu ipotetic</span> ') + (l.studied ? '' : '<span class="new">Nestudiat</span>') + '<h4>' + esc(l.title) + '</h4>' +
      (l.e ? '<div class="je"><span>Debit</span><span>' + esc(l.e.d) + ' ' + esc(l.dn) + '</span><span></span><span>Credit</span><span>' + esc(l.e.c) + ' ' + esc(l.cn) + '</span><span>' + nb(tokId(addRef('Articol ' + (l.e.dn || ''), l.e.v, { kind: 'fapt', f: l.e.ex + ' · ' + l.e.date, acc: [l.e.d, l.e.c], art: l.e.id }))) + '</span><span class="note" style="grid-column:1/-1">' + esc(l.e.date + ' · ' + (l.e.dt || '') + ' ' + (l.e.dn || '') + (l.e.p ? ' · ' + l.e.p : '') + ' · ' + (l.e.ex || '')) + '</span></div>' : '') +
      '<dl><dt>Ce operațiune economică a avut loc</dt><dd>' + esc(l.op) + '</dd><dt>Ce conturi s-au folosit și de ce</dt><dd>' + esc(l.why) + '</dd><dt>Cum a fost influențat profitul</dt><dd>' + esc(l.profit) + '</dd><dt>Cum au fost influențați banii</dt><dd>' + esc(l.cash) + '</dd><dt>Dacă nu era înregistrată</dt><dd>' + esc(l.miss) + '</dd><dt>Greșeli frecvente</dt><dd>' + esc(l.err) + '</dd></dl>' +
      '<label><input type="checkbox" data-ls="' + l.id + '"' + (l.studied ? ' checked' : '') + '> Am înțeles această operațiune</label></article>').join('');
  }
  $('lessons').addEventListener('change', (e) => { const c = e.target.closest('[data-ls]'); if (!c) return; const st = new Set(S.meta.studied); c.checked ? st.add(c.dataset.ls) : st.delete(c.dataset.ls); S.meta.studied = [...st]; saveMeta(); });

  // ------------------------------------------------------------------ verificări și balanță
  function renderChecks() {
    $('checks').innerHTML = S.R.checks.map((c) => '<li class="' + (c.ok ? 'ok' : 'bad') + '">' + esc(c.label) + (c.ok ? '' : ' — diferență ' + esc(typeof c.diff === 'number' && Math.abs(c.diff) > 5 ? L(c.diff, 1) : c.diff)) + (c.note ? ' <span class="note">' + esc(c.note) + '</span>' : '') + '</li>').join('');
    renderBal();
  }
  function renderBal() {
    if (S.mode !== 'detaliat') { $('balTbl').innerHTML = ''; return; }
    const B = S.model.base(S.k); const q = deacc($('balQ').value.trim());
    const rows = B.leaves.map((c) => B.rows[c]).filter((r) => !q || deacc(r.code + ' ' + r.name).includes(q));
    $('balTbl').innerHTML = '<thead><tr><th>Cont</th><th>Denumire</th><th>Sold inițial D</th><th>Sold inițial C</th><th>Rulaj D</th><th>Rulaj C</th><th>Sold final D</th><th>Sold final C</th></tr></thead><tbody>' + rows.slice(0, 400).map((r) => '<tr class="click" data-acc="' + esc(r.code) + '" style="cursor:pointer"><td>' + esc(r.code) + '</td><td class="l">' + esc(r.name) + '</td><td>' + esc(L(r.od)) + '</td><td>' + esc(L(r.oc)) + '</td><td>' + esc(L(r.rcd)) + '</td><td>' + esc(L(r.rcc)) + '</td><td>' + esc(L(r.fd)) + '</td><td>' + esc(L(r.fc)) + '</td></tr>').join('') + '</tbody>';
  }
  $('balQ').addEventListener('input', renderBal);
  $('balTbl').addEventListener('click', (e) => { const tr = e.target.closest('tr[data-acc]'); if (tr) openDrill([{ t: 'acc', code: tr.dataset.acc }]); });

  // ------------------------------------------------------------------ sertarul de detaliu (drill-down)
  const D = { stack: [], view: 'calc' };
  const TOOLS = [['simple', 'Explică-mi mai simplu'], ['calc', 'Arată-mi cum ai calculat'], ['accs', 'Arată-mi conturile'], ['docs', 'Arată-mi documentele'], ['prev', 'Compară cu luna precedentă'], ['ly', 'Compară cu anul trecut'], ['why', 'De ce s-a întâmplat asta?'], ['pimp', 'Ce impact are asupra profitului?'], ['cimp', 'Ce impact are asupra banilor?'], ['check', 'Ce ar trebui să verific?'], ['sim', 'Simulează o modificare'], ['addq', 'Adaugă la lista de întrebări pentru contabil']];
  function openRef(id, concl) { const r = S.R.refs[id]; if (!r) return; D.view = 'calc'; openDrill((concl ? [concl] : []).concat([{ t: 'ref', id }])); }
  function openDrill(stack) { D.stack = stack; showDrill(); $('dr').classList.add('open'); $('dr').setAttribute('aria-hidden', 'false'); $('scrim').hidden = false; setTimeout(() => $('drX').focus(), 50); }
  function closeDrill() { $('dr').classList.remove('open'); $('dr').setAttribute('aria-hidden', 'true'); $('scrim').hidden = true; }
  $('drX').addEventListener('click', closeDrill); $('scrim').addEventListener('click', closeDrill);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('dr').classList.contains('open')) closeDrill(); });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button.n[data-r]'); if (b) { e.stopPropagation(); const fd = b.closest('.fd'); const concl = fd ? { t: 'concl', label: S.R.findings.find((f) => f.id === fd.id)?.title || '', text: S.R.findings.find((f) => f.id === fd.id)?.what || '' } : b.closest('#narr,#rNarr,#verdict') ? { t: 'concl', label: 'Concluzie', text: plain(b.closest('p')?.textContent || '') } : null; openRef(b.dataset.r, concl); return; }
    const w = e.target.closest('.wf .w[data-r]'); if (w && !e.target.closest('button')) openRef(w.dataset.r);
  });
  const crumbName = { concl: 'Concluzie', ref: 'Indicator', accs: 'Conturi', syn: 'Cont sintetic', acc: 'Cont analitic', art: 'Articol contabil', doc: 'Document justificativ' };
  function showDrill() {
    const top = D.stack[D.stack.length - 1];
    $('crumbs').innerHTML = D.stack.map((s, i) => (i ? '<span>›</span>' : '') + '<button type="button" data-i="' + i + '"' + (i === D.stack.length - 1 ? ' aria-current="step"' : '') + '>' + esc(crumbName[s.t]) + '</button>').join('');
    const B = S.model.base(S.k);
    const refTop = D.stack.slice().reverse().find((s) => s.t === 'ref');
    const r = refTop ? S.R.refs[refTop.id] : null;
    if (top.t === 'concl') { $('drHead').innerHTML = '<div class="lbl">' + esc(top.label) + '</div><p>' + esc(top.text) + '</p>'; $('drTools').innerHTML = ''; $('drBody').innerHTML = D.stack[1] ? '<button class="btn" data-i="1">Continuă la ' + esc(crumbName[D.stack[1].t].toLowerCase()) + '</button>' : ''; return; }
    if (top.t === 'ref') {
      $('drHead').innerHTML = '<div class="lbl">' + esc(r.label) + ' · ' + esc(MN(r.mk || S.k)) + '</div><div class="big">' + esc(V(r.v, r.fmt)) + '</div>' + kb(r.kind);
      $('drTools').innerHTML = TOOLS.map(([k, l]) => '<button type="button" data-v="' + k + '" aria-pressed="' + (D.view === k) + '">' + esc(l) + '</button>').join('');
      $('drBody').innerHTML = refView(r, D.view, B);
      return;
    }
    $('drTools').innerHTML = '';
    if (top.t === 'accs') { $('drHead').innerHTML = '<div class="lbl">' + esc(top.label || 'Conturi') + '</div>'; $('drBody').innerHTML = accList(top.acc || [], B, top.jid); return; }
    if (top.t === 'syn') { const rows = B.leaves.filter((c) => syn(c) === top.code || c === top.code || c.startsWith(top.code)); $('drHead').innerHTML = '<div class="lbl">Cont sintetic ' + esc(top.code) + '</div><div class="big">' + esc(B.name(top.code) !== top.code ? B.name(top.code) : (rows[0] && B.name(rows[0]).split('–')[0]) || top.code) + '</div>'; $('drBody').innerHTML = leafTable(rows, B); return; }
    if (top.t === 'acc') { $('drHead').innerHTML = '<div class="lbl">Cont ' + esc(top.code) + '</div><div class="big">' + esc(B.name(top.code)) + '</div>'; $('drBody').innerHTML = accView(top.code, B, top.all); return; }
    if (top.t === 'art') { const e = B.jrn && B.jrn.find((x) => x.id === top.id); $('drHead').innerHTML = '<div class="lbl">Articol contabil</div><div class="big">' + esc(e ? L(e.v, 1) : '') + '</div>'; $('drBody').innerHTML = e ? artView(e, B) : '<p>Articolul nu a fost găsit.</p>'; return; }
    if (top.t === 'doc') { $('drHead').innerHTML = '<div class="lbl">Document justificativ</div><div class="big">' + esc(top.dn) + '</div>'; $('drBody').innerHTML = docView(top.dn, top.date, B); }
  }
  $('crumbs').addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (!b) return; D.stack = D.stack.slice(0, +b.dataset.i + 1); showDrill(); });
  $('drTools').addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (!b) return; D.view = b.dataset.v; showDrill(); });
  $('drBody').addEventListener('click', (e) => {
    const i = e.target.closest('[data-i]'); if (i) { D.stack = D.stack.slice(0, +i.dataset.i + 1); showDrill(); return; }
    const s = e.target.closest('[data-syn]'); if (s) { D.stack.push({ t: 'syn', code: s.dataset.syn }); showDrill(); return; }
    const a = e.target.closest('[data-acc]'); if (a) { D.stack.push({ t: 'acc', code: a.dataset.acc }); showDrill(); return; }
    const ar = e.target.closest('[data-art]'); if (ar) { D.stack.push({ t: 'art', id: +ar.dataset.art }); showDrill(); return; }
    const dc = e.target.closest('[data-doc]'); if (dc) { D.stack.push({ t: 'doc', dn: dc.dataset.doc, date: dc.dataset.date }); showDrill(); return; }
    const all = e.target.closest('[data-all]'); if (all) { D.stack[D.stack.length - 1].all = !D.stack[D.stack.length - 1].all; showDrill(); return; }
    const q = e.target.closest('[data-addq]'); if (q) { qState().added.push(q.dataset.addq); saveMeta(); renderQuestions(); toast('Întrebarea a fost adăugată la lista pentru contabil.'); return; }
    const sv = e.target.closest('[data-v2]'); if (sv) { D.view = sv.dataset.v2; showDrill(); }
  });
  $('drBody').addEventListener('input', (e) => { if (e.target.closest('.sim')) simCalc(); });

  const leavesFor = (acc, B) => { const pats = (acc || []).filter(Boolean); return B.leaves.filter((c) => pats.some((p) => m(c, p) || c === p)).concat(Object.keys(B.mov).filter((c) => !B.isLeaf.has(c) && pats.some((p) => m(c, p)))); };
  const isPL = (c) => /^[67]/.test(c);
  function leafTable(codes, B) {
    if (!codes.length) return '<p class="note">Nu există conturi în balanța lunii pentru acest element.</p>';
    const pl = codes.filter(isPL), bs = codes.filter((c) => !isPL(c));
    let h = '';
    if (pl.length) h += '<h3 class="sm">Venituri și cheltuieli (mișcarea lunii)</h3><table class="t"><thead><tr><th>Cont</th><th>Luna</th><th>Metodă</th></tr></thead><tbody>' + pl.map((c) => '<tr class="click" data-acc="' + esc(c) + '"><td>' + esc(c) + '<small>' + esc(B.name(c)) + '</small></td><td>' + esc(L(B.mov[c] || 0)) + '</td><td><small>' + esc(B.method[c] || '') + '</small></td></tr>').join('') + '<tr class="b"><td>Total</td><td>' + esc(L(sum(pl, (c) => B.mov[c] || 0))) + '</td><td></td></tr></tbody></table>';
    if (bs.length) h += '<h3 class="sm">Solduri</h3><table class="t"><thead><tr><th>Cont</th><th>Sold inițial</th><th>Rulaj D</th><th>Rulaj C</th><th>Sold final</th></tr></thead><tbody>' + bs.filter((c) => B.rows[c]).map((c) => { const r = B.rows[c]; return '<tr class="click" data-acc="' + esc(c) + '"><td>' + esc(c) + '<small>' + esc(r.name) + '</small></td><td>' + esc(L(r.od - r.oc)) + '</td><td>' + esc(L(r.rcd)) + '</td><td>' + esc(L(r.rcc)) + '</td><td>' + esc(L(r.fd - r.fc)) + '</td></tr>'; }).join('') + '</tbody></table><p class="note">Sold pozitiv = debitor, negativ = creditor.</p>';
    return h;
  }
  function accList(acc, B, jid) {
    const codes = leavesFor(acc, B);
    const syns = [...new Set(codes.map((c) => syn(c)))];
    let h = '<p class="note">Conturi sintetice implicate. Apăsați pentru analitice, articole și documente.</p><table class="t"><thead><tr><th>Cont sintetic</th><th>Analitice</th><th>Valoare</th></tr></thead><tbody>' + syns.map((s) => { const cs = codes.filter((c) => syn(c) === s); const v = isPL(s) ? sum(cs, (c) => B.mov[c] || 0) : sum(cs.filter((c) => B.rows[c]), (c) => B.net(c)); return '<tr class="click" data-syn="' + esc(s) + '"><td>' + esc(s) + '<small>' + esc((B.name(s) !== s ? B.name(s) : B.name(cs[0]).split(' – ')[0]) || '') + '</small></td><td>' + cs.length + '</td><td>' + esc(L(v)) + (isPL(s) ? '<small>mișcarea lunii</small>' : '<small>sold final</small>') + '</td></tr>'; }).join('') + '</tbody></table>';
    if (jid && B.jrn) h += '<h3 class="sm">Articolele implicate</h3>' + artTable(B.jrn.filter((e) => jid.includes(e.id)));
    return h;
  }
  function artTable(list) {
    if (!list.length) return '<p class="note">Nu există articole.</p>';
    return '<table class="t"><thead><tr><th>Data / document</th><th>Debit = Credit</th><th>Sumă</th></tr></thead><tbody>' + list.slice(0, 300).map((e) => '<tr class="click" data-art="' + e.id + '"><td>' + esc(e.date) + '<small>' + esc((e.dt || '') + ' ' + (e.dn || '')) + (e.p ? ' · ' + esc(e.p) : '') + '</small></td><td class="l">' + esc(e.d) + ' = ' + esc(e.c) + '<small>' + esc(e.ex || '') + '</small></td><td>' + esc(L(e.v, 1)) + '</td></tr>').join('') + '</tbody></table>' + (list.length > 300 ? '<p class="note">Se afișează primele 300 din ' + list.length + ' articole.</p>' : '');
  }
  function accView(code, B, all) {
    const r = B.rows[code];
    let h = r ? '<table class="t"><tbody><tr><td>Sold inițial</td><td>' + esc(L(r.od - r.oc, 1)) + '</td></tr><tr><td>Rulaj debitor</td><td>' + esc(L(r.rcd, 1)) + '</td></tr><tr><td>Rulaj creditor</td><td>' + esc(L(r.rcc, 1)) + '</td></tr><tr class="b"><td>Sold final</td><td>' + esc(L(r.fd - r.fc, 1)) + '</td></tr>' + (isPL(code) ? '<tr><td>Mișcarea lunii (fără închideri)</td><td>' + esc(L(B.mov[code] || 0, 1)) + '</td></tr>' : '') + '</tbody></table>' : '';
    const ks = S.model.keys.filter((k) => k <= S.k).slice(-13);
    const vals = ks.map((k) => { const b = S.model.base(k); S.model.metrics(k); return isPL(code) ? b.mov[code] || 0 : b.rows[code] ? b.net(code) : 0; });
    h += hist13(ks, vals, isPL(code) ? 'Mișcarea lunară' : 'Sold final');
    if (!B.jrn) return h + '<p class="note">Registrul-jurnal nu este importat pentru această lună: navigarea se oprește la nivelul contului analitic (Nivel ' + B.level + ').</p>';
    const list = B.jrn.filter((e) => (e.d === code || e.c === code) && (all || !e.cl));
    const ncl = B.jrn.filter((e) => (e.d === code || e.c === code) && e.cl).length;
    return h + '<h3 class="sm">Articole contabile în ' + esc(MN(S.k)) + '</h3>' + (ncl ? '<p><button class="btn" data-all="1">' + (all ? 'Ascunde' : 'Arată') + ' articolele de închidere (' + ncl + ')</button></p>' : '') + artTable(list);
  }
  function artView(e, B) {
    return '<table class="t"><tbody><tr><td>Data</td><td>' + esc(e.date) + '</td></tr><tr><td>Document</td><td>' + esc((e.dt || '') + ' ' + (e.dn || '')) + '</td></tr><tr><td>Partener</td><td>' + esc(e.p || '—') + '</td></tr><tr><td>Explicație</td><td>' + esc(e.ex || '') + '</td></tr><tr><td>Debit</td><td><button class="btn ghost2" data-acc="' + esc(e.d) + '">' + esc(e.d + ' ' + B.name(e.d)) + '</button></td></tr><tr><td>Credit</td><td><button class="btn ghost2" data-acc="' + esc(e.c) + '">' + esc(e.c + ' ' + B.name(e.c)) + '</button></td></tr><tr class="b"><td>Sumă</td><td>' + esc(L(e.v, 1)) + '</td></tr>' + (e.due ? '<tr><td>Scadență</td><td>' + esc(e.due) + '</td></tr>' : '') + (e.cl ? '<tr><td colspan="2" class="note">Articol de închidere a conturilor de venituri și cheltuieli (nu este o operațiune economică).</td></tr>' : '') + '</tbody></table>' + (e.dn ? '<p><button class="btn pri" data-doc="' + esc(e.dn) + '" data-date="' + esc(e.date) + '">Deschide documentul ' + esc(e.dn) + '</button></p>' : '');
  }
  function docView(dn, date, B) {
    const list = (B.jrn || []).filter((e) => e.dn === dn);
    const e0 = list[0] || {};
    return '<p>' + kb('fapt') + esc((e0.dt || 'Document') + ' nr. ' + dn) + (e0.p ? ' · ' + esc(e0.p) : '') + ' · ' + esc(e0.date || date || '') + (e0.due ? ' · scadență ' + esc(e0.due) : '') + '</p><p class="note">Documentul este reconstituit din articolele contabile care îl menționează. Imaginea sau fișierul documentului nu fac parte din datele importate.</p>' + artTable(list) + '<p>Total articole: <b>' + esc(L(sum(list, (x) => x.v), 1)) + '</b></p>';
  }
  function hist13(ks, vals, label) {
    const mx = Math.max(...vals.map(Math.abs), 1);
    return '<p class="note">' + esc(label) + ', ultimele ' + ks.length + ' luni</p><div class="bars13">' + vals.map((v, i) => '<i class="' + (ks[i] === S.k ? 'cur ' : '') + (v < 0 ? 'neg' : '') + '" style="height:' + Math.max(1, (Math.abs(v) / mx) * 100) + '%" title="' + esc(MN(ks[i]) + ': ' + L(v)) + '"></i>').join('') + '</div><div class="bars13l">' + ks.map((k) => '<span>' + EL.MONTHS[+k.slice(5) - 1].slice(0, 3) + '</span>').join('') + '</div>';
  }
  const typeOf = (r) => { const a = (r.acc || [])[0] || ''; if (r.fmt === 'pct') return 'pct'; if (r.fmt === 'zile') return 'zile'; if (/^6/.test(a)) return 'exp'; if (/^7/.test(a)) return 'rev'; if (/^(512|531|532|541)/.test(a)) return 'cash'; if (/^(411|413|418|461|409)/.test(a)) return 'recv'; if (/^(40|42|43|44|457|462)/.test(a)) return 'pay'; if (/^3/.test(a)) return 'stock'; if (/^(16)/.test(a)) return 'debt'; return 'other'; };
  function refView(r, v, B) {
    const R = S.R, ty = typeOf(r);
    const val = (k) => (r.s ? r.s(k) : null);
    const kP = EL.addM(S.k, -1), kL = EL.addM(S.k, -12);
    if (v === 'simple') {
      const mean = { exp: 'Este o cheltuială: cu cât este mai mare, cu atât profitul este mai mic.', rev: 'Este un venit: arată cât am câștigat din vânzări sau din alte surse, înainte de cheltuieli.', cash: 'Sunt banii pe care îi avem efectiv în conturi și în casierie.', recv: 'Sunt bani pe care alții ni-i datorează: i-am câștigat, dar încă nu i-am primit.', pay: 'Sunt bani pe care îi datorăm altora și care vor ieși din cont.', stock: 'Sunt bani transformați în marfă, materii prime sau produse care încă nu au fost vândute.', pct: 'Este un procent: arată cât rămâne din fiecare 100 de lei vânduți.', zile: 'Este un număr mediu de zile.', debt: 'Este o datorie pe termen lung (credit sau leasing).', other: '' }[ty];
      const p = val(kP);
      return '<p class="lede">Pe scurt: <b>' + esc(r.label) + '</b> a fost <b>' + esc(V(r.v, r.fmt)) + '</b> în ' + esc(MN(r.mk || S.k)) + '.' + (p != null && r.s && !r.delta ? ' Luna trecută: ' + esc(V(p, r.fmt)) + ' (' + fp(pct(r.v, p)) + ').' : '') + '</p><p>' + esc(mean) + '</p><p>' + kb(r.kind) + esc({ fapt: 'Valoarea este preluată direct din datele contabile.', calcul: 'Valoarea este obținută printr-un calcul matematic din datele contabile; formula este la „Arată-mi cum ai calculat”.', estimare: 'Valoarea este o estimare: se bazează pe ipoteze rezonabile, dar nu este exactă.', ipoteza: 'Este o ipoteză care trebuie confirmată.', explicatie: 'Este o posibilă explicație, nu o cauză demonstrată.', verificare: 'Informația trebuie verificată cu contabilul.' }[r.kind] || '') + '</p>';
    }
    if (v === 'calc') {
      let h = '<div class="f"><b>Formula:</b> ' + esc(r.f || 'Valoare preluată din datele importate.') + '</div>';
      if (r.acc && r.acc.length) { const codes = leavesFor(r.acc, B); if (codes.length && codes.length <= 60) h += leafTable(codes, B); else if (codes.length) h += '<p>Calculul folosește ' + codes.length + ' conturi. <button class="btn" data-v2="accs">Arată conturile</button></p>'; }
      if (r.art && B.jrn) { const e = B.jrn.find((x) => x.id === r.art); if (e) h += artTable([e]); }
      if (r.jid && B.jrn) h += artTable(B.jrn.filter((e) => r.jid.includes(e.id)));
      return h + '<p class="note">' + esc(R.plMethod) + '</p>';
    }
    if (v === 'accs') return r.acc && r.acc.length ? accList(r.acc, B, r.jid) : '<p class="note">Acest indicator nu se leagă direct de conturi (de exemplu, o medie sau un raport).</p>';
    if (v === 'docs') {
      if (!B.jrn) return '<p class="note">Documentele sunt disponibile doar la Nivelul 3 (registrul-jurnal importat). Nivelul curent: ' + B.level + '.</p>';
      const codes = new Set(leavesFor(r.acc || [], B));
      const list = B.jrn.filter((e) => !e.cl && (codes.has(e.d) || codes.has(e.c) || (r.jid && r.jid.includes(e.id))));
      const docs = {}; list.forEach((e) => { const k = e.dn || 'fără număr'; (docs[k] = docs[k] || { dn: k, date: e.date, p: e.p, dt: e.dt, v: 0, n: 0 }); docs[k].v += e.v; docs[k].n++; });
      const arr = Object.values(docs).sort((a, b) => b.v - a.v);
      return arr.length ? '<p class="note">' + arr.length + ' documente, ordonate după valoare.</p><table class="t"><thead><tr><th>Document</th><th>Partener</th><th>Valoare</th></tr></thead><tbody>' + arr.slice(0, 200).map((d) => '<tr class="click" data-doc="' + esc(d.dn) + '" data-date="' + esc(d.date) + '"><td>' + esc(d.dt + ' ' + d.dn) + '<small>' + esc(d.date) + '</small></td><td class="l">' + esc(d.p || '—') + '</td><td>' + esc(L(d.v, 1)) + '</td></tr>').join('') + '</tbody></table>' : '<p class="note">Nu există documente pentru conturile acestui indicator.</p>';
    }
    if (v === 'prev' || v === 'ly') {
      if (!r.s) return '<p class="note">Comparația nu este disponibilă pentru acest element.</p>';
      const k2 = v === 'prev' ? kP : kL; const a = r.v, b = val(k2);
      const ks = S.model.keys.filter((k) => k <= S.k).slice(-13);
      return '<table class="t"><tbody><tr><td>' + esc(MN(S.k)) + '</td><td>' + esc(V(a, r.fmt)) + '</td></tr><tr><td>' + esc(MN(k2)) + '</td><td>' + (b == null ? 'Luna nu este încărcată' : esc(V(b, r.fmt))) + '</td></tr>' + (b != null ? '<tr class="b"><td>Diferență</td><td>' + esc(r.fmt === 'pct' ? (a - b).toFixed(1) + ' p.p.' : V(a - b, r.fmt)) + ' (' + fp(pct(a, b)) + ')</td></tr>' : '') + '</tbody></table>' + hist13(ks, ks.map((k) => val(k) || 0), r.label);
    }
    if (v === 'why') {
      let h = '';
      const p = r.s ? val(kP) : null;
      if (p != null && !r.delta) h += '<p>' + kb('calcul') + 'Variația față de luna precedentă: ' + esc(V(r.v - p, r.fmt)) + ' (' + fp(pct(r.v, p)) + ').</p>';
      const codes = leavesFor(r.acc || [], B);
      const BP = S.model.keys.includes(kP) ? S.model.base(kP) : null;
      if (codes.length && BP) {
        const d = codes.map((c) => ({ c, v: isPL(c) ? (B.mov[c] || 0) - (BP.mov[c] || 0) : (B.rows[c] ? B.net(c) : 0) - (BP.rows[c] ? BP.net(c) : 0) })).filter((x) => Math.abs(x.v) > 0.5).sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).slice(0, 8);
        if (d.length) h += '<p>' + kb('fapt') + 'Conturile care au contribuit cel mai mult la variație:</p><table class="t"><tbody>' + d.map((x) => '<tr class="click" data-acc="' + esc(x.c) + '"><td>' + esc(x.c) + '<small>' + esc(B.name(x.c)) + '</small></td><td>' + esc(L(x.v)) + '</td></tr>').join('') + '</tbody></table>';
        if (B.jrn) {
          const cs = new Set(codes); const bp = {};
          B.jrn.forEach((e) => { if (e.cl || !e.p) return; if (cs.has(e.d) || cs.has(e.c)) bp[e.p] = (bp[e.p] || 0) + e.v; });
          const top = Object.entries(bp).sort((a, b) => b[1] - a[1]).slice(0, 5);
          if (top.length) h += '<p>' + kb('fapt') + 'Partenerii cu cele mai mari sume în aceste conturi în luna curentă: ' + top.map(([n, v]) => esc(n) + ' (' + esc(L(v)) + ')').join('; ') + '.</p>';
        }
      }
      const ca = R.cmp.ca; if (ca.prev && (ty === 'exp' || ty === 'stock')) h += '<p>' + kb('explicatie') + 'Pentru comparație, vânzările au variat cu ' + fp(pct(ca.cur, ca.prev)) + '. O variație apropiată ar putea fi explicată de volumul activității; o corelație nu demonstrează însă cauza.</p>';
      const fs = R.findings.filter((f) => (f.acc || []).some((a) => (r.acc || []).some((b) => m(a, b) || m(b, a))));
      if (fs.length) h += '<p>' + kb('verificare') + 'Constatări legate de acest element: ' + fs.map((f) => esc(f.title)).join('; ') + '.</p>';
      return (h || '<p class="note">Nu există suficiente date pentru a descompune variația.</p>') + '<p class="note">Analiza arată unde s-a produs variația (conturi, parteneri). Cauza economică (preț, cantitate, decizie) trebuie confirmată de persoanele responsabile: nu este dedusă automat.</p>';
    }
    if (v === 'pimp') return '<p>' + esc(r.profit || { exp: 'Fiecare leu de cheltuială reduce profitul înainte de impozitare cu 1 leu. La impozitul pe profit de 16%, profitul net scade cu aproximativ 0,84 lei, dacă cheltuiala este deductibilă.', rev: 'Fiecare leu de venit crește profitul înainte de impozitare cu 1 leu, înainte de costurile aferente.', cash: 'Disponibilul nu influențează profitul: este rezultatul încasărilor și plăților.', recv: 'Creanțele nu influențează profitul (venitul a fost deja recunoscut). Doar dacă devin neîncasabile, ajustarea lor reduce profitul.', pay: 'Datoriile nu influențează profitul; cheltuiala a fost recunoscută la primirea facturii.', stock: 'Stocurile influențează profitul doar când sunt consumate sau vândute (prin costul lor). Un stoc supraevaluat ascunde costuri.', debt: 'Principalul nu influențează profitul; doar dobânda este cheltuială.', pct: 'Este un indicator de profitabilitate: nu modifică profitul, ci îl descrie.', zile: 'Nu influențează direct profitul.', other: 'Impactul depinde de natura elementului.' }[ty]) + '</p>' + (r.taxImp ? '<p><b>Taxe:</b> ' + esc(r.taxImp) + '</p>' : '');
    if (v === 'cimp') return '<p>' + esc(r.cashImp || { exp: 'Cheltuiala scoate bani din cont când este plătită, nu când este înregistrată. Amortizarea nu scoate niciodată bani.', rev: 'Venitul aduce bani doar când este încasat. Vânzările pe factură cresc mai întâi creanțele.', cash: 'Este chiar valoarea banilor disponibili.', recv: 'O creștere a creanțelor înseamnă bani care încă nu au intrat. Fiecare leu încasat mai repede crește disponibilul cu 1 leu.', pay: 'O creștere a datoriilor amână ieșirea banilor; la scadență, banii vor ieși.', stock: 'O creștere a stocurilor înseamnă bani blocați. Reducerea stocului cu 1 leu eliberează 1 leu (dacă nu se reface aprovizionarea).', debt: 'Rambursarea principalului scoate bani din cont, chiar dacă nu este cheltuială.', pct: '—', zile: 'Fiecare zi în plus de încasare blochează aproximativ o treizecime din facturarea lunară.', other: '—' }[ty]) + '</p>';
    if (v === 'check') return '<ul class="dots">' + [r.check, ty === 'exp' && 'Facturile și contractele care stau la baza cheltuielii', ty === 'rev' && 'Facturile emise și rapoartele de vânzări', ty === 'recv' && 'Scadențarul și confirmările de sold de la clienți', ty === 'pay' && 'Scadențarul furnizorilor și extrasele de cont', ty === 'stock' && 'Listele de inventar și rapoartele de gestiune', ty === 'cash' && 'Extrasele bancare și registrul de casă de la final de lună', 'Fișa contului ' + ((r.acc || [])[0] || '') + ' pentru ' + MN(S.k)].filter(Boolean).map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>';
    if (v === 'sim') {
      D.simRef = r;
      return '<p>Modificați valoarea și vedeți efectul estimat. Calculul presupune că restul elementelor rămân neschimbate.</p><div class="sim"><label for="simP">Modificare (%)<input id="simP" type="number" inputmode="decimal" value="-10" step="1"></label><label for="simL">sau valoare nouă (lei)<input id="simL" type="number" inputmode="decimal" placeholder="' + esc(Math.round(r.v || 0)) + '"></label></div><div id="simOut"></div>';
    }
    if (v === 'addq') {
      const p = r.s ? val(kP) : null;
      const accs = (r.acc || []).slice(0, 6).join(', ');
      const q = 'Puteți detalia ' + r.label.charAt(0).toLowerCase() + r.label.slice(1) + ' de ' + V(r.v, r.fmt) + ' din ' + MN(S.k) + (accs ? ' (conturile ' + accs + ')' : '') + '? ' + (p != null && !r.delta ? 'Care este explicația variației față de ' + MN(kP) + ' (' + V(r.v - p, r.fmt) + ')?' : 'Ce operațiuni o compun?');
      return '<p>Întrebarea propusă:</p><div class="f">' + esc(q) + '</div><p><button class="btn pri" data-addq="' + esc(q) + '">Adaugă la lista de întrebări</button></p>';
    }
    return '';
  }
  function simCalc() {
    const r = D.simRef; if (!r) return; const out = $('simOut'); if (!out) return;
    const p = parseFloat($('simP').value), l = parseFloat($('simL').value);
    const nv = !isNaN(l) ? l : r.v * (1 + (isNaN(p) ? 0 : p) / 100);
    const d = nv - r.v, ty = typeOf(r), M = S.model.metrics(S.k);
    let h = '<table class="t"><tbody><tr><td>Valoare actuală</td><td>' + esc(V(r.v, r.fmt)) + '</td></tr><tr><td>Valoare simulată</td><td>' + esc(V(nv, r.fmt)) + '</td></tr><tr class="b"><td>Diferență</td><td>' + esc(V(d, r.fmt)) + '</td></tr>';
    if (ty === 'exp' || ty === 'rev') {
      const dp = ty === 'exp' ? -d : d; const net = M.net + dp * 0.84;
      h += '<tr><td>Profit înainte de impozitare</td><td>' + esc(L(M.pbt)) + ' → ' + esc(L(M.pbt + dp)) + '</td></tr><tr><td>Profit net (estimat, impozit 16%)</td><td>' + esc(L(M.net)) + ' → ' + esc(L(net)) + '</td></tr><tr><td>Marja netă</td><td>' + (M.ca ? ((M.net / M.ca) * 100).toFixed(1) + '% → ' + ((net / (M.ca + (ty === 'rev' && (r.acc || []).some((a) => /^70/.test(a)) ? d : 0))) * 100).toFixed(1) + '%' : 'n/a') + '</td></tr><tr><td>Bani (dacă se încasează/plătește în lună)</td><td>' + esc(L(dp)) + '</td></tr>';
    } else if (['recv', 'stock'].includes(ty)) h += '<tr><td>Efect asupra banilor</td><td>' + esc(L(-d)) + '</td></tr><tr><td>Efect asupra profitului</td><td>0 lei (doar dacă nu este o pierdere)</td></tr>';
    else if (['pay', 'debt'].includes(ty)) h += '<tr><td>Efect asupra banilor</td><td>' + esc(L(d)) + '</td></tr>';
    out.innerHTML = h + '</tbody></table><p>' + kb('estimare') + '<span class="note">Simularea este o estimare liniară și nu modifică datele.</span></p>';
  }
  const obs = new MutationObserver(() => { if (D.view === 'sim' && $('simOut') && !$('simOut').innerHTML) simCalc(); }); obs.observe($('drBody'), { childList: true });

  // ------------------------------------------------------------------ dialoguri
  function dlg(html) { $('dlgBody').innerHTML = html; const d = $('dlg'); if (!d.open) d.showModal(); }
  $('dlg').addEventListener('click', (e) => { if (e.target.closest('[data-close]') || e.target === $('dlg')) $('dlg').close(); });
  const closeMenu = () => ($('mMore').open = false);

  // ---- Import
  let pending = [];
  $('bImport').addEventListener('click', openImport);
  function openImport() {
    pending = [];
    dlg('<div class="dhd"><h2>Importă balanța și registrul-jurnal</h2><button class="x" data-close aria-label="Închide">✕</button></div>' +
      '<p>Încărcați balanța de verificare a lunii (CSV sau Excel). Pentru analiza completă (Nivel 3) adăugați și registrul-jurnal. Dacă reimportați o lună, raportul se actualizează automat și versiunea anterioară rămâne în „Rapoarte salvate”.</p>' +
      '<div class="drop" id="drop"><p><b>Trageți fișierele aici</b> sau</p><label class="btn pri" for="file">Alegeți fișiere</label><input id="file" type="file" multiple accept=".csv,.txt,.xlsx,.xls,.ods" class="sr"></div>' +
      '<label for="coName">Denumirea societății</label><br><input id="coName" class="dlgin" style="width:100%;max-width:420px" value="' + esc(S.userDs ? S.userDs.company : '') + '" placeholder="de exemplu, Societatea Mea SRL">' +
      '<div id="impList"></div><div class="row" style="margin-top:12px"><button class="btn pri" id="impGo" disabled>Importă și generează raportul</button><span id="impMsg" class="msg" role="status"></span></div>' +
      '<details style="margin-top:16px"><summary>Ce format trebuie să aibă fișierele?</summary><p><b>Balanța</b>: o coloană „Cont” și coloane pentru sold inițial, rulajele lunii și sold final, pe debit și credit. Se recunosc exporturile uzuale (Sold inițial, Rulaje precedente, Rulaj lună, Total sume, Sold final). Conturile analitice (de exemplu 401.00012) permit analiza pe parteneri (Nivel 2).</p><pre>' + esc(EL.TPL_BAL) + '</pre><button class="btn" id="cpB">Copiază șablonul de balanță</button><p><b>Registrul-jurnal</b>: Data, Tip document, Nr. document, Explicație, Cont debit, Cont credit, Sumă, Partener, Scadență.</p><pre>' + esc(EL.TPL_JRN) + '</pre><button class="btn" id="cpJ">Copiază șablonul de jurnal</button></details>');
    const drop = $('drop');
    ['dragover', 'dragenter'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('on'); }));
    ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, () => drop.classList.remove('on')));
    drop.addEventListener('drop', (e) => { e.preventDefault(); handleFiles(e.dataTransfer.files); });
    $('file').addEventListener('change', (e) => handleFiles(e.target.files));
    $('impGo').addEventListener('click', doImport);
    $('cpB').addEventListener('click', () => navigator.clipboard.writeText(EL.TPL_BAL).then(() => toast('Șablon copiat.'), () => toast('Copierea a fost refuzată.')));
    $('cpJ').addEventListener('click', () => navigator.clipboard.writeText(EL.TPL_JRN).then(() => toast('Șablon copiat.'), () => toast('Copierea a fost refuzată.')));
  }
  async function handleFiles(files) {
    $('impMsg').textContent = 'Se citesc fișierele…';
    for (const f of files) {
      try {
        const rows = await EL.readFile(f);
        const b = EL.detectBalance(rows);
        if (b.ok) { if (b.company && !$('coName').value.trim()) $('coName').value = b.company; pending.push({ file: f.name, type: 'bal', det: b, k: EL.guessMonth(f.name) || b.month || EL.addM(S.userDs ? Object.keys(S.userDs.months).sort().pop() || S.k : S.k, S.userDs ? 1 : 0) }); continue; }
        const j = EL.detectJournal(rows);
        if (j.ok) { pending.push({ file: f.name, type: 'jrn', det: j }); continue; }
        pending.push({ file: f.name, type: 'err', err: b.err + ' / ' + j.err });
      } catch (e) { pending.push({ file: f.name, type: 'err', err: e.message }); }
    }
    showPending();
  }
  function showPending() {
    const opts = (sel) => { const now = new Date(); const out = []; for (let i = 0; i < 48; i++) { const k = EL.addM(now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0'), -i); out.push('<option value="' + k + '"' + (k === sel ? ' selected' : '') + '>' + esc(MN(k)) + '</option>'); } return out.join(''); };
    $('impList').innerHTML = pending.map((p, i) => '<div class="imp"><b>' + esc(p.file) + '</b> — ' + (p.type === 'bal' ? 'Balanță de verificare: ' + p.det.rows.length + ' conturi' + (p.det.rows.some((r) => r.code.includes('.') || /^(4111|401)\d{2,}/.test(r.code)) ? ', cu analitice' : ', sintetică') : p.type === 'jrn' ? 'Registru-jurnal: ' + p.det.entries.length + ' articole, lunile ' + p.det.months.map(MN).join(', ') : '<span class="warn">Nerecunoscut: ' + esc(p.err) + '</span>') +
      (p.type === 'bal' ? '<div class="row" style="margin-top:8px"><label for="pk' + i + '">Luna balanței<select id="pk' + i + '" data-pk="' + i + '">' + opts(p.k) + '</select></label></div>' + (p.det.warnings || []).map((w) => '<p class="warn">' + esc(w) + '</p>').join('') + (S.userDs && S.userDs.months[p.k] ? '<p class="note">Luna există deja: balanța va fi tratată ca rectificată (versiune nouă).</p>' : '') : '') + '</div>').join('');
    $('impList').querySelectorAll('[data-pk]').forEach((s) => s.addEventListener('change', () => { pending[+s.dataset.pk].k = s.value; showPending(); }));
    const okB = pending.some((p) => p.type === 'bal') || pending.some((p) => p.type === 'jrn' && S.userDs && p.det.months.some((k) => S.userDs.months[k]));
    $('impGo').disabled = !okB;
    $('impMsg').textContent = okB ? '' : pending.length ? 'Adăugați balanța de verificare pentru luna respectivă.' : '';
  }
  async function doImport() {
    $('impGo').disabled = true; $('impMsg').textContent = 'Se generează rapoartele…';
    const ds = S.userDs || { company: '', months: {}, names: {}, activities: S.meta.activities || EL.DEFAULT_ACTIVITIES.map((a) => Object.assign({}, a, { pat: '' })) };
    ds.company = $('coName').value.trim() || ds.company || 'Societatea mea';
    const touched = new Set(); const before = {};
    pending.filter((p) => p.type === 'bal').forEach((p) => {
      const old = ds.months[p.k];
      if (old) before[p.k] = { ver: old.ver || 1, snap: lastSnap(p.k) };
      ds.months[p.k] = { bal: p.det.rows, jrn: old ? old.jrn : null, src: p.file, at: today(), ver: old ? (old.ver || 1) + 1 : 1 };
      touched.add(p.k);
    });
    pending.filter((p) => p.type === 'jrn').forEach((p) => {
      p.det.months.forEach((k) => { if (!ds.months[k]) return; ds.months[k].jrn = p.det.entries.filter((e) => e.date.slice(0, 7) === k); ds.months[k].src = (ds.months[k].src || '') + ' + ' + p.file; if (!touched.has(k)) ds.months[k].ver = (ds.months[k].ver || 1) + 1; touched.add(k); });
    });
    S.userDs = ds; S.src = 'user';
    S.meta.company = ds.company; S.meta.months = Object.keys(ds.months).sort(); S.meta.prefSrc = 'user';
    if (!S.meta.activities) S.meta.activities = ds.activities;
    try { for (const k of touched) await EL.Store.set('m-' + k, ds.months[k]); await saveMeta(); } catch (e) { toast('Datele nu au putut fi salvate: ' + e.message); }
    setDs();
    // regenerare rapoarte pentru lunile importate și lunile următoare (comparațiile se schimbă)
    const regen = new Set(); touched.forEach((k) => { regen.add(k); const n = EL.addM(k, 1); if (ds.months[n]) regen.add(n); });
    for (const k of regen) { const R = EL.analyze(S.model, k, { studied: S.meta.studied }); await saveSnap(R, ds.months[k].ver || 1, touched.has(k) && before[k] ? 'Balanță rectificată' : touched.has(k) ? 'Import' : 'Actualizat după importul lunii precedente'); }
    const last = [...touched].sort().pop(); S.k = last;
    $('dlg').close();
    render();
    const msgs = [...touched].sort().map((k) => { const b = before[k]; const s = lastSnap(k); if (b && b.snap) return 'Balanța pentru ' + MN(k) + ' a fost reimportată (versiunea ' + (ds.months[k].ver) + '). Raportul a fost actualizat automat: profit net ' + L(b.snap.summary.net) + ' → ' + L(s.summary.net) + '; constatări ' + b.snap.summary.nF + ' → ' + s.summary.nF + '.'; return 'Raport generat pentru ' + MN(k) + ' (Nivel ' + s.level + ').'; });
    banner(msgs.join(' '));
  }
  function banner(t) { const b = $('banner'); b.textContent = t; b.hidden = !t; }

  // ---- Rapoarte salvate
  function lastSnap(k) { const a = (S.meta.reports || {})[k]; return a && a.length ? a[a.length - 1] : null; }
  function snapOf(R, ver, note) { return { k: R.k, ver, at: today(), note, level: R.level, headline: R.headline, verdict: R.verdict, summary: R.summary, narrative: R.narrative.map((n) => plain(n.t, R)), findings: R.findings.map((f) => ({ t: f.title, sev: f.sev, v: f.value })) }; }
  async function saveSnap(R, ver, note) {
    S.meta.reports = S.meta.reports || {};
    const a = (S.meta.reports[R.k] = S.meta.reports[R.k] || []);
    a.push(snapOf(R, ver, note)); if (a.length > 12) a.shift();
    await saveMeta();
  }
  $('bSaved').addEventListener('click', () => { closeMenu(); openSaved(); });
  function openSaved() {
    const demo = S.src === 'demo';
    const reps = demo ? Object.fromEntries(S.model.keys.map((k) => [k, [snapOf(EL.analyze(S.model, k, { studied: [] }), 1, 'Date demonstrative')]])) : S.meta.reports || {};
    const ks = Object.keys(reps).sort().reverse();
    dlg('<div class="dhd"><h2>Rapoarte salvate</h2><button class="x" data-close aria-label="Închide">✕</button></div>' + (demo ? '<p class="note">Sunt afișate datele demonstrative. Rapoartele pentru datele dvs. se salvează automat la fiecare import.</p>' : '') +
      (ks.length ? '<div class="scroll"><table class="t"><thead><tr><th>Luna</th><th>Versiune</th><th>Generat</th><th>Nivel</th><th>Cifra de afaceri</th><th>Profit net</th><th>Bani</th><th>Constatări</th><th></th></tr></thead><tbody>' + ks.map((k) => { const a = reps[k], s = a[a.length - 1]; return '<tr><td>' + esc(MN(k)) + '<small>' + esc(s.note || '') + '</small></td><td>' + s.ver + (a.length > 1 ? '<small>' + a.length + ' variante</small>' : '') + '</td><td>' + esc(s.at) + '</td><td>' + s.level + '</td><td>' + esc(L(s.summary.ca)) + '</td><td>' + esc(L(s.summary.net)) + '</td><td>' + esc(L(s.summary.cash)) + '</td><td>' + s.summary.nF + ' (' + s.summary.nF3 + ' ridicate)</td><td><button class="btn" data-open="' + k + '">Deschide</button>' + (a.length > 1 ? ' <button class="btn" data-vers="' + k + '">Compară versiunile</button>' : '') + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<p>Nu există rapoarte salvate. Importați o balanță pentru a genera primul raport.</p>') + '<div id="verCmp"></div>');
    $('dlgBody').querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => { $('dlg').close(); selectMonth(b.dataset.open); }));
    $('dlgBody').querySelectorAll('[data-vers]').forEach((b) => b.addEventListener('click', () => {
      const a = reps[b.dataset.vers]; const x = a[a.length - 2], y = a[a.length - 1];
      const rows = [['Cifra de afaceri', 'ca'], ['Cheltuieli', 'exp'], ['Profit net', 'net'], ['EBITDA', 'ebitda'], ['Bani', 'cash'], ['Creanțe', 'recv'], ['Datorii', 'pay'], ['Stocuri', 'stock']];
      const ft = new Set(x.findings.map((f) => f.t)), gt = new Set(y.findings.map((f) => f.t));
      $('verCmp').innerHTML = '<h3>' + esc(MN(y.k)) + ': versiunea ' + x.ver + ' față de ' + y.ver + '</h3><table class="t"><thead><tr><th>Indicator</th><th>v' + x.ver + ' (' + esc(x.at) + ')</th><th>v' + y.ver + ' (' + esc(y.at) + ')</th><th>Diferență</th></tr></thead><tbody>' + rows.map(([l, f]) => '<tr><td>' + l + '</td><td>' + esc(L(x.summary[f])) + '</td><td>' + esc(L(y.summary[f])) + '</td><td>' + esc(L(y.summary[f] - x.summary[f])) + '</td></tr>').join('') + '</tbody></table><p><b>Constatări noi:</b> ' + (y.findings.filter((f) => !ft.has(f.t)).map((f) => esc(f.t)).join('; ') || 'niciuna') + '</p><p><b>Constatări rezolvate:</b> ' + (x.findings.filter((f) => !gt.has(f.t)).map((f) => esc(f.t)).join('; ') || 'niciuna') + '</p>';
    }));
  }

  // ---- Activități
  $('bActs').addEventListener('click', () => { closeMenu(); openActs(); });
  $('bActs2').addEventListener('click', openActs);
  function openActs() {
    const acts = (S.ds.activities || []).map((a) => Object.assign({}, a));
    const draw = () => {
      $('actRows').innerHTML = acts.map((a, i) => '<tr><td><label class="sr" for="an' + i + '">Denumire</label><input id="an' + i + '" data-i="' + i + '" data-f="name" value="' + esc(a.name) + '"></td><td><label class="sr" for="ap' + i + '">Activitate-părinte</label><select id="ap' + i + '" data-i="' + i + '" data-f="parent"><option value="">—</option>' + acts.filter((x) => x.id !== a.id && !x.parent).map((x) => '<option value="' + esc(x.id) + '"' + (a.parent === x.id ? ' selected' : '') + '>' + esc(x.name) + '</option>').join('') + '</select></td><td><label class="sr" for="at' + i + '">Conturi</label><input id="at' + i + '" data-i="' + i + '" data-f="pat" value="' + esc(a.pat || '') + '" placeholder="707.03, 607.03, 371.03"></td><td><label class="sr" for="ak' + i + '">Cheie %</label><input id="ak' + i + '" data-i="' + i + '" data-f="key" type="number" min="0" max="100" value="' + esc(a.key == null ? '' : a.key) + '" placeholder="—"></td><td><button class="rm btn" data-del="' + i + '" aria-label="Șterge activitatea">✕</button></td></tr>').join('');
    };
    dlg('<div class="dhd"><h2>Activități și gestiuni</h2><button class="x" data-close aria-label="Închide">✕</button></div><p>Asociați conturile analitice (venituri, cheltuieli, stocuri) fiecărei activități. Un cont fără punct (de ex. <b>701</b>) include toate analiticele sale; unul cu punct (<b>707.03</b>) doar analiticul respectiv. Cheia de repartizare a cheltuielilor comune este opțională și trebuie stabilită de dvs.; altfel cheltuielile comune rămân nerepartizate.</p><div class="scroll"><table class="acttbl"><thead><tr><th>Activitate</th><th>Părinte</th><th>Conturi asociate</th><th>Cheie comune (%)</th><th></th></tr></thead><tbody id="actRows"></tbody></table></div><p><button class="btn" id="actAdd">Adaugă activitate</button></p><h3>Conturi de venituri și cheltuieli fără activitate</h3><div class="tags" id="actFree"></div><p class="note">Apăsați pe un cont pentru a-l copia, apoi lipiți-l în coloana „Conturi asociate”.</p><div class="row"><button class="btn pri" id="actSave">Salvează și recalculează</button></div>');
    draw();
    $('actFree').innerHTML = S.R.act.unassigned.map((c) => '<button type="button" data-cp="' + esc(c) + '">' + esc(c) + ' · ' + esc(S.model.base(S.k).name(c)) + '</button>').join('') || '<span class="note">Toate conturile sunt asociate.</span>';
    $('actFree').addEventListener('click', (e) => { const b = e.target.closest('[data-cp]'); if (b) navigator.clipboard.writeText(b.dataset.cp).then(() => toast('Cont copiat: ' + b.dataset.cp), () => toast(b.dataset.cp)); });
    $('actRows').addEventListener('input', (e) => { const t = e.target; if (t.dataset.i == null) return; const a = acts[+t.dataset.i]; a[t.dataset.f] = t.dataset.f === 'key' ? (t.value === '' ? null : +t.value) : t.value || (t.dataset.f === 'parent' ? undefined : ''); });
    $('actRows').addEventListener('change', (e) => { if (e.target.dataset.f === 'parent') { acts[+e.target.dataset.i].parent = e.target.value || undefined; draw(); } });
    $('actRows').addEventListener('click', (e) => { const b = e.target.closest('[data-del]'); if (b) { const id = acts[+b.dataset.del].id; acts.splice(+b.dataset.del, 1); acts.forEach((a) => a.parent === id && (a.parent = undefined)); draw(); } });
    $('actAdd').addEventListener('click', () => { acts.push({ id: 'a' + Date.now(), name: 'Activitate nouă', pat: '' }); draw(); });
    $('actSave').addEventListener('click', async () => {
      const tot = sum(acts.filter((a) => !a.parent), (a) => +a.key || 0);
      if (tot > 100) { toast('Suma cheilor de repartizare depășește 100%.'); return; }
      if (S.src === 'user') S.meta.activities = acts; else { S.meta.demo = S.meta.demo || {}; S.meta.demo.activities = acts; }
      await saveMeta(); setDs(); $('dlg').close(); render(); toast('Activitățile au fost salvate.');
    });
  }

  // ---- Sursa datelor
  $('bSource').addEventListener('click', () => { closeMenu(); openSource(); });
  function openSource() {
    const u = S.userDs;
    dlg('<div class="dhd"><h2>Sursa datelor</h2><button class="x" data-close aria-label="Închide">✕</button></div><p>Datele importate se păstrează în: <b>' + esc(S.store) + '</b>.</p>' +
      '<div class="row"><button class="btn' + (S.src === 'demo' ? ' pri' : '') + '" id="sDemo">Date demonstrative</button><button class="btn' + (S.src === 'user' ? ' pri' : '') + '" id="sUser"' + (u ? '' : ' disabled') + '>Datele mele' + (u ? ' (' + Object.keys(u.months).length + ' luni)' : '') + '</button></div>' +
      (u ? '<h3>Lunile importate</h3><div class="scroll"><table class="t"><thead><tr><th>Luna</th><th>Sursa</th><th>Importat</th><th>Versiune</th><th>Conturi</th><th>Articole jurnal</th><th></th></tr></thead><tbody>' + Object.keys(u.months).sort().reverse().map((k) => { const x = u.months[k]; return '<tr><td>' + esc(MN(k)) + '</td><td class="l">' + esc(x.src) + '</td><td>' + esc(x.at) + '</td><td>' + (x.ver || 1) + '</td><td>' + x.bal.length + '</td><td>' + (x.jrn ? x.jrn.length : '—') + '</td><td><button class="btn" data-delm="' + k + '">Șterge</button></td></tr>'; }).join('') + '</tbody></table></div><p><button class="btn" id="sWipe">Șterge toate datele mele</button></p>' : '<p class="note">Nu ați importat încă date proprii.</p>'));
    $('sDemo').addEventListener('click', () => { S.src = 'demo'; S.meta.prefSrc = 'demo'; saveMeta(); setDs(); $('dlg').close(); banner(''); render(); });
    if (u) $('sUser').addEventListener('click', () => { S.src = 'user'; S.meta.prefSrc = 'user'; saveMeta(); setDs(); $('dlg').close(); render(); });
    $('dlgBody').querySelectorAll('[data-delm]').forEach((b) => b.addEventListener('click', async () => {
      if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Confirmați ștergerea'; return; }
      const k = b.dataset.delm; delete u.months[k]; S.meta.months = Object.keys(u.months).sort(); delete (S.meta.reports || {})[k];
      await EL.Store.del('m-' + k); await saveMeta();
      if (!S.meta.months.length) { S.userDs = null; S.src = 'demo'; }
      setDs(); openSource(); render();
    }));
    const w = $('sWipe'); if (w) w.addEventListener('click', async () => {
      if (w.dataset.sure !== '1') { w.dataset.sure = '1'; w.textContent = 'Confirmați: se șterg toate lunile importate'; return; }
      for (const k of Object.keys(u.months)) await EL.Store.del('m-' + k);
      S.meta.months = []; S.meta.reports = {}; S.meta.activities = null; S.userDs = null; S.src = 'demo'; await saveMeta(); setDs(); $('dlg').close(); render(); toast('Datele au fost șterse.');
    });
  }

  // ------------------------------------------------------------------ export Excel / PDF
  $('bXlsx').addEventListener('click', async () => {
    closeMenu(); toast('Se pregătește fișierul Excel…');
    try {
      await EL.loadXLSX(); const X = window.XLSX, R = S.R, wb = X.utils.book_new();
      const vr = (t) => (t ? R.refs[tokId(t)].v : null);
      const add = (name, rows) => X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(rows), name.slice(0, 31));
      add('Rezumat', [['Explică-mi luna – ' + R.month], [S.ds.company], ['Nivel de verificare', R.level], [], ['Concluzie', R.headline], ...R.narrative.map((n) => [EL.KINDS[n.kind], plain(n.t)]), [], ['Indicator', 'Luna curentă', 'Luna precedentă', 'Aceeași lună an precedent', 'Media 3 luni', 'Media 6 luni', 'Media 12 luni', 'Cumulat an', 'Cumulat an precedent'], ...Object.values(R.cmp).map((c) => [c.label, c.cur, c.prev, c.ly, c.a3 && c.a3.v, c.a6 && c.a6.v, c.a12 && c.a12.v, c.ytd && c.ytd.v, c.ytdLY && c.ytdLY.v])]);
      add('Venituri', [['Categorie', 'Luna curentă', 'Luna precedentă', 'Diferență', '% din CA'], ...R.rev.rows.map((r) => [r.label, r.v, r.pv, r.d, r.share])]);
      add('Cheltuieli', [['Categorie', 'Luna curentă', 'Luna precedentă', 'Diferență', 'Diferență %', '% din cheltuieli', '% din CA', 'Explicații'], ...R.exp.rows.map((r) => [r.label, r.v, r.pv, r.d, r.dp, r.shareExp, r.shareCA, r.expl.map((e) => EL.KINDS[e.kind] + ': ' + e.t).join(' | ')]), [], ['Top cheltuieli', 'Cont', 'Valoare'], ...R.exp.top.map((x) => [x.name, x.c, x.v]), [], ['Plăți efective', 'Valoare'], ...R.pay.lines.map((x) => [x.label, x.v])]);
      add('Profit', [['Indicator', 'Luna curentă', 'Luna precedentă'], ...R.pl.map((x) => [x.label, x.v, x.pv]), [], ['Punte de profit', 'Valoare'], ...(R.bridge ? [['Profit luna precedentă', vr(R.bridge.start)], ...R.bridge.items.map((x) => [x.label, x.v]), ...(R.bridge.other ? R.bridge.other.list.map((x) => [x.label, x.v]) : []), ['Profit luna curentă', vr(R.bridge.end)], ['Diferență de reconciliere', R.bridge.diff]] : [])]);
      add('Numerar', [['Element', 'Efect asupra numerarului'], ['Profit net', vr(R.cf.profit)], ...R.cf.lines.map((x) => [x.label, x.v]), ['Variația explicată', vr(R.cf.explainedTok)], ['Variația efectivă', R.cf.delta], ['Diferență neexplicată', R.cf.unexplained]]);
      add('Parteneri', [['Top clienți', 'Cont', 'Sold', 'Variație'], ...R.part.topCl.map((x) => [x.name, x.c, x.v, x.d]), [], ['Top furnizori', 'Cont', 'Sold', 'Variație'], ...R.part.topFu.map((x) => [x.name, x.c, x.v, x.d]), [], ['Restanțe clienți', 'Cont', 'Restant', '1-30', '31-60', '61-90', '>90'], ...(R.part.odCl || []).map((x) => [x.name, x.c, x.v, x.x.b30, x.x.b60, x.x.b90, x.x.b90p])]);
      add('Stocuri', [['Grupa', 'Sold final', 'Variație', 'Zile de stocare'], ...R.stock.rows.map((x) => [x.label, x.v, x.d, x.days]), [], ['Gestiuni cu variații', 'Cont', 'Sold', 'Media 3 luni', 'Abatere %'], ...R.stock.gest.map((x) => [x.name, x.c, x.v, x.av, x.dp])]);
      add('Activitati', [['Activitate', 'Părinte', 'Venituri', 'Cheltuieli directe', 'Contribuție', 'Marjă %', 'Repartizat', 'Profit', 'Probleme'], ...R.act.list.map((a) => [a.name, a.parent || '', a.rv, a.dc, a.cm, a.mg, a.alloc, a.pr, a.probs.join(' ')])]);
      add('Constatari', [['Categorie', 'Prioritate', 'Tip', 'Titlu', 'Ce s-a întâmplat', 'De ce contează', 'Valoare', 'Profit', 'Taxe', 'De verificat', 'Cine', 'Document'], ...R.findings.map((f) => [R.CATS[f.cat], f.sev, EL.KINDS[f.kind], f.title, f.what, f.why, f.value, f.profit, f.tax, f.check, f.who, f.doc])]);
      add('Intrebari', [['Nr.', 'Întrebare'], ...questions().map((q, i) => [i + 1, q.t])]);
      add('Recomandari', [['Grup', 'Recomandare', 'Prioritate', 'Motiv', 'Date', 'Impact', 'Certitudine', 'Termen', 'Indicator'], ...R.recs.map((r) => [r.grp, r.t, r.pr, r.why, r.data, r.impact, r.cert, r.term, r.kpi])]);
      const B = S.model.base(S.k);
      add('Balanta', [['Cont', 'Denumire', 'Sold inițial D', 'Sold inițial C', 'Rulaj D', 'Rulaj C', 'Sold final D', 'Sold final C'], ...B.leaves.map((c) => { const r = B.rows[c]; return [r.code, r.name, r.od, r.oc, r.rcd, r.rcc, r.fd, r.fc]; })]);
      const out = X.write(wb, { bookType: 'xlsx', type: 'array' });
      const r = await EL.saveFile('explica-mi-luna-' + S.k + '.xlsx', new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      toast(r === 'declined' ? 'Descărcarea a fost anulată.' : 'Fișierul Excel a fost generat.');
    } catch (e) { console.error(e); toast('Exportul Excel nu a reușit: ' + e.message); }
  });
  $('bPdf').addEventListener('click', async () => {
    closeMenu(); toast('Se pregătește PDF-ul…');
    try {
      await EL.loadPDF(); const R = S.R;
      const A = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[–—]/g, '-').replace(/[„”“]/g, '"').replace(/[→]/g, '->').replace(/[^\x20-\x7e]/g, '');
      const doc = new window.jspdf.jsPDF({ unit: 'pt', format: 'a4' });
      const W = doc.internal.pageSize.getWidth(); let y = 50;
      const para = (t, size, bold) => { doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size || 10); const lines = doc.splitTextToSize(A(t), W - 80); lines.forEach((l) => { if (y > 790) { doc.addPage(); y = 50; } doc.text(l, 40, y); y += (size || 10) * 1.35; }); y += 4; };
      const table = (head, body) => { doc.autoTable({ startY: y, head: [head.map(A)], body: body.map((r) => r.map((c) => A(typeof c === 'number' ? L(c) : c))), styles: { fontSize: 8 }, headStyles: { fillColor: [0, 70, 60] }, margin: { left: 40, right: 40 } }); y = doc.lastAutoTable.finalY + 14; };
      doc.setFillColor(0, 70, 60); doc.rect(0, 0, W, 34, 'F'); doc.setTextColor(255, 255, 255); doc.setFontSize(11); doc.text(A('Explica-mi luna - ' + S.ds.company), 40, 22); doc.setTextColor(20, 33, 29);
      para(R.month + ' - varianta ' + S.mode + ' - Nivel ' + R.level, 10);
      para(R.headline, 18, true);
      R.narrative.forEach((n) => para('[' + EL.KINDS[n.kind] + '] ' + plain(n.t)));
      table(['Indicator', 'Luna curenta', 'Luna precedenta', 'An precedent', 'Media 3 luni'], Object.values(R.cmp).map((c) => [c.label, c.cur, c.prev == null ? 'n/a' : c.prev, c.ly == null ? 'n/a' : c.ly, c.a3 ? c.a3.v : 'n/a']));
      para('Principalele probleme', 13, true); R.problems.forEach((f, i) => para((i + 1) + '. ' + f.title + ' - ' + f.what));
      para('Recomandari prioritare', 13, true); R.recs.slice(0, S.mode === 'rapid' ? 3 : 10).forEach((r, i) => para((i + 1) + '. [' + r.pr + '] ' + r.t + ' - termen: ' + r.term));
      if (S.mode !== 'rapid') {
        para('Cheltuieli pe categorii', 13, true); table(['Categorie', 'Luna', 'Precedenta', 'Diferenta', '% CA'], R.exp.rows.map((r) => [r.label, r.v, r.pv == null ? 'n/a' : r.pv, r.d == null ? 'n/a' : r.d, r.shareCA == null ? '' : r.shareCA.toFixed(1) + '%']));
        if (R.bridge) { para('De ce s-a modificat profitul', 13, true); table(['Element', 'Valoare'], [['Profit luna precedenta', R.refs[tokId(R.bridge.start)].v], ...R.bridge.items.map((x) => [x.label, x.v]), ...(R.bridge.other ? [[R.bridge.other.label, R.bridge.other.v]] : []), ['Profit luna curenta', R.refs[tokId(R.bridge.end)].v]]); }
        para('Profit si numerar', 13, true); table(['Element', 'Efect'], [['Profit net', R.refs[tokId(R.cf.profit)].v], ...R.cf.lines.map((x) => [x.label, x.v]), ['Variatia disponibilitatilor', R.cf.delta], ['Diferenta neexplicata', R.cf.unexplained]]);
        para('Constatari', 13, true); table(['Prioritate', 'Categorie', 'Constatare', 'Valoare'], R.findings.map((f) => [f.sev, R.CATS[f.cat], f.title, f.value == null ? '' : Math.abs(f.value)]));
        para('Intrebari pentru contabil', 13, true); questions().forEach((q, i) => para((i + 1) + '. ' + q.t));
        para('Activitati', 13, true); table(['Activitate', 'Venituri', 'Chelt. directe', 'Contributie', 'Marja'], R.act.list.map((a) => [(a.parent ? '  - ' : '') + a.name, a.rv, a.dc, a.cm, a.mg == null ? '' : a.mg.toFixed(1) + '%']));
      }
      if (S.mode === 'detaliat') { para('Verificari matematice', 13, true); R.checks.forEach((c) => para((c.ok ? '[OK] ' : '[X] ') + c.label)); const B = S.model.base(S.k); para('Balanta', 13, true); table(['Cont', 'Denumire', 'Sold final D', 'Sold final C'], B.leaves.map((c) => [c, B.rows[c].name, B.rows[c].fd, B.rows[c].fc])); }
      para('Fiecare valoare poate fi reprodusa din balanta importata. Diacriticele au fost eliminate in PDF.', 8);
      const r = await EL.saveFile('explica-mi-luna-' + S.k + '-' + S.mode + '.pdf', doc.output('blob'));
      toast(r === 'declined' ? 'Descărcarea a fost anulată.' : 'PDF-ul a fost generat.');
    } catch (e) { console.error(e); toast('Exportul PDF nu a reușit: ' + e.message); }
  });
  if (!inClaude) { $('bPrint').hidden = false; $('bPrint').addEventListener('click', () => { closeMenu(); window.print(); }); }

  // ------------------------------------------------------------------ navigare și mod
  function selectMonth(k) { if (!S.model.keys.includes(k)) return; S.k = k; banner(''); render(); }
  $('month').addEventListener('change', (e) => selectMonth(e.target.value));
  function setMode(md) { S.mode = md; document.body.dataset.mode = md; document.querySelectorAll('.seg button').forEach((b) => b.setAttribute('aria-checked', b.dataset.mode === md)); if (S.R) { renderExpenses(); renderPartners(); renderFindings(); renderBal(); } }
  document.querySelector('.seg').addEventListener('click', (e) => { const b = e.target.closest('button[data-mode]'); if (b) setMode(b.dataset.mode); });
  document.addEventListener('click', (e) => { const g = e.target.closest('[data-go]'); if (g) { setMode(g.dataset.go); scrollTo(0, 0); } });
  document.addEventListener('click', (e) => { if (!e.target.closest('#mMore')) closeMenu(); });
  addEventListener('claude:export', (e) => { if (!S.R) return; e.detail.setRows('#findings', S.R.findings.map((f) => ({ Categorie: S.R.CATS[f.cat], Prioritate: f.sev, Constatare: f.title, Detalii: f.what, Valoare: f.value == null ? '' : L(Math.abs(f.value)), 'De verificat': f.check, Document: f.doc }))); });

  // ------------------------------------------------------------------ pornire
  async function loadUser() {
    S.store = await EL.Store.init();
    try {
      const meta = await EL.Store.get('meta');
      if (meta) S.meta = Object.assign(S.meta, meta);
      if (S.meta.months && S.meta.months.length) {
        const ds = { company: S.meta.company || 'Societatea mea', months: {}, names: {}, activities: S.meta.activities || [] };
        for (const k of S.meta.months) { const x = await EL.Store.get('m-' + k); if (x) ds.months[k] = x; }
        if (Object.keys(ds.months).length) { S.userDs = ds; if (S.meta.prefSrc !== 'demo') { S.src = 'user'; S.k = null; } }
      }
    } catch (e) { console.warn(e); }
    setDs(); render();
  }
  function start(saved) {
    S.demoDs = EL.fromDemo(EL.demo());
    if (saved && saved.mode) setMode(saved.mode);
    if (saved && saved.k) S.k = saved.k;
    setDs(); render();
    loadUser().then(() => { if (saved && saved.k && S.model.keys.includes(saved.k) && S.k !== saved.k) selectMonth(saved.k); });
  }
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => ({ k: S.k, mode: S.mode }));
  if (hot && hot.ready) hot.ready(start); else start(hot && hot.data || {});
}
