/**
 * The dark side (build step 5): the Lucky Boot Casino and the Backroom.
 * Every number here matches the systems bible: casino returns are below 100%,
 * Backroom deals tempt short-term and bite when Evidence piles up.
 * All money is fictional; there is no real-money gambling anywhere.
 */
import { DIFFICULTY } from './config';
import { hash01 } from './hash';
import { overall } from './positions';
import { Rng } from './rng';
import { absWeek, canMoment, chirp, recordMoment, refereeFor } from './story';
import type { BlackjackHand, Card, DarkState, Decision, Fixture, GameState, Player } from './types';

const clone = <T>(x: T): T => structuredClone(x);
const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
const money = (v: number) => Math.round(v * 100) / 100;

export function emptyDark(): DarkState {
  return {
    heat: 0, evidence: 0, watchdogFlags: 0, casinoNet: 0, casinoWorst: 0, investigation: null,
    week: { deals: [], edge: 0 }, lastDealAbs: -99, ownBetEver: false, transferBanUntil: 0, blackjack: null,
  };
}

export function ensureDark(s: GameState): GameState {
  (s as Partial<GameState> & GameState).dark ??= emptyDark();
  return s;
}

const userClub = (s: GameState) => s.clubs.find(c => c.id === s.userClubId)!;
const luckCut = (s: GameState) => Math.max(0, s.gaffer.stats.luck - 50) / 1000;

// =============== Casino ===============

export const STAKES = [0.5, 1, 2, 5] as const;
export const RED_NUMBERS = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];

export type RouletteBet =
  | { type: 'number'; value: number }
  | { type: 'Red' | 'Black' | 'Odd' | 'Even' | '1–18' | '19–36' | '1st 12' | '2nd 12' | '3rd 12' };

/** Profit multiple on a winning roulette bet (stake back plus this). */
export function roulettePays(bet: RouletteBet): number {
  if (bet.type === 'number') return 35;
  return bet.type.endsWith('12') ? 2 : 1;
}

export function rouletteWins(bet: RouletteBet, n: number): boolean {
  switch (bet.type) {
    case 'number': return n === bet.value;
    case 'Red': return RED_NUMBERS.includes(n);
    case 'Black': return n > 0 && !RED_NUMBERS.includes(n);
    case 'Odd': return n > 0 && n % 2 === 1;
    case 'Even': return n > 0 && n % 2 === 0;
    case '1–18': return n >= 1 && n <= 18;
    case '19–36': return n >= 19;
    case '1st 12': return n >= 1 && n <= 12;
    case '2nd 12': return n >= 13 && n <= 24;
    case '3rd 12': return n >= 25;
  }
}

export const SLOT_WEIGHTS = { CUP: 1, BOOT: 2, BALL: 3, WHISTLE: 4, RED: 5 } as const;
export type SlotSymbol = keyof typeof SLOT_WEIGHTS;
export const SLOT_THREE: Record<SlotSymbol, number> = { CUP: 250, BOOT: 60, BALL: 25, WHISTLE: 12, RED: 0 };
export const SLOT_TWO: Record<SlotSymbol, number> = { CUP: 4, BOOT: 2, BALL: 1, WHISTLE: 0.5, RED: 0 };
const SYMS = Object.keys(SLOT_WEIGHTS) as SlotSymbol[];

export function slotPayout(r: SlotSymbol[]): number {
  if (r[0] === r[1] && r[1] === r[2]) return SLOT_THREE[r[0]!];
  for (const k of SYMS) if (r.filter(x => x === k).length === 2) return SLOT_TWO[k];
  return 0;
}

/** Exact return to player of the slot machine, worked out from the reel weights. */
export function slotRtp(): number {
  const total = SYMS.reduce((a, k) => a + SLOT_WEIGHTS[k], 0);
  let rtp = 0;
  for (const a of SYMS) for (const b of SYMS) for (const c of SYMS) {
    rtp += (SLOT_WEIGHTS[a] * SLOT_WEIGHTS[b] * SLOT_WEIGHTS[c]) / total ** 3 * slotPayout([a, b, c]);
  }
  return rtp;
}

