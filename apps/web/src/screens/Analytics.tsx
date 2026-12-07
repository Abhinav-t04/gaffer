import { useEffect, useMemo, useRef, useState } from 'react';
import { clubById, galaxyClubName, goalReplay, passNetwork, shotSummary, xgTimeline, type GameState, type MatchResult, type Shot } from '@gaffer/engine';

/** Validated two-series palette (dark surface): home gold, away blue. Shape carries identity too. */
const C = { home: '#C4950E', away: '#5E8CF0', grid: 'rgba(245,243,234,0.18)', line: 'rgba(245,243,234,0.55)' };
type View = 'Shots' | 'xG' | 'Passing' | 'Replays';

function Pitch({ w = 105, h = 68, children }: { w?: number; h?: number; children: React.ReactNode }) {
  return (
    <>
      <rect x={0} y={0} width={w} height={h} fill="#0C3427" stroke={C.line} strokeWidth={0.4} />
      {w > h ? (
        <>
          <line x1={w / 2} y1={0} x2={w / 2} y2={h} stroke={C.line} strokeWidth={0.3} />
          <circle cx={w / 2} cy={h / 2} r={9.15} fill="none" stroke={C.line} strokeWidth={0.3} />
          <rect x={0} y={h / 2 - 20.16} width={16.5} height={40.32} fill="none" stroke={C.line} strokeWidth={0.3} />
          <rect x={w - 16.5} y={h / 2 - 20.16} width={16.5} height={40.32} fill="none" stroke={C.line} strokeWidth={0.3} />
        </>
      ) : (
        <>
          <line x1={0} y1={h / 2} x2={w} y2={h / 2} stroke={C.line} strokeWidth={0.3} />
          <rect x={w / 2 - 20.16} y={0} width={40.32} height={16.5} fill="none" stroke={C.line} strokeWidth={0.3} />
          <rect x={w / 2 - 20.16} y={h - 16.5} width={40.32} height={16.5} fill="none" stroke={C.line} strokeWidth={0.3} />
        </>
      )}
      {children}
    </>
  );
}

function ShotMap({ m, name }: { m: MatchResult; name: (id: string) => string }) {
  const [hover, setHover] = useState<Shot | null>(null);
  const shots = m.shots ?? [];
  const pos = (s: Shot) => ({ X: s.side === 'home' ? 105 - s.d : s.d, Y: (s.x / 100) * 68 });
  return (
    <div>
      <svg viewBox="-2 -2 109 72" role="img" aria-label="Shot map: home attacks right, away attacks left" style={{ width: '100%', maxHeight: 420 }}>
        <Pitch>
          {shots.map((s, i) => {
            const { X, Y } = pos(s);
            const r = 1.2 + s.xg * 4;
            const col = C[s.side];
            const goal = s.outcome === 'goal';
            return (
              <g key={i} onMouseEnter={() => setHover(s)} onMouseLeave={() => setHover(null)} onClick={() => setHover(s)} style={{ cursor: 'pointer' }}>
                <circle cx={X} cy={Y} r={r + 2} fill="transparent" />
                {s.side === 'home'
                  ? <circle cx={X} cy={Y} r={r} fill={goal ? col : 'none'} stroke={col} strokeWidth={0.6} />
                  : <rect x={X - r} y={Y - r} width={r * 2} height={r * 2} fill={goal ? col : 'none'} stroke={col} strokeWidth={0.6} />}
              </g>
            );
          })}
        </Pitch>
      </svg>
      <div className="mono" style={{ fontSize: 13, minHeight: 20 }} aria-live="polite">
        {hover ? `${hover.minute}' ${name(hover.playerId)} · ${hover.kind === 'pen' ? 'penalty' : hover.kind === 'fk' ? 'free kick' : hover.kind === 'corner' ? 'from a corner' : 'open play'} · xG ${hover.xg} · ${hover.outcome} · ${hover.d}m out` : 'Tap or hover a shot. Size is xG; filled shots are goals.'}
      </div>
    </div>
  );
}

