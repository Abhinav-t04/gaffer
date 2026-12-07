import { useMemo, useState } from 'react';
import { HagglePanel, PieCard } from './Haggle';
import { ColTabs } from './MorePage';
import {
  FREE_AGENT, MARS_COST, MARS_WEEKS, marsTrip, agentFeeRate, clubById, isWindowOpen, loanFee, loanIn, loanTargets, makeBid, marketPlayers, overall, playerValue, releasePlayer, haggleStart,
  spendingCapUse, wageDemand, weeklyWages, type GameState, type MarketEntry, type Position,
} from '@gaffer/engine';

const GROUPS: Record<string, Position[]> = {
  All: [], Keepers: ['GK'], Defenders: ['CB', 'LB', 'RB', 'LWB', 'RWB'],
  Midfielders: ['DM', 'CM', 'AM', 'LM', 'RM'], Attackers: ['LW', 'RW', 'ST'],
};

const stars = (n: number) => '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n);
const AGENT_NOTE: Record<string, string> = {
  Shark: 'Shark agent: +5% fee, +20% wages',
  Friend: 'Friendly agent: −10% wages',
  Ghost: 'Ghost agent: may vanish mid-deal',
  Standard: '',
};

function ListingCard({ m, game, onBid }: { m: MarketEntry; game: GameState; onBid: (fee: number, wage: number) => string }) {
  const [msg, setMsg] = useState('');
  const [fee, setFee] = useState(m.askingPrice);
  const rating = Math.max(1, Math.min(5, Math.round((m.ovrHigh - 55) / 7)));
  const reviews = 100 + Math.round((m.player.attrs.tec * 37 + m.player.age * 11) % 3000);
  const free = m.player.clubId === FREE_AGENT;
  const agentCut = Math.round(fee * agentFeeRate(game) * 10) / 10;
  return (
    <article className="card" style={{ gap: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <span style={{ fontWeight: 700, fontSize: 16 }}>{m.player.name}</span>
        <span className="mono muted">{m.player.pos} · {m.player.age}</span>
      </div>
      <span className="muted" style={{ fontSize: 13 }}>from {m.clubName}{m.player.trait !== 'None' ? ` · “${m.player.trait}”` : ''}</span>
      <span style={{ fontSize: 13 }}><span style={{ color: 'var(--yellow)' }}>{stars(rating)}</span> <span className="muted">{reviews.toLocaleString()} fan reviews</span></span>
      <span className="mono" style={{ fontSize: 12 }}>Scout says OVR {m.ovrLow}–{m.ovrHigh}</span>
      <span style={{ fontSize: 26, fontWeight: 700 }}>{free ? 'Free' : `£${m.askingPrice}M`}</span>
      <span className="muted" style={{ fontSize: 12 }}>wants £{m.wageDemand}K/week{AGENT_NOTE[m.agent] ? ` · ${AGENT_NOTE[m.agent]}` : ''}</span>
      {!free && (
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
          <span className="label">Your bid £M</span>
          <input type="number" step="0.5" min="0" value={fee} onChange={e => setFee(Number(e.target.value))}
            style={{ width: 90, minHeight: 36, background: 'var(--pitch)', border: '1px solid var(--line)', color: 'var(--chalk)', padding: '0 8px', fontFamily: 'var(--mono)' }} />
          <span className="muted">+ £{agentCut}M agent</span>
        </label>
      )}
      <button className="btn" style={{ fontSize: 17, minHeight: 40 }} onClick={() => setMsg(onBid(free ? 0 : fee, m.wageDemand))}>
        {free ? 'Sign now' : 'Submit bid'}
      </button>
      {msg && <span style={{ fontSize: 13, color: msg.startsWith('Done') ? 'var(--green)' : 'var(--orange)' }}>{msg}</span>}
    </article>
  );
}

export function Transfers({ game, setGame }: { game: GameState; setGame: (g: GameState) => void }) {
  const [group, setGroup] = useState('All');
  const [freeOnly, setFreeOnly] = useState(false);
  const [loans, setLoans] = useState(false);
  const [loanMsg, setLoanMsg] = useState('');
  const loanList = useMemo(() => (loans ? loanTargets(game).slice(0, 18) : []), [game, loans]);
  const [query, setQuery] = useState('');
  const open = isWindowOpen(game);
  const all = useMemo(() => marketPlayers(game), [game]);
  const budget = game.clubs.find(c => c.id === game.userClubId)!.budget;
  const list = all.filter(m => (group === 'All' || GROUPS[group]!.includes(m.player.pos))
    && (!freeOnly || m.player.clubId === FREE_AGENT)
    && (!query || `${m.player.name} ${m.player.pos} ${m.player.trait} ${m.clubName}`.toLowerCase().includes(query.toLowerCase())))
    .sort((a, b) => Number(b.askingPrice <= budget) - Number(a.askingPrice <= budget))
    .slice(0, 24);
  const squadSize = game.players.filter(p => p.clubId === game.userClubId).length;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="card" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 16, borderTop: '3px solid var(--yellow)' }}>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span style={{ fontFamily: 'var(--display)', fontSize: 34, fontWeight: 800 }}>transferzon</span>
          <span className="label">deliver to: {game.clubs.find(c => c.id === game.userClubId)!.name}</span>
        </div>
        <input type="search" aria-label="Search players" placeholder="Search players, positions, traits…" value={query} onChange={e => setQuery(e.target.value)}
          style={{ flex: '1 1 260px', minHeight: 44, background: 'var(--chalk)', color: 'var(--ink)', border: 0, padding: '0 12px', fontSize: 15 }} />
        <button className="pill" disabled={game.flags.marsSeason === game.season} onClick={() => { const r = marsTrip(game); if (r.state !== game) setGame(r.state); setLoanMsg(r.message); setLoans(true); }}>
          {game.flags.marsReturn ? 'Scout is on Mars…' : game.flags.marsSeason === game.season ? 'Mars trip done this season' : `Mars scouting trip (£${MARS_COST}M, ${MARS_WEEKS} wk)`}
        </button>
        <span className="mono">Budget £{budget.toFixed(1)}M · Squad {squadSize}/28 · {open ? <span className="ok">Window OPEN</span> : <span className="warn">Window shut: free agents only</span>}</span>
      </div>
      <div className="nav">
        {Object.keys(GROUPS).map(g => <button key={g} aria-current={g === group ? 'page' : undefined} onClick={() => setGroup(g)}>{g}</button>)}
        <button aria-current={freeOnly ? 'page' : undefined} onClick={() => setFreeOnly(!freeOnly)}>Free agents</button>
        <button aria-current={loans ? 'page' : undefined} onClick={() => setLoans(!loans)}>Loans</button>
      </div>
      {loans && (
        <div className="card">
          <h2>Loan in</h2>
          <span className="muted" style={{ fontSize: 14 }}>Squad players other clubs will lend you until the end of the season. You pay an 8% fee and his wage. In January the parent club may recall him.</span>
          {loanMsg && <div className="banner" role="status">{loanMsg}</div>}
          <div className="grid g3">
            {loanList.map(p => {
              const fee = loanFee(playerValue(p));
              return (
                <article key={p.id} className="card" style={{ gap: 6 }}>
                  <strong>{p.name}</strong>
                  <span className="muted" style={{ fontSize: 13 }}>{p.pos} · {p.age} · {clubById(game, p.clubId)?.name}</span>
                  <span className="mono">OVR {overall(p)} · £{p.wage}K/wk · fee £{fee}M</span>
                  <button className="btn" style={{ minHeight: 38, fontSize: 15 }} disabled={!open} onClick={() => { const r = loanIn(game, p.id, playerValue(p), open); if (r.state !== game) setGame(r.state); setLoanMsg(r.message); }}>Loan him</button>
                </article>
              );
            })}
          </div>
        </div>
      )}
      <div className="grid g3" hidden={loans}>
        {list.map(m => (
          <ListingCard key={m.player.id} m={m} game={game} onBid={(fee, wage) => {
            const { state, result } = makeBid(game, m.player.id, fee, wage);
            if (state !== game) setGame(state);
            return result.message;
          }} />
        ))}
        {!list.length && <p className="muted">No results. Try another filter.</p>}
      </div>
      <span className="muted" style={{ fontSize: 13 }}>Clubs hide their real minimum near the asking price. Bid within about 15% below it and they counter. Windows: weeks 1–4 and 19–22.</span>
    </div>
  );
}

