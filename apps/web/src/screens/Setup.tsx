import { useState } from 'react';
import {
  BACKSTORY_BUILDS, DIFFICULTY, costToReach, makeGaffer, newGame,
  type Backstory, type Difficulty, type GafferStat, dailySeed, type GameState } from '@gaffer/engine';

export const STAT_INFO: { key: GafferStat; name: string; effect: string }[] = [
  { key: 'tactics', name: 'Tactics', effect: '+0.1% match edge per point over 50' },
  { key: 'motivation', name: 'Motivation', effect: 'Spirit falls slower after defeats' },
  { key: 'manManagement', name: 'Man-management', effect: 'Morale and Diva clashes' },
  { key: 'discipline', name: 'Discipline', effect: 'Fewer cards and bad nights out' },
  { key: 'media', name: 'Media savvy', effect: 'Press, Chirpr and rival mind games' },
  { key: 'negotiation', name: 'Negotiation', effect: 'Fees, wages and agent cuts' },
  { key: 'scouting', name: 'Scouting eye', effect: 'Narrows scout rating ranges' },
  { key: 'youth', name: 'Youth development', effect: 'Academy intake and growth' },
  { key: 'fitness', name: 'Fitness science', effect: 'Faster weekly recovery' },
  { key: 'luck', name: 'Luck', effect: 'Posts, seagulls and near-misses' },
];

const BACKSTORIES: { id: Backstory; passive: string }[] = [
  { id: 'Ex-pro', passive: 'Players respect you: +5 Spirit at the start.' },
  { id: 'Laptop tactician', passive: 'xG whisperer: see expected goals live.' },
  { id: 'Influencer', passive: 'Fan mood never drops below 40.' },
  { id: 'Ex-accountant', passive: 'Wages −5%, and the casino Watchdog flags you half as often.' },
];

export interface Draft { name: string; backstory: Backstory; stats: number[] }

export function newDraft(): Draft {
  return { name: 'Gary Gaffer', backstory: 'Laptop tactician', stats: [...BACKSTORY_BUILDS['Laptop tactician']] };
}