export const RTP = { roulette: 36 / 37, blackjack: 0.987, slots: slotRtp(), rocket: 0.97 } as const;

/** Money changes hands; the board and the Spending Watchdog notice. */
export function settle(s: GameState, rng: Rng, game: string, stake: number, profit: number): string[] {
  const d = s.dark;
  const notes: string[] = [];
  const club = userClub(s);
  club.budget = money(club.budget + profit);
  d.casinoNet = money(d.casinoNet + profit);
  // Board trust: -2 for every new £1M below zero this season.
  const before = Math.floor(-d.casinoWorst);
  if (d.casinoNet < d.casinoWorst) d.casinoWorst = d.casinoNet;
  const after = Math.floor(-d.casinoWorst);
  if (after > before) s.meters.boardTrust = clamp(s.meters.boardTrust - 2 * (after - before));
  // Spending Watchdog: 2% a bet (halved for the Ex-accountant).
  const flagChance = 0.02 * (s.gaffer.backstory === 'Ex-accountant' ? 0.5 : 1);
  if (rng.chance(flagChance)) {
    d.watchdogFlags++;
    s.gafferPoints = Math.max(0, s.gafferPoints - 40);
    notes.push(`The Spending Watchdog noticed your ${game} habit. Flag ${d.watchdogFlags}: −3 league points at season end, −40 Gaffer Points.`);
    s.log.push(notes[notes.length - 1]!);
    if (DIFFICULTY[s.difficulty].ironman && d.watchdogFlags >= 3) {
      s.sacked = true;
      notes.push('Three Watchdog flags on Sacked by Christmas. You are sacked.');
      s.log.push(notes[notes.length - 1]!);
    }
  }
  void stake;
  return notes;
}

export function prepareBet(state: GameState, stake: number): { s: GameState; rng: Rng } {
  if (state.sacked) throw new Error('You have been sacked.');
  if (!(stake > 0)) throw new Error('Stake must be positive');
  const s = ensureDark(clone(state));
  if (userClub(s).budget < stake) throw new Error('Not enough budget for that stake. The casino does not do credit. (The man in the tracksuit does.)');
  return { s, rng: Rng.fromState(s.rngState) };
}

export interface CasinoResult { state: GameState; won: boolean; profit: number; message: string; notes: string[] }

export function playRoulette(state: GameState, stake: number, bet: RouletteBet): CasinoResult & { number: number } {
  const { s, rng } = prepareBet(state, stake);
  const n = rng.int(0, 36);
  const won = rouletteWins(bet, n);
  const profit = won ? stake * roulettePays(bet) : -stake;
  const notes = settle(s, rng, 'roulette', stake, profit);
  s.rngState = rng.state;
  const colour = n === 0 ? 'green' : RED_NUMBERS.includes(n) ? 'red' : 'black';
  return { state: s, won, profit, number: n, notes, message: won ? `Win: ${n} ${colour}, +£${profit}M.` : `Lost: ${n} ${colour}.` };
}

export function playSlots(state: GameState, stake: number): CasinoResult & { reels: SlotSymbol[] } {
  const { s, rng } = prepareBet(state, stake);
  const reels = [0, 1, 2].map(() => rng.weighted(SYMS, SYMS.map(k => SLOT_WEIGHTS[k])));
  const mult = slotPayout(reels);
  const profit = money(stake * mult - stake);
  const notes = settle(s, rng, 'slots', stake, profit);
  s.rngState = rng.state;
  return { state: s, won: mult > 0, profit, reels, notes, message: mult ? `Win: pays ${mult}× (£${money(stake * mult)}M back).` : `No line. Lost £${stake}M.` };
}

