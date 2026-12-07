import { useState } from 'react';
import {
  FORMATIONS, clubById, overall, pickEleven, table,
  type FormationName, type GameState, type Line, type Mentality, type Style, type Tactic, type Tempo,
} from '@gaffer/engine';
import type { MatchSpeed, Settings } from '../store';

const fitColour = (f: number) => (f >= 0.94 ? 'var(--green)' : f >= 0.84 ? 'var(--yellow)' : 'var(--red)');

export function Squad({ game }: { game: GameState }) {
  const squad = game.players.filter(p => p.clubId === game.userClubId).sort((a, b) => overall(b) - overall(a));
  const xi = new Set(pickEleven(squad, game.tactics[game.userClubId]!.formation).map(s => s.player.id));
  return (
    <div className="card">
      <h2>Squad</h2>
      <div className="scroll">
        <table>
          <thead><tr><th>Player</th><th>Pos</th><th className="n">Age</th><th className="n">OVR</th><th className="n">Fitness</th><th className="n">Morale</th><th>Trait</th><th className="n">Deal</th><th className="n">Wage</th><th>Status</th></tr></thead>
          <tbody>
            {squad.map(p => (
              <tr key={p.id}>
                <td style={{ fontWeight: 600 }}>{p.name}{xi.has(p.id) ? ' ●' : ''}</td>
                <td className="mono muted">{p.pos}</td>
                <td className="n">{p.age}</td>
                <td className="n">{overall(p)}</td>
                <td className="n" style={{ color: p.fitness < 50 ? 'var(--red)' : p.fitness < 75 ? 'var(--orange)' : undefined }}>{p.fitness}</td>
                <td className="n" style={{ color: p.morale < 45 ? 'var(--red)' : undefined }}>{p.morale}</td>
                <td>{p.trait === 'None' ? '' : p.trait}</td>
                <td className="n">{p.contractYears} yr</td>
                <td className="n">£{p.wage}K</td>
                <td>{p.injuredWeeks ? <span className="bad">Injured {p.injuredWeeks} wk</span> : p.suspendedWeeks ? <span className="warn">Banned {p.suspendedWeeks}</span> : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <span className="muted" style={{ fontSize: 13 }}>● = in your current starting XI. The XI is picked automatically for the best fit.</span>
    </div>
  );
}

function Pills<T extends string>({ label, options, value, onPick }: { label: string; options: readonly T[]; value: T; onPick: (v: T) => void }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr', gap: 12, alignItems: 'center' }}>
      <span style={{ fontWeight: 700 }}>{label}</span>
      <div className="grid" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))`, gap: 4 }}>
        {options.map(o => <button key={o} className="pill" aria-pressed={o === value} onClick={() => onPick(o)}>{o}</button>)}
      </div>
    </div>
  );
}

export function Tactics({ game, onChange }: { game: GameState; onChange: (t: Tactic) => void }) {
  const tactic = game.tactics[game.userClubId]!;
  const squad = game.players.filter(p => p.clubId === game.userClubId);
  const xi = pickEleven(squad, tactic.formation);
  const fitAvg = Math.round((xi.reduce((a, s) => a + s.fit, 0) / Math.max(1, xi.length)) * 100);
  const out = xi.filter(s => s.fit < 0.84).length;
  const set = (patch: Partial<Tactic>) => onChange({ ...tactic, ...patch });
  return (
    <div className="row">
      <section style={{ flex: '0 1 460px', minWidth: 280 }}>
        <div className="pitch" aria-label="Starting XI on the pitch">
          <div className="half" /><div className="circle" />
          <div className="box" style={{ top: 0, borderTop: 0 }} /><div className="box" style={{ bottom: 0, borderBottom: 0 }} />
          {xi.map(s => (
            <div key={s.player.id} className="dot" style={{ left: `${s.slot.x}%`, top: `${s.slot.y}%` }} title={`${s.player.name} (${s.player.pos}) in ${s.slot.pos}: fit ${Math.round(s.fit * 100)}%`}>
              <span className="c" style={{ borderColor: fitColour(s.fit) }}>{s.slot.pos}</span>
              <span className="n">{s.player.name.split(' ').slice(-1)[0]}</span>
            </div>
          ))}
        </div>
      </section>
      <section className="grow">
        <div className="grid g4">
          <div className="card meter"><span className="label">Team fit</span><span className="v">{fitAvg}%</span></div>
          <div className="card meter"><span className="label">Out of position</span><span className="v" style={{ color: out ? 'var(--red)' : 'var(--green)' }}>{out}</span></div>
          <div className="card meter"><span className="label">Formation</span><span className="v">{tactic.formation}</span></div>
          <div className="card meter"><span className="label">Style</span><span className="v" style={{ fontSize: 22 }}>{tactic.style}</span></div>
        </div>
        <div className="card">
          <h2>Shape and instructions</h2>
          <Pills label="Formation" options={Object.keys(FORMATIONS) as FormationName[]} value={tactic.formation} onPick={formation => set({ formation })} />
          <Pills label="Style" options={['Press', 'Possession', 'Counter'] as Style[]} value={tactic.style} onPick={style => set({ style })} />
          <Pills label="Mentality" options={['Cautious', 'Balanced', 'Attacking', 'All-out'] as Mentality[]} value={tactic.mentality} onPick={mentality => set({ mentality })} />
          <Pills label="Line" options={['Deep', 'Normal', 'High'] as Line[]} value={tactic.line} onPick={line => set({ line })} />
          <Pills label="Tempo" options={['Slow', 'Normal', 'Fast', 'Chaos'] as Tempo[]} value={tactic.tempo} onPick={tempo => set({ tempo })} />
          <span className="muted" style={{ fontSize: 13 }}>Press beats Possession, Possession beats Counter, Counter beats Press. A higher tempo drains stamina faster.</span>
        </div>
      </section>
    </div>
  );
}

export function LeagueTable({ game }: { game: GameState }) {
  const t = table(game);
  return (
    <div className="card">
      <h2>Hyperleague · season {game.season}</h2>
      <div className="scroll">
        <table>
          <thead><tr><th>#</th><th>Club</th><th className="n">P</th><th className="n">W</th><th className="n">D</th><th className="n">L</th><th className="n">GF</th><th className="n">GA</th><th className="n">GD</th><th className="n">Pts</th></tr></thead>
          <tbody>
            {t.map((r, i) => (
              <tr key={r.clubId} className={r.clubId === game.userClubId ? 'me' : ''}>
                <td className="mono">{i + 1}</td><td>{clubById(game, r.clubId)?.name}</td>
                <td className="n">{r.played}</td><td className="n">{r.won}</td><td className="n">{r.drawn}</td><td className="n">{r.lost}</td>
                <td className="n">{r.gf}</td><td className="n">{r.ga}</td><td className="n">{r.gf - r.ga}</td><td className="n" style={{ fontWeight: 700 }}>{r.points}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function SettingsScreen({ settings, setSettings, onNewCareer, ironman, game, onImport }: {
  settings: Settings; setSettings: (s: Settings) => void; onNewCareer: () => void; ironman: boolean;
  game: GameState; onImport: (g: GameState) => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const [ioMsg, setIoMsg] = useState('');
  const exportSave = () => {
    const blob = new Blob([JSON.stringify(game)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `gaffer-${game.gaffer.name.replace(/[^A-Za-z0-9]+/g, '-')}-s${game.season}w${game.week}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    setIoMsg('Save exported.');
  };
  const importSave = async (file: File | undefined) => {
    if (!file) return;
    try {
      const g = JSON.parse(await file.text()) as GameState;
      if (g.version !== 1 || !Array.isArray(g.players) || !g.userClubId) throw new Error('Not a Gaffer save');
      onImport(g);
      setIoMsg(`Loaded ${g.gaffer.name}, season ${g.season} week ${g.week}.`);
    } catch (e) { setIoMsg(`Could not load that file: ${(e as Error).message}`); }
  };
  return (
    <div className="row">
      <section className="grow">
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
            <div>
              <h2>Family-friendly mode</h2>
              <span className="muted">Turns adult features into clean versions: bleeped team talks, a strict bank instead of a loan shark, a nosy blogger instead of the Space Sultan, no night out. The numbers stay the same.</span>
            </div>
            <button className="pill" role="switch" aria-checked={settings.familyFriendly}
              onClick={() => setSettings({ ...settings, familyFriendly: !settings.familyFriendly })}>
              {settings.familyFriendly ? 'On' : 'Off'}
            </button>
          </div>
        </div>
        <div className="card">
          <h2>Match speed</h2>
          <div className="grid g4">
            {(['Slow', 'Normal', 'Fast', 'Instant'] as MatchSpeed[]).map(sp => (
              <button key={sp} className="pill" aria-pressed={settings.matchSpeed === sp} onClick={() => setSettings({ ...settings, matchSpeed: sp })}>{sp}</button>
            ))}
          </div>
        </div>
      </section>
      <aside className="side">
        <div className="card">
          <h2>Save file</h2>
          {ironman ? (
            <span className="muted" style={{ fontSize: 13 }}>Ironman career: one autosave, no exports or imports.</span>
          ) : (
            <>
              <span className="muted" style={{ fontSize: 13 }}>The game autosaves in this browser. Export a copy to keep it or move it to another device.</span>
              <button className="pill" onClick={exportSave}>Export save</button>
              <button className="pill" onClick={() => { navigator.clipboard.writeText(JSON.stringify(game)).then(() => setIoMsg('Save copied. Paste it into a .json file to keep it.'), () => setIoMsg('Copy was blocked by the browser.')); }}>Copy save</button>
              <label className="pill" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                Import save
                <input type="file" accept="application/json,.json" style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }} onChange={e => void importSave(e.target.files?.[0])} />
              </label>
            </>
          )}
          {ioMsg && <span className="warn" style={{ fontSize: 13 }} role="status">{ioMsg}</span>}
        </div>
        <div className="card">
          <h2>New career</h2>
          <span className="muted">{ironman ? 'Ironman save: your current career will be gone for good.' : 'Your current save will be replaced.'}</span>
          <button className="btn ghost" onClick={() => (confirm ? onNewCareer() : setConfirm(true))}>{confirm ? 'Click again to confirm' : 'Start over'}</button>
        </div>
        <span className="muted" style={{ fontSize: 12 }}>All clubs, players and money in Gaffer are fictional. No real-money gambling, ever.</span>
      </aside>
    </div>
  );
}