function XgChart({ m, homeName, awayName }: { m: MatchResult; homeName: string; awayName: string }) {
  const pts = xgTimeline(m);
  const max = Math.max(1, ...pts.map(p => Math.max(p.home, p.away)));
  const W = 600, H = 220, L = 34, B = 24, T = 10, R = 90;
  const x = (min: number) => L + (min / 90) * (W - L - R);
  const y = (v: number) => T + (1 - v / max) * (H - T - B);
  const step = (k: 'home' | 'away') => pts.reduce((d, p, i) => d + (i ? ` H${x(p.minute)} V${y(p[k])}` : `M${x(0)} ${y(0)}`), '');
  const [hm, setHm] = useState<number | null>(null);
  const at = (min: number) => [...pts].reverse().find(p => p.minute <= min) ?? pts[0]!;
  const last = pts[pts.length - 1]!;
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Cumulative xG: ${homeName} ${last.home}, ${awayName} ${last.away}`} style={{ width: '100%' }}
        onPointerMove={e => { const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect(); const px = ((e.clientX - r.left) / r.width) * W; setHm(Math.max(0, Math.min(90, Math.round(((px - L) / (W - L - R)) * 90)))); }}
        onPointerLeave={() => setHm(null)}>
        {[0, 0.5, 1, 1.5, 2, 2.5, 3, 4, 5].filter(v => v <= max).map(v => (
          <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke={C.grid} strokeWidth={1} /><text x={L - 6} y={y(v) + 4} textAnchor="end" fontSize={11} fill="var(--muted)">{v}</text></g>
        ))}
        {[0, 15, 30, 45, 60, 75, 90].map(t => <text key={t} x={x(t)} y={H - 6} textAnchor="middle" fontSize={11} fill="var(--muted)">{t}'</text>)}
        <path d={step('home')} fill="none" stroke={C.home} strokeWidth={2} />
        <path d={step('away')} fill="none" stroke={C.away} strokeWidth={2} strokeDasharray="6 3" />
        <text x={W - R + 6} y={y(last.home) + 4} fontSize={12} fill="var(--chalk)">{homeName.split(' ')[0]} {last.home}</text>
        <text x={W - R + 6} y={y(last.away) + (Math.abs(y(last.home) - y(last.away)) < 14 ? 18 : 4)} fontSize={12} fill="var(--chalk)">{awayName.split(' ')[0]} {last.away}</text>
        {hm !== null && <line x1={x(hm)} x2={x(hm)} y1={T} y2={H - B} stroke={C.line} strokeWidth={1} />}
      </svg>
      <div className="mono" style={{ fontSize: 13, minHeight: 20 }} aria-live="polite">
        {hm !== null ? `${hm}': ${homeName} ${at(hm).home} · ${awayName} ${at(hm).away}` : 'Solid line home, dashed line away. Hover for the running total.'}
      </div>
    </div>
  );
}

function PassMap({ m, side, game }: { m: MatchResult; side: 'home' | 'away'; game: GameState }) {
  const spots = m.lineups?.[side] ?? [];
  const clubId = side === 'home' ? m.home : m.away;
  const links = passNetwork(spots, game.tactics[clubId]?.style ?? 'Press').slice(0, 18);
  const at = (id: string) => spots.find(s => s.id === id)!;
  const sx = (v: number) => (v / 100) * 68, sy = (v: number) => (v / 100) * 105;
  return (
    <div>
      <svg viewBox="-2 -2 72 109" role="img" aria-label="Estimated pass network, attacking upward" style={{ width: '100%', maxWidth: 380, display: 'block', margin: '0 auto' }}>
        <Pitch w={68} h={105}>
          {links.map((l, i) => { const a = at(l.a), b = at(l.b); return <line key={i} x1={sx(a.x)} y1={sy(a.y)} x2={sx(b.x)} y2={sy(b.y)} stroke={C[side]} strokeOpacity={0.35 + l.weight * 0.4} strokeWidth={0.4 + l.weight * 1.6} strokeLinecap="round" />; })}
          {spots.map(s => (
            <g key={s.id}>
              <circle cx={sx(s.x)} cy={sy(s.y)} r={2.6 + (s.tec - 50) / 40} fill="#0C3427" stroke={C[side]} strokeWidth={0.8} />
              <text x={sx(s.x)} y={sy(s.y) + 6} textAnchor="middle" fontSize={2.6} fill="var(--chalk)">{s.name.split(' ').pop()}</text>
            </g>
          ))}
        </Pitch>
      </svg>
      <span className="muted" style={{ fontSize: 13 }}>Estimated from positions, technique and playing style: the engine does not simulate single passes. Thicker lines are stronger links; bigger dots are more technical players.</span>
    </div>
  );
}

