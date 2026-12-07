/**
 * Club economy (build step 3): finances, transfers, contracts, agents,
 * board meetings and press conferences. See the systems bible.
 */
import { DIFFICULTY } from './config';
import { overall } from './positions';
import { Rng } from './rng';
import { canMoment, chirp, ensureStory, recordMoment, takeLoan } from './story';
import { applyInvestigationAction, applyRivalFixAction, ensureDark, isTransferBanned } from './dark';
import type {
  AgentType, BidResult, Club, Decision, DecisionOption, GameState, MarketEntry, MeterEffects, Player,
} from './types';

export const SQUAD_MAX = 28;
export const SQUAD_MIN = 16;
export const FREE_AGENT = 'free';

const clone = <T>(x: T): T => structuredClone(x);
const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
const money = (v: number) => Math.round(v * 10) / 10;

export { hash01 } from './hash';
import { ensureLeagues, tierClubs, userTier } from './leagues';
import { ensureSquad, staffLevel, staffWeeklyWages } from './squad';
import { defaultFacilities, stadiumGate } from './facilities';
import { applyEsports } from './oddities';
import { applySponsor, detectiveMoment, sponsorBonus, standClosed } from './extras';
import { hash01 } from './hash';

/** Fill fields added after v1 saves were made. */
export function migrate(state: GameState): GameState {
  const s = state as Partial<GameState> & GameState;
  s.finance ??= { ledger: [], seasonTransferSpend: 0, seasonTransferIncome: 0, seasonRevenue: 0, seasonWages: 0 };
  s.deductions ??= {};
  s.pending ??= [];
  ensureStory(s);
  ensureDark(s);
  s.career ??= [];
  ensureLeagues(s);
  ensureSquad(s);
  s.poker ??= null;
  s.achievements ??= {};
  s.haggle ??= null;
  s.intlBreaks ??= [];
  s.facilities ??= defaultFacilities();
  s.owner ??= { type: 'Owner AI', since: s.season };
  s.galaxy ??= { season: s.season, groups: [], round: 7, userBest: 0 };
  return s;
}

// ---------- Values, wages, agents ----------

/** Market value in £M from rating, age and potential. */
export function playerValue(p: Player): number {
  const ovr = overall(p);
  let v = Math.pow(Math.max(1, ovr - 55), 1.8) * 0.06;
  if (p.age <= 23) v *= 1.3 + Math.max(0, p.potential - ovr) * 0.02;
  else if (p.age >= 31) v *= Math.max(0.3, 1 - (p.age - 30) * 0.12);
  if (p.contractYears <= 1) v *= 0.7;
  return Math.max(0.3, money(v));
}

export function agentOf(p: Player): AgentType {
  const h = hash01(`agent:${p.id}`);
  return h < 0.15 ? 'Shark' : h < 0.3 ? 'Friend' : h < 0.4 ? 'Ghost' : 'Standard';
}

/** Weekly wage (£K) a player wants to join or stay. */
export function wageDemand(state: GameState, p: Player): number {
  const user = state.clubs.find(c => c.id === state.userClubId)!;
  const from = state.clubs.find(c => c.id === p.clubId);
  const step = from ? (from.rep > user.rep ? 1.25 : 1.1) : 1.05;
  const agent = agentOf(p);
  const mood = p.clubId === state.userClubId ? 1 + (60 - p.morale) / 200 : 1;
  const base = Math.max(p.wage, (overall(p) - 45) * 4.2);
  return Math.round(base * step * mood * (agent === 'Shark' ? 1.2 : agent === 'Friend' ? 0.9 : 1));
}

export function askingPrice(state: GameState, p: Player): number {
  if (p.clubId === FREE_AGENT) return 0;
  const neg = state.gaffer.stats.negotiation;
  const agent = agentOf(p) === 'Shark' ? 1.05 : 1;
  return money(playerValue(p) * 1.15 * agent * (1 - (neg - 50) / 500));
}

export function agentFeeRate(state: GameState): number {
  return Math.max(0.04, 0.1 - Math.max(0, state.gaffer.stats.negotiation - 50) * 0.0015);
}

export function isWindowOpen(state: GameState): boolean {
  return (state.week >= 1 && state.week <= 4) || (state.week >= 19 && state.week <= 22);
}

// ---------- Market ----------

