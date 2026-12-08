import { Fragment, useEffect, useMemo, useState } from 'react';
import { api, hour, MARKETS, MatchRow, num, pct, selLabel } from '../api';
import { Badge } from '../components';

type SortKey = 'value' | 'prob' | 'start' | 'odds';

export default function Meciuri() {
  const [date, setDate] = useState(() => new Date().toLocaleDateString('en-CA'));
  const [rows, setRows] = useState<MatchRow[] | null>(null);
  const [sport, setSport] = useState('');
  const [league, setLeague] = useState('');
  const [market, setMarket] = useState('');
  const [onlyOdds, setOnlyOdds] = useState(true);
  const [sort, setSort] = useState<SortKey>('value');
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    setRows(null);
    api.matches(date).then(setRows);
  }, [date]);

  const leagues = useMemo(() => [...new Set((rows || []).filter((r) => !sport || r.sport === sport).map((r) => r.league))].sort(), [rows, sport]);
  const list = useMemo(() => {
    const f = (rows || []).filter((r) => (!sport || r.sport === sport) && (!league || r.league === league) && (!market || r.market === market) && (!onlyOdds || r.odds != null));
    const val = (r: MatchRow) => (sort === 'start' ? -new Date(r.start).getTime() : sort === 'value' ? r.value ?? -9 : sort === 'prob' ? r.prob : r.odds ?? 0);
    return f.sort((a, b) => val(b) - val(a));
  }, [rows, sport, league, market, onlyOdds, sort]);

  return (
    <div>
      <h2>Meciuri analizate</h2>
      <div className="filters">
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <select value={sport} onChange={(e) => (setSport(e.target.value), setLeague(''))}>
          <option value="">Toate sporturile</option>
          <option value="fotbal">Fotbal</option>
          <option value="tenis">Tenis</option>
        </select>
        <select value={league} onChange={(e) => setLeague(e.target.value)}>
          <option value="">Toate ligile</option>
          {leagues.map((l) => <option key={l}>{l}</option>)}
        </select>
        <select value={market} onChange={(e) => setMarket(e.target.value)}>
          <option value="">Toate pietele</option>
          {Object.entries(MARKETS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
          <option value="value">Sortare: value</option>
          <option value="prob">Sortare: probabilitate</option>
          <option value="odds">Sortare: cota</option>
          <option value="start">Sortare: ora</option>
        </select>
        <label className="small"><input type="checkbox" checked={onlyOdds} onChange={(e) => setOnlyOdds(e.target.checked)} /> doar cu cota</label>
      </div>
      {rows == null ? <p className="muted">Se incarca...</p> : list.length === 0 ? <p className="muted">Nicio selectie pentru filtrele alese.</p> : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th className="hide-sm">Ora</th><th>Meci</th><th className="hide-sm">Liga</th><th className="hide-sm">Piata</th><th>Selectie</th>
                <th className="r">Cota</th><th className="r">Prob.</th><th className="r hide-sm">Implicita</th><th className="r">Value</th><th className="hide-sm">Status</th>
              </tr>
            </thead>
            <tbody>
              {list.map((r) => (
                <Fragment key={r.id}>
                  <tr onClick={() => setOpen(open === r.id ? null : r.id)} className="clickable">
                    <td className="hide-sm">{hour(r.start)}</td>
                    <td>
                      {r.sport === 'tenis' ? '🎾' : '⚽'} {r.match}
                      <div className="show-sm muted small">{hour(r.start)} · {r.league}</div>
                    </td>
                    <td className="hide-sm muted">{r.league}</td>
                    <td className="hide-sm">{MARKETS[r.market]}</td>
                    <td>
                      <b>{selLabel(r)}</b>
                      <div className="show-sm muted small">{MARKETS[r.market]}</div>
                    </td>
                    <td className="r">{num(r.odds)}</td>
                    <td className="r">{pct(r.prob)}</td>
                    <td className="r hide-sm">{pct(r.implied)}</td>
                    <td className={`r ${r.value == null ? '' : r.value >= 0 ? 'pos' : 'neg'}`}>{pct(r.value)}</td>
                    <td className="hide-sm"><Badge status={r.status} /></td>
                  </tr>
                  {open === r.id && (
                    <tr className="details">
                      <td colSpan={10}>
                        <div className="stats-grid small">
                          {Object.entries(r.stats).map(([k, v]) => (
                            <div key={k}><span className="muted">{k.replace(/_/g, ' ')}:</span> {String(v)}</div>
                          ))}
                          <div><span className="muted">sursa cota:</span> {r.odds_source || '-'}</div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
