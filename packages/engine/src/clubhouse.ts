/**
 * v1.1 part 2: contract haggling, pie quality, the weekly tabloid front page,
 * and the local database editor.
 */
import { agentOf, wageDemand } from './economy';
import { absWeek } from './story';
import { hash01 } from './hash';
import type { AgentType, GameState } from './types';

const clone = <T>(x: T): T => structuredClone(x);
const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));

// ---------- Contract haggling ----------

const PATIENCE: Record<AgentType, number> = { Shark: 2, Standard: 3, Friend: 4, Ghost: 2 };
const FLOOR: Record<AgentType, number> = { Shark: 0.95, Standard: 0.88, Friend: 0.82, Ghost: 0.9 };

/** Sit down with a player and his agent. His ask is his wage demand; his floor is hidden below it. */
export function haggleStart(state: GameState, playerId: string): GameState {
  const s = clone(state);
  const p = s.players.find(x => x.id === playerId && x.clubId === s.userClubId);
  if (!p) throw new Error('Not your player');
  if (s.flags[`noRenew:${p.id}`] === s.season) throw new Error(`${p.name} will not talk again until the summer.`);
  if (p.loan) throw new Error('Loan players sign with their parent club.');
  const ask = wageDemand(s, p);
  const agent = agentOf(p);
  const neg = (s.gaffer.stats.negotiation - 50) * 0.002;
  const mood = (p.morale - 60) * 0.001;
  const floor = Math.round(ask * (FLOOR[agent] - neg - mood));
  const prefYears = p.age >= 30 ? 3 : p.age <= 23 ? 2 : 4;
  s.haggle = { playerId, ask, floor, patience: PATIENCE[agent] + (s.gaffer.stats.negotiation >= 70 ? 1 : 0), prefYears, round: 1, agent,
    message: `${agent === 'Shark' ? 'His agent, a man in mirrored sunglasses,' : agent === 'Friend' ? 'His agent, his cousin Dave,' : agent === 'Ghost' ? 'His agent appears in a puff of smoke and' : 'His agent'} asks for £${ask}K a week. He would like ${prefYears} years.` };
  return s;
}

/** Make an offer. Matching his preferred length is worth about 4% on the wage. */
export function haggleOffer(state: GameState, wage: number, years: number): { state: GameState; status: 'accepted' | 'counter' | 'walked'; message: string } {
  const s = clone(state);
  const h = s.haggle;
  if (!h) throw new Error('No negotiation open');
  const p = s.players.find(x => x.id === h.playerId)!;
  years = Math.max(1, Math.min(5, Math.round(years)));
  const lengthAdj = 1 + Math.abs(years - h.prefYears) * 0.04;
  const need = Math.round(h.floor * lengthAdj);
  if (wage >= need) {
    p.wage = Math.round(wage); p.contractYears = years; p.morale = clamp(p.morale + (wage >= h.ask ? 8 : 3));
    s.haggle = null;
    s.log.push(`${p.name} signs a ${years}-year deal at £${Math.round(wage)}K a week after ${h.round} round${h.round === 1 ? '' : 's'} of talks.`);
    return { state: s, status: 'accepted', message: `Deal. ${p.name} signs for ${years} years at £${Math.round(wage)}K a week${wage < h.ask ? ` (£${h.ask - Math.round(wage)}K under the first ask)` : ''}.` };
  }
  const insult = wage < need * 0.75;
  h.patience -= insult ? 2 : 1;
  h.round++;
  if (h.patience <= 0) {
    p.morale = clamp(p.morale - 10);
    s.flags[`noRenew:${p.id}`] = s.season;
    s.haggle = null;
    s.log.push(`Contract talks with ${p.name} collapse. He will run his deal down.`);
    return { state: s, status: 'walked', message: `${p.name}'s agent walks out. No more talks this season. Morale −10.` };
  }
  // Counter: he comes down part of the way, never below what he actually needs.
  h.ask = Math.max(need, Math.round(h.ask - (h.ask - wage) * (h.agent === 'Friend' ? 0.5 : h.agent === 'Shark' ? 0.2 : 0.35)));
  if (insult) p.morale = clamp(p.morale - 5);
  h.message = insult
    ? `"Is this a joke?" The agent laughs, then stops laughing. New ask: £${h.ask}K a week. Patience is running out.`
    : `Close-ish. They come down to £${h.ask}K a week${years !== h.prefYears ? ` and still want ${h.prefYears} years` : ''}.`;
  return { state: s, status: 'counter', message: h.message };
}