export function marketPlayers(state: GameState): MarketEntry[] {
  const s = migrate(state);
  const cfg = DIFFICULTY[s.difficulty];
  const err = Math.max(1, Math.round(cfg.scoutError * (1 - (s.gaffer.stats.scouting - 50) / 100) * (1 - 0.12 * (staffLevel(s, 'scout') - 1))));
  return s.players
    .filter(p => p.clubId !== s.userClubId && p.injuredWeeks === 0 && !p.loan)
    .map(p => {
      const ovr = overall(p);
      const shift = Math.round((hash01(`scout:${p.id}:${s.season}`) - 0.5) * err);
      const club = s.clubs.find(c => c.id === p.clubId);
      return {
        player: p, clubName: club?.name ?? 'Free agent',
        ovrLow: ovr + shift - err, ovrHigh: ovr + shift + err,
        askingPrice: askingPrice(s, p), wageDemand: wageDemand(s, p), agent: agentOf(p),
      };
    })
    .sort((a, b) => b.ovrHigh - a.ovrHigh);
}

/**
 * Bid for a player. The selling club has a hidden threshold near the asking
 * price; within 15% below it they counter, further below they refuse. The
 * player then needs his wage demand met. Ghost agents can vanish at the end.
 */
export function makeBid(state: GameState, playerId: string, fee: number, wage: number): { state: GameState; result: BidResult } {
  const s = migrate(clone(state));
  const p = s.players.find(x => x.id === playerId);
  if (!p || p.clubId === s.userClubId) throw new Error('Unknown player');
  if (p.loan) return { state, result: { status: 'rejected', message: `${p.name} is on loan. Talk to his parent club in the summer.` } };
  if (isTransferBanned(s)) return { state, result: { status: 'closed', message: 'You are under a transfer ban. The Backroom has consequences.' } };
  if (!isWindowOpen(s) && p.clubId !== FREE_AGENT) return { state, result: { status: 'closed', message: 'The transfer window is shut. Free agents only.' } };
  const user = s.clubs.find(c => c.id === s.userClubId)!;
  if (s.players.filter(x => x.clubId === s.userClubId).length >= SQUAD_MAX) return { state, result: { status: 'rejected', message: `Squad is full (${SQUAD_MAX}). Sell or release someone first.` } };
  const agentCut = money(fee * agentFeeRate(s));
  if (fee + agentCut > user.budget) return { state, result: { status: 'rejected', message: `Not enough budget: £${money(fee + agentCut)}M needed with agent fees.` } };

  const rng = Rng.fromState(s.rngState);
  const asking = askingPrice(s, p);
  const threshold = money(asking * (0.92 + hash01(`club:${p.id}:${s.season}`) * 0.16));
  if (p.clubId !== FREE_AGENT && fee < threshold) {
    if (fee >= threshold * 0.85) return { state, result: { status: 'countered', counterFee: threshold, message: `${clubName(s, p.clubId)} want £${threshold}M. Bid that and it's done.` } };
    return { state, result: { status: 'rejected', message: `${clubName(s, p.clubId)} laughed down the hologram phone.` } };
  }
  const demand = wageDemand(s, p);
  if (wage < demand) return { state, result: { status: 'player-refused', message: `${p.name}'s agent wants £${demand}K a week.` } };
  if ((s.week === 4 || s.week === 22) && canMoment(s, 'fax') && rng.chance(0.05)) {
    recordMoment(s, 'fax', `The ${p.name} deal collapses at the deadline. The paperwork was sent by fax-drone. The fax-drone flew into a pigeon.`);
    s.rngState = rng.state;
    return { state: s, result: { status: 'collapsed', message: 'THE FAX THAT NEVER CAME. The deadline-day paperwork did not arrive. Deal off.' } };
  }
  if (agentOf(p) === 'Ghost' && rng.chance(0.1)) {
    s.rngState = rng.state;
    s.log.push(`Transfer collapsed: ${p.name}'s agent stopped answering. Nobody knows where he went.`);
    return { state: s, result: { status: 'collapsed', message: 'The agent vanished mid-deal. Ghost agents do that.' } };
  }
  const seller = s.clubs.find(c => c.id === p.clubId);
  if (seller) seller.budget = money(seller.budget + fee);
  user.budget = money(user.budget - fee - agentCut);
  s.finance.seasonTransferSpend = money(s.finance.seasonTransferSpend + fee + agentCut);
  const from = seller?.name ?? 'free agency';
  p.clubId = s.userClubId; p.wage = wage; p.contractYears = 3; p.morale = clamp(p.morale + 10);
  s.log.push(`Signed ${p.name} from ${from} for £${fee}M (+£${agentCut}M agent fee), £${wage}K a week.`);
  s.rngState = rng.state;
  return { state: s, result: { status: 'accepted', message: `Done deal! ${p.name} signs from ${from}.` } };
}

