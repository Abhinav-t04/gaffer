/**
 * v1.1 extras: robo-dog racing, poker night with the squad, booze and betting
 * shirt sponsors, ultras and pyro, and the title party bender. Each has a
 * Family-friendly version with the same numbers.
 */
import { absWeek, recordMoment } from './story';
import { prepareBet, settle, type CasinoResult } from './dark';
import { hash01 } from './hash';
import { Rng } from './rng';
import type { Card, Decision, GameState, Player, PokerNight } from './types';

const money = (v: number) => Math.round(v * 100) / 100;
const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
const clone = <T>(x: T): T => structuredClone(x);
const userSquad = (s: GameState) => s.players.filter(p => p.clubId === s.userClubId);

// ---------- Robo-dog racing ----------

export const DOG_RTP = 0.9;
const DOG_NAMES = ['Sir Barksalot 3000', 'Wi-Fido', 'Turbo Terrier', 'Byte Me', 'Laser Lassie', 'Corgi.exe', 'Rusty Bolts', 'Good Boy Prime', 'Hover Hound', 'Muttnik', 'K9-X', 'Chrome Poodle'];

export interface Dog { name: string; speed: number; odds: number; chance: number }

/** One dog's time over the course: lower is faster. */
const runTime = (rng: Rng, speed: number) => 30 / speed + rng.gauss() * 0.9;

/** This week's race card: six dogs, decimal odds from the true chances at a 90% return. */
export function raceCard(s: GameState): Dog[] {
  const key = `${s.seed}:${s.season}:${s.week}`;
  const picks = [...DOG_NAMES].sort((a, b) => hash01(`${key}:${a}`) - hash01(`${key}:${b}`)).slice(0, 6);
  const clown = userSquad(s).find(p => p.trait === 'Clown');
  if (clown) picks[5] = `Mayor Woof (${clown.name.split(' ').pop()}'s dog)`;
  const speeds = picks.map((n, i) => 1.8 + hash01(`${key}:spd:${i}:${n}`) * 0.25);
  // True chances by simulation, from a fixed stream so the card never changes within a week.
  const rng = new Rng(Math.floor(hash01(`${key}:mc`) * 2 ** 31));
  const wins = new Array(6).fill(0);
  const N = 3000;
  for (let i = 0; i < N; i++) {
    let best = 0, bt = Infinity;
    speeds.forEach((sp, j) => { const t = runTime(rng, sp); if (t < bt) { bt = t; best = j; } });
    wins[best]++;
  }
  return picks.map((name, i) => {
    const chance = Math.max(0.01, wins[i] / N);
    return { name, speed: speeds[i]!, chance, odds: Math.max(1.05, Math.round((DOG_RTP / chance) * 100) / 100) };
  });
}

/** Back one dog to win. Pays stake x odds; same Watchdog and board rules as the casino. */
export function playDogs(state: GameState, stake: number, dog: number): CasinoResult & { order: string[] } {
  const card = raceCard(state);
  const d = card[dog];
  if (!d) throw new Error('No such dog');
  const { s, rng } = prepareBet(state, stake);
  const times = card.map(x => ({ name: x.name, t: runTime(rng, x.speed) })).sort((a, b) => a.t - b.t);
  const won = times[0]!.name === d.name;
  const profit = won ? money(stake * (d.odds - 1)) : -stake;
  const notes = settle(s, rng, 'robo-dog', stake, profit);
  if (won && d.odds >= 10) s.flags.longShot = s.season;
  s.rngState = rng.state;
  const place = times.findIndex(x => x.name === d.name) + 1;
  const nth = ['', '1st', '2nd', '3rd', '4th', '5th', '6th'][place];
  return { state: s, won, profit, order: times.map(x => x.name), notes, message: won ? `${d.name} wins! +£${profit}M.` : `${times[0]!.name} wins. ${d.name} came ${nth}. Lost £${stake}M.` };
}

// ---------- Poker night (Texas hold'em, heads-up) ----------

const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const SUITS = ['♠', '♥', '♦', '♣'];
const rv = (c: Card) => RANKS.indexOf(c.r) + 2;
export const HAND_NAMES = ['High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush'];

