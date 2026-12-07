import { useState } from 'react';
import { STAFF_ROLES, hireStaff, staffCandidates, staffFee, staffWeeklyWages, type GameState } from '@gaffer/engine';

const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(5 - n);

export function StaffScreen({ game, setGame }: { game: GameState; setGame: (g: GameState) => void }) {
  const [msg, setMsg] = useState('');
  const budget = game.clubs.find(c => c.id === game.userClubId)!.budget;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="card" style={{ borderTop: '3px solid var(--yellow)' }}>
        <h2>Backroom staff</h2>
        <span className="muted" style={{ fontSize: 14 }}>
          Better staff cost a signing fee and a bigger weekly wage. Replacing someone pays them 8 weeks’ wages. Candidates change each season.
          Staff wages: <span className="mono">£{Math.round(staffWeeklyWages(game) * 1000)}K a week</span> · Budget <span className="mono">£{budget.toFixed(1)}M</span>
        </span>
        {msg && <div className="banner" role="status">{msg}</div>}
      </div>
      <div className="grid g3">
        {STAFF_ROLES.map(r => {
          const cur = game.staff[r.id];
          const cands = staffCandidates(game, r.id).filter(c => c.level > cur.level);
          return (
            <article key={r.id} className="card" style={{ gap: 8 }}>
              <span className="label">{r.name}</span>
              <strong style={{ fontSize: 18 }}>{cur.name}</strong>
              <span className="mono" style={{ color: 'var(--yellow)' }} aria-label={`${cur.level} of 5 stars`}>{stars(cur.level)}</span>
              <span className="muted" style={{ fontSize: 13 }}>{r.does}</span>
              <span className="mono muted" style={{ fontSize: 12 }}>£{cur.wage}K a week</span>
              {cands.length === 0 ? <span className="ok" style={{ fontSize: 13 }}>Already the best there is.</span> : cands.map(c => (
                <button key={c.level} className="pill" style={{ justifyContent: 'space-between', display: 'flex', gap: 8 }}
                  onClick={() => { const x = hireStaff(game, r.id, c.level); if (x.state !== game) setGame(x.state); setMsg(x.message); }}>
                  <span>Hire {c.name} {stars(c.level)}</span>
                  <span className="mono">£{staffFee(c.level)}M + £{c.wage}K/wk</span>
                </button>
              ))}
            </article>
          );
        })}
      </div>
    </div>
  );
}