export function Creator({ draft, setDraft, onNext }: { draft: Draft; setDraft: (d: Draft) => void; onNext: () => void }) {
  const spent = draft.stats.reduce((a, v) => a + costToReach(v), 0);
  const left = 1000 - spent;
  const setStat = (i: number, v: number) => {
    const stats = [...draft.stats];
    stats[i] = Math.max(20, Math.min(99, v));
    if (stats.reduce((a, x) => a + costToReach(x), 0) <= 1000) setDraft({ ...draft, stats });
  };
  return (
    <main className="app">
      <div className="topbar">
        <div>
          <span className="label">Step 1 of 2</span>
          <h1>Create your gaffer</h1>
        </div>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 20 }}>
          <div style={{ textAlign: 'right' }}>
            <div className="label">Gaffer Points left</div>
            <div className="mono" style={{ fontSize: 40, color: left < 50 ? 'var(--orange)' : 'var(--yellow)' }}>{left}</div>
          </div>
          <button className="btn" onClick={onNext} disabled={!draft.name.trim()}>Next: difficulty →</button>
        </div>
      </div>
      <div className="row">
        <section className="side">
          <label className="card">
            <span className="label">Name</span>
            <input value={draft.name} maxLength={28} onChange={e => setDraft({ ...draft, name: e.target.value })}
              style={{ minHeight: 44, background: 'var(--pitch)', border: '1px solid var(--line)', color: 'var(--chalk)', padding: '0 12px', fontSize: 18, fontWeight: 700 }} />
          </label>
          <div className="card">
            <h2>Backstory</h2>
            <div className="grid g2">
              {BACKSTORIES.map(b => (
                <button key={b.id} className="choice" aria-pressed={draft.backstory === b.id}
                  onClick={() => setDraft({ ...draft, backstory: b.id, stats: [...BACKSTORY_BUILDS[b.id]] })}>
                  <span className="t">{b.id}</span>
                  <span className="d">{b.passive}</span>
                </button>
              ))}
            </div>
            <span className="muted" style={{ fontSize: 13 }}>A backstory sets a starting build. Every point can be changed.</span>
          </div>
        </section>
        <section className="grow">
          <div className="card">
            <h2>Manager stats</h2>
            <div className="scroll" tabIndex={0}>
              <table className="stat-table">
                <thead><tr><th>Stat</th><th>Level</th><th className="n">Next +5</th><th /><th>What it does</th></tr></thead>
                <tbody>
                  {STAT_INFO.map((s, i) => {
                    const v = draft.stats[i] ?? 20;
                    const up = Math.min(99, v + 5);
                    const cost = costToReach(up) - costToReach(v);
                    return (
                      <tr key={s.key}>
                        <td style={{ fontWeight: 700 }}>{s.name}<div className="show-mobile muted" style={{ fontSize: 12, fontWeight: 400 }}>{s.effect}</div></td>
                        <td className="lvl">
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <div className="bar" style={{ flex: 1, height: 10 }}><span style={{ width: `${v}%`, background: v >= 90 ? 'var(--yellow)' : v >= 70 ? 'var(--green)' : 'var(--soft)' }} /></div>
                            <span className="mono">{v}</span>
                          </div>
                        </td>
                        <td className="n muted">{v >= 99 ? 'max' : `${cost} pts`}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <button className="pill" aria-label={`Lower ${s.name}`} onClick={() => setStat(i, v - 5)} disabled={v <= 20}>−</button>{' '}
                          <button className="pill" aria-label={`Raise ${s.name}`} onClick={() => setStat(i, up)} disabled={v >= 99 || cost > left}>+</button>
                        </td>
                        <td className="muted" style={{ fontSize: 13 }}>{s.effect}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <span className="label">Cost per point: 1 up to 50 · 2 up to 70 · 3 up to 85 · 5 above</span>
          </div>
        </section>
      </div>
    </main>
  );
}

const MODES: { id: Difficulty; tag: string }[] = [
  { id: 'Sunday League', tag: 'Learn the game. The board is your nan.' },
  { id: 'Gaffer', tag: 'The intended game. Fair, sometimes cruel.' },
  { id: 'Hard Graft', tag: 'Rivals adapt. Money is tight. Injuries bite.' },
  { id: 'Sacked by Christmas', tag: 'Ironman. One save. Sacked means game over.' },
];

export function DifficultyPick({ draft, onBack, onStart }: { draft: Draft; onBack: () => void; onStart: (g: GameState) => void }) {
  const [mode, setMode] = useState<Difficulty>('Gaffer');
  const [seed, setSeed] = useState(() => String(Math.floor(Math.random() * 99999)));
  const cfg = DIFFICULTY[mode];
  const start = () => {
    const stats = Object.fromEntries(STAT_INFO.map((s, i) => [s.key, draft.stats[i] ?? 20]));
    const gaffer = makeGaffer(draft.name.trim(), draft.backstory, stats);
    onStart(newGame({ seed: Number(seed) || 1, difficulty: mode, gaffer }));
  };
  const today = new Date().toISOString().slice(0, 10);
  const startDaily = () => {
    const stats = Object.fromEntries(STAT_INFO.map((s, i) => [s.key, draft.stats[i] ?? 20]));
    const g = newGame({ seed: dailySeed(today), difficulty: 'Hard Graft', gaffer: makeGaffer(draft.name.trim(), draft.backstory, stats) });
    g.flags.daily = Number(today.replace(/-/g, ''));
    onStart(g);
  };
  const rows: [string, string][] = [
    ['Actions per week', String(cfg.actionsPerWeek)], ['Starting budget', `£${cfg.startBudget}M`],
    ['Straight losses before the sack', String(cfg.lossesToSack)], ['Injuries', `×${cfg.injuryMultiplier}`],
    ['Action edge', `×${cfg.actionEdgeMultiplier}`], ['Rivals adapt', cfg.rivalsAdapt ? 'yes' : 'no'],
    ['Gaffer Points earned', `×${cfg.gafferPointsMultiplier}`], ['Saves', cfg.ironman ? 'ironman (one slot)' : 'autosave'],
  ];
  return (
    <main className="app">
      <div className="topbar">
        <div>
          <button className="pill" onClick={onBack}>← Back to your gaffer</button>
          <h1 style={{ marginTop: 8 }}>How much pain?</h1>
        </div>
        <button className="btn" onClick={start}>Start career →</button>
      </div>
      <div className="grid g4">
        {MODES.map(m => (
          <button key={m.id} className="choice" aria-pressed={mode === m.id} onClick={() => setMode(m.id)}>
            <span className="t" style={{ fontFamily: 'var(--display)', fontSize: 26, textTransform: 'uppercase' }}>{m.id}</span>
            <span className="d">{m.tag}</span>
            <span className="label">Score ×{DIFFICULTY[m.id].scoreMultiplier}</span>
          </button>
        ))}
      </div>
      <div className="row">
        <div className="card grow">
          <h2>{mode}</h2>
          <table><tbody>{rows.map(([k, v]) => <tr key={k}><td>{k}</td><td className="n">{v}</td></tr>)}</tbody></table>
        </div>
        <div className="card side" style={{ borderTop: '3px solid var(--yellow)' }}>
          <span className="label">Daily challenge · {today}</span>
          <span style={{ fontSize: 14 }}>Everyone in the world gets the same season today, on Hard Graft. Finish it and share your season card.</span>
          <button className="btn" onClick={startDaily}>Play today’s challenge →</button>
        </div>
        <label className="card side">
          <span className="label">Season seed</span>
          <input value={seed} onChange={e => setSeed(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric"
            style={{ minHeight: 44, background: 'var(--pitch)', border: '1px solid var(--line)', color: 'var(--chalk)', padding: '0 12px', fontFamily: 'var(--mono)', fontSize: 20 }} />
          <span className="muted" style={{ fontSize: 13 }}>Same seed, same choices, same season. Share it with a friend.</span>
        </label>
      </div>
    </main>
  );
}
