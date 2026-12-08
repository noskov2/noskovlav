import { useState } from 'react';
import { hour, MARKETS, num, pct, Selection, selLabel, Status, STATUS_LABEL, Ticket } from './api';

export function Badge({ status }: { status: Status }) {
  return <span className={`badge b-${status}`}>{STATUS_LABEL[status]}</span>;
}

export function Stars({ n }: { n: number }) {
  return (
    <span className="stars" title={`Incredere ${n}/5`}>
      {'★'.repeat(n)}
      <span className="muted">{'★'.repeat(5 - n)}</span>
    </span>
  );
}

function SelectionRow({ s }: { s: Selection }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`sel s-${s.status}`}>
      <div className="sel-head" onClick={() => setOpen(!open)}>
        <div className="sel-main">
          <div className="sel-match">
            <span className="sport">{s.sport === 'tenis' ? '🎾' : '⚽'}</span> {s.match}
          </div>
          <div className="muted small">
            {hour(s.start)} · {s.league} · {MARKETS[s.market] || s.market}
          </div>
        </div>
        <div className="sel-pick">
          <div className="pick">{selLabel(s)}</div>
          <div className="odds">@{num(s.odds)}</div>
        </div>
      </div>
      <div className="sel-meta small">
        <span>Prob. {pct(s.prob_adj)}{s.prob_adj !== s.prob ? <span className="muted"> (model {pct(s.prob)})</span> : null}</span>
        <span className={s.value >= 0 ? 'pos' : 'neg'}>Value {pct(s.value)}</span>
        <Stars n={s.confidence} />
        <Badge status={s.status} />
      </div>
      {open && (
        <div className="analysis small">
          <p><b>De ce:</b> {s.why}</p>
          <p><b>Riscuri:</b> {s.risks}</p>
          {s.sources.length > 0 && (
            <p className="sources">
              <b>Surse:</b>{' '}
              {s.sources.map((u, i) => (
                <a key={i} href={u} target="_blank" rel="noreferrer">[{i + 1}]</a>
              ))}
            </p>
          )}
        </div>
      )}
      {!open && <div className="more small muted" onClick={() => setOpen(true)}>Arata analiza ▾</div>}
    </div>
  );
}

export function TicketCard({ t }: { t: Ticket }) {
  const odds = t.settled_odds ?? t.total_odds;
  return (
    <div className={`card ticket t-${t.type}`}>
      <div className="ticket-head">
        <div>
          <h3>Biletul {t.type === 'SIGUR' ? 'SIGUR' : 'RISC'}</h3>
          <div className="muted small">{t.date} · {t.ai ? 'cu analiza AI (Claude)' : 'fara analiza AI'}</div>
        </div>
        <Badge status={t.status} />
      </div>
      <div className="kpis">
        <div><span className="muted small">Cota totala</span><b>{num(odds)}</b></div>
        <div><span className="muted small">Prob. estimata</span><b>{pct(t.prob, t.prob < 0.05 ? 2 : 1)}</b></div>
        <div><span className="muted small">Valoare asteptata</span><b className={t.ev >= 0 ? 'pos' : 'neg'}>{pct(t.ev)}</b></div>
      </div>
      {t.summary && <p className="small summary">{t.summary}</p>}
      {t.warnings.length > 0 && <div className="warn small">⚠ {t.warnings.join(' · ')}</div>}
      {t.selections.map((s) => <SelectionRow key={s.id} s={s} />)}
    </div>
  );
}