/** Score five cards: category * 15^5 plus kickers, so a higher number always wins. */
function score5(cards: Card[]): number {
  const v = cards.map(rv).sort((a, b) => b - a);
  const flush = cards.every(c => c.s === cards[0]!.s);
  const uniq = [...new Set(v)];
  let straightHigh = 0;
  if (uniq.length === 5) {
    if (v[0]! - v[4]! === 4) straightHigh = v[0]!;
    else if (v[0] === 14 && v[1] === 5) straightHigh = 5;
  }
  const counts = new Map<number, number>();
  for (const x of v) counts.set(x, (counts.get(x) ?? 0) + 1);
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const order = groups.flatMap(([val, n]) => new Array(n).fill(val) as number[]);
  const pack = (cat: number, ks: number[]) => ks.slice(0, 5).reduce((a, k) => a * 15 + k, cat);
  if (straightHigh && flush) return pack(8, [straightHigh]) * 15 ** 4;
  if (groups[0]![1] === 4) return pack(7, order);
  if (groups[0]![1] === 3 && groups[1]?.[1] === 2) return pack(6, order);
  if (flush) return pack(5, v);
  if (straightHigh) return pack(4, [straightHigh]) * 15 ** 4;
  if (groups[0]![1] === 3) return pack(3, order);
  if (groups[0]![1] === 2 && groups[1]?.[1] === 2) return pack(2, order);
  if (groups[0]![1] === 2) return pack(1, order);
  return pack(0, v);
}

/** Best five of five to seven cards. */
export function bestHand(cards: Card[]): { score: number; name: string } {
  let best = -1;
  const pick = (start: number, chosen: Card[]) => {
    if (chosen.length === 5) { best = Math.max(best, score5(chosen)); return; }
    for (let i = start; i <= cards.length - (5 - chosen.length); i++) pick(i + 1, [...chosen, cards[i]!]);
  };
  pick(0, []);
  return { score: best, name: HAND_NAMES[Math.min(8, Math.floor(best / 15 ** 5))]! };
}

function freshDeck(rng: Rng): Card[] {
  const d: Card[] = [];
  for (const r of RANKS) for (const s of SUITS) d.push({ r, s });
  return rng.shuffle(d);
}

/** Chance a hand beats a random hand, by quick simulation. */
function equity(rng: Rng, hole: Card[], board: Card[], known: Card[], trials = 160): number {
  let win = 0;
  const used = new Set([...hole, ...board, ...known].map(c => c.r + c.s));
  const rest: Card[] = [];
  for (const r of RANKS) for (const s of SUITS) if (!used.has(r + s)) rest.push({ r, s });
  for (let i = 0; i < trials; i++) {
    const d = rng.shuffle([...rest]);
    const opp = d.slice(0, 2), runout = [...board, ...d.slice(2, 2 + 5 - board.length)];
    const a = bestHand([...hole, ...runout]).score, b = bestHand([...opp, ...runout]).score;
    win += a > b ? 1 : a === b ? 0.5 : 0;
  }
  return win / trials;
}

const ANTE = 5, BET = 20;

function dealHand(p: PokerNight, rng: Rng): void {
  p.deck = freshDeck(rng);
  p.hole = p.deck.splice(0, 2);
  p.oppHole = p.deck.splice(0, 2);
  p.board = [];
  const a = Math.min(ANTE, p.chips, p.oppChips);
  p.chips -= a; p.oppChips -= a; p.pot = 2 * a;
  p.stage = 'pre'; p.facing = 0; p.reveal = false; p.hands++;
}

/** Sit down with one of your players. Once a week; 100 matchsticks each. */
export function pokerStart(state: GameState): GameState {
  const s = clone(state);
  if (s.poker) return s;
  if (s.flags.pokerWeek === absWeek(s.season, s.week)) throw new Error('One poker night a week. The squad has training.');
  const squad = userSquad(s);
  const rng = Rng.fromState(s.rngState);
  const keen = squad.filter(p => p.trait === 'Clown' || p.trait === 'Diva' || p.trait === 'Big-game');
  const opp = rng.pick(keen.length ? keen : squad);
  const p: PokerNight = { opponentId: opp.id, chips: 100, oppChips: 100, deck: [], hole: [], oppHole: [], board: [], pot: 0, stage: 'pre', facing: 0, message: '', hands: 0, reveal: false };
  dealHand(p, rng);
  p.message = `${opp.name} shuffles like a magician. Ante ${ANTE}. Your move.`;
  s.flags.pokerWeek = absWeek(s.season, s.week);
  s.poker = p;
  s.rngState = rng.state;
  return s;
}

