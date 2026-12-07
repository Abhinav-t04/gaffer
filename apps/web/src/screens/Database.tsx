import { useState } from 'react';
import { applyDatabase, exportDatabase, type Database, type GameState } from '@gaffer/engine';
import { loadDb, saveDb } from '../store';

export function DatabaseEditor({ game, setGame }: { game: GameState; setGame: (g: GameState) => void }) {
  const [text, setText] = useState(() => loadDb());
  const [msg, setMsg] = useState('');
  const parse = (): Database | null => {
    try { const d = JSON.parse(text) as Database; if (typeof d !== 'object' || !d) throw new Error('not an object'); return d; }
    catch (e) { setMsg(`That is not valid JSON: ${(e as Error).message}`); return null; }
  };
  return (
    <div className="card">
      <h2>Database editor</h2>
      <span className="muted" style={{ fontSize: 14 }}>
        Rename clubs, change short names and colours, and rename managers and players, as JSON. Your edits stay in this browser only:
        the shipped game keeps its parody names. Club and manager edits carry over to new careers; player ids change with every seed.
      </span>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className="pill" onClick={() => { setText(JSON.stringify(exportDatabase(game), null, 2)); setMsg('Loaded the current names. Edit, then apply.'); }}>Load current names</button>
        <button className="btn" onClick={() => { const d = parse(); if (!d) return; const r = applyDatabase(game, d); setGame(r.state); setMsg(`Applied: ${r.changed} change${r.changed === 1 ? '' : 's'}${r.skipped ? `, ${r.skipped} unknown id${r.skipped === 1 ? '' : 's'} skipped` : ''}.`); }}>Apply to this career</button>
        <button className="pill" onClick={() => { const d = parse(); if (!d) return; saveDb(JSON.stringify({ clubs: d.clubs, managers: d.managers })); setMsg('Saved in this browser for new careers (clubs and managers).'); }}>Use for new careers</button>
        <button className="pill" onClick={() => { saveDb(''); setText(''); setMsg('Cleared. New careers use the parody names.'); }}>Clear</button>
      </div>
      {msg && <span role="status" style={{ fontSize: 14 }}>{msg}</span>}
      <textarea aria-label="Database JSON" value={text} onChange={e => setText(e.target.value)} spellCheck={false} rows={12}
        placeholder={'{ "clubs": { "mut": { "name": "My Club", "short": "MYC", "colour": "#A02B2B" } } }'}
        style={{ width: '100%', background: 'var(--pitch)', color: 'var(--chalk)', border: '1px solid var(--line)', fontFamily: 'var(--mono)', fontSize: 13, padding: 10 }} />
    </div>
  );
}