/** Offer a new contract to one of your own players. */
export function renewContract(state: GameState, playerId: string, years: number, wage: number): { state: GameState; ok: boolean; message: string } {
  const s = migrate(clone(state));
  const p = s.players.find(x => x.id === playerId && x.clubId === s.userClubId);
  if (!p) throw new Error('Not your player');
  const demand = wageDemand(s, p);
  if (wage < demand) return { state, ok: false, message: `${p.name} wants £${demand}K a week.` };
  p.wage = wage; p.contractYears = Math.max(1, Math.min(5, years)); p.morale = clamp(p.morale + 5);
  s.log.push(`${p.name} signs a ${p.contractYears}-year deal at £${wage}K a week.`);
  return { state: s, ok: true, message: `${p.name} signs for ${p.contractYears} years.` };
}

/** Release a player: pay half his remaining wages, he becomes a free agent. */
export function releasePlayer(state: GameState, playerId: string): GameState {
  const s = migrate(clone(state));
  const p = s.players.find(x => x.id === playerId && x.clubId === s.userClubId);
  if (!p) throw new Error('Not your player');
  if (s.players.filter(x => x.clubId === s.userClubId).length <= SQUAD_MIN) throw new Error(`You need at least ${SQUAD_MIN} players.`);
  const user = s.clubs.find(c => c.id === s.userClubId)!;
  const payoff = money((p.wage * 52 * p.contractYears * 0.5) / 1000);
  user.budget = money(user.budget - payoff);
  p.clubId = FREE_AGENT; p.contractYears = 0;
  s.log.push(`Released ${p.name}. Pay-off: £${payoff}M.`);
  return s;
}

// ---------- Finances ----------

export function weeklyWages(state: GameState, clubId: string): number {
  const mult = clubId === state.userClubId ? DIFFICULTY[state.difficulty].wageMultiplier : 1;
  return money((state.players.filter(p => p.clubId === clubId).reduce((a, p) => a + p.wage, 0) * mult) / 1000);
}

/** Income for one week: TV and sponsors every week, gate money at home. */
export function weeklyIncome(state: GameState, club: Club, home: boolean): { gate: number; tv: number; sponsor: number } {
  const fans = (clubId: string) => (clubId === state.userClubId ? state.meters.fanMood : 60);
  const me = club.id === state.userClubId;
  const closed = me && standClosed(state) ? 0.5 : 1;
  return {
    gate: home ? money((club.rep * 0.02) * (0.7 + fans(club.id) / 200) * closed * (me ? [0.94, 0.97, 1, 1.03, 1.05][(state.flags.pie ?? 3) - 1]! * stadiumGate(state) : 1)) : 0,
    // The Second Division's TV deal is a fraction of the Hyperleague's.
    tv: money((0.4 + club.rep * 0.01) * ((club.tier ?? 1) === 2 ? 0.45 : 1)),
    sponsor: money((0.1 + club.rep * 0.003) * ((club.tier ?? 1) === 2 ? 0.7 : 1) + (me ? sponsorBonus(state).perWeek : 0)),
  };
}

/** Spending cap use: (annual wages + net transfer spend) against annual revenue. */
export function spendingCapUse(state: GameState): number {
  const s = migrate(state);
  const user = s.clubs.find(c => c.id === s.userClubId)!;
  const inc = weeklyIncome(s, user, true);
  const annualRevenue = (inc.tv + inc.sponsor) * 38 + inc.gate * 19;
  // Raw wages: the difficulty's wage multiplier costs cash, not cap room.
  const annualWages = (s.players.filter(p => p.clubId === s.userClubId).reduce((a, p) => a + p.wage, 0) / 1000) * 52;
  const net = s.finance.seasonTransferSpend - s.finance.seasonTransferIncome;
  return Math.round(((annualWages + Math.max(0, net)) / (annualRevenue * 1.35)) * 100);
}

