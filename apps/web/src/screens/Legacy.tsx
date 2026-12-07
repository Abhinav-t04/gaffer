import { useMemo, useState } from 'react';
import { ACHIEVEMENTS, careerSummary, clubById, roundName, tierName, type GameState } from '@gaffer/engine';
import { SeasonCard } from './SeasonCard';
import { ColTabs } from './MorePage';
import { addToHall, collect, loadHall, type HallEntry } from '../store';

export function careerId(g: GameState): string {
  return `${g.seed}-${g.gaffer.name}-${g.difficulty}`;
}

export function hallEntry(g: GameState): HallEntry {
  const s = careerSummary(g);
  return {
    id: careerId(g), name: g.gaffer.name, club: clubById(g, g.userClubId)?.name ?? '', difficulty: g.difficulty,
    seasons: s.seasons.length, titles: s.titles, score: s.score, status: s.status, date: new Date().toISOString().slice(0, 10),
  };
}

export function Legacy({ game, onNewCareer }: { game: GameState; onNewCareer: () => void }) {
  const [sCols, setSCols] = useState(1);
  const s = careerSummary(game);
  const ended = s.status !== 'active';
  const hall = useMemo(() => (ended ? addToHall(hallEntry(game)) : loadHall()), [ended, game]);
  const me = careerId(game);
  const headline = s.status === 'sacked' ? 'Sacked' : s.status === 'retired' ? 'Retired' : 'Career so far';
  return (
    <div className="row">
      <section className="grow">
        <div className="card" style={{ borderTop: `3px solid ${s.status === 'sacked' ? 'var(--red)' : 'var(--yellow)'}` }}>
          <span className="label">{game.gaffer.name} · {game.difficulty} · seed {game.seed}</span>
          <h1 className={s.status === 'sacked' ? 'bad' : undefined}>{headline}</h1>
          {ended && <p style={{ margin: 0 }}>{game.log[game.log.length - 1]}</p>}
          <div className="grid g4">
            <div className="card meter"><span className="label">Legacy score</span><span className="v" style={{ color: 'var(--yellow)' }}>{s.score.toLocaleString()}</span></div>
            <div className="card meter"><span className="label">Titles · cups</span><span className="v">{s.titles} · {s.cups}</span></div>
            <div className="card meter"><span className="label">Best finish</span><span className="v">{s.bestFinish || '–'}</span></div>
            <div className="card meter"><span className="label">W / D / L</span><span className="v" style={{ fontSize: 22 }}>{s.won} / {s.drawn} / {s.lost}</span></div>
          </div>
          {ended && <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={onNewCareer}>Start a new career</button>}
        </div>
        <SeasonCard game={game} />
        <div className="card">
          <h2>Achievements · {Object.keys(game.achievements ?? {}).length} of {ACHIEVEMENTS.length}</h2>
          <span className="muted" style={{ fontSize: 13 }}>Each one pays 25 Gaffer Points. A grey bar means you earned it in another career on this device.</span>
          <div className="grid g3">
            {(() => { const ever = new Set(collect('achievements', Object.keys(game.achievements ?? {}))); return ACHIEVEMENTS.map(a => {
              const got = game.achievements?.[a.id];
              return (
                <div key={a.id} style={{ borderLeft: `3px solid ${got ? 'var(--yellow)' : ever.has(a.id) ? 'var(--line)' : 'transparent'}`, padding: '4px 10px' }}>
                  <strong style={{ color: got ? 'var(--yellow)' : undefined }}>{got || ever.has(a.id) ? a.name : 'Locked'}{got ? ' ✓' : ''}</strong>
                  <div className="muted" style={{ fontSize: 13 }}>{a.desc}{got ? ` · season ${got.season}, week ${got.week}` : ''}</div>
                </div>
              );
            }); })()}
          </div>
        </div>
        <div className="card">
          <h2>Season by season</h2>
          <ColTabs name="Seasons" labels={['Finish', 'Record', 'Club']} value={sCols} onChange={setSCols} />
          <div className="scroll" tabIndex={0}><table className={`cg cg-${sCols}`}>
            <thead><tr><th>Season</th><th data-g="3">Club</th><th data-g="1">League</th><th className="n" data-g="1">Finish</th><th data-g="1">Cup</th><th className="n" data-g="2">Pts</th><th className="n" data-g="2">W</th><th className="n" data-g="2">D</th><th className="n" data-g="2">L</th><th className="n" data-g="2">GD</th></tr></thead>
            <tbody>
              {s.seasons.map(r => (
                <tr key={r.season}>
                  <td className="mono">{r.season}{r.partial ? ' (so far)' : ''}</td><td data-g="3">{clubById(game, r.clubId)?.name}</td>
                  <td data-g="1">{tierName(r.tier ?? 1)}</td>
                  <td className="n" data-g="1" style={{ color: r.position === 1 && !r.partial ? 'var(--yellow)' : undefined }}>{r.position}{r.position === 1 && !r.partial ? ' (champions)' : ''}{r.move === 'up' ? ' ↑' : r.move === 'down' ? ' ↓' : ''}</td>
                  <td data-g="1">{r.cup === 6 ? 'Winners' : r.cup ? roundName(r.cup) : '–'}</td>
                  <td className="n" data-g="2">{r.points}</td><td className="n" data-g="2">{r.won}</td><td className="n" data-g="2">{r.drawn}</td><td className="n" data-g="2">{r.lost}</td><td className="n" data-g="2">{r.gf - r.ga}</td>
                </tr>
              ))}
              {!s.seasons.length && <tr><td colSpan={10} className="muted">No matches yet.</td></tr>}
            </tbody>
          </table></div>
          <span className="muted" style={{ fontSize: 13 }}>Score: each finished season earns (21 − finish) × 10 plus its points, +300 for a title, +100 for the top four; partial seasons count their points; every Legends moment adds 25. Then × the difficulty multiplier.</span>
        </div>
      </section>
      <aside className="side">
        <div className="card">
          <h2>Hall of Fame</h2>
          <span className="muted" style={{ fontSize: 13 }}>Finished careers on this device.</span>
          <table>
            <tbody>
              {hall.map((h, i) => (
                <tr key={h.id} className={h.id === me ? 'me' : ''}>
                  <td className="mono muted">{i + 1}</td>
                  <td><strong>{h.name}</strong><br /><span className="muted" style={{ fontSize: 12 }}>{h.club} · {h.difficulty} · {h.seasons} season{h.seasons === 1 ? '' : 's'} · {h.status}</span></td>
                  <td className="n">{h.score.toLocaleString()}</td>
                </tr>
              ))}
              {!hall.length && <tr><td className="muted">Nobody yet. Finish a career to get on the board.</td></tr>}
            </tbody>
          </table>
        </div>
      </aside>
    </div>
  );
}
