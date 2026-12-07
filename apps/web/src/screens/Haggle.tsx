import { useState } from 'react';
import { haggleCancel, haggleOffer, PIES, pieLevel, setPies, type GameState } from '@gaffer/engine';

/** The contract talks panel: offer a wage and a length, read the agent, do not push too hard. */
export function HagglePanel({ game, setGame, onResult }: { game: GameState; setGame: (g: GameState) => void; onResult: (m: string) => void }) {
  const h = game.haggle;
  const p = h ? game.players.find(x => x.id === h.playerId) : undefined;
  const [wage, setWage] = useState(() => (h ? Math.round(h.ask * 0.85) : 0));
  const [years, setYears] = useState(() => h?.prefYears ?? 3);
  const [msg, setMsg] = useState('');
  if (!h || !p) return null;
  const offer = () => { const r = haggleOffer(game, wage, years); setGame(r.state); setMsg(r.message); if (r.status !== 'counter') onResult(r.message); };
  return (
    <div className="card" style={{ borderTop: '3px solid var(--yellow)' }} role="region" aria-label={`Contract talks with ${p.name}`}>
      <span className="label">Contract talks · round {h.round} · agent: {h.agent}</span>
      <h2>{p.name}</h2>
      <span style={{ fontSize: 15 }}>{msg || h.message}</span>
      <span className="mono" style={{ fontSize: 14 }}>Asking £{h.ask}K a week · wants {h.prefYears} years · now on £{p.wage}K</span>
      <span className="mono" style={{ fontSize: 14 }} aria-label={`Patience ${h.patience} rounds`}>Patience {'●'.repeat(Math.max(0, h.patience))}{'○'.repeat(Math.max(0, 5 - h.patience))}</span>
      <label style={{ display: 'grid', gap: 4 }}>
        <span className="label">Your offer: £{wage}K a week</span>
        <input type="range" min={Math.round(h.ask * 0.5)} max={Math.round(h.ask * 1.2)} value={wage} onChange={e => setWage(Number(e.target.value))} />
      </label>
      <div style={{ display: 'flex', gap: 6 }} role="group" aria-label="Contract length">
        {[1, 2, 3, 4, 5].map(y => <button key={y} className="pill" aria-pressed={years === y} onClick={() => setYears(y)}>{y} yr</button>)}
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="btn" onClick={offer}>Make the offer</button>
        <button className="btn ghost" onClick={() => setGame(haggleCancel(game))}>Leave the table</button>
      </div>
      <span className="muted" style={{ fontSize: 13 }}>He has a hidden floor below his ask. Matching his preferred length is worth about 4%. Lowball offers burn patience twice as fast. Sharks are stubborn; Friends meet you halfway.</span>
    </div>
  );
}

export function PieCard({ game, setGame }: { game: GameState; setGame: (g: GameState) => void }) {
  const cur = pieLevel(game);
  return (
    <div className="card">
      <h2>Pie quality</h2>
      <span className="muted" style={{ fontSize: 13 }}>Paid at every home game. Better pies lift gate money and the fans' mood; grey mystery pies risk a scandal.</span>
      <div style={{ display: 'grid', gap: 6 }}>
        {PIES.map(x => (
          <button key={x.q} className="pill" aria-pressed={cur.q === x.q} onClick={() => setGame(setPies(game, x.q))}
            style={{ display: 'flex', justifyContent: 'space-between', gap: 8, textAlign: 'left' }}>
            <span>{'★'.repeat(x.q)} {x.name}</span>
            <span className="mono" style={{ fontSize: 12 }}>£{Math.round(x.cost * 1000)}K · gate ×{x.gate}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
