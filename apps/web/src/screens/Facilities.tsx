import { useState } from 'react';
import { FACILITIES, OWNERS, facilityLevel, startUpgrade, upgradeCost, upkeep, type GameState } from '@gaffer/engine';

const blocks = (n: number) => '■'.repeat(n) + '□'.repeat(5 - n);

export function FacilitiesScreen({ game, setGame }: { game: GameState; setGame: (g: GameState) => void }) {
  const [msg, setMsg] = useState('');
  const owner = OWNERS[game.owner.type];
  const b = game.facilities.build;
  const budget = game.clubs.find(c => c.id === game.userClubId)!.budget;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="card" style={{ borderTop: '3px solid var(--link)' }}>
        <span className="label">Owner since season {game.owner.since}</span>
        <h2>{owner.name}</h2>
        <span style={{ fontSize: 15 }}>{owner.blurb} Board patience ×{(1 / owner.patience).toFixed(2)}.</span>
        <span className="muted" style={{ fontSize: 13 }}>Owners change hands without asking you: about one season in five a takeover lands around week 19.</span>
      </div>
      <div className="card">
        <h2>Facilities</h2>
        <span className="muted" style={{ fontSize: 14 }}>One project at a time. Pay up front; it opens after the build time. Upkeep: <span className="mono">£{Math.round(upkeep(game) * 1000)}K a week</span> · Budget <span className="mono">£{budget.toFixed(1)}M</span></span>
        {b && <div className="banner" role="status">Building: {FACILITIES.find(f => f.id === b.facility)!.name} to level {facilityLevel(game, b.facility) + 1}, {b.weeksLeft} week{b.weeksLeft === 1 ? '' : 's'} left.</div>}
        {msg && <span role="status" style={{ fontSize: 14 }}>{msg}</span>}
      </div>
      <div className="grid g4">
        {FACILITIES.map(f => {
          const lvl = facilityLevel(game, f.id);
          return (
            <article key={f.id} className="card" style={{ gap: 8 }}>
              <span className="label">{f.name}</span>
              <span className="mono" style={{ fontSize: 22, color: 'var(--yellow)' }} aria-label={`Level ${lvl} of 5`}>{blocks(lvl)}</span>
              <span className="muted" style={{ fontSize: 13 }}>{f.does}</span>
              {lvl >= 5 ? <span className="ok">Maxed out.</span> : (
                <button className="btn" style={{ minHeight: 40, fontSize: 15 }} disabled={!!b}
                  onClick={() => { const r = startUpgrade(game, f.id); if (r.state !== game) setGame(r.state); setMsg(r.message); }}>
                  Level {lvl + 1}: £{upgradeCost(lvl)}M · {f.weeks} wk
                </button>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
