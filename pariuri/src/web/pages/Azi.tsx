import { useEffect, useState } from 'react';
import { api, AppStatus, Ticket } from '../api';
import { TicketCard } from '../components';

export default function Azi({ status }: { status: AppStatus | null }) {
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [msg, setMsg] = useState('');
  const today = status?.today;

  const load = () => today && api.tickets({ date: today }).then(setTickets);
  useEffect(() => {
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [today]);

  const fallback = async () => {
    const r = await api.fallback();
    setMsg(r.tickets ? 'Bilete generate algoritmic.' : `Nu am generat bilete: ${r.reason}`);
    load();
  };

  if (!today || tickets == null) return <p className="muted">Se incarca...</p>;
  const order = (t: Ticket) => (t.type === 'SIGUR' ? 0 : 1);
  return (
    <div>
      <h2>Biletele de azi <span className="muted small">{today}</span></h2>
      {status?.lastRun && (
        <p className="muted small">
          Ultima analiza: {new Date(status.lastRun.at).toLocaleString('ro-RO')} · {status.lastRun.matches} meciuri · {status.lastRun.positiveValue} selectii cu value pozitiv
        </p>
      )}
      {tickets.length === 0 && (
        <div className="card">
          <p>Inca nu exista bilete pentru azi.</p>
          <p className="muted small">
            Biletele apar automat dupa ce ruleaza scriptul zilnic (12:00) cu analiza Claude. Daca Pasul 1 a rulat deja, poti genera acum biletele algoritmic (fara analiza AI).
          </p>
          <button onClick={fallback}>Genereaza bilete algoritmic</button>
          {msg && <p className="small">{msg}</p>}
        </div>
      )}
      <div className="tickets">
        {[...tickets].sort((a, b) => order(a) - order(b)).map((t) => <TicketCard key={t.id} t={t} />)}
      </div>
      {status?.lastRun?.warnings?.length ? (
        <details className="card small">
          <summary>Avertismente la ultima analiza ({status.lastRun.warnings.length})</summary>
          <ul>{status.lastRun.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
        </details>
      ) : null}
    </div>
  );
}
