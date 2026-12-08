import { StrictMode, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, NavLink, Route, Routes } from 'react-router-dom';
import { api, AppStatus } from './api';
import Azi from './pages/Azi';
import Meciuri from './pages/Meciuri';
import Istoric from './pages/Istoric';
import Statistici from './pages/Statistici';
import './styles.css';

function QuotaBar({ status }: { status: AppStatus | null }) {
  if (!status) return null;
  return (
    <div className="quotas">
      {status.quotas.map((q) => (
        <span key={q.api} className="quota" title={q.note}>
          {q.label}: <b>{q.remainingToday == null ? `${q.usedToday} folosite` : `${q.remainingToday} ramase azi`}</b>
        </span>
      ))}
    </div>
  );
}

function App() {
  const [status, setStatus] = useState<AppStatus | null>(null);
  const [msg, setMsg] = useState('');
  const [tick, setTick] = useState(0); // forteaza reincarcarea paginilor dupa o analiza

  const refresh = useCallback(() => api.status().then(setStatus).catch(() => undefined), []);
  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 15000);
    return () => clearInterval(t);
  }, [refresh]);

  // cat timp ruleaza analiza, verificam des
  useEffect(() => {
    if (!status?.collectRunning) return;
    const t = setInterval(async () => {
      const s = await api.status();
      setStatus(s);
      if (!s.collectRunning) {
        setMsg(`Analiza gata: ${s.lastRun?.matches ?? 0} meciuri, ${s.lastRun?.positiveValue ?? 0} selectii cu value pozitiv.`);
        setTick((x) => x + 1);
      }
    }, 2000);
    return () => clearInterval(t);
  }, [status?.collectRunning]);

  const runNow = async () => {
    setMsg('');
    const r = await api.collect();
    setMsg(r.started ? 'Analiza a pornit (Pasul 1)...' : r.message || '');
    refresh();
  };

  return (
    <BrowserRouter>
      <header>
        <div className="top">
          <div className="brand">📊 Analiza pariuri</div>
          <button className="primary" onClick={runNow} disabled={status?.collectRunning}>
            {status?.collectRunning ? 'Ruleaza...' : 'Ruleaza analiza acum'}
          </button>
        </div>
        <nav>
          <NavLink to="/" end>Azi</NavLink>
          <NavLink to="/meciuri">Meciuri</NavLink>
          <NavLink to="/istoric">Istoric</NavLink>
          <NavLink to="/statistici">Statistici</NavLink>
        </nav>
        <QuotaBar status={status} />
        {status && (!status.keys.apiFootball || !status.keys.oddsApi) && (
          <div className="warn small">Lipsesc chei API in .env ({[!status.keys.apiFootball && 'API_FOOTBALL_KEY', !status.keys.oddsApi && 'ODDS_API_KEY'].filter(Boolean).join(', ')}). Vezi README.</div>
        )}
        {msg && <div className="info small">{msg}</div>}
      </header>
      <main>
        <Routes>
          <Route path="/" element={<Azi key={tick} status={status} />} />
          <Route path="/meciuri" element={<Meciuri key={tick} />} />
          <Route path="/istoric" element={<Istoric />} />
          <Route path="/statistici" element={<Statistici />} />
        </Routes>
      </main>
      <footer className="muted small">
        Uz personal. Probabilitatile sunt estimari ale unui model, nu garantii. Pariaza responsabil.
        {status?.lan.length ? <> · Pe telefon: {status.lan.join(', ')}</> : null}
      </footer>
    </BrowserRouter>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