export function haggleCancel(state: GameState): GameState {
  const s = clone(state);
  s.haggle = null;
  return s;
}

// ---------- Pie quality ----------

export const PIES = [
  { q: 1, name: 'Grey mystery pie', cost: 0, gate: 0.94, mood: -0.4 },
  { q: 2, name: 'Supermarket steak bake', cost: 0.02, gate: 0.97, mood: -0.15 },
  { q: 3, name: 'Decent butcher’s pie', cost: 0.05, gate: 1, mood: 0 },
  { q: 4, name: 'Award-winning steak and ale', cost: 0.09, gate: 1.03, mood: 0.15 },
  { q: 5, name: 'Wagyu hover-pie with gold leaf', cost: 0.15, gate: 1.05, mood: 0.3 },
] as const;

export const pieLevel = (s: GameState) => PIES[Math.max(0, Math.min(4, (s.flags.pie ?? 3) - 1))]!;

export function setPies(state: GameState, q: number): GameState {
  const s = clone(state);
  s.flags.pie = Math.max(1, Math.min(5, Math.round(q)));
  return s;
}

/** Home games only: the pie bill and the fans' verdict. Returns a note when it matters. */
export function pieWeek(s: GameState, home: boolean): string | null {
  if (!home) return null;
  const pie = pieLevel(s);
  const u = s.clubs.find(c => c.id === s.userClubId)!;
  u.budget = Math.round((u.budget - pie.cost) * 100) / 100;
  s.meters.fanMood = clamp(s.meters.fanMood + pie.mood);
  if (pie.q === 1 && hash01(`pie:${s.seed}:${absWeek(s.season, s.week)}`) < 0.15) {
    s.meters.fanMood = clamp(s.meters.fanMood - 4);
    return 'Pie scandal: three fans in the East Stand report the pie "looked back at them". Fan mood −4.';
  }
  return null;
}

// ---------- The tabloid front page ----------

export interface FrontPage { masthead: string; headline: string; standfirst: string; sidebar: string[] }

/** This week's back page of The Daily Hover, from your last result, form and gossip. */
export function frontPage(s: GameState): FrontPage {
  const adult = s.adultContent;
  const me = s.clubs.find(c => c.id === s.userClubId)!;
  const last = [...s.fixtures].filter(f => !f.comp && f.homeGoals !== undefined && (f.home === me.id || f.away === me.id)).sort((a, b) => b.week - a.week)[0];
  const pick = <T>(xs: readonly T[], k: string) => xs[Math.floor(hash01(`tab:${k}:${s.seed}:${absWeek(s.season, s.week)}`) * xs.length)]!;
  const surname = s.gaffer.name.split(' ').pop()!.toUpperCase();
  let headline = `${surname}'S BIG WEEK`;
  let standfirst = 'The new season of the Hyperleague is upon us, and the gaffer is giving nothing away.';
  if (last) {
    const home = last.home === me.id;
    const mine = home ? last.homeGoals! : last.awayGoals!, theirs = home ? last.awayGoals! : last.homeGoals!;
    const opp = s.clubs.find(c => c.id === (home ? last.away : last.home))?.name ?? 'them';
    if (mine - theirs >= 3) headline = pick([`${surname} RUNS RIOT`, 'GOAL-FEST', `${opp.toUpperCase()} HUMILIATED`], 'w3');
    else if (mine > theirs) headline = pick([`${surname} DOES IT AGAIN`, 'THREE POINTS, ZERO CHILL', 'GET IN!'], 'w');
    else if (mine === theirs) headline = pick(['STALEMATE', 'MEH', `${surname} SETTLES FOR A POINT`], 'd');
    else headline = s.lossStreak >= 3 ? pick([`${surname}: THE END IS NIGH`, 'CLOWN SHOW', 'SACK WATCH: DAY ONE'], 'l3') : pick([`${surname} FLOPS`, 'NIGHTMARE', `${opp.toUpperCase()} 1 ${surname} 0 (ROUGHLY)`], 'l');
    standfirst = `${me.name} ${mine}–${theirs} ${opp}. ${s.lossStreak >= 3 ? `That is ${s.lossStreak} defeats in a row and the Owner AI has started "updating its contacts".` : s.meters.fanMood >= 70 ? 'The fans are singing the gaffer\'s name, mostly in tune.' : 'The fans have Opinions, and they are posting all of them.'}`;
  }
  const sidebar: string[] = [];
  if (s.dark.heat >= 40) sidebar.push(adult ? 'EXCLUSIVE: Who is the man in the tracksuit seen leaving the ref\'s hotel?' : 'EXCLUSIVE: Questions over secret meetings at a motorway café.');
  if (s.dark.casinoNet <= -5) sidebar.push(`Gaffer spotted at Lucky Boot Casino. Again. Down £${Math.abs(s.dark.casinoNet).toFixed(1)}M, sources say.`);
  const diva = s.players.find(p => p.clubId === me.id && p.trait === 'Diva');
  if (diva) sidebar.push(adult ? `${diva.name} seen at 4am with a pop star and a traffic cone.` : `${diva.name} opens a hair salon for robot dogs.`);
  if (s.cup.alive.includes(me.id) && s.cup.round <= 5) sidebar.push('Cup fever: still in the Hyper Cuppa. The bookies are nervous.');
  if ((s.flags.pie ?? 3) <= 1) sidebar.push('PIE-GATE: fans demand answers over "grey mystery pie".');
  if (s.meters.boardTrust < 30) sidebar.push('Board meeting called. Owner AI "reviewing all options".');
  sidebar.push(pick(adult
    ? ['Mascot arrested after mascot derby. Again.', 'Striker\'s partner launches perfume called "Offside".', 'Ex-keeper reveals he "never liked footballs".']
    : ['Mascot apologises after mascot derby. Again.', 'Striker\'s partner launches a smoothie called "Offside".', 'Ex-keeper reveals he "never liked footballs".'], 'side'));
  return { masthead: 'THE DAILY HOVER', headline, standfirst, sidebar: sidebar.slice(0, 3) };
}

