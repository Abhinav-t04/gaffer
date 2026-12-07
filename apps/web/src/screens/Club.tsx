import { useState } from 'react';
import {
  CUP_NAME, CUP_ROUNDS, CUP_WEEKS, isWindowOpen, loanOut, recallLoan, setMentor, setTakers, signProspect, tierName, userTier,
  FORMATIONS, clubById, overall, pickEleven, table,
  type FormationName, type GameState, type Line, type Mentality, type Style, type Tactic, type Tempo,
} from '@gaffer/engine';
import type { MatchSpeed, Settings, TextSize, Theme } from '../store';
import { DatabaseEditor } from './Database';
import { ColTabs } from './MorePage';

const fitColour = (f: number) => (f >= 0.94 ? 'var(--green)' : f >= 0.84 ? 'var(--yellow)' : 'var(--red)');

export function Squad({ game, setGame }: { game: GameState; setGame: (g: GameState) => void }) {
  const [msg, setMsg] = useState('');
  const [cols, setCols] = useState(1);
  const squad = game.players.filter(p => p.clubId === game.userClubId).sort((a, b) => overall(b) - overall(a));
  const xi = new Set(pickEleven(squad, game.tactics[game.userClubId]!.formation).map(s => s.player.id));
  const open = isWindowOpen(game);
  const away = game.players.filter(p => p.loan?.from === game.userClubId);
  const young = squad.filter(p => p.age <= 21 && !p.loan);
  const vets = squad.filter(p => (p.age >= 31 || p.trait === 'Veteran') && !p.loan);
  const run = (r: { state: GameState; message: string }) => { if (r.state !== game) setGame(r.state); setMsg(r.message); };
  const taker = (k: 'penalties' | 'corners' | 'freeKicks', label: string) => (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: '1 1 200px' }}>
      <span className="label">{label}</span>
      <select value={game.setPieces[k] ?? ''} onChange={e => setGame(setTakers(game, { [k]: e.target.value }))}
        style={{ minHeight: 40, background: 'var(--chalk)', color: 'var(--ink)', border: 0, padding: '0 8px', fontSize: 15 }}>
        <option value="">Best available</option>
        {squad.filter(p => p.pos !== 'GK' || k === 'penalties').map(p => <option key={p.id} value={p.id}>{p.name} ({p.pos}, tec {p.attrs.tec}, men {p.attrs.men})</option>)}
      </select>
    </label>
  );
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {msg && <div className="banner" role="status">{msg}</div>}
      <div className="card">
        <h2>Squad</h2>
        <ColTabs name="Squad" labels={['Ratings', 'Condition', 'Contract']} value={cols} onChange={setCols} />
        <div className="scroll" tabIndex={0}>
          <table className={`cg cg-${cols}`}>
            <thead><tr><th>Player</th><th data-g="1">Pos</th><th className="n" data-g="1">Age</th><th className="n" data-g="1">OVR</th><th className="n" data-g="2">Fitness</th><th className="n" data-g="2">Morale</th><th data-g="1">Trait</th><th className="n" data-g="3">Deal</th><th className="n" data-g="3">Wage</th><th data-g="2">Status</th><th data-g="3"></th></tr></thead>
            <tbody>
              {squad.map(p => (
                <tr key={p.id}>
                  <td style={{ fontWeight: 600 }}>{p.name}{xi.has(p.id) ? ' ●' : ''}</td>
                  <td className="mono muted" data-g="1">{p.pos}</td>
                  <td className="n" data-g="1">{p.age}</td>
                  <td className="n" data-g="1">{overall(p)}</td>
                  <td className="n" data-g="2" style={{ color: p.fitness < 50 ? 'var(--red)' : p.fitness < 75 ? 'var(--orange)' : undefined }}>{p.fitness}</td>
                  <td className="n" data-g="2" style={{ color: p.morale < 45 ? 'var(--red)' : undefined }}>{p.morale}</td>
                  <td data-g="1">{p.trait === 'None' ? '' : p.trait}{p.academy ? ' · Academy' : ''}</td>
                  <td className="n" data-g="3">{p.loan ? 'loan' : `${p.contractYears} yr`}</td>
                  <td className="n" data-g="3">£{p.wage}K</td>
                  <td data-g="2">{p.injuredWeeks ? <span className="bad">Injured {p.injuredWeeks} wk</span> : p.suspendedWeeks ? <span className="warn">Banned {p.suspendedWeeks}</span> : p.loan ? <span className="muted">On loan from {clubById(game, p.loan.from)?.short}</span> : ''}</td>
                  <td data-g="3">{p.age <= 23 && !p.loan && open && <button className="pill" style={{ minHeight: 32 }} onClick={() => run(loanOut(game, p.id, open))}>Loan out</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <span className="muted" style={{ fontSize: 13 }}>● = in your current starting XI. The XI is picked automatically for the best fit. Players 23 or under can go out on loan while a window is open.</span>
      </div>

      <div className="card">
        <h2>Set-piece takers</h2>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          {taker('penalties', 'Penalties (mentality matters)')}
          {taker('corners', 'Corners (technique)')}
          {taker('freeKicks', 'Free kicks (technique)')}
        </div>
        <span className="muted" style={{ fontSize: 13 }}>About one chance in five is a corner or free kick. A taker only counts while he is on the pitch. Set-piece coach: {game.staff.setpiece.level}★.</span>
      </div>

      {game.academy.length > 0 && (
        <div className="card" style={{ borderTop: '3px solid var(--green)' }}>
          <h2>Academy intake · season {game.season}</h2>
          <span className="muted" style={{ fontSize: 14 }}>Sign the ones you believe in. The rest are released at the end of the season. Potential is the staff’s guess: a better scout and Youth development narrow it.</span>
          <div className="scroll" tabIndex={0}><table className="cg cg-1">
            <thead><tr><th>Prospect</th><th data-g="1">Pos</th><th className="n" data-g="2">Age</th><th className="n" data-g="1">OVR</th><th className="n" data-g="1">Potential</th><th data-g="2">Trait</th><th data-g="1"></th></tr></thead>
            <tbody>{game.academy.map(pr => (
              <tr key={pr.player.id}>
                <td style={{ fontWeight: 600 }}>{pr.player.name}<div className="show-mobile muted" style={{ fontSize: 12, fontWeight: 400 }}>Age {pr.player.age}{pr.player.trait !== 'None' ? ` · ${pr.player.trait}` : ''}</div></td><td className="mono muted" data-g="1">{pr.player.pos}</td><td className="n" data-g="2">{pr.player.age}</td>
                <td className="n" data-g="1">{overall(pr.player)}</td><td className="n" data-g="1">{pr.potLow}–{pr.potHigh}</td><td data-g="2">{pr.player.trait === 'None' ? '' : pr.player.trait}</td>
                <td data-g="1"><button className="pill" onClick={() => run(signProspect(game, pr.player.id))} aria-label={`Sign ${pr.player.name} for £2K a week`}>Sign<span className="hide-mobile"> (£2K/wk)</span></button></td>
              </tr>
            ))}</tbody>
          </table></div>
        </div>
      )}

      <div className="card">
        <h2>Mentors</h2>
        <span className="muted" style={{ fontSize: 14 }}>Pair a veteran (31+ or the Veteran trait) with a player 21 or under: about +2 extra growth at season end.</span>
        {!young.length || !vets.length ? <p className="muted">You need at least one youngster and one veteran.</p> : young.map(y => (
          <div key={y.id} style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', borderTop: '1px solid var(--line)', paddingTop: 6 }}>
            <span style={{ flex: '1 1 200px' }}>{y.name} <span className="muted">({y.pos}, {y.age})</span></span>
            <select aria-label={`Mentor for ${y.name}`} value={game.mentors[y.id] ?? ''} onChange={e => run(setMentor(game, y.id, e.target.value || null))}
              style={{ minHeight: 36, background: 'var(--chalk)', color: 'var(--ink)', border: 0, padding: '0 8px' }}>
              <option value="">No mentor</option>
              {vets.map(v => <option key={v.id} value={v.id}>{v.name} ({v.age})</option>)}
            </select>
          </div>
        ))}
      </div>

      {away.length > 0 && (
        <div className="card">
          <h2>Out on loan</h2>
          {away.map(p => (
            <div key={p.id} style={{ display: 'flex', gap: 10, alignItems: 'center', borderTop: '1px solid var(--line)', paddingTop: 6 }}>
              <span style={{ flex: 1 }}>{p.name} <span className="muted">at {clubById(game, p.loan!.to)?.name} · OVR {overall(p)}</span></span>
              {open && <button className="pill" style={{ minHeight: 32 }} onClick={() => run(recallLoan(game, p.id, open))}>Recall</button>}
            </div>
          ))}
          <span className="muted" style={{ fontSize: 13 }}>They come back at season end with about +2 extra growth.</span>
        </div>
      )}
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
  const mine = userTier(game);
  const [tier, setTier] = useState<1 | 2>(mine);
  const [cols, setCols] = useState(1);
  const t = table(game, tier);
  const zone = (i: number) => (tier === 1 && i >= 17 ? 'var(--red)' : tier === 2 && i < 3 ? 'var(--green)' : undefined);
  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <h2>{tierName(tier)} · season {game.season}</h2>
        <div style={{ display: 'flex', gap: 6 }} role="group" aria-label="League">
          {([1, 2] as const).map(x => <button key={x} className="pill" aria-pressed={tier === x} onClick={() => setTier(x)}>{tierName(x)}</button>)}
        </div>
      </div>
      <span className="muted" style={{ fontSize: 13 }}>{tier === 1 ? 'Bottom three go down to the Second Division.' : 'Top three go up to the Hyperleague.'}</span>
      <ColTabs name="League table" labels={['W / D / L', 'Played and goals']} value={cols} onChange={setCols} />
      <div className="scroll" tabIndex={0}>
        <table className={`cg cg-${cols}`}>
          <thead><tr><th>#</th><th>Club</th><th className="n" data-g="2">P</th><th className="n" data-g="1">W</th><th className="n" data-g="1">D</th><th className="n" data-g="1">L</th><th className="n" data-g="2">GF</th><th className="n" data-g="2">GA</th><th className="n">GD</th><th className="n">Pts</th></tr></thead>
          <tbody>
            {t.map((r, i) => (
              <tr key={r.clubId} className={r.clubId === game.userClubId ? 'me' : ''}>
                <td className="mono" style={{ boxShadow: zone(i) ? `inset 3px 0 0 ${zone(i)}` : undefined }}>{i + 1}</td><td>{clubById(game, r.clubId)?.name}</td>
                <td className="n" data-g="2">{r.played}</td><td className="n" data-g="1">{r.won}</td><td className="n" data-g="1">{r.drawn}</td><td className="n" data-g="1">{r.lost}</td>
                <td className="n" data-g="2">{r.gf}</td><td className="n" data-g="2">{r.ga}</td><td className="n">{r.gf - r.ga}</td><td className="n" style={{ fontWeight: 700 }}>{r.points}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function CupScreen({ game }: { game: GameState }) {
  const name = (id: string) => clubById(game, id)?.name ?? id;
  const ties = game.fixtures.filter(f => f.comp === 'cup');
  const me = game.userClubId;
  const status = game.cup.winner ? `${name(game.cup.winner)} won it.` : game.cup.alive.includes(me) ? 'You are still in.' : game.cup.alive.length ? 'You are out.' : 'The cup starts next season.';
  return (
    <div className="card">
      <h2>{CUP_NAME} · season {game.season}</h2>
      <span className="muted" style={{ fontSize: 14 }}>32 clubs, played midweek after weeks {Object.values(CUP_WEEKS).join(', ')}. Replays in the first two rounds, then penalties. Smaller clubs get a giant-killing boost. {status}</span>
      {CUP_ROUNDS.map((rn, i) => {
        const r = ties.filter(f => f.round === i + 1);
        if (!r.length) return null;
        return (
          <div key={rn}>
            <h3 style={{ margin: '12px 0 4px' }}>{rn}{CUP_WEEKS[i + 1] ? <span className="muted mono" style={{ fontSize: 12 }}> · after week {CUP_WEEKS[i + 1]}</span> : null}</h3>
            {r.map((f, j) => {
              const mine = f.home === me || f.away === me;
              return (
                <div key={j} className={mine ? 'me' : ''} style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', gap: 8, fontSize: 14, borderTop: '1px solid var(--line)', padding: '5px 4px', fontWeight: mine ? 700 : 400 }}>
                  <span style={{ opacity: f.winner && f.winner !== f.home ? 0.55 : 1 }}>{name(f.home)}</span>
                  <span className="mono">{f.homeGoals === undefined ? (f.replay ? 'replay' : 'v') : `${f.homeGoals}–${f.awayGoals}${f.replay ? ' (replay)' : ''}`}{f.pens ? ` (p ${f.pens})` : ''}</span>
                  <span style={{ textAlign: 'right', opacity: f.winner && f.winner !== f.away ? 0.55 : 1 }}>{name(f.away)}</span>
                </div>
              );
            })}
          </div>
        );
      })}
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
          <h2>Look and feel</h2>
          <span className="label">Theme</span>
          <div className="grid g4">
            {(['Pitch', 'Night', 'Retro', 'High contrast'] as Theme[]).map(th => <button key={th} className="pill" aria-pressed={(settings.theme ?? 'Pitch') === th} onClick={() => setSettings({ ...settings, theme: th })}>{th}</button>)}
          </div>
          <span className="label">Text size</span>
          <div className="grid g3">
            {(['Normal', 'Large', 'Larger'] as TextSize[]).map(sz => <button key={sz} className="pill" aria-pressed={(settings.textSize ?? 'Normal') === sz} onClick={() => setSettings({ ...settings, textSize: sz })}>{sz}</button>)}
          </div>
        </div>
        <div className="card">
          <h2>Match and commentary speed</h2>
          <div className="grid g4">
            {(['Slow', 'Normal', 'Fast', 'Instant'] as MatchSpeed[]).map(sp => (
              <button key={sp} className="pill" aria-pressed={settings.matchSpeed === sp} onClick={() => setSettings({ ...settings, matchSpeed: sp })}>{sp}</button>
            ))}
          </div>
        </div>
        <DatabaseEditor game={game} setGame={onImport} />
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