/** Pay wages and collect income for every club after a week's matches. */
export function applyFinances(s: GameState): void {
  migrate(s);
  for (const club of s.clubs) {
    const home = s.fixtures.some(f => f.week === s.week && f.home === club.id);
    const inc = weeklyIncome(s, club, home);
    const wages = money(weeklyWages(s, club.id) + (club.id === s.userClubId ? staffWeeklyWages(s) : 0));
    const net = inc.gate + inc.tv + inc.sponsor - wages;
    club.budget = money(club.budget + net);
    if (club.id === s.userClubId) {
      s.finance.seasonRevenue = money(s.finance.seasonRevenue + inc.gate + inc.tv + inc.sponsor);
      s.finance.seasonWages = money(s.finance.seasonWages + wages);
      s.finance.ledger.push({ season: s.season, week: s.week, ...inc, wages, transfers: 0 });
      if (s.finance.ledger.length > 76) s.finance.ledger.shift();
      const drift = sponsorBonus(s).fanDrift;
      if (drift) s.meters.fanMood = clamp(s.meters.fanMood + drift);
      if (club.budget < 0) {
        s.meters.boardTrust = clamp(s.meters.boardTrust - 1.5);
        s.log.push(`In the red (£${club.budget}M). The board is checking the sofa for coins.`);
      }
    }
  }
}

// ---------- Decisions: press, board, offers ----------

const PRESS: { q: string; options: DecisionOption[] }[] = [
  { q: 'Is your job under threat after recent results?', options: [
    { label: 'I have never been more secure.', hint: 'Confident · Media check', effects: { confidence: 6, boardTrust: 2 }, mediaCheck: true, failEffects: { confidence: -4, fanMood: -3 } },
    { label: 'We take it one hover-match at a time.', hint: 'Safe', effects: { confidence: 1 } },
    { label: 'Ask the Owner AI. It knows everything.', hint: 'Spicy · Media check', effects: { fanMood: 6 }, mediaCheck: true, failEffects: { boardTrust: -6 } },
  ] },
  { q: 'Your opponents say your team is soft. Response?', options: [
    { label: 'We will see who is soft on Saturday.', hint: 'Fire up the squad · Media check', effects: { spirit: 6, confidence: 4 }, mediaCheck: true, failEffects: { confidence: -5 } },
    { label: 'They are a good side. Respect.', hint: 'Safe', effects: { boardTrust: 1 } },
    { label: 'Soft? Our left-back eats gravel for breakfast.', hint: 'Comic · Media check', effects: { fanMood: 8 }, mediaCheck: true, failEffects: { fanMood: -3, spirit: -2 } },
  ] },
  { q: 'A rumour says your star wants to leave. True?', options: [
    { label: 'He is going nowhere.', hint: 'Lift morale · Media check', effects: { spirit: 5 }, mediaCheck: true, failEffects: { spirit: -6 } },
    { label: 'Everyone has a price.', hint: 'Honest', effects: { boardTrust: 3, spirit: -3 } },
    { label: 'No comment.', hint: 'Safe', effects: {} },
  ] },
  { q: 'Where will you finish this season?', options: [
    { label: 'Top four. Write it down.', hint: 'Bold · Media check', effects: { fanMood: 6, confidence: 5 }, mediaCheck: true, failEffects: { boardTrust: -4 } },
    { label: 'Higher than last year.', hint: 'Safe', effects: { boardTrust: 1 } },
    { label: 'Mid-table, which is where I live emotionally.', hint: 'Comic', effects: { fanMood: 3, confidence: -2 } },
  ] },
];

function clubName(s: GameState, id: string): string {
  return s.clubs.find(c => c.id === id)?.name ?? 'Free agency';
}

function expectedPosition(s: GameState): number {
  return tierClubs(s, userTier(s)).sort((a, b) => b.rep - a.rep).findIndex(c => c.id === s.userClubId) + 1;
}