/** Hover-boot Rocket: chance to reach a target multiplier is 97% / target. */
export function playRocket(state: GameState, stake: number, target: number): CasinoResult & { crashAt: number } {
  if (!(target > 1)) throw new Error('Target must be above 1×');
  const { s, rng } = prepareBet(state, stake);
  const u = 1 - rng.next();
  const crashAt = Math.max(1, Math.min(1000, Math.floor(97 / u) / 100));
  const won = crashAt >= target;
  const profit = won ? money(stake * (target - 1)) : -stake;
  const notes = settle(s, rng, 'rocket', stake, profit);
  s.rngState = rng.state;
  return { state: s, won, profit, crashAt, notes, message: won ? `Cashed out at ${target}×: +£${profit}M.` : `Boom at ${crashAt.toFixed(2)}×. Lost £${stake}M.` };
}

const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUITS = ['♠', '♥', '♦', '♣'];
const draw = (rng: Rng): Card => ({ r: rng.pick(RANKS), s: rng.pick(SUITS) });

export function handTotal(h: Card[]): number {
  let t = 0, aces = 0;
  for (const c of h) {
    if (c.r === 'A') { aces++; t += 1; } else t += ['J', 'Q', 'K'].includes(c.r) ? 10 : Number(c.r);
  }
  if (aces && t + 10 <= 21) t += 10;
  return t;
}

/** Blackjack: dealer stands on 17, blackjack pays 3:2, no splits. */
export function blackjackDeal(state: GameState, stake: number): CasinoResult {
  if (state.dark?.blackjack && !state.dark.blackjack.done) throw new Error('Finish the current hand first');
  const { s, rng } = prepareBet(state, stake);
  const hand: BlackjackHand = { player: [draw(rng), draw(rng)], dealer: [draw(rng), draw(rng)], stake, done: false, message: 'Hit, stand or double.' };
  s.dark.blackjack = hand;
  const pb = handTotal(hand.player) === 21, db = handTotal(hand.dealer) === 21;
  let notes: string[] = [], profit = 0;
  if (pb || db) {
    profit = pb && db ? 0 : pb ? stake * 1.5 : -stake;
    hand.done = true;
    hand.message = pb && db ? 'Both blackjack. Push.' : pb ? `Blackjack! +£${profit}M.` : `Dealer blackjack. Lost £${stake}M.`;
    notes = settle(s, rng, 'blackjack', stake, profit);
  }
  s.rngState = rng.state;
  return { state: s, won: profit > 0, profit, notes, message: hand.message };
}

function finishHand(s: GameState, rng: Rng): CasinoResult {
  const h = s.dark.blackjack!;
  while (handTotal(h.dealer) < 17) h.dealer.push(draw(rng));
  const p = handTotal(h.player), d = handTotal(h.dealer);
  let profit: number;
  if (p > 21) { profit = -h.stake; h.message = `Bust on ${p}. Lost £${h.stake}M.`; }
  else if (d > 21 || p > d) { profit = h.stake; h.message = `Win: ${p} vs ${d}. +£${h.stake}M.`; }
  else if (p === d) { profit = 0; h.message = `Push at ${p}. Stake back.`; }
  else { profit = -h.stake; h.message = `Dealer ${d} beats ${p}. Lost £${h.stake}M.`; }
  h.done = true;
  const notes = settle(s, rng, 'blackjack', h.stake, profit);
  s.rngState = rng.state;
  return { state: s, won: profit > 0, profit, notes, message: h.message };
}

export function blackjackHit(state: GameState): CasinoResult {
  const s = ensureDark(clone(state));
  const h = s.dark.blackjack;
  if (!h || h.done) throw new Error('No hand in play');
  const rng = Rng.fromState(s.rngState);
  h.player.push(draw(rng));
  if (handTotal(h.player) > 21) return finishHand(s, rng);
  s.rngState = rng.state;
  return { state: s, won: false, profit: 0, notes: [], message: 'Hit, stand or double.' };
}

