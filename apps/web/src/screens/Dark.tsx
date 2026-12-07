import { useState } from 'react';
import {
  DIFFICULTY, DOG_RTP, RED_NUMBERS, bestHand, playDogs, pokerAct, pokerLeave, pokerStart, raceCard, type PokerMove, RTP, SANCTIONS, SLOT_THREE, SLOT_TWO, SLOT_WEIGHTS, STAKES, backroomDeals, blackjackDeal,
  blackjackDouble, blackjackHit, blackjackStand, doDeal, handTotal, playRocket, playRoulette, playSlots, sanctionStep,
  type CasinoResult, type GameState, type RouletteBet, type SlotSymbol,
} from '@gaffer/engine';

const purple = { bg: '#120B1E', card: '#1E1430', line: '#3A2A55', muted: '#C9B8E8', felt: '#0E4D33' };
const OUTSIDE: RouletteBet['type'][] = ['Red', 'Black', 'Odd', 'Even', '1–18', '19–36', '1st 12', '2nd 12', '3rd 12'];
const numColour = (n: number) => (n === 0 ? '#1F8A4C' : RED_NUMBERS.includes(n) ? '#C8102E' : '#1A1A1A');
const SYM_STYLE: Record<SlotSymbol, [string, string]> = { CUP: ['#FFD23F', '#120B1E'], BOOT: ['#F5F3EA', '#120B1E'], BALL: ['#1F8A4C', '#F5F3EA'], WHISTLE: ['#A4C0FF', '#120B1E'], RED: ['#C8102E', '#F5F3EA'] };
const TARGETS = [1.2, 1.5, 2, 3, 5, 10];
type Game = 'Roulette' | 'Blackjack' | 'Slots' | 'Rocket' | 'Robo-dogs' | 'Poker night';