export function Finances({ game, setGame }: { game: GameState; setGame: (g: GameState) => void }) {
  const [cCols, setCCols] = useState(1);
  const [msg, setMsg] = useState('');
  const club = game.clubs.find(c => c.id === game.userClubId)!;
  const cap = spendingCapUse(game);
  const ledger = game.finance.ledger.filter(r => r.season === game.season).slice(-8).reverse();
  const squad = game.players.filter(p => p.clubId === game.userClubId).sort((a, b) => a.contractYears - b.contractYears || overall(b) - overall(a));
  return (
    <div className="row">
      <section className="grow">
        <div className="grid g4">
          <div className="card meter"><span className="label">Budget</span><span className="v" style={{ color: club.budget < 0 ? 'var(--red)' : undefined }}>£{club.budget.toFixed(1)}M</span></div>
          <div className="card meter"><span className="label">Wages a week</span><span className="v">£{weeklyWages(game, game.userClubId)}M</span></div>
          <div className="card meter"><span className="label">Season revenue</span><span className="v">£{game.finance.seasonRevenue}M</span></div>
          <div className="card meter">
            <span className="label">Spending cap</span>
            <span className="v" style={{ color: cap > 100 ? 'var(--red)' : cap > 95 ? 'var(--orange)' : 'var(--green)' }}>{cap}%</span>
            <div className="bar"><span style={{ width: `${Math.min(100, cap)}%`, background: cap > 100 ? 'var(--red)' : cap > 95 ? 'var(--orange)' : 'var(--green)' }} /></div>
          </div>
        </div>
        <HagglePanel key={game.haggle?.playerId ?? 'none'} game={game} setGame={setGame} onResult={setMsg} />
        <div className="card">
          <h2>Contracts</h2>
          <ColTabs name="Contracts" labels={['Pay', 'Value', 'Actions']} value={cCols} onChange={setCCols} />
          {msg && <span className="warn" style={{ fontSize: 14 }}>{msg}</span>}
          <div className="scroll" tabIndex={0}>
            <table className={`cg cg-${cCols}`}>
              <thead><tr><th>Player</th><th className="n" data-g="2">OVR</th><th className="n" data-g="2">Age</th><th className="n" data-g="1">Years</th><th className="n" data-g="1">Wage</th><th className="n" data-g="1">Wants</th><th className="n" data-g="2">Value</th><th data-g="3" /></tr></thead>
              <tbody>
                {squad.map(p => {
                  const want = wageDemand(game, p);
                  return (
                    <tr key={p.id}>
                      <td style={{ fontWeight: 600 }}>{p.name}</td><td className="n" data-g="2">{overall(p)}</td><td className="n" data-g="2">{p.age}</td>
                      <td className="n" data-g="1" style={{ color: p.contractYears <= 1 ? 'var(--orange)' : undefined }}>{p.contractYears}</td>
                      <td className="n" data-g="1">£{p.wage}K</td><td className="n" data-g="1">£{want}K</td><td className="n" data-g="2">£{playerValue(p)}M</td>
                      <td data-g="3" style={{ whiteSpace: 'nowrap' }}>
                        <button className="pill" onClick={() => { try { setGame(haggleStart(game, p.id)); setMsg(''); } catch (e) { setMsg((e as Error).message); } }}>Negotiate</button>{' '}
                        <button className="pill" onClick={() => { try { setGame(releasePlayer(game, p.id)); setMsg(`Released ${p.name}.`); } catch (e) { setMsg((e as Error).message); } }}>Release</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <span className="muted" style={{ fontSize: 13 }}>Players whose contract hits 0 at season end leave for free. Releasing pays half the wages left on the deal.</span>
        </div>
      </section>
      <aside className="side">
        <PieCard game={game} setGame={setGame} />
        <div className="card">
          <h2>Last 8 weeks</h2>
          <table>
            <thead><tr><th>Wk</th><th className="n">Gate</th><th className="n">TV</th><th className="n">Spons.</th><th className="n">Wages</th></tr></thead>
            <tbody>
              {ledger.map(r => <tr key={`${r.season}-${r.week}`}><td className="mono">{r.week}</td><td className="n">{r.gate}</td><td className="n">{r.tv}</td><td className="n">{r.sponsor}</td><td className="n bad">−{r.wages}</td></tr>)}
              {!ledger.length && <tr><td colSpan={5} className="muted">No matches played yet.</td></tr>}
            </tbody>
          </table>
        </div>
        {game.loan && (
          <div className="card" style={{ borderTop: '3px solid var(--red)' }}>
            <h2>{game.loan.shark ? 'The man in the shiny tracksuit' : 'Bank loan'}</h2>
            <span className="mono">Owe £{game.loan.owed}M · due in {Math.max(0, game.loan.due - ((game.season - 1) * 38 + game.week))} weeks</span>
            <span className="muted" style={{ fontSize: 13 }}>Repaid automatically when due if your budget covers it.{game.loan.shark ? ' If not, the training ground gets “redecorated”.' : ' If not, late fees and an angry board.'}</span>
          </div>
        )}
        <div className="card">
          <h2>Transfers this season</h2>
          <span className="mono">Spent £{game.finance.seasonTransferSpend}M · Received £{game.finance.seasonTransferIncome}M</span>
          <span className="muted" style={{ fontSize: 13 }}>Spending cap: annual wages plus net transfer spend, against revenue. Over 100% at season end costs 3 points for every 5% over.</span>
        </div>
      </aside>
    </div>
  );
}
