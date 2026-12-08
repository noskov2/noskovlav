import { useEffect, useState } from 'react';
import { api, Ticket } from '../api';
import { TicketCard } from '../components';

export default function Istoric() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState('');
  const [type, setType] = useState('');
  const [list, setList] = useState<Ticket[] | null>(null);
  const [msg, setMsg] = useState('');

  const load = () => api.tickets({ from, to, status, type }).then(setList);
  useEffect(() => {
    load();
  }, [from, to, status, type]);

  const check = async () => {
    setMsg('Verific rezultatele...');
    const r = await api.results();
    setMsg(`Actualizate: ${r.selections} selectii, ${r.tickets} bilete.`);
    load();
  };

  return (
    <div>
      <h2>Istoric bilete</h2>
      <div className="filters">
        <label className="small">De la <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="small">Pana la <input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Toate statusurile</option>
          <option value="IN_ASTEPTARE">In asteptare</option>
          <option value="CASTIGAT">Castigat</option>
          <option value="PIERDUT">Pierdut</option>
          <option value="ANULAT">Anulat</option>
        </select>
        <select value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">Ambele tipuri</option>
          <option value="SIGUR">SIGUR</option>
          <option value="RISC">RISC</option>
        </select>
        <button onClick={check}>Verifica rezultatele</button>
      </div>
      {msg && <p className="small info">{msg}</p>}
      {list == null ? <p className="muted">Se incarca...</p> : list.length === 0 ? <p className="muted">Niciun bilet.</p> : (
        <div className="tickets">{list.map((t) => <TicketCard key={t.id} t={t} />)}</div>
      )}
    </div>
  );
}