/** Create this week's decisions (called before each week is played). */
export function generateWeekEvents(s: GameState, rng: Rng): void {
  migrate(s);
  if (s.sacked || s.week > 38) return;
  // Press conference every other week.
  if (s.week % 2 === 1) {
    const q = PRESS[(s.week + s.season) % PRESS.length]!;
    s.pending.push({ id: `press-${s.season}-${s.week}`, kind: 'press', title: 'Pre-match press conference', body: q.q, options: q.options, defaultIndex: 1 });
  }
  // Board meeting every 6 weeks from week 6.
  if (s.week % 6 === 0) {
    const exp = expectedPosition(s);
    s.pending.push({
      id: `board-${s.season}-${s.week}`, kind: 'board', title: 'Board meeting',
      body: `The Owner AI expects a finish of ${exp} or better. It also asks, again, about the pet. What do you promise?`,
      target: exp, defaultIndex: 1,
      options: [
        { label: `Promise ${Math.max(1, exp - 2)} or better`, hint: 'Trust +6 now; miss it at season end and lose 15', effects: { boardTrust: 6 }, action: 'promise-high' },
        { label: `Stick to ${exp}`, hint: 'No change', effects: {} },
        { label: `Lower it to ${Math.min(20, exp + 3)}`, hint: 'Trust −5 now, easier target', effects: { boardTrust: -5 }, action: 'promise-low' },
      ],
    });
  }
  // AI clubs bid for your best players while the window is open.
  // At most one new bid a week, and never more than two waiting at once.
  if (isWindowOpen(s) && s.pending.filter(d => d.kind === 'offer').length < 2 && rng.chance(0.35)) {
    const mine = s.players.filter(p => p.clubId === s.userClubId).sort((a, b) => overall(b) - overall(a)).slice(0, 6);
    for (const p of rng.shuffle([...mine]).slice(0, 1)) {
      if (s.pending.some(d => d.kind === 'offer' && d.playerId === p.id)) continue;
      const bidders = s.clubs.filter(c => c.id !== s.userClubId && c.budget > playerValue(p) && c.rep >= 70);
      if (!bidders.length) continue;
      const club = rng.pick(bidders);
      const fee = money(playerValue(p) * (0.9 + rng.next() * 0.4));
      s.pending.push({
        id: `offer-${s.season}-${s.week}-${p.id}`, kind: 'offer', title: `${club.name} bid £${fee}M`,
        body: `${club.name} want ${p.name} (${p.pos}, ${p.age}, rated ${overall(p)}). His value is about £${playerValue(p)}M.`,
        playerId: p.id, fromClubId: club.id, fee, defaultIndex: 1,
        options: [
          { label: `Accept £${fee}M`, hint: 'Cash in; Spirit −3', effects: { spirit: -3 }, action: 'accept-offer' },
          { label: 'Reject', hint: 'He stays; small morale boost', effects: {}, action: 'reject-offer' },
        ],
      });
    }
  }
}

/** Resolve a pending decision with the chosen option. */
export function resolveDecision(state: GameState, decisionId: string, optionIndex: number): { state: GameState; message: string } {
  const s = migrate(clone(state));
  const rng = Rng.fromState(s.rngState);
  const message = resolveInPlace(s, rng, decisionId, optionIndex);
  s.rngState = rng.state;
  return { state: s, message };
}