export function blackjackStand(state: GameState): CasinoResult {
  const s = ensureDark(clone(state));
  if (!s.dark.blackjack || s.dark.blackjack.done) throw new Error('No hand in play');
  return finishHand(s, Rng.fromState(s.rngState));
}

export function blackjackDouble(state: GameState): CasinoResult {
  const s = ensureDark(clone(state));
  const h = s.dark.blackjack;
  if (!h || h.done || h.player.length !== 2) throw new Error('You can only double on your first two cards');
  if (userClub(s).budget < h.stake * 2) throw new Error('Not enough budget to double');
  const rng = Rng.fromState(s.rngState);
  h.stake *= 2;
  h.player.push(draw(rng));
  return finishHand(s, rng);
}

// =============== The Backroom ===============

export interface DealInfo {
  id: string;
  name: string;
  blurb: string;
  cost: number;
  odds: number;
  heat: number;
  evidence: number;
  available: boolean;
  reason?: string;
}

const DIFF_D: Record<string, number> = { 'Sunday League': 0.5, Gaffer: 1, 'Hard Graft': 1.3, 'Sacked by Christmas': 1.6 };

export function nextUserFixture(s: GameState): Fixture | undefined {
  return s.fixtures.find(f => !f.comp && f.week === s.week && (f.home === s.userClubId || f.away === s.userClubId));
}

export function refereeIntegrity(s: GameState, f: Fixture): number {
  return 30 + Math.floor(hash01(`integrity:${refereeFor(s, f).name}:${s.seed}`) * 60);
}

const costCut = (s: GameState) => 1 - Math.min(0.3, Math.max(0, s.gaffer.stats.negotiation - 50) / 49 * 0.3);
const heatGain = (s: GameState, h: number) => (h > 0 ? h * (1 - Math.min(0.3, Math.max(0, s.gaffer.stats.media - 50) / 49 * 0.3)) : h);

function opponentKeeper(s: GameState, f: Fixture): Player | undefined {
  const opp = f.home === s.userClubId ? f.away : f.home;
  return s.players.filter(p => p.clubId === opp && p.pos === 'GK' && p.injuredWeeks === 0).sort((a, b) => overall(b) - overall(a))[0];
}

/** This week's deals with live prices and odds. */
export function backroomDeals(state: GameState): DealInfo[] {
  const s = ensureDark(clone(state));
  const f = nextUserFixture(s);
  const cut = costCut(s);
  const done = new Set(s.dark.week.deals);
  const oppPos = f ? (() => {
    const opp = f.home === s.userClubId ? f.away : f.home;
    return [...s.clubs].sort((a, b) => b.rep - a.rep).findIndex(c => c.id === opp) + 1;
  })() : 10;
  const integrity = f ? refereeIntegrity(s, f) : 60;
  const gk = f ? opponentKeeper(s, f) : undefined;
  const deals: Omit<DealInfo, 'available'>[] = [
    { id: 'ref', name: f ? `Bribe referee ${refereeFor(s, f).name}` : 'Bribe the referee', blurb: `Integrity ${integrity}. Tilts penalties and cards your way (about +12% win chance). Refused: Heat +25, and 25% he reports you.`, cost: money((0.5 + 0.05 * integrity) * cut), odds: 100 - integrity, heat: 8, evidence: 2 },
    { id: 'keeper', name: gk ? `Pay ${gk.name} to “go missing”` : 'Pay their keeper', blurb: 'Their keeper plays at −8 rating. High-mentality keepers refuse.', cost: money(((gk?.wage ?? 80) * 4) / 1000 * cut), odds: Math.round(clamp(70 - ((gk?.attrs.men ?? 60) - 60) / 2, 30, 85)), heat: 10, evidence: 3 },
    { id: 'fix', name: 'Fix the whole match', blurb: 'Their captain is open to “an arrangement”. Maximum edge; 15% it is spotted on the day.', cost: money(Math.max(3, 15 - oppPos * 0.6) * cut), odds: 85, heat: 30, evidence: 6 },
    { id: 'spot', name: 'Spot-fix: first throw-in to us', blurb: 'Stake £0.5M at the sportsbook at 20:1. The betting monitor flags 20%.', cost: 0.5, odds: 90, heat: 15, evidence: 3 },
    { id: 'sabotage', name: 'Sabotage: their hotel buffet', blurb: 'Dodgy prawns. Their legs go: about +5% edge.', cost: money(1 * cut), odds: 75, heat: 15, evidence: 2 },
    { id: 'journalist', name: 'Pay a journalist to bury a story', blurb: 'Heat −10. 15% he takes the money and runs the story anyway (Heat +30).', cost: money(1 * cut), odds: 85, heat: -10, evidence: 1 },
    { id: 'own-bet', name: 'Bet £2M on your own match', blurb: 'Pays at fair odds if you win. If it is ever found, you are banned on the spot.', cost: 2, odds: 100, heat: 40, evidence: 8 },
  ];
  const budget = userClub(s).budget;
  return deals.map(d => {
    const reason = !f ? 'No match this week' : done.has(d.id) ? 'Done this week' : budget < d.cost ? 'Not enough budget' : s.sacked ? 'Sacked' : undefined;
    return { ...d, available: !reason, ...(reason ? { reason } : {}) };
  });
}