// ---------- Database editor ----------

/**
 * A database edit: club names, short names and colours, manager names, and
 * player names. Kept on the player's own device; the shipped game stays parody.
 */
export interface Database {
  clubs?: Record<string, { name?: string; short?: string; colour?: string }>;
  managers?: Record<string, string>;
  players?: Record<string, string>;
}

export function exportDatabase(s: GameState): Database {
  const clubs: NonNullable<Database['clubs']> = {};
  for (const c of s.clubs) clubs[c.id] = { name: c.name, short: c.short, colour: c.colour };
  const managers: Record<string, string> = {};
  for (const [id, m] of Object.entries(s.managers)) managers[id] = m.name;
  const players: Record<string, string> = {};
  for (const p of s.players.filter(x => x.clubId !== 'free')) players[p.id] = p.name;
  return { clubs, managers, players };
}

const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[<>]/g, '').trim().slice(0, max) : undefined);

/** Apply a database edit to a game. Unknown ids are skipped; returns what changed. */
export function applyDatabase(state: GameState, db: Database): { state: GameState; changed: number; skipped: number } {
  const s = clone(state);
  let changed = 0, skipped = 0;
  for (const [id, c] of Object.entries(db.clubs ?? {})) {
    const club = s.clubs.find(x => x.id === id);
    if (!club || typeof c !== 'object' || !c) { skipped++; continue; }
    const name = clean(c.name, 40), short = clean(c.short, 4), colour = typeof c.colour === 'string' && /^#[0-9a-fA-F]{6}$/.test(c.colour) ? c.colour : undefined;
    if (name && name !== club.name) { club.name = name; changed++; }
    if (short && short !== club.short) { club.short = short.toUpperCase(); changed++; }
    if (colour && colour !== club.colour) { club.colour = colour; changed++; }
  }
  for (const [id, n] of Object.entries(db.managers ?? {})) {
    const m = s.managers[id], name = clean(n, 40);
    if (!m || !name) { skipped++; continue; }
    if (name !== m.name) { m.name = name; changed++; }
  }
  for (const [id, n] of Object.entries(db.players ?? {})) {
    const p = s.players.find(x => x.id === id), name = clean(n, 40);
    if (!p || !name) { skipped++; continue; }
    if (name !== p.name) { p.name = name; changed++; }
  }
  if (changed) s.flags.customDb = 1;
  return { state: s, changed, skipped };
}