function oppLooseness(s: GameState, p: PokerNight): number {
  const o = s.players.find(x => x.id === p.opponentId);
  return o?.trait === 'Clown' ? 0.1 : o?.trait === 'Diva' ? 0.05 : 0;
}

function showdown(s: GameState, p: PokerNight): void {
  while (p.board.length < 5) p.board.push(p.deck.shift()!);
  const me = bestHand([...p.hole, ...p.board]), them = bestHand([...p.oppHole, ...p.board]);
  const name = s.players.find(x => x.id === p.opponentId)?.name ?? 'He';
  if (me.score > them.score) { p.chips += p.pot; p.message = `Your ${me.name.toLowerCase()} beats his ${them.name.toLowerCase()}. +${p.pot}.`; }
  else if (me.score < them.score) { p.oppChips += p.pot; p.message = `${name}'s ${them.name.toLowerCase()} beats your ${me.name.toLowerCase()}. He grins.`; }
  else { p.chips += p.pot / 2; p.oppChips += p.pot / 2; p.message = `Split pot: two ${me.name.toLowerCase()}s.`; }
  p.pot = 0; p.stage = 'done'; p.reveal = true;
}

function advance(s: GameState, p: PokerNight, rng: Rng): void {
  if (p.stage === 'pre') { p.board = p.deck.splice(0, 3); p.stage = 'flop'; p.message = `The flop. ${p.message}`; }
  else showdown(s, p);
  void rng;
}

export type PokerMove = 'bet' | 'check' | 'call' | 'fold' | 'next';

/** One move. Bet 20, check, call his bet, fold, or deal the next hand. */
export function pokerAct(state: GameState, move: PokerMove): GameState {
  const s = clone(state);
  const p = s.poker;
  if (!p) throw new Error('No poker night in progress');
  const rng = Rng.fromState(s.rngState);
  const name = s.players.find(x => x.id === p.opponentId)?.name.split(' ')[0] ?? 'He';
  const eq = () => equity(rng, p.oppHole, p.board, []);
  if (move === 'next') {
    if (p.stage !== 'done') throw new Error('Finish this hand first');
    if (p.chips <= 0 || p.oppChips <= 0) throw new Error('Someone is out of matchsticks. Leave the table.');
    dealHand(p, rng);
    p.message = `Hand ${p.hands}. Ante ${ANTE}.`;
  } else if (p.stage === 'done') {
    throw new Error('Deal the next hand or leave');
  } else if (move === 'fold') {
    p.oppChips += p.pot; p.pot = 0; p.stage = 'done'; p.facing = 0;
    p.message = `You fold. ${name} rakes in the pot and does a little dance.`;
  } else if (p.facing > 0) {
    if (move !== 'call') throw new Error('Call or fold');
    const amt = Math.min(p.facing, p.chips);
    p.chips -= amt; p.pot += amt; p.facing = 0;
    p.message = 'You call.';
    advance(s, p, rng);
  } else if (move === 'bet') {
    const amt = Math.min(BET, p.chips, p.oppChips);
    if (amt <= 0) { advance(s, p, rng); }
    else {
      p.chips -= amt; p.pot += amt;
      if (eq() + oppLooseness(s, p) >= 0.42) {
        p.oppChips -= amt; p.pot += amt; p.message = `You bet ${amt}. ${name} calls.`;
        advance(s, p, rng);
      } else {
        p.chips += p.pot; p.pot = 0; p.stage = 'done';
        p.message = `You bet ${amt}. ${name} folds and mutters about luck.`;
      }
    }
  } else if (move === 'check') {
    const e = eq();
    const amt = Math.min(BET, p.oppChips, p.chips);
    if (amt > 0 && (e >= 0.62 || rng.chance(0.1 + oppLooseness(s, p)))) {
      p.oppChips -= amt; p.pot += amt; p.facing = amt;
      p.message = `You check. ${name} bets ${amt}. Call or fold?`;
    } else {
      p.message = `You check. ${name} checks.`;
      advance(s, p, rng);
    }
  } else throw new Error('Unknown move');
  s.rngState = rng.state;
  return s;
}

