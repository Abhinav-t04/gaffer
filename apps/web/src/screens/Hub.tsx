import { useEffect, useMemo, useState } from 'react';
import { ACTIONS, BREAK_AFTER, CUP_NAME, GALAXY_NAME, GALAXY_ROUNDS, galaxyClubName, assistantAdvice, frontPage, intlReport, DIFFICULTY, SEASON_WEEKS, clubById, isDerby, refereeFor, roundName, table, tierName, userTier, weatherFor, type Focus, type GameState, type WeekReport } from '@gaffer/engine';
import { SPEED_MS, type Settings } from '../store';
import { MatchAnalytics } from './Analytics';

const FOCUS: { id: Focus; note: string }[] = [
  { id: 'Attack', note: 'More chances for both sides.' },
  { id: 'Defence', note: 'Fewer goals at both ends.' },
  { id: 'Fitness', note: '+5 fitness for the whole squad.' },
  { id: 'Balanced', note: 'A small boost to everything.' },
];

function Meter({ name, value, suffix = '' }: { name: string; value: number; suffix?: string }) {
  const colour = value < 40 ? 'var(--red)' : value < 60 ? 'var(--orange)' : 'var(--green)';
  return (
    <div className="card meter">
      <span className="label">{name}</span>
      <span className="v">{Math.round(value)}{suffix}</span>
      <div className="bar"><span style={{ width: `${Math.max(0, Math.min(100, value))}%`, background: colour }} /></div>
    </div>
  );
}

export function nextFixture(g: GameState) {
  return g.fixtures.find(f => !f.comp && f.week === g.week && (f.home === g.userClubId || f.away === g.userClubId));
}

export function nextCupTie(g: GameState) {
  return g.fixtures.find(f => f.comp === 'cup' && f.week === g.week && f.homeGoals === undefined && (f.home === g.userClubId || f.away === g.userClubId));
}

const BRIEFING = [
  { t: 'Welcome, gaffer', b: 'I am the Owner AI. Each week you pick a few actions, choose a focus, then play the match. Spirit, Stamina and Confidence decide how well the team plays. Board trust decides whether you keep your job.' },
  { t: 'Answer what is waiting', b: 'Press conferences, board meetings and random events appear under “Waiting on you”. Answer them before matchday. Bold answers depend on your Media savvy.' },
  { t: 'Watch the legs', b: 'Stamina is the fitness of your first XI. Double sessions win matches and tire players. Recovery pods and the Fitness focus bring them back.' },
  { t: 'Shape and signings', b: 'Tactics sets your formation, style and instructions. Press beats Possession, Possession beats Counter, Counter beats Press. Transfers opens in weeks 1–4 and 19–22.' },
  { t: 'Temptation', b: 'The Casino and the Backroom can win you money and matches. Both have real odds and real punishments: board trust, league points, even a ban. I am watching. I am always watching.' },
];

function Briefing({ step, onNext, onSkip }: { step: number; onNext: () => void; onSkip: () => void }) {
  const b = BRIEFING[step];
  if (!b) return null;
  return (
    <div className="card" style={{ borderTop: '3px solid #7CC4FF' }} role="region" aria-label="Owner AI briefing">
      <span className="label" style={{ color: '#7CC4FF' }}>Owner AI briefing · {step + 1} of {BRIEFING.length}</span>
      <h2>{b.t}</h2>
      <span style={{ fontSize: 15, lineHeight: 1.5 }}>{b.b}</span>
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="btn" onClick={onNext}>{step + 1 < BRIEFING.length ? 'Next' : 'Got it'}</button>
        <button className="pill" onClick={onSkip}>Skip briefing</button>
      </div>
    </div>
  );
}