export function Casino({ game, setGame }: { game: GameState; setGame: (g: GameState) => void }) {
  const [tab, setTab] = useState<Game>('Roulette');
  const [stake, setStake] = useState<number>(1);
  const [bet, setBet] = useState<RouletteBet>({ type: 'Red' });
  const [lastNum, setLastNum] = useState<number | null>(null);
  const [reels, setReels] = useState<SlotSymbol[]>(['BOOT', 'BALL', 'CUP']);
  const [target, setTarget] = useState(2);
  const [crash, setCrash] = useState<number | null>(null);
  const [msg, setMsg] = useState('Place a bet.');
  const [log, setLog] = useState<{ t: string; v: number }[]>([]);
  const [dog, setDog] = useState(0);
  const [order, setOrder] = useState<string[]>([]);
  const dogs = raceCard(game);
  const poker = game.poker;
  const pokerDo = (fn: () => GameState) => { try { const g = fn(); setGame(g); setMsg(g.poker?.message ?? 'Table closed.'); } catch (e) { setMsg((e as Error).message); } };
  const opp = poker ? game.players.find(p => p.id === poker.opponentId) : undefined;
  const club = game.clubs.find(c => c.id === game.userClubId)!;
  const d = game.dark;
  const run = <T extends CasinoResult>(name: string, fn: () => T): T | undefined => {
    try {
      const r = fn();
      setGame(r.state);
      setMsg([r.message, ...r.notes].join(' '));
      if (r.profit !== 0 || name !== 'Blackjack') setLog(l => [{ t: name + (r.notes.some(n => n.includes('Watchdog')) ? ' · WATCHDOG FLAG' : ''), v: r.profit }, ...l].slice(0, 8));
      return r;
    } catch (e) { setMsg((e as Error).message); return undefined; }
  };
  const bj = d.blackjack;
  const playing = !!bj && !bj.done;
  const card = (r: string, s: string, hidden = false) => (
    <div style={{ width: 70, height: 100, background: hidden ? '#6B5590' : '#F5F3EA', color: hidden ? '#F5F3EA' : s === '♥' || s === '♦' ? '#C8102E' : '#120B1E', borderRadius: 6, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 8, fontFamily: 'var(--mono)', fontSize: 20 }}>
      <span>{hidden ? '?' : r}</span><span style={{ alignSelf: 'flex-end' }}>{hidden ? '' : s}</span>
    </div>
  );
  return (
    <div style={{ background: purple.bg, margin: '-8px -12px', padding: '20px 12px', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <header style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 16, borderBottom: '2px solid var(--yellow)', paddingBottom: 12 }}>
        <h1 style={{ color: 'var(--yellow)' }}>Lucky Boot Casino</h1>
        <div className="mono" style={{ display: 'flex', gap: 22, flexWrap: 'wrap' }}>
          <span><span className="label" style={{ color: purple.muted }}>Club budget </span>£{club.budget.toFixed(1)}M</span>
          <span><span className="label" style={{ color: purple.muted }}>Season </span><span style={{ color: d.casinoNet >= 0 ? 'var(--green)' : 'var(--red)' }}>{d.casinoNet >= 0 ? '+' : '−'}£{Math.abs(d.casinoNet).toFixed(1)}M</span></span>
          <span><span className="label" style={{ color: purple.muted }}>Board trust </span>{Math.round(game.meters.boardTrust)}%</span>
          <span><span className="label" style={{ color: purple.muted }}>Watchdog flags </span><span className="bad">{d.watchdogFlags}</span></span>
        </div>
      </header>
      <div style={{ background: '#2A1B3D', border: '1px solid var(--orange)', padding: '10px 14px', fontSize: 14, lineHeight: 1.5 }}>
        The board loses 2% trust for every £1M you are down this season. Every bet has a 2% chance the Spending Watchdog notices: each flag costs 3 league points at season end and 40 Gaffer Points.{DIFFICULTY[game.difficulty].ironman ? ' On Sacked by Christmas, 3 flags means you are sacked.' : ''} All money is fictional. No real-money gambling, ever.
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 }}>
        <div className="nav">
          {(['Roulette', 'Blackjack', 'Slots', 'Rocket', 'Robo-dogs', 'Poker night'] as Game[]).map(g => <button key={g} aria-current={tab === g ? 'page' : undefined} onClick={() => setTab(g)}>{g}</button>)}
        </div>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <span className="label" style={{ color: purple.muted }}>Stake</span>
          {STAKES.map(v => <button key={v} className="pill" aria-pressed={stake === v} onClick={() => setStake(v)} disabled={playing}>£{v}M</button>)}
        </div>
      </div>
      <div className="row">
        <main className="grow" style={{ background: purple.felt, border: '6px solid #5A3A1A', padding: 20, minHeight: 520 }}>
          <span style={{ fontWeight: 700, color: msg.startsWith('Win') || msg.startsWith('Cashed') || msg.startsWith('Blackjack!') ? 'var(--green)' : msg.startsWith('Lost') || msg.startsWith('Boom') || msg.includes('Lost £') ? '#FF8A8A' : 'var(--chalk)' }} aria-live="polite">{msg}</span>
          {tab === 'Roulette' && (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                <div style={{ width: 96, height: 96, borderRadius: '50%', border: '8px solid #5A3A1A', background: lastNum === null ? purple.card : numColour(lastNum), display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--mono)', fontSize: 36 }}>{lastNum ?? '–'}</div>
                <span>Your bet: <strong>{bet.type === 'number' ? `Number ${bet.value}` : bet.type}</strong> · pays {roulettePaysLabel(bet)}</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(13, minmax(0, 1fr))', gap: 3 }}>
                {Array.from({ length: 37 }, (_, n) => (
                  <button key={n} aria-label={`Bet on ${n}`} aria-pressed={bet.type === 'number' && bet.value === n} onClick={() => setBet({ type: 'number', value: n })}
                    style={{ minHeight: 38, background: numColour(n), border: `2px solid ${bet.type === 'number' && bet.value === n ? 'var(--yellow)' : 'transparent'}`, fontFamily: 'var(--mono)', fontSize: 13 }}>{n}</button>
                ))}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))', gap: 6 }}>
                {OUTSIDE.map(o => (
                  <button key={o} aria-pressed={bet.type === o} onClick={() => setBet({ type: o } as RouletteBet)}
                    style={{ minHeight: 42, fontWeight: 700, background: o === 'Red' ? '#C8102E' : o === 'Black' ? '#1A1A1A' : '#0A3A26', border: `2px solid ${bet.type === o ? 'var(--yellow)' : 'var(--line)'}` }}>{o}</button>
                ))}
              </div>
              <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={() => { const r = run('Roulette', () => playRoulette(game, stake, bet)); if (r) setLastNum(r.number); }}>Spin</button>
            </>
          )}
          {tab === 'Blackjack' && (
            <>
              <h2>Blackjack · dealer stands on 17 · pays 3:2</h2>
              {bj ? (
                <>
                  <span className="mono">DEALER · {playing ? '?' : handTotal(bj.dealer)}</span>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{bj.dealer.map((c, i) => <span key={i}>{card(c.r, c.s, playing && i === 1)}</span>)}</div>
                  <span className="mono">YOU · {handTotal(bj.player)}</span>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{bj.player.map((c, i) => <span key={i}>{card(c.r, c.s)}</span>)}</div>
                </>
              ) : <span className="muted">Deal to start a hand.</span>}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button className="btn" disabled={playing} onClick={() => run('Blackjack', () => blackjackDeal(game, stake))}>Deal</button>
                <button className="btn ghost" disabled={!playing} onClick={() => run('Blackjack', () => blackjackHit(game))}>Hit</button>
                <button className="btn ghost" disabled={!playing} onClick={() => run('Blackjack', () => blackjackStand(game))}>Stand</button>
                <button className="btn ghost" disabled={!playing || bj!.player.length !== 2} onClick={() => run('Blackjack', () => blackjackDouble(game))}>Double</button>
              </div>
            </>
          )}
          {tab === 'Slots' && (
            <>
              <h2>Golden Boot slots</h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 130px))', gap: 10, background: purple.bg, border: '4px solid var(--yellow)', padding: 12, alignSelf: 'flex-start', maxWidth: '100%' }}>
                {reels.map((r, i) => <div key={i} style={{ aspectRatio: '1', minWidth: 0, overflow: 'hidden', background: SYM_STYLE[r][0], color: SYM_STYLE[r][1], display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--display)', fontSize: 'clamp(16px, 6vw, 30px)', fontWeight: 800 }}>{r}</div>)}
              </div>
              <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={() => { const r = run('Slots', () => playSlots(game, stake)); if (r) setReels(r.reels); }}>Pull the lever</button>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 6 }}>
                {(Object.keys(SLOT_WEIGHTS) as SlotSymbol[]).map(k => (
                  <div key={k} className="mono" style={{ background: '#0A3A26', padding: 8, fontSize: 12, display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <strong style={{ fontFamily: 'var(--display)', fontSize: 18 }}>{k}</strong><span>3× pays {SLOT_THREE[k]}×</span><span>2× pays {SLOT_TWO[k]}×</span><span className="muted">weight {SLOT_WEIGHTS[k]}/15</span>
                  </div>
                ))}
              </div>
            </>
          )}
          {tab === 'Rocket' && (
            <>
              <h2>Hover-boot Rocket</h2>
              <span>The rocket climbs from 1.00×. Pick where you cash out; if it explodes first, you lose the stake.</span>
              <span className="mono" style={{ fontSize: 64, lineHeight: 1 }}>{crash === null ? '1.00×' : `${crash.toFixed(2)}×`}</span>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 6 }}>
                {TARGETS.map(x => <button key={x} className="pill" aria-pressed={target === x} onClick={() => setTarget(x)} style={{ minHeight: 60, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}><span className="mono">{x}×</span><span style={{ fontSize: 12 }}>{Math.round(97 / x)}% win</span></button>)}
              </div>
              <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={() => { const r = run('Rocket', () => playRocket(game, stake, target)); if (r) setCrash(r.crashAt); }}>Launch</button>
            </>
          )}
          {tab === 'Robo-dogs' && (
            <>
              <h2>Robo-dog racing · this week's card</h2>
              <span>Six robot dogs, one lap of the car park. Back one to win. Odds are set from each dog's real chance, then trimmed to a {Math.round(DOG_RTP * 100)}% return.</span>
              <div style={{ display: 'grid', gap: 6 }}>
                {dogs.map((x, i) => (
                  <button key={x.name} className="pill" aria-pressed={dog === i} onClick={() => setDog(i)}
                    style={{ display: 'grid', gridTemplateColumns: '1fr auto auto', gap: 12, minHeight: 44, textAlign: 'left' }}>
                    <span>{order.length ? `${order.indexOf(x.name) + 1}. ` : ''}{x.name}</span>
                    <span className="mono" style={{ fontSize: 12 }}>{Math.round(x.chance * 100)}% to win</span>
                    <span className="mono">{x.odds.toFixed(2)}</span>
                  </button>
                ))}
              </div>
              <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={() => { const r = run('Robo-dogs', () => playDogs(game, stake, dog)); if (r) setOrder(r.order); }}>Race</button>
            </>
          )}
          {tab === 'Poker night' && (
            <>
              <h2>{game.adultContent ? 'Poker night with the squad' : 'Card night (for matchsticks)'}</h2>
              <span>Texas hold'em, heads-up, 100 matchsticks each. No club money. Win a bit and you earn respect; clean him out and the dressing room sulks; lose and they love you for it. Once a week.</span>
              {!poker ? (
                <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={() => pokerDo(() => pokerStart(game))}>Sit down</button>
              ) : (
                <>
                  <span className="mono">You {poker.chips} · Pot {poker.pot} · {opp?.name ?? 'Opponent'} {poker.oppChips} · Hand {poker.hands}</span>
                  <span className="label" style={{ color: purple.muted }}>{opp?.name}{opp && opp.trait !== 'None' ? ` (${opp.trait})` : ''}</span>
                  <div style={{ display: 'flex', gap: 8 }}>{poker.oppHole.map((c, i) => <span key={i}>{card(c.r, c.s, !poker.reveal)}</span>)}</div>
                  <span className="label" style={{ color: purple.muted }}>Board</span>
                  <div style={{ display: 'flex', gap: 8, minHeight: 100 }}>{poker.board.map((c, i) => <span key={i}>{card(c.r, c.s)}</span>)}</div>
                  <span className="label" style={{ color: purple.muted }}>You{poker.board.length >= 3 ? ` · ${bestHand([...poker.hole, ...poker.board]).name}` : ''}</span>
                  <div style={{ display: 'flex', gap: 8 }}>{poker.hole.map((c, i) => <span key={i}>{card(c.r, c.s)}</span>)}</div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {(poker.stage === 'done' ? ['next'] : poker.facing ? ['call', 'fold'] : ['bet', 'check', 'fold']).map(m => (
                      <button key={m} className={m === 'fold' ? 'btn ghost' : 'btn'} onClick={() => pokerDo(() => pokerAct(game, m as PokerMove))}
                        disabled={m === 'next' && (poker.chips <= 0 || poker.oppChips <= 0)}>
                        {m === 'next' ? 'Next hand' : m === 'bet' ? 'Bet 20' : m === 'call' ? `Call ${poker.facing}` : m[0]!.toUpperCase() + m.slice(1)}
                      </button>
                    ))}
                    <button className="btn ghost" onClick={() => { const r = pokerLeave(game); setGame(r.state); setMsg(r.message); }}>Leave the table</button>
                  </div>
                </>
              )}
            </>
          )}
        </main>
        <aside className="side">
          <div className="card" style={{ background: purple.card, borderColor: purple.line }}>
            <h2 style={{ color: 'var(--yellow)' }}>The maths</h2>
            {[['Roulette', 'Single zero: 37 pockets, pays as if 36.', RTP.roulette], ['Blackjack', 'No splits. Simulated over 2M hands with sensible play.', RTP.blackjack], ['Golden Boot slots', 'Worked out from the reel weights.', RTP.slots], ['Hover-boot Rocket', 'Chance to reach x is 97% ÷ x.', RTP.rocket]].map(([k, n, v]) => (
              <div key={k as string} style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 10, borderTop: `1px solid ${purple.line}`, paddingTop: 8, fontSize: 14 }}>
                <span>{k}<br /><span style={{ fontSize: 12, color: purple.muted }}>{n}</span></span><span className="mono">{((v as number) * 100).toFixed(1)}%</span>
              </div>
            ))}
            <span style={{ fontSize: 12, color: purple.muted }}>Return to player: what a game pays back on average per £1 bet. The house always keeps the rest.</span>
          </div>
          <div className="card" style={{ background: purple.card, borderColor: purple.line }}>
            <h2>Session log</h2>
            {log.length ? log.map((l, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', borderTop: `1px solid ${purple.line}`, paddingTop: 6, fontSize: 13 }}>
                <span>{l.t}</span><span className="mono" style={{ color: l.v >= 0 ? 'var(--green)' : 'var(--red)' }}>{l.v >= 0 ? '+' : '−'}£{Math.abs(l.v).toFixed(2)}M</span>
              </div>
            )) : <span style={{ color: purple.muted, fontSize: 13 }}>No bets yet. The board is still smiling.</span>}
          </div>
        </aside>
      </div>
    </div>
  );
}