/** Leave the table. Winning a bit earns respect; cleaning him out costs morale; losing makes them like you. */
export function pokerLeave(state: GameState): { state: GameState; message: string } {
  const s = clone(state);
  const p = s.poker;
  if (!p) return { state, message: 'No game on.' };
  if (p.stage !== 'done') { p.oppChips += p.pot; p.pot = 0; }
  const net = Math.round(p.chips - 100);
  const opp = s.players.find(x => x.id === p.opponentId);
  let message: string;
  if (net >= 80) {
    s.meters.spirit = clamp(s.meters.spirit - 6);
    if (opp) opp.morale = clamp(opp.morale - 12);
    s.flags.cleanedOut = s.season;
    message = `You cleaned ${opp?.name ?? 'him'} out (+${net}). Authority, yes. Friends, no. Spirit −6.`;
  } else if (net > 0) {
    s.meters.confidence = clamp(s.meters.confidence + 3); s.meters.spirit = clamp(s.meters.spirit + 1);
    message = `Up ${net}. The gaffer still has it. Confidence +3.`;
  } else if (net < 0) {
    s.meters.spirit = clamp(s.meters.spirit + 3); s.meters.confidence = clamp(s.meters.confidence - 2);
    if (opp) opp.morale = clamp(opp.morale + 8);
    message = `Down ${-net}. The squad loved taking your matchsticks. Spirit +3, Confidence −2.`;
  } else message = 'Broke even. A dull night, which is a win of sorts.';
  s.poker = null;
  s.log.push(`Poker night: ${message}`);
  return { state: s, message };
}

// ---------- Shirt sponsors ----------

export const SPONSOR_WEEK = 3;
/** Extra sponsor income per week (£M) and the weekly fan mood cost. */
export const SPONSORS = {
  1: { adult: 'Hover-Lager', family: 'Fizzbolt Energy', perWeek: 0.25, fanDrift: -0.1 },
  2: { adult: 'Bet2089', family: 'Fantasy Football Pro', perWeek: 0.4, fanDrift: -0.25 },
} as const;

export function sponsorBonus(s: GameState): { perWeek: number; fanDrift: number } {
  const k = s.flags.sponsorSeason === s.season ? (s.flags.sponsor as 1 | 2 | undefined) : undefined;
  return k ? SPONSORS[k] : { perWeek: 0, fanDrift: 0 };
}

function sponsorDecision(s: GameState): Decision {
  const a = s.adultContent;
  const b = SPONSORS[1], c = SPONSORS[2];
  return {
    id: `sponsor-${s.season}`, kind: 'board', title: 'New shirt sponsor?',
    body: `The Owner AI has two offers for this season's shirt. ${a ? b.adult : b.family} pays £${b.perWeek}M a week. ${a ? c.adult : c.family} pays £${c.perWeek}M a week. The fans have opinions.`,
    options: [
      { label: `Sign ${a ? b.adult : b.family}`, hint: `+£${b.perWeek}M a week · fans grumble a little`, effects: { boardTrust: 3, fanMood: -3 }, action: 'sponsor-booze' },
      { label: `Sign ${a ? c.adult : c.family}`, hint: `+£${c.perWeek}M a week · fans grumble a lot`, effects: { boardTrust: 5, fanMood: -6 }, action: 'sponsor-bet' },
      { label: 'Keep the local bakery', hint: 'No extra money · fans love it', effects: { fanMood: 5, boardTrust: -2 } },
    ],
    defaultIndex: 2,
  };
}

export function applySponsor(s: GameState, kind: 1 | 2): string {
  s.flags.sponsor = kind; s.flags.sponsorSeason = s.season;
  const sp = SPONSORS[kind];
  return `${s.adultContent ? sp.adult : sp.family} is on the shirt this season: +£${sp.perWeek}M a week.`;
}

// ---------- Ultras and pyro ----------

