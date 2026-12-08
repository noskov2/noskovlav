import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Scatter, ComposedChart, Tooltip, XAxis, YAxis } from 'recharts';
import { api, Calib, num, pct, Perf, Stats } from '../api';

const C = { sigur: '#22c55e', risc: '#f97316', blue: '#3b82f6', grid: '#334155', axis: '#94a3b8' };

function PerfTable({ title, rows }: { title: string; rows: Perf[] }) {
  if (!rows.length) return null;
  return (
    <div className="card">
      <h3>{title}</h3>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th></th><th className="r">Decise</th><th className="r">Castig.</th><th className="r">Rata</th><th className="r hide-sm">Cota medie</th><th className="r">Profit</th><th className="r">ROI</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <td>{r.key}</td>
                <td className="r">{r.n}{r.void ? <span className="muted"> (+{r.void} anul.)</span> : null}</td>
                <td className="r">{r.won}</td>
                <td className="r">{pct(r.winRate)}</td>
                <td className="r hide-sm">{num(r.avgOdds)}</td>
                <td className={`r ${r.profit >= 0 ? 'pos' : 'neg'}`}>{num(r.profit)}</td>
                <td className={`r ${(r.roi ?? 0) >= 0 ? 'pos' : 'neg'}`}>{pct(r.roi)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function RoiChart({ rows }: { rows: Perf[] }) {
  const data = rows.filter((r) => r.n > 0).map((r) => ({ name: r.key, ROI: Math.round((r.roi ?? 0) * 1000) / 10, rata: Math.round((r.winRate ?? 0) * 1000) / 10 }));
  if (!data.length) return null;
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ left: -10 }}>
        <CartesianGrid stroke={C.grid} strokeDasharray="3 3" />
        <XAxis dataKey="name" stroke={C.axis} fontSize={12} />
        <YAxis stroke={C.axis} fontSize={12} unit="%" />
        <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #334155' }} />
        <Legend />
        <ReferenceLine y={0} stroke={C.axis} />
        <Bar dataKey="rata" name="Rata de castig %" fill={C.blue} />
        <Bar dataKey="ROI" name="ROI %" fill={C.sigur} />
      </BarChart>
    </ResponsiveContainer>
  );
}

function Calibration({ c, title }: { c: Calib; title: string }) {
  const data = c.buckets.map((b) => ({ estimat: Math.round(b.estimat * 1000) / 10, real: Math.round(b.real * 1000) / 10, n: b.n, bucket: b.bucket }));
  return (
    <div className="card">
      <h3>{title}</h3>
      <p className="muted small">
        Daca modelul e bine calibrat, punctele stau pe diagonala: selectiile estimate la 60% castiga in ~60% din cazuri. {c.n} selectii decise
        {c.brier != null && <> · scor Brier {c.brier.toFixed(3)} (mai mic = mai bine; 0.25 = aruncare de moneda)</>}.
      </p>
      {data.length === 0 ? <p className="muted">Inca nu exista rezultate.</p> : (
        <>
          <ResponsiveContainer width="100%" height={260}>
            <ComposedChart data={data} margin={{ left: -10 }}>
              <CartesianGrid stroke={C.grid} strokeDasharray="3 3" />
              <XAxis dataKey="estimat" type="number" domain={[0, 100]} unit="%" stroke={C.axis} fontSize={12} name="Estimat" />
              <YAxis type="number" domain={[0, 100]} unit="%" stroke={C.axis} fontSize={12} />
              <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #334155' }} formatter={(v: any, n: any) => [`${v}%`, n]} />
              <Line data={[{ estimat: 0, diag: 0 }, { estimat: 100, diag: 100 }]} dataKey="diag" stroke={C.axis} strokeDasharray="4 4" dot={false} name="Calibrare perfecta" legendType="none" />
              <Scatter dataKey="real" fill={C.risc} name="Rata reala" />
            </ComposedChart>
          </ResponsiveContainer>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Interval</th><th className="r">Selectii</th><th className="r">Estimat</th><th className="r">Real</th></tr></thead>
              <tbody>
                {c.buckets.map((b) => (
                  <tr key={b.bucket}><td>{b.bucket}</td><td className="r">{b.n}</td><td className="r">{pct(b.estimat)}</td><td className="r">{pct(b.real)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

export default function Statistici() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [miza, setMiza] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const load = () => api.stats(from, to).then((s) => (setStats(s), setMiza(String(s.stake))));
  useEffect(() => {
    load();
  }, [from, to]);

  const save = async () => {
    await api.saveSettings(Number(miza));
    load();
  };

  if (!stats) return <p className="muted">Se incarca...</p>;
  const t = stats.tickets.total;
  return (
    <div>
      <h2>Statistici</h2>
      <div className="filters">
        <label className="small">Miza fixa <input type="number" min="1" step="1" value={miza} onChange={(e) => setMiza(e.target.value)} style={{ width: 80 }} /></label>
        <button onClick={save}>Salveaza</button>
        <label className="small">De la <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="small">Pana la <input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
      </div>

      <div className="kpis big">
        <div><span className="muted small">Bilete decise</span><b>{t.n}</b></div>
        <div><span className="muted small">Rata de castig</span><b>{pct(t.winRate)}</b></div>
        <div><span className="muted small">Profit (miza {stats.stake})</span><b className={t.profit >= 0 ? 'pos' : 'neg'}>{num(t.profit)}</b></div>
        <div><span className="muted small">ROI</span><b className={(t.roi ?? 0) >= 0 ? 'pos' : 'neg'}>{pct(t.roi)}</b></div>
      </div>

      {stats.timeline.length > 0 && (
        <div className="card">
          <h3>Profit cumulat pe tip de bilet</h3>
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={stats.timeline} margin={{ left: -10 }}>
              <CartesianGrid stroke={C.grid} strokeDasharray="3 3" />
              <XAxis dataKey="date" stroke={C.axis} fontSize={12} />
              <YAxis stroke={C.axis} fontSize={12} />
              <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid #334155' }} />
              <Legend />
              <ReferenceLine y={0} stroke={C.axis} />
              <Line type="monotone" dataKey="SIGUR" stroke={C.sigur} dot={false} strokeWidth={2} />
              <Line type="monotone" dataKey="RISC" stroke={C.risc} dot={false} strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      <div className="card">
        <h3>Pe tip de bilet</h3>
        <RoiChart rows={stats.tickets.byType} />
      </div>
      <PerfTable title="Bilete pe tip" rows={stats.tickets.byType} />
      <PerfTable title="Bilete: cu / fara analiza AI" rows={stats.tickets.bySource} />
      <p className="muted small">Tabelele de mai jos trateaza fiecare selectie de pe bilete ca pariu simplu, la aceeasi miza.</p>
      <div className="card">
        <h3>Selectii pe piata</h3>
        <RoiChart rows={stats.selections.byMarket} />
      </div>
      <PerfTable title="Selectii pe piata" rows={stats.selections.byMarket} />
      <PerfTable title="Selectii pe sport" rows={stats.selections.bySport} />
      <PerfTable title="Selectii pe liga" rows={stats.selections.byLeague} />
      <PerfTable title="Toate selectiile analizate cu value > 0 (pariuri simple)" rows={[stats.valueBets.total, ...stats.valueBets.byMarket]} />

      <h2>Calibrarea probabilitatilor</h2>
      <Calibration c={stats.calibration.candidates} title="Toate selectiile analizate (Pasul 1)" />
      <Calibration c={stats.calibration.selections} title="Selectiile de pe bilete (dupa ajustarea Claude)" />
    </div>
  );
}