export interface DealResult { state: GameState; ok: boolean; message: string }

export function doDeal(state: GameState, dealId: string): DealResult {
  const s = ensureDark(clone(state));
  const deal = backroomDeals(s).find(d => d.id === dealId);
  if (!deal) throw new Error('Unknown deal');
  if (!deal.available) return { state, ok: false, message: deal.reason ?? 'Not available' };
  const f = nextUserFixture(s)!;
  const rng = Rng.fromState(s.rngState);
  const d = s.dark, club = userClub(s);
  const lc = luckCut(s);
  d.week.deals.push(dealId);
  d.lastDealAbs = absWeek(s.season, s.week);
  let ok = rng.chance(deal.odds / 100);
  let message: string;
  if (dealId === 'ref') {
    if (ok) {
      club.budget = money(club.budget - deal.cost);
      d.week.edge += 12; d.heat = clamp(d.heat + heatGain(s, 8)); d.evidence += 2;
      message = `${refereeFor(s, f).name} pockets the envelope and winks. Something about his eyesight this weekend.`;
    } else {
      d.heat = clamp(d.heat + heatGain(s, 25)); d.evidence += 1;
      message = `${refereeFor(s, f).name} refuses and storms out. Heat +25.`;
      if (rng.chance(Math.max(0, 0.25 - lc))) { openInvestigation(s, rng, 'The referee reported you.'); message += ' He has reported you. An investigation is open.'; }
    }
  } else if (dealId === 'keeper') {
    club.budget = money(club.budget - deal.cost);
    if (ok) { d.week.edge += 7; d.heat = clamp(d.heat + heatGain(s, 10)); d.evidence += 3; message = 'Their keeper agrees to have “a quiet one”.'; }
    else { d.heat = clamp(d.heat + heatGain(s, 15)); d.evidence += 1; message = 'Their keeper takes the money and says no. Rude. Heat +15.'; }
  } else if (dealId === 'fix') {
    club.budget = money(club.budget - deal.cost);
    if (ok) {
      d.week.edge += 20; d.heat = clamp(d.heat + heatGain(s, 30)); d.evidence += 6;
      message = 'It is arranged. Nobody say anything.';
      if (rng.chance(Math.max(0, 0.15 - lc))) { openInvestigation(s, rng, 'The fix was spotted on the day.'); message += ' But someone spotted it. An investigation is open.'; }
    } else { d.heat = clamp(d.heat + heatGain(s, 20)); d.evidence += 2; message = 'Their players do not follow through. Money gone. Heat +20.'; }
  } else if (dealId === 'spot') {
    club.budget = money(club.budget - 0.5);
    d.heat = clamp(d.heat + heatGain(s, 15)); d.evidence += 3;
    if (ok) { club.budget = money(club.budget + 10.5); message = 'First throw-in to us. The sportsbook pays £10M.'; }
    else message = 'The throw-in went the other way. Money gone.';
    if (rng.chance(Math.max(0, 0.2 - lc))) { d.heat = clamp(d.heat + 15); message += ' The betting monitor flagged it. Heat +15.'; }
  } else if (dealId === 'sabotage') {
    club.budget = money(club.budget - deal.cost);
    d.heat = clamp(d.heat + heatGain(s, 15)); d.evidence += 2;
    if (ok) { d.week.edge += 5; message = 'The prawns have been delivered. Their dressing room will be busy.'; }
    else message = 'Their nutritionist binned the prawns. Money gone.';
  } else if (dealId === 'journalist') {
    club.budget = money(club.budget - deal.cost);
    d.evidence += 1;
    if (rng.chance(Math.max(0, 0.15 - lc))) { ok = false; d.heat = clamp(d.heat + 30); message = 'He took the money AND ran the story. Heat +30.'; }
    else { ok = true; d.heat = clamp(d.heat - 10); message = 'The story is buried. Heat −10.'; }
  } else {
    club.budget = money(club.budget - 2);
    const opp = f.home === s.userClubId ? f.away : f.home;
    const gap = (s.clubs.find(c => c.id === s.userClubId)!.rep - s.clubs.find(c => c.id === opp)!.rep) / 100;
    d.week.ownBet = { stake: 2, odds: money(Math.max(1.2, 2.4 - gap * 3)) };
    d.ownBetEver = true;
    d.heat = clamp(d.heat + heatGain(s, 40)); d.evidence += 8;
    message = `£2M on yourselves at ${d.week.ownBet.odds}. Nobody will ever check. (They will check.)`;
  }
  s.log.push(`BACKROOM: ${deal.name}. ${message}`);
  s.rngState = rng.state;
  return { state: s, ok, message };
}