/** Pyro was lit for a home game this week: fines and closed stands. Returns notes. */
export function ultrasAfterMatch(s: GameState, rng: Rng): string[] {
  if (s.flags.pyroWeek !== absWeek(s.season, s.week)) return [];
  const notes: string[] = [];
  const u = s.clubs.find(c => c.id === s.userClubId)!;
  if (rng.chance(0.3)) {
    const fine = rng.pick([0.2, 0.3, 0.5]);
    u.budget = Math.round((u.budget - fine) * 10) / 10;
    s.meters.boardTrust = clamp(s.meters.boardTrust - 2);
    notes.push(`The league fines you £${fine}M for the pyro. The ultras call it "atmosphere tax".`);
  }
  if (rng.chance(0.08)) {
    s.flags.standClosedUntil = absWeek(s.season, s.week) + 4;
    notes.push('A flare lands on the hover-deck. The South Stand is closed for your next two home games: half gate money.');
  }
  return notes;
}

export const standClosed = (s: GameState) => (s.flags.standClosedUntil ?? 0) > absWeek(s.season, s.week);

// ---------- Title party bender ----------

const BENDERS_ADULT = [
  (p: string) => `The trophy was last seen in a kebab shop at 3am. ${p} swears he left it "somewhere safe".`,
  (p: string) => `${p} fell off the open-top bus into the canal. Still holding the champagne. Still singing.`,
  (p: string) => `The bus driver joined in. The bus took a wrong turn into your rivals' car park. They were not amused.`,
  (p: string) => `${p} sprayed champagne on the Owner AI. It has short-circuited and is now speaking only in limericks.`,
];
const BENDERS_FAMILY = [
  (p: string) => `The trophy lid went missing on the parade. ${p} finds it in his sock a week later.`,
  (p: string) => `${p} leaned too far off the open-top bus and his hat blew into the canal. He jumped in after it.`,
  (p: string) => `The bus took a wrong turn into your rivals' car park. They were not amused.`,
  (p: string) => `${p} sprayed fizzy pop all over the Owner AI. It now speaks only in limericks.`,
];

/** After a trophy or promotion: a parade, then something goes wrong. */
export function titleParty(s: GameState, rng: Rng, what: string): string[] {
  const squad = userSquad(s);
  const star: Player | undefined = squad.find(p => p.trait === 'Clown') ?? rng.pick(squad);
  const i = rng.int(0, 3);
  const text = (s.adultContent ? BENDERS_ADULT : BENDERS_FAMILY)[i]!(star?.name ?? 'Someone');
  s.meters.fanMood = clamp(s.meters.fanMood + 5);
  const u = s.clubs.find(c => c.id === s.userClubId)!;
  if (i === 0) u.budget = Math.round((u.budget - 0.2) * 10) / 10;
  if (i === 2) { const rival = Object.entries(s.grudges).sort((a, b) => b[1] - a[1])[0]?.[0]; if (rival) s.grudges[rival] = clamp((s.grudges[rival] ?? 0) + 10); }
  if (i === 3) s.meters.boardTrust = clamp(s.meters.boardTrust - 3);
  s.flags.bender = s.season;
  return [`${what} parade: open-top bus, ${s.adultContent ? 'champagne' : 'fizzy pop'} everywhere. ${text}`];
}

// ---------- Weekly hook ----------

/** Called once a week after the match, before decisions are drawn for next week. */
export function extrasWeek(s: GameState): void {
  if (s.week === SPONSOR_WEEK && !s.pending.some(d => d.id === `sponsor-${s.season}`) && s.flags.sponsorAsked !== s.season) {
    s.flags.sponsorAsked = s.season;
    s.pending.push(sponsorDecision(s));
  }
}

export function detectiveMoment(s: GameState): string {
  const text = s.adultContent
    ? 'A partner posts fake stories to a private account, one per suspect, to catch who is leaking to the tabloids. It works. The internet names it the trial of the century.'
    : 'A partner shares fake stories with one suspect each to find who is leaking to the papers. It works. Chirpr cannot cope.';
  recordMoment(s, 'detective', text);
  s.meters.fanMood = clamp(s.meters.fanMood + 6);
  return text;
}