export function Hub({ game, settings, onPlay, onNextSeason, onNewCareer, onResolve, onRetire, onTutorial, onCupTeam }: {
  game: GameState; settings: Settings;
  onCupTeam: (strongest: boolean) => void;
  onRetire: () => void;
  onTutorial: (step: number) => void;
  onResolve: (id: string, option: number) => string;
  onPlay: (actionIds: string[], focus: Focus) => void;
  onNextSeason: () => void; onNewCareer: () => void;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const [focus, setFocus] = useState<Focus>('Balanced');
  const cfg = DIFFICULTY[game.difficulty];
  const club = clubById(game, game.userClubId)!;
  const t = table(game);
  const pos = t.findIndex(r => r.clubId === game.userClubId) + 1;
  const fx = nextFixture(game);
  const cupTie = nextCupTie(game);
  const cupOpp = cupTie ? clubById(game, cupTie.home === game.userClubId ? cupTie.away : cupTie.home) : undefined;
  const opp = fx ? clubById(game, fx.home === game.userClubId ? fx.away : fx.home) : undefined;
  const adult = !settings.familyFriendly && game.adultContent;
  const homeGame = !!fx && fx.home === game.userClubId;
  const actions = ACTIONS.filter(a => (a.adult ? adult : a.family ? !adult : true));
  const toggle = (id: string) => setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : p.length < cfg.actionsPerWeek ? [...p, id] : p));
  const seasonOver = game.week > SEASON_WEEKS;
  const mustAnswer = game.pending.some(d => d.kind === 'press' || d.kind === 'board' || d.kind === 'event' || d.kind === 'investigation');

  void onNewCareer;

  return (
    <div className="row">
      <section className="grow">
        {settings.tutorialStep < BRIEFING.length && game.season === 1 && (
          <Briefing step={settings.tutorialStep} onNext={() => onTutorial(settings.tutorialStep + 1)} onSkip={() => onTutorial(BRIEFING.length)} />
        )}
        <div className="grid g4">
          <Meter name="Spirit" value={game.meters.spirit} />
          <Meter name="Stamina (first XI)" value={game.meters.stamina} />
          <Meter name="Confidence" value={game.meters.confidence} />
          <Meter name="Board trust" value={game.meters.boardTrust} suffix="%" />
        </div>

        {!seasonOver && game.pending.length > 0 && <Decisions game={game} onResolve={onResolve} />}
        {(() => {
          const b = intlReport(game);
          if (!b || b.season !== game.season || game.week - b.afterWeek > 2) return null;
          const icon = { good: '▲', bad: '▼', mixed: '●' } as const;
          const col = { good: 'var(--green)', bad: 'var(--red)', mixed: 'var(--muted)' } as const;
          return (
            <div className="card" style={{ borderTop: '3px solid var(--link)' }} role="region" aria-label="International break report">
              <span className="label" style={{ color: 'var(--link)' }}>International break · after week {b.afterWeek} · out of your hands</span>
              <h2>While you were away</h2>
              {b.lines.map((l, i) => (
                <div key={i} style={{ display: 'flex', gap: 10, fontSize: 15, borderTop: '1px solid var(--line)', paddingTop: 6 }}>
                  <span style={{ color: col[l.tone] }} aria-label={l.tone}>{icon[l.tone]}</span><span>{l.text}</span>
                </div>
              ))}
            </div>
          );
        })()}
        {!seasonOver && BREAK_AFTER.includes(game.week) && (
          <div className="banner" role="status">International break after this match. Your best players will be away, and you will not control what happens to them.</div>
        )}

        {seasonOver ? (
          <div className="card" style={{ borderTop: '3px solid var(--yellow)' }}>
            <h1>Season {game.season} done</h1>
            <p>{club.name} finished <strong>{pos}</strong> in the {tierName(userTier(game))}.{userTier(game) === 1 && pos > 17 ? ' Relegated.' : userTier(game) === 2 && pos <= 3 ? ' Promoted!' : ''} Prize money and a new set of fixtures are waiting.</p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button className="btn" onClick={onNextSeason}>Start season {game.season + 1} →</button>
              <button className="btn ghost" onClick={onRetire}>Retire and see your legacy</button>
            </div>
          </div>
        ) : (
          <>
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <h2>This week: pick {cfg.actionsPerWeek}</h2>
                <span className="mono muted">{cfg.actionsPerWeek - picked.length} left</span>
              </div>
              <div className="grid g3">
                {actions.map(a => {
                  const on = picked.includes(a.id);
                  const fx = Object.entries(a.effects).map(([k, v]) => (k === 'budget' ? `+£${v}M` : `${v! > 0 ? '+' : ''}${v} ${k === 'fanMood' ? 'fans' : k}`)).join(' · ');
                  return (
                    <button key={a.id} className="choice" aria-pressed={on} onClick={() => toggle(a.id)}
                      disabled={(!on && picked.length >= cfg.actionsPerWeek) || (a.homeOnly && !homeGame)}>
                      <span className="t">{a.name}</span>
                      <span className="d">{a.blurb}{a.homeOnly && !homeGame ? ' (home games only)' : ''}</span>
                      <span className="mono" style={{ fontSize: 12 }}>{fx || '—'} · +{a.edge}% edge</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="card">
              <h2>Pre-match focus</h2>
              <div className="grid g4">
                {FOCUS.map(f => <button key={f.id} className="pill" aria-pressed={focus === f.id} onClick={() => setFocus(f.id)}>{f.id}</button>)}
              </div>
              <span className="muted">{FOCUS.find(f => f.id === focus)?.note}</span>
            </div>
          </>
        )}
      </section>

      {!seasonOver && fx && opp && (
        <div className="mobile-play">
          <span className="mono" style={{ fontSize: 13 }}>Wk {game.week} · {fx.home === game.userClubId ? 'H' : 'A'} v {opp.short}{mustAnswer ? ' · answer decisions first' : ''}</span>
          <button className="btn" disabled={mustAnswer} onClick={() => { onPlay(picked, focus); setPicked([]); }}>Play →</button>
        </div>
      )}
      <aside className="side">
        {!seasonOver && fx && opp && (
          <div className="card" style={{ borderTop: '3px solid var(--yellow)' }}>
            <span className="label">Week {game.week} of {SEASON_WEEKS} · {fx.home === game.userClubId ? 'Home' : 'Away'}</span>
            <h2>vs {opp.name}</h2>
            <span className="muted">Their reputation {opp.rep} · yours {club.rep}{isDerby(fx.home, fx.away) ? ' · DERBY: cards ×2' : ''}</span>
            {game.managers[opp.id] && (
              <span style={{ fontSize: 14 }}>Manager: <strong>{game.managers[opp.id]!.name}</strong> <span className="muted">({game.managers[opp.id]!.personality})</span>{(game.grudges[opp.id] ?? 0) > 0 ? <span className="warn"> · grudge {Math.round(game.grudges[opp.id]!)}</span> : ''}</span>
            )}
            <span className="mono muted" style={{ fontSize: 12 }}>Referee {refereeFor(game, fx).name} · {weatherFor(game, fx)}</span>
            {(() => { const a = assistantAdvice(game, opp.id, fx.home === game.userClubId); return (
              <span style={{ fontSize: 14, borderLeft: '3px solid var(--link)', paddingLeft: 8 }}>
                <strong>{game.staff.assistant.name}</strong> <span className="muted">(assistant, {game.staff.assistant.level}★)</span>: “{a.line}” <span className="mono muted">Win chance {a.win}% ±{a.plusMinus}</span>
              </span>); })()}
            {(() => {
              const gt = game.fixtures.find(f => f.comp === 'galaxy' && f.week === game.week && f.homeGoals === undefined && (f.home === game.userClubId || f.away === game.userClubId));
              if (!gt) return null;
              const o = gt.home === game.userClubId ? gt.away : gt.home;
              return <span className="warn" style={{ fontSize: 14 }}>Midweek: {GALAXY_NAME} {GALAXY_ROUNDS[(gt.round ?? 1) - 1]} {gt.home === game.userClubId ? 'at home to' : 'away at'} {clubById(game, o)?.name ?? galaxyClubName(o)}.</span>;
            })()}
            {cupTie && cupOpp && (
              <>
                <span className="warn" style={{ fontSize: 14 }}>Midweek: {CUP_NAME} {roundName(cupTie.round ?? 1)}{cupTie.replay ? ' replay' : ''} {cupTie.home === game.userClubId ? 'at home to' : 'away at'} {cupOpp.name}. Two games this week: watch the legs.</span>
                <div style={{ display: 'flex', gap: 6 }} role="group" aria-label="Cup team">
                  <button className="pill" aria-pressed={!game.flags.cupStrongest} onClick={() => onCupTeam(false)}>Rotate tired players</button>
                  <button className="pill" aria-pressed={!!game.flags.cupStrongest} onClick={() => onCupTeam(true)}>Strongest XI</button>
                </div>
              </>
            )}
            <button className="btn" disabled={mustAnswer} onClick={() => { onPlay(picked, focus); setPicked([]); }}>Play matchday →</button>
            {mustAnswer && <span className="warn" style={{ fontSize: 13 }}>Answer the decisions waiting on you first.</span>}
          </div>
        )}
        <div className="card">
          <h2>{tierName(userTier(game))}</h2>
          <table>
            <tbody>
              {t.slice(0, 8).map((r, i) => (
                <tr key={r.clubId} className={r.clubId === game.userClubId ? 'me' : ''}>
                  <td className="mono muted">{i + 1}</td><td>{clubById(game, r.clubId)?.name}</td>
                  <td className="n muted">{r.gf - r.ga > 0 ? '+' : ''}{r.gf - r.ga}</td><td className="n">{r.points}</td>
                </tr>
              ))}
              {pos > 8 && (
                <tr className="me"><td className="mono">{pos}</td><td>{club.name}</td><td className="n">{(t[pos - 1]!.gf - t[pos - 1]!.ga)}</td><td className="n">{t[pos - 1]!.points}</td></tr>
              )}
            </tbody>
          </table>
        </div>
        {(() => { const f = frontPage(game); return (
          <div className="card" style={{ background: 'var(--chalk)', color: 'var(--ink)', borderColor: 'var(--chalk)' }}>
            <span style={{ fontFamily: 'var(--display)', fontWeight: 800, fontSize: 22, letterSpacing: '0.04em', borderBottom: '3px solid #C8102E', color: '#C8102E' }}>{f.masthead}</span>
            <span style={{ fontFamily: 'var(--display)', fontWeight: 800, fontSize: 34, lineHeight: 0.95, textTransform: 'uppercase' }}>{f.headline}</span>
            <span style={{ fontSize: 14, lineHeight: 1.4 }}>{f.standfirst}</span>
            {f.sidebar.map((x, i) => <span key={i} style={{ fontSize: 13, borderTop: '1px solid #08201633', paddingTop: 4 }}>▸ {x}</span>)}
          </div>); })()}
        <div className="card">
          <h2>Inbox</h2>
          {game.log.slice(-5).reverse().map((l, i) => <div key={i} style={{ borderTop: '1px solid var(--line)', paddingTop: 8, fontSize: 14 }}>{l}</div>)}
        </div>
      </aside>
    </div>
  );
}

function Decisions({ game, onResolve }: { game: GameState; onResolve: (id: string, option: number) => string }) {
  const [last, setLast] = useState('');
  const tone = { press: 'var(--link)', board: 'var(--orange)', offer: 'var(--green)', event: 'var(--yellow)', chirp: '#7CC4FF', investigation: 'var(--red)' } as const;
  const kindName = { press: 'Press conference', board: 'Board meeting', offer: 'Transfer offer', event: 'Event', chirp: 'Chirpr', investigation: 'Investigation' } as const;
  return (
    <div className="card" style={{ borderTop: '3px solid var(--orange)' }}>
      <h2>Waiting on you</h2>
      {last && <span className="mono" style={{ fontSize: 13, color: 'var(--yellow)' }}>{last}</span>}
      {game.pending.map(d => (
        <div key={d.id} style={{ borderTop: '1px solid var(--line)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span className="label" style={{ color: tone[d.kind] }}>{kindName[d.kind]} · {d.title}</span>
          <span style={{ fontSize: 15 }}>{d.body}</span>
          <div className="grid g3">
            {d.options.map((o, i) => (
              <button key={i} className="choice" style={{ minHeight: 72 }} onClick={() => setLast(onResolve(d.id, i))}>
                <span className="t" style={{ fontSize: 14 }}>{o.label}</span>
                <span className="d">{o.hint}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function Matchday({ game, report, settings, onDone }: { game: GameState; report: WeekReport; settings: Settings; onDone: () => void }) {
  const legs = (['league', 'cup', 'galaxy'] as const).filter(l => (l === 'league' ? report.userMatch : l === 'cup' ? report.userCupMatch : report.userGalaxyMatch));
  const [leg, setLeg] = useState<'league' | 'cup' | 'galaxy'>(legs[0] ?? 'league');
  const m = leg === 'cup' ? report.userCupMatch : leg === 'galaxy' ? report.userGalaxyMatch : report.userMatch;
  const nextLeg = legs[legs.indexOf(leg) + 1];
  const delay = SPEED_MS[settings.matchSpeed];
  const [minute, setMinute] = useState(delay === 0 ? 90 : 0);
  useEffect(() => {
    if (minute >= 90 || delay === 0) return;
    const id = window.setTimeout(() => setMinute(x => x + 1), delay);
    return () => window.clearTimeout(id);
  }, [minute, delay]);
  const name = (id: string) => clubById(game, id)?.name ?? galaxyClubName(id);
  const shown = useMemo(() => (m ? m.events.filter(e => e.minute <= minute) : []), [m, minute]);
  if (!m) return <div className="card"><p>No match for you this week.</p><button className="btn" onClick={onDone}>Continue</button></div>;
  const scoring = ['goal', 'penalty-goal', 'own-goal', 'howler'];
  const hg = shown.filter(e => scoring.includes(e.kind) && e.side === 'home').length;
  const ag = shown.filter(e => scoring.includes(e.kind) && e.side === 'away').length;
  const done = minute >= 90;
  const cupNext = !!nextLeg;
  const cupNotes = report.notes.filter(n => (leg === 'cup' && (n.startsWith(CUP_NAME) || n.startsWith('Giant-killed'))) || (leg === 'galaxy' && n.startsWith(GALAXY_NAME)));
  const colour = (k: string) => (scoring.includes(k) || k === 'moment' ? 'var(--yellow)' : k === 'red' || k === 'injury' || k === 'disallowed' ? 'var(--red)' : k === 'yellow' ? 'var(--orange)' : k === 'talk' ? 'var(--link)' : 'var(--muted)');
  const big = (k: string) => scoring.includes(k) || k === 'moment' || k === 'talk';
  return (
    <div className="row">
      <section className="grow">
        {leg !== 'league' && <span className="label" style={{ color: 'var(--yellow)' }}>Midweek · {leg === 'cup' ? CUP_NAME : GALAXY_NAME}</span>}
        <div className="card scoreboard" style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ flex: '1 1 200px' }}>{name(m.home)}</h2>
          <div style={{ textAlign: 'center' }}>
            <div className="score" aria-live="polite">{hg} – {ag}</div>
            <span className="mono" style={{ color: done ? 'var(--muted)' : 'var(--green)' }}>{done ? 'FULL TIME' : `● LIVE ${minute}'`}</span>
          </div>
          <h2 style={{ flex: '1 1 200px', textAlign: 'right' }}>{name(m.away)}</h2>
        </div>
        {done && leg !== 'league' && cupNotes.map((n, i) => <div key={i} className="banner">{n}</div>)}
        <div className="card">
          <h2>Live feed</h2>
          <div className="feed">
            {[...shown].reverse().map((e, i) => (
              <div className="e" key={i}><span className="m" style={{ color: colour(e.kind) }}>{e.minute}'</span><span style={{ fontWeight: big(e.kind) || e.momentId ? 700 : 400, color: e.momentId ? 'var(--yellow)' : undefined }}>{e.momentId ? '★ ' : ''}{e.text}</span></div>
            ))}
          </div>
        </div>
        {done && <MatchAnalytics key={leg} game={game} m={m} />}
      </section>
      <aside className="side">
        <div className="card">
          <h2>Stats</h2>
          <table><tbody>
            <tr><td className="n">{done ? m.homeXg : '–'}</td><td style={{ textAlign: 'center' }} className="muted">Expected goals{done ? '' : ' (at full time)'}</td><td className="n">{done ? m.awayXg : '–'}</td></tr>
          </tbody></table>
          {m.referee && <span className="mono muted" style={{ fontSize: 12 }}>Referee {m.referee}{m.weather && m.weather !== 'Clear' ? ` · ${m.weather}` : ''}</span>}
          {!done && <button className="pill" onClick={() => setMinute(90)}>Skip to full time</button>}
          {done && cupNext && <button className="btn" onClick={() => { setLeg(nextLeg!); setMinute(delay === 0 ? 90 : 0); }}>{nextLeg === 'galaxy' ? `${GALAXY_NAME} game →` : 'Midweek cup tie →'}</button>}
          {done && !cupNext && <button className="btn" onClick={onDone}>Continue →</button>}
        </div>
        {done && leg === 'league' && (
          <div className="card">
            <h2>Around the league</h2>
            {report.results.filter(r => r !== m).map((r, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, borderTop: '1px solid var(--line)', paddingTop: 6 }}>
                <span>{name(r.home)}</span><span className="mono">{r.homeGoals}–{r.awayGoals}</span><span style={{ textAlign: 'right' }}>{name(r.away)}</span>
              </div>
            ))}
          </div>
        )}
        {done && (!cupNext) && report.notes.filter(n => /Sacked|survived|PROMOTED|Relegated/.test(n)).map((n, i) => <div key={i} className="banner">{n}</div>)}
      </aside>
      <div className="mobile-play">
        <span className="mono" style={{ fontSize: 15 }}>{hg}–{ag} · {done ? 'FT' : `${minute}'`}</span>
        {!done && <button className="pill" onClick={() => setMinute(90)}>Skip to FT</button>}
        {done && cupNext && <button className="btn" onClick={() => { setLeg(nextLeg!); setMinute(delay === 0 ? 90 : 0); window.scrollTo({ top: 0 }); }}>{nextLeg === 'galaxy' ? 'Galaxy →' : 'Cup tie →'}</button>}
        {done && !cupNext && <button className="btn" onClick={onDone}>Continue →</button>}
      </div>
    </div>
  );
}