function openInvestigation(s: GameState, rng: Rng, why: string): void {
  if (s.dark.investigation) return;
  s.dark.investigation = { weeksLeft: rng.int(2, 4), mult: 1, lighter: 0, openedAbs: absWeek(s.season, s.week) };
  s.log.push(`INVESTIGATION OPENED. ${why}`);
  chirp(s, { author: 'Breaking News', handle: '@hyperleague_news', text: `BREAKING: The Hyperleague has opened an investigation into ${userClub(s).name}.`, kind: 'rumour', likes: 81000 });
}

export const SANCTIONS = [
  { min: 1, max: 5, text: 'Fine £5M · Board trust −10' },
  { min: 6, max: 10, text: '−6 league points' },
  { min: 11, max: 15, text: '−15 points · transfer ban for a window' },
  { min: 16, max: 20, text: 'Relegation-level punishment: −30 points' },
  { min: 21, max: Infinity, text: 'Gaffer banned' },
] as const;

export function sanctionStep(evidence: number): number {
  if (evidence <= 0) return -1;
  return SANCTIONS.findIndex(x => evidence >= x.min && evidence <= x.max);
}

function applySanction(s: GameState, step: number, notes: string[]): void {
  const club = userClub(s);
  if (step < 0) { notes.push('Investigation closed. Nothing found. Phew.'); return; }
  const text = SANCTIONS[step]!.text;
  notes.push(`INVESTIGATION CLOSED: ${text}.`);
  if (step === 0) { club.budget = money(club.budget - 5); s.meters.boardTrust = clamp(s.meters.boardTrust - 10); }
  if (step === 1) s.deductions[s.userClubId] = (s.deductions[s.userClubId] ?? 0) + 6;
  if (step === 2) { s.deductions[s.userClubId] = (s.deductions[s.userClubId] ?? 0) + 15; s.dark.transferBanUntil = absWeek(s.season, s.week) + 19; }
  if (step === 3) s.deductions[s.userClubId] = (s.deductions[s.userClubId] ?? 0) + 30;
  if (step >= 4) banGaffer(s, notes);
}