export function resolveInPlace(s: GameState, rng: Rng, decisionId: string, optionIndex: number): string {
  const d = s.pending.find(x => x.id === decisionId);
  if (!d) throw new Error('No such decision');
  const opt = d.options[optionIndex];
  if (!opt) throw new Error('No such option');
  s.pending = s.pending.filter(x => x !== d);
  let effects: MeterEffects = opt.effects;
  let message = opt.label;
  let mediaOk = true;
  if (opt.mediaCheck) {
    const p = clamp(0.5 + (s.gaffer.stats.media - 50) / 100, 0.15, 0.9);
    mediaOk = rng.chance(p);
    if (!mediaOk && opt.failEffects) { effects = opt.failEffects; message = 'It came out wrong. Chirpr is roasting you.'; }
    else message = 'The room loved it.';
  }
  if (opt.action && ['cooperate', 'stonewall', 'destroy', 'blame'].includes(opt.action)) message = applyInvestigationAction(s, rng, opt.action, mediaOk);
  if (opt.action === 'report-fix' || opt.action === 'ignore-fix') message = applyRivalFixAction(s, rng, opt.action);
  applyEffects(s, effects);
  const subject = d.playerId ? s.players.find(x => x.id === d.playerId) : undefined;
  if (opt.action === 'squad-fitness') {
    for (const p of s.players.filter(x => x.clubId === s.userClubId)) p.fitness = clamp(p.fitness + (opt.playerFitness ?? 0));
  } else if (subject) {
    if (opt.playerFitness) subject.fitness = clamp(subject.fitness + opt.playerFitness);
  }
  if (subject && opt.playerMorale) subject.morale = clamp(subject.morale + opt.playerMorale);
  if (opt.action === 'drop-player' && subject) subject.suspendedWeeks = Math.max(subject.suspendedWeeks, 1);
  if (opt.grudge && d.fromClubId) s.grudges[d.fromClubId] = clamp((s.grudges[d.fromClubId] ?? 0) + opt.grudge);
  if (opt.action === 'sponsor-booze') message = applySponsor(s, 1);
  if (opt.action === 'sponsor-bet') message = applySponsor(s, 2);
  if (opt.action === 'detective') message = detectiveMoment(s);
  if (opt.action === 'esports-on' || opt.action === 'esports-ban') message = applyEsports(s, opt.action === 'esports-on');
  if (opt.action === 'national-yes') { s.flags.nationalJob = 1; message = 'You are now the Hover-England manager as well. Sleep is for other people.'; }
  if (opt.action === 'loan-shark') takeLoan(s, true);
  if (opt.action === 'loan-bank') takeLoan(s, false);
  if (opt.action === 'post' && opt.post) chirp(s, { author: s.gaffer.name, handle: '@TheGaffer', text: opt.post, kind: 'you', likes: Math.round(1000 + s.meters.fanMood * 400) });
  if (opt.action === 'accept-offer' && d.playerId && d.fromClubId && d.fee !== undefined) {
    const p = s.players.find(x => x.id === d.playerId);
    const buyer = s.clubs.find(c => c.id === d.fromClubId);
    const user = s.clubs.find(c => c.id === s.userClubId)!;
    if (p && buyer && p.clubId === s.userClubId) {
      p.clubId = buyer.id; p.contractYears = 4;
      buyer.budget = money(buyer.budget - d.fee);
      user.budget = money(user.budget + d.fee);
      s.finance.seasonTransferIncome = money(s.finance.seasonTransferIncome + d.fee);
      message = `Sold ${p.name} to ${buyer.name} for £${d.fee}M.`;
      s.log.push(message);
    }
  }
  if (opt.action === 'reject-offer' && d.playerId) {
    const p = s.players.find(x => x.id === d.playerId);
    if (p) p.morale = clamp(p.morale + 3);
  }
  if (opt.action === 'promise-high' && d.target) s.log.push(`BOARD TARGET: ${Math.max(1, d.target - 2)} or better.`);
  if (opt.action === 'promise-low' && d.target) s.log.push(`BOARD TARGET: ${Math.min(20, d.target + 3)} or better.`);
  return message;
}

export function applyEffects(s: GameState, e: MeterEffects): void {
  const m = s.meters;
  m.spirit = clamp(m.spirit + (e.spirit ?? 0));
  m.confidence = clamp(m.confidence + (e.confidence ?? 0));
  m.fanMood = clamp(m.fanMood + (e.fanMood ?? 0));
  m.boardTrust = clamp(m.boardTrust + (e.boardTrust ?? 0));
  if (e.budget) { const u = s.clubs.find(c => c.id === s.userClubId)!; u.budget = money(u.budget + e.budget); }
}

/** Unanswered decisions take their default option when the week is played. */
export function autoResolve(s: GameState, rng: Rng): void {
  for (const d of [...s.pending]) resolveInPlace(s, rng, d.id, d.defaultIndex);
}

/** The latest board target set this season, if any. */
export function boardTarget(s: GameState): number | undefined {
  for (let i = s.log.length - 1; i >= 0; i--) {
    const line = s.log[i]!;
    if (line.startsWith(`Season ${s.season} begins`)) return undefined;
    const m = /^BOARD TARGET: (\d+)/.exec(line);
    if (m) return Number(m[1]);
  }
  return undefined;
}

/** Contracts at season end: AI clubs renew most; your expiring players leave. */
export function expireContracts(s: GameState, rng: Rng): string[] {
  const left: string[] = [];
  for (const p of s.players) {
    if (p.clubId === FREE_AGENT) continue;
    p.contractYears--;
    if (p.contractYears > 0) continue;
    if (p.clubId === s.userClubId) {
      left.push(p.name);
      p.clubId = FREE_AGENT; p.contractYears = 0;
    } else if (rng.chance(0.75)) {
      p.contractYears = rng.int(2, 4);
    } else {
      p.clubId = FREE_AGENT; p.contractYears = 0;
    }
  }
  return left;
}