function Replay({ m, shot }: { m: MatchResult; shot: Shot }) {
  const frames = useMemo(() => goalReplay(m, shot), [m, shot]);
  const team = (m.lineups?.[shot.side] ?? []).filter(s => s.pos !== 'GK');
  const [t, setT] = useState(0);
  const raf = useRef(0);
  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const play = () => {
    cancelAnimationFrame(raf.current);
    if (reduced) { setT(1); return; }
    const start = performance.now();
    const dur = 700 * (frames.length - 1);
    const tick = (now: number) => { const k = Math.min(1, (now - start) / dur); setT(k); if (k < 1) raf.current = requestAnimationFrame(tick); };
    raf.current = requestAnimationFrame(tick);
  };
  useEffect(() => { play(); return () => cancelAnimationFrame(raf.current); }, [frames]); // eslint-disable-line react-hooks/exhaustive-deps
  const seg = Math.min(frames.length - 2, Math.floor(t * (frames.length - 1)));
  const k = t * (frames.length - 1) - seg;
  const a = frames[seg]!, b = frames[seg + 1]!;
  const ball = { x: a.x + (b.x - a.x) * (t >= 1 ? 1 : k), y: a.y + (b.y - a.y) * (t >= 1 ? 1 : k) };
  const sx = (v: number) => (v / 100) * 68, sy = (v: number) => (v / 100) * 105 * 0.55;
  const who = t >= 1 ? 'GOAL' : (k < 0.5 ? a.who : b.who) ?? '';
  return (
    <div>
      <svg viewBox="-2 -2 72 62" role="img" aria-label={`Replay: ${frames.map(f => f.who).filter(Boolean).join(', ')}, goal`} style={{ width: '100%', maxWidth: 520, display: 'block', margin: '0 auto' }}>
        <rect x={0} y={0} width={68} height={58} fill="#0C3427" stroke={C.line} strokeWidth={0.4} />
        <rect x={34 - 20.16} y={0} width={40.32} height={16.5 * 0.55} fill="none" stroke={C.line} strokeWidth={0.3} />
        <rect x={34 - 3.66} y={-1.5} width={7.32} height={1.5} fill="var(--chalk)" />
        {team.map(s => <circle key={s.id} cx={sx(s.x)} cy={sy(s.y * 0.9)} r={1.4} fill={C[shot.side]} opacity={0.75} />)}
        <polyline points={frames.slice(0, seg + 1).map(f => `${sx(f.x)},${sy(f.y)}`).concat(`${sx(ball.x)},${sy(ball.y)}`).join(' ')} fill="none" stroke="var(--chalk)" strokeWidth={0.4} strokeDasharray="1 1" />
        <circle cx={sx(ball.x)} cy={sy(ball.y)} r={1.3} fill="var(--chalk)" stroke="#0C3427" strokeWidth={0.4} />
        <text x={34} y={56} textAnchor="middle" fontSize={3.4} fill="var(--yellow)" fontWeight={700}>{who}</text>
      </svg>
      <button className="pill" onClick={play}>Replay again</button>
    </div>
  );
}

export function MatchAnalytics({ game, m }: { game: GameState; m: MatchResult }) {
  const [view, setView] = useState<View>('Shots');
  const [goal, setGoal] = useState(0);
  const name = (id: string) => game.players.find(p => p.id === id)?.name ?? m.lineups?.home.concat(m.lineups.away).find(x => x.id === id)?.name ?? '—';
  const homeName = clubById(game, m.home)?.name ?? galaxyClubName(m.home), awayName = clubById(game, m.away)?.name ?? galaxyClubName(m.away);
  if (!m.shots) return null;
  const hs = shotSummary(m, 'home'), as = shotSummary(m, 'away');
  const goals = m.shots.filter(s => s.outcome === 'goal');
  const mySide: 'home' | 'away' = m.home === game.userClubId ? 'home' : 'away';
  return (
    <div className="card">
      <h2>Match analytics</h2>
      <div className="nav" aria-label="Analytics view">
        {(['Shots', 'xG', 'Passing', 'Replays'] as View[]).map(v => <button key={v} aria-current={view === v ? 'page' : undefined} onClick={() => setView(v)}>{v === 'Replays' ? `Goal replays (${goals.length})` : v}</button>)}
      </div>
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 14 }}>
        <span><svg width="12" height="12" aria-hidden="true"><circle cx="6" cy="6" r="5" fill={C.home} /></svg> {homeName} (circles)</span>
        <span><svg width="12" height="12" aria-hidden="true"><rect x="1" y="1" width="10" height="10" fill={C.away} /></svg> {awayName} (squares)</span>
      </div>
      {view === 'Shots' && <ShotMap m={m} name={name} />}
      {view === 'xG' && <XgChart m={m} homeName={homeName} awayName={awayName} />}
      {view === 'Passing' && <PassMap m={m} side={mySide} game={game} />}
      {view === 'Replays' && (goals.length ? (
        <>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {goals.map((g, i) => <button key={i} className="pill" aria-pressed={goal === i} onClick={() => setGoal(i)}>{g.minute}' {name(g.playerId)}</button>)}
          </div>
          <Replay key={goal} m={m} shot={goals[Math.min(goal, goals.length - 1)]!} />
        </>
      ) : <p className="muted">No goals from shots to replay.</p>)}
      <table>
        <thead><tr><th></th><th className="n">Shots</th><th className="n">On target</th><th className="n">xG</th><th className="n">Big chances</th></tr></thead>
        <tbody>
          <tr><td>{homeName}</td><td className="n">{hs.shots}</td><td className="n">{hs.onTarget}</td><td className="n">{hs.xg}</td><td className="n">{hs.bigChances}</td></tr>
          <tr><td>{awayName}</td><td className="n">{as.shots}</td><td className="n">{as.onTarget}</td><td className="n">{as.xg}</td><td className="n">{as.bigChances}</td></tr>
        </tbody>
      </table>
    </div>
  );
}