function banGaffer(s: GameState, notes: string[]): void {
  s.sacked = true;
  if (!DIFFICULTY[s.difficulty].ironman) s.gafferPoints = Math.round(s.gafferPoints * 0.5);
  notes.push(DIFFICULTY[s.difficulty].ironman
    ? 'You are banned from football. On Sacked by Christmas, that ends the run.'
    : 'You are banned for a season and the club sacks you. Half your Gaffer Points are gone.');
}

/** Investigation responses offered each week while one is open. */
function investigationDecision(s: GameState): Decision {
  const inv = s.dark.investigation!;
  return {
    id: `inv-${s.season}-${s.week}`, kind: 'investigation', title: `Investigation: ${inv.weeksLeft} week${inv.weeksLeft === 1 ? '' : 's'} left`,
    body: 'The Hyperleague integrity unit wants a word. How do you play it this week?', defaultIndex: 0,
    options: [
      { label: 'Cooperate', hint: 'Evidence counts at 75%; the punishment drops one step', effects: {}, action: 'cooperate' },
      { label: 'Stonewall', hint: 'Media savvy check; fail and Evidence counts at 125%', effects: {}, action: 'stonewall', mediaCheck: true, failEffects: {} },
      { label: 'Destroy evidence', hint: 'Evidence −3; 30% it is found and you are banned', effects: {}, action: 'destroy' },
      { label: 'Blame your assistant', hint: 'Evidence −4; Spirit −10', effects: { spirit: -10 }, action: 'blame' },
    ],
  };
}

/** Called when an investigation decision is resolved. Returns a message. */
export function applyInvestigationAction(s: GameState, rng: Rng, action: string, mediaOk: boolean): string {
  const inv = s.dark.investigation;
  if (!inv) return 'No investigation is open.';
  if (action === 'cooperate') { inv.mult = Math.min(inv.mult, 0.75); inv.lighter = 1; return 'You cooperate. The investigators nod slowly.'; }
  if (action === 'stonewall') { if (!mediaOk) { inv.mult = Math.max(inv.mult, 1.25); return 'Your stonewall cracked live on air. Evidence counts at 125%.'; } return 'You stonewall like a pro. They have nothing new.'; }
  if (action === 'destroy') {
    if (rng.chance(Math.max(0, 0.3 - luckCut(s)))) { const notes: string[] = ['They found the shredder. And the shreds.']; banGaffer(s, notes); s.log.push(...notes); return notes.join(' '); }
    s.dark.evidence = Math.max(0, s.dark.evidence - 3); return 'The hover-shredder works overtime. Evidence −3.';
  }
  if (action === 'blame') { s.dark.evidence = Math.max(0, s.dark.evidence - 4); return 'Your assistant takes the fall. He will never forgive you. Evidence −4.'; }
  return '';
}

/**
 * Weekly Backroom bookkeeping, run after the match: own bets settle, Heat
 * cools, Evidence fades, whistleblowers talk, and investigations open or close.
 */