function roulettePaysLabel(bet: RouletteBet): string {
  return bet.type === 'number' ? '35 to 1' : bet.type.endsWith('12') ? '2 to 1' : '1 to 1';
}

const noir = { bg: '#0D0B0A', card: '#17130F', line: '#3A322A', gold: '#E8C07A', muted: '#A89D8C' };
const DIFF_D: Record<string, number> = { 'Sunday League': 0.5, Gaffer: 1, 'Hard Graft': 1.3, 'Sacked by Christmas': 1.6 };

export function Backroom({ game, setGame }: { game: GameState; setGame: (g: GameState) => void }) {
  const [msg, setMsg] = useState('The man in the trench coat is waiting.');
  const d = game.dark;
  const deals = backroomDeals(game);
  const pInv = Math.min(100, Math.round(((d.heat / 100) ** 2) * (DIFF_D[game.difficulty] ?? 1) * 1000) / 10);
  const step = sanctionStep(d.evidence);
  const heatC = d.heat >= 60 ? 'var(--red)' : d.heat >= 40 ? 'var(--orange)' : noir.gold;
  const evC = d.evidence > 10 ? 'var(--red)' : d.evidence > 5 ? 'var(--orange)' : noir.gold;
  const ledger = game.log.filter(l => l.startsWith('BACKROOM') || l.includes('INVESTIGATION') || l.startsWith('WHISTLEBLOWER')).slice(-6).reverse();
  return (
    <div style={{ background: noir.bg, margin: '-8px -12px', padding: '20px 12px', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <header style={{ borderBottom: `1px solid ${noir.line}`, paddingBottom: 12 }}>
        <h1 style={{ color: noir.gold }}>The Backroom</h1>
        <span style={{ color: noir.muted }}>Week {game.week} · Nobody saw you come in. Probably. Edge bought for this match: <strong className="ok">+{d.week.edge}%</strong></span>
      </header>
      <div className="row">
        <main className="grow">
          <span style={{ color: msg.startsWith('It') || msg.includes('refuses') || msg.includes('reported') ? 'var(--red)' : noir.gold, fontWeight: 600 }} aria-live="polite">{msg}</span>
          {deals.map(x => (
            <div key={x.id} className="card" style={{ background: noir.card, borderColor: noir.line, borderLeft: `3px solid ${x.evidence >= 6 ? 'var(--red)' : x.evidence >= 3 ? 'var(--orange)' : noir.gold}`, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: '1 1 380px' }}>
                <strong style={{ fontSize: 17 }}>{x.name}</strong>
                <span style={{ fontSize: 13.5, color: '#C9BFAF', lineHeight: 1.45 }}>{x.blurb}</span>
                <span className="mono" style={{ fontSize: 12, color: noir.muted }}>£{x.cost}M · {x.odds}% works · Heat {x.heat > 0 ? '+' : ''}{x.heat} · Evidence +{x.evidence}</span>
              </div>
              <button className="btn" style={{ background: noir.gold }} disabled={!x.available} onClick={() => { const r = doDeal(game, x.id); setGame(r.state); setMsg(r.message); }}>{x.available ? 'Do it' : x.reason}</button>
            </div>
          ))}
        </main>
        <aside className="side">
          <div className="card" style={{ background: noir.card, borderColor: noir.line }}>
            <span className="label" style={{ color: noir.muted }}>Heat · who is looking</span>
            <span className="mono" style={{ fontSize: 26, color: heatC }}>{Math.round(d.heat)} / 100</span>
            <div className="bar"><span style={{ width: `${d.heat}%`, background: heatC }} /></div>
            <span style={{ fontSize: 12.5, color: noir.muted }}>Falls 3 a week. Investigation chance this week: <strong style={{ color: heatC }}>{pInv}%</strong></span>
            <span className="label" style={{ color: noir.muted, marginTop: 8 }}>Evidence · what they would find</span>
            <span className="mono" style={{ fontSize: 26, color: evC }}>{d.evidence}</span>
            <span style={{ fontSize: 13, color: evC, fontWeight: 600 }}>If caught now: {step < 0 ? 'nothing to find' : SANCTIONS[step]!.text}</span>
            {d.investigation && <span className="banner">Investigation open: {d.investigation.weeksLeft} week{d.investigation.weeksLeft === 1 ? '' : 's'} left. Answer it on the club hub each week.</span>}
            {d.ownBetEver && <span className="bad" style={{ fontSize: 13 }}>You have bet on your own match. Any investigation now ends in a ban.</span>}
          </div>
          <div className="card" style={{ background: noir.card, borderColor: noir.line }}>
            <h2>Sanction ladder</h2>
            {SANCTIONS.map((x, i) => (
              <div key={i} style={{ display: 'grid', gridTemplateColumns: '56px 1fr', gap: 10, borderTop: `1px solid ${noir.line}`, paddingTop: 6, fontSize: 13.5, background: i === step ? '#2A1F14' : undefined }}>
                <span className="mono" style={{ color: noir.muted }}>{x.max === Infinity ? `${x.min}+` : `${x.min}–${x.max}`}</span><span>{x.text}</span>
              </div>
            ))}
          </div>
          <div className="card" style={{ background: noir.card, borderColor: noir.line }}>
            <h2>Ledger (burn after reading)</h2>
            {ledger.length ? ledger.map((l, i) => <span key={i} style={{ borderTop: `1px solid ${noir.line}`, paddingTop: 6, fontSize: 13 }}>{l}</span>) : <span style={{ color: noir.muted, fontSize: 13 }}>Nothing written down. Yet.</span>}
          </div>
        </aside>
      </div>
    </div>
  );
}