export function backroomWeek(s: GameState, rng: Rng, userWon: boolean | undefined): string[] {
  ensureDark(s);
  const d = s.dark, notes: string[] = [];
  if (d.week.ownBet && userWon !== undefined) {
    const { stake, odds } = d.week.ownBet;
    if (userWon) { userClub(s).budget = money(userClub(s).budget + stake * odds); notes.push(`Your own-match bet came in: +£${money(stake * odds)}M. Shh.`); }
  }
  d.week = { deals: [], edge: 0 };
  d.heat = clamp(d.heat - 3);
  if (s.week % 6 === 0) d.evidence = Math.max(0, d.evidence - 1);
  // Whistleblowers: unhappy players who saw a recent deal.
  if (absWeek(s.season, s.week) - d.lastDealAbs <= 4) {
    for (const p of s.players.filter(x => x.clubId === s.userClubId && x.morale < 40)) {
      if (rng.chance(0.03 * (p.trait === 'Leader' ? 2 : 1))) {
        d.heat = clamp(d.heat + 20);
        notes.push(`WHISTLEBLOWER: ${p.name} has been talking to a journalist. Heat +20.`);
        break;
      }
    }
  }
  const inv = d.investigation;
  if (inv) {
    inv.weeksLeft--;
    if (inv.weeksLeft <= 0) {
      if (d.ownBetEver) {
        notes.push('INVESTIGATION CLOSED: they found the bet on your own match.');
        banGaffer(s, notes);
      } else {
        const effective = Math.round(d.evidence * inv.mult);
        let step = sanctionStep(effective);
        if (step > 0) step -= inv.lighter;
        if (effective >= 16 && canMoment(s, 'calciopolice')) recordMoment(s, 'calciopolice', 'The Hyperleague calls it Calciopolice. Every club\'s history is being checked. Yours did not pass.');
        applySanction(s, step, notes);
        d.evidence = 0;
        d.heat = 20;
      }
      d.investigation = null;
    }
  } else if (!s.sacked && rng.chance((d.heat / 100) ** 2 * (DIFF_D[s.difficulty] ?? 1))) {
    openInvestigation(s, rng, 'Too many people are asking questions.');
  }
  // The season loop writes these notes to the log.
  return notes;
}

/** Add this week's investigation response and, sometimes, a rival-fixing tip-off. */
export function generateDarkEvents(s: GameState, rng: Rng): void {
  ensureDark(s);
  if (s.sacked || s.week > 38) return;
  if (s.dark.investigation && !s.pending.some(x => x.kind === 'investigation')) s.pending.push(investigationDecision(s));
  if (rng.chance(0.04) && !s.pending.some(x => x.id.startsWith('ev-fix'))) {
    const gk = s.players.filter(p => p.clubId === s.userClubId && p.pos === 'GK').sort((a, b) => overall(b) - overall(a))[0];
    if (gk) s.pending.push({
      id: `ev-fix-${s.season}-${s.week}`, kind: 'event', title: 'Your keeper is acting strange', playerId: gk.id, defaultIndex: 1,
      body: `${gk.name} has a new hover-car, a new watch, and keeps checking the odds on his phone. A rival may have got to him.`,
      options: [
        { label: 'Report it to the league', hint: 'Scouting + Man-management check: +100 Gaffer Points, Fan mood +10', effects: {}, action: 'report-fix' },
        { label: 'Ignore it', hint: 'He might throw this week\'s match (edge −8)', effects: {}, action: 'ignore-fix' },
      ],
    });
  }
}

export function applyRivalFixAction(s: GameState, rng: Rng, action: string): string {
  if (action === 'report-fix') {
    const p = (s.gaffer.stats.scouting + s.gaffer.stats.manManagement) / 200;
    if (rng.chance(p)) {
      s.gafferPoints += 100;
      s.meters.fanMood = clamp(s.meters.fanMood + 10);
      s.flags.whistleblower = s.season;
      return 'You were right. A rival club is charged. +100 Gaffer Points. Whistleblower Gaffer!';
    }
    return 'The league found nothing. Your keeper is offended.';
  }
  if (action === 'ignore-fix') { s.dark.week.edge -= 8; return 'You let it go. Fingers crossed.'; }
  return '';
}

export function isTransferBanned(s: GameState): boolean {
  return (s.dark?.transferBanUntil ?? 0) > absWeek(s.season, s.week);
}
