/**
 * Squad systems (v1.1): backroom staff, the youth academy and mentors,
 * loans in and out, and set-piece takers.
 */
import { hash01 } from './hash';
import { overall, pickEleven } from './positions';
import { makePlayer } from './generate';
import { onSignKid } from './oddities';
import { Rng } from './rng';
import type { GameState, Player, Position, Prospect, SetPieces, StaffMember, StaffRole } from './types';

export const STAFF_ROLES: { id: StaffRole; name: string; does: string }[] = [
  { id: 'assistant', name: 'Assistant manager', does: 'Better pre-match advice; +0.3% edge per star above one.' },
  { id: 'coach', name: 'First-team coach', does: 'Players under 24 grow faster at season end.' },
  { id: 'physio', name: 'Physio', does: 'Injuries 10% shorter and +1.5 weekly recovery per star above one.' },
  { id: 'scout', name: 'Chief scout', does: 'Narrower rating ranges in the market and at academy intake.' },
  { id: 'analyst', name: 'Analyst', does: 'Reads the opponent’s style; +0.4% edge per star above one.' },
  { id: 'setpiece', name: 'Set-piece coach', does: 'Corners and free kicks 5% more dangerous per star above one.' },
];

const STAFF_FIRST = ['Gordon', 'Mags', 'Ronnie', 'Ingrid', 'Sully', 'Dot', 'Pep-bot', 'Big Ron', 'Marlene', 'Tosh', 'Yusuf', 'Clem'];
const STAFF_LAST = ['Clipboard', 'Whistleton', 'Conewright', 'Bibsworth', 'Iceback', 'Laptopp', 'Sprayman', 'Flipchart', 'Drillsby', 'Tracksuit'];

const money = (v: number) => Math.round(v * 10) / 10;
const clone = <T>(x: T): T => structuredClone(x);
const userClub = (s: GameState) => s.clubs.find(c => c.id === s.userClubId)!;

export const staffWage = (level: number) => 6 * level * level;
export const staffFee = (level: number) => money(level * level * 0.15);
export const staffLevel = (s: GameState, role: StaffRole) => s.staff?.[role]?.level ?? 1;

function staffName(seed: string): string {
  const h = (k: string) => hash01(`${k}:${seed}`);
  return `${STAFF_FIRST[Math.floor(h('f') * STAFF_FIRST.length)]} ${STAFF_LAST[Math.floor(h('l') * STAFF_LAST.length)]}`;
}

export function defaultStaff(seed: number): Record<StaffRole, StaffMember> {
  const out = {} as Record<StaffRole, StaffMember>;
  for (const r of STAFF_ROLES) out[r.id] = { name: staffName(`${seed}:${r.id}:start`), level: 1, wage: staffWage(1) };
  return out;
}

/** Old saves: one-star staff, no takers, no intake, no mentors. */
export function ensureSquad(s: GameState): void {
  s.staff ??= defaultStaff(s.seed);
  s.setPieces ??= {};
  s.academy ??= [];
  s.mentors ??= {};
}

/** Three candidates per role, refreshed each season: one at, one above, one well above your current level. */
export function staffCandidates(s: GameState, role: StaffRole): StaffMember[] {
  const cur = staffLevel(s, role);
  return [cur, cur + 1, cur + 2].filter(l => l <= 5).map(level => ({ name: staffName(`${s.seed}:${role}:${s.season}:${level}`), level, wage: staffWage(level) }));
}

/** Hire a candidate: signing fee now, the old staff member gets 8 weeks' wages as compensation. */
export function hireStaff(state: GameState, role: StaffRole, level: number): { state: GameState; message: string } {
  const s = clone(state);
  ensureSquad(s);
  const c = staffCandidates(s, role).find(x => x.level === level);
  if (!c) return { state, message: 'That candidate is not available.' };
  const old = s.staff[role];
  const comp = money((old.wage * 8) / 1000);
  const cost = money(staffFee(level) + comp);
  const u = userClub(s);
  if (u.budget < cost) return { state, message: `Not enough budget: £${cost}M needed.` };
  u.budget = money(u.budget - cost);
  s.staff[role] = c;
  const name = STAFF_ROLES.find(r => r.id === role)!.name;
  s.log.push(`Hired ${c.name} as ${name} (${level}★) for £${staffFee(level)}M. ${old.name} leaves with £${comp}M.`);
  return { state: s, message: `${c.name} is your new ${name.toLowerCase()}.` };
}

export function staffWeeklyWages(s: GameState): number {
  return Math.round(Object.values(s.staff ?? {}).reduce((a, m) => a + m.wage, 0)) / 1000;
}

/** Win-chance edge (percentage points) from the assistant and analyst. */
export function staffEdge(s: GameState): number {
  return 0.3 * (staffLevel(s, 'assistant') - 1) + 0.4 * (staffLevel(s, 'analyst') - 1);
}

// ---------- Advice ----------

export interface Advice {
  /** The assistant's estimate of your win chance, 0-100. */
  win: number;
  /** How far off it might be. */
  plusMinus: number;
  /** Opponent's style, if the analyst (3★+) has read it. */
  oppStyle?: string;
  line: string;
}

export function assistantAdvice(s: GameState, oppId: string, home: boolean): Advice {
  const str = (id: string) => {
    const xi = pickEleven(s.players.filter(p => p.clubId === id), s.tactics[id]?.formation ?? '4-4-2');
    return xi.length ? xi.reduce((a, x) => a + x.rating, 0) / xi.length : 40;
  };
  const r = str(s.userClubId) / str(oppId);
  const truth = 100 / (1 + Math.exp(-(Math.log(r) * 9 + (home ? 0.25 : -0.25))));
  const pm = [0, 20, 14, 9, 6, 3][staffLevel(s, 'assistant')] ?? 20;
  const noise = (hash01(`adv:${s.seed}:${s.season}:${s.week}`) - 0.5) * pm;
  const win = Math.round(Math.max(3, Math.min(95, truth * 0.8 + noise)));
  const oppStyle = staffLevel(s, 'analyst') >= 3 ? s.tactics[oppId]?.style : undefined;
  const counter: Record<string, string> = { Press: 'Counter', Possession: 'Press', Counter: 'Possession' };
  const line = win >= 55 ? 'We should win this. Do not get cocky.' : win >= 35 ? 'Tight one. Details will decide it.' : 'Honestly, gaffer? Park the bus and pray.';
  return { win, plusMinus: Math.round(pm / 2), ...(oppStyle ? { oppStyle } : {}), line: oppStyle ? `${line} They play ${oppStyle}: ${counter[oppStyle]} beats that.` : line };
}

// ---------- Set pieces ----------

export function setTakers(state: GameState, takers: SetPieces): GameState {
  const s = clone(state);
  ensureSquad(s);
  for (const [k, id] of Object.entries(takers) as [keyof SetPieces, string | undefined][]) {
    if (id === undefined || id === '') delete s.setPieces[k];
    else if (s.players.some(p => p.id === id && p.clubId === s.userClubId)) s.setPieces[k] = id;
  }
  return s;
}

// ---------- Youth academy ----------

export const INTAKE_WEEK = 30;
const INTAKE_POS: Position[] = ['GK', 'CB', 'LB', 'RB', 'DM', 'CM', 'AM', 'LW', 'RW', 'ST'];

/** Intake day: 5 prospects aged 16-17. Your youth stat and coach lift quality; your scout narrows the potential range. */
export function runIntake(s: GameState, rng: Rng): Prospect[] {
  ensureSquad(s);
  const youth = s.gaffer.stats.youth;
  const coach = staffLevel(s, 'coach');
  const academyLvl = s.facilities?.levels.academy ?? 2;
  const rep = userClub(s).rep + (academyLvl - 2) * 3;
  let n = s.players.reduce((m, p) => Math.max(m, Number(p.id.slice(1)) || 0), 0);
  const out: Prospect[] = [];
  for (let i = 0; i < 5; i++) {
    const pos = rng.pick(INTAKE_POS);
    const p = makePlayer(rng, `p${++n}`, s.userClubId, pos, rep - 22 + (youth - 50) * 0.15, '', 2);
    p.name = `${rng.pick(['Tyler', 'Jaden', 'Kai', 'Ollie', 'Rio', 'Zac', 'Mason', 'Ezra', 'Remy', 'Theo', 'Nico', 'Kofi'])} ${rng.pick(['Youngblood', 'Freshlegs', 'Prospect', 'Kidd', 'Cubb', 'Sproutley', 'Bootcamp', 'Newboots'])}`;
    p.age = rng.int(16, 17);
    p.trait = rng.chance(0.15 + (youth - 50) / 400 + (coach - 1) * 0.03) ? 'Wonderkid' : p.trait === 'Veteran' ? 'None' : p.trait;
    const ovr = overall(p);
    p.potential = Math.min(99, Math.round(ovr + rng.int(10, 26) + (p.trait === 'Wonderkid' ? 10 : 0) + (youth - 50) * 0.1 + (academyLvl - 2) * 2));
    p.wage = 2; p.contractYears = 3; p.academy = true; p.morale = 75;
    const err = Math.max(2, 14 - (staffLevel(s, 'scout') - 1) * 3 - Math.round((youth - 50) / 10));
    const shift = Math.round((rng.next() - 0.5) * err);
    out.push({ player: p, potLow: Math.max(ovr, p.potential + shift - err), potHigh: Math.min(99, p.potential + shift + err) });
  }
  s.academy = out;
  return out;
}

/** Sign a prospect from this season's intake to the first-team squad. */
export function signProspect(state: GameState, playerId: string): { state: GameState; message: string } {
  const s = clone(state);
  ensureSquad(s);
  const i = s.academy.findIndex(x => x.player.id === playerId);
  if (i < 0) return { state, message: 'That prospect is no longer available.' };
  if (s.players.filter(p => p.clubId === s.userClubId).length >= 28) return { state, message: 'Squad is full (28). Release or loan someone first.' };
  const pr = s.academy.splice(i, 1)[0]!;
  s.players.push(pr.player);
  s.log.push(`Academy graduate ${pr.player.name} (${pr.player.pos}, 16-17) signs his first contract.`);
  const kid = onSignKid(s, pr.player.id);
  return { state: s, message: kid ?? `${pr.player.name} joins the first team.` };
}

/** Pair a veteran (31+ or the Veteran trait) with a player 21 or under. One mentee per veteran. */
export function setMentor(state: GameState, youngId: string, veteranId: string | null): { state: GameState; message: string } {
  const s = clone(state);
  ensureSquad(s);
  const young = s.players.find(p => p.id === youngId && p.clubId === s.userClubId);
  if (!young || young.age > 21) return { state, message: 'Mentees must be 21 or under.' };
  if (veteranId === null) { delete s.mentors[youngId]; return { state: s, message: `${young.name} no longer has a mentor.` }; }
  const vet = s.players.find(p => p.id === veteranId && p.clubId === s.userClubId);
  if (!vet || (vet.age < 31 && vet.trait !== 'Veteran')) return { state, message: 'Mentors must be 31+ or have the Veteran trait.' };
  for (const [k, v] of Object.entries(s.mentors)) if (v === veteranId) delete s.mentors[k];
  s.mentors[youngId] = veteranId;
  return { state: s, message: `${vet.name} will mentor ${young.name}.` };
}

/** Extra season-end growth for one of your players: coach, youth stat, mentor and loan minutes. */
export function growthBonus(s: GameState, p: Player): number {
  if (p.age > 24) return 0;
  let b = 0.5 * (staffLevel(s, 'coach') - 1) + Math.max(0, s.gaffer.stats.youth - 50) / 25 + 0.4 * ((s.facilities?.levels.training ?? 2) - 2);
  const mentor = s.mentors?.[p.id];
  if (mentor && s.players.some(x => x.id === mentor && x.clubId === s.userClubId)) b += 2;
  if (p.loan && p.loan.from === s.userClubId) b += 2;
  return b;
}

// ---------- Loans ----------

const userSquad = (s: GameState) => s.players.filter(p => p.clubId === s.userClubId);

/** Clubs that will take a youngster on loan: the Second Division, or the bottom of the top tier. */
export function loanHosts(s: GameState): string[] {
  return s.clubs.filter(c => c.id !== s.userClubId && (c.tier === 2 || c.rep <= 66)).map(c => c.id);
}

/** Loan a player 23 or under out for the rest of the season. The host pays his wages; he comes back better. */
export function loanOut(state: GameState, playerId: string, windowOpen: boolean): { state: GameState; message: string } {
  if (!windowOpen) return { state, message: 'Loans only happen while the transfer window is open.' };
  const s = clone(state);
  const p = s.players.find(x => x.id === playerId && x.clubId === s.userClubId);
  if (!p) return { state, message: 'Not your player.' };
  if (p.loan) return { state, message: `${p.name} is already on loan here.` };
  if (p.age > 23) return { state, message: 'Only players 23 or under go out on loan.' };
  if (userSquad(s).length <= 16) return { state, message: 'Squad too small (16 minimum).' };
  const hosts = loanHosts(s);
  const host = hosts[Math.floor(hash01(`loan:${p.id}:${s.season}`) * hosts.length)]!;
  p.loan = { from: s.userClubId, to: host, season: s.season };
  p.clubId = host;
  delete s.mentors[p.id];
  const name = s.clubs.find(c => c.id === host)!.name;
  s.log.push(`${p.name} goes on loan to ${name} until the end of the season.`);
  return { state: s, message: `${p.name} joins ${name} on loan. Recall him in any window.` };
}

/** Recall a player you loaned out (only in a window). */
export function recallLoan(state: GameState, playerId: string, windowOpen: boolean): { state: GameState; message: string } {
  if (!windowOpen) return { state, message: 'Recalls only happen while the transfer window is open.' };
  const s = clone(state);
  const p = s.players.find(x => x.id === playerId && x.loan?.from === s.userClubId);
  if (!p) return { state, message: 'He is not out on loan.' };
  p.clubId = s.userClubId;
  delete p.loan;
  s.log.push(`${p.name} recalled from loan.`);
  return { state: s, message: `${p.name} is back.` };
}

/** Loan fee: 8% of value. You pay his full wage while he is with you. */
export const loanFee = (value: number) => Math.max(0.1, money(value * 0.08));

/** Players other clubs would lend you: squad players outside their best eleven, not already on loan. */
export function loanTargets(s: GameState): Player[] {
  const out: Player[] = [];
  for (const c of s.clubs) {
    if (c.id === s.userClubId) continue;
    const squad = s.players.filter(p => p.clubId === c.id && !p.loan && p.injuredWeeks === 0);
    const xi = new Set(pickEleven(squad, s.tactics[c.id]?.formation ?? '4-4-2').map(x => x.player.id));
    out.push(...squad.filter(p => !xi.has(p.id)));
  }
  return out.sort((a, b) => overall(b) - overall(a));
}

export function loanIn(state: GameState, playerId: string, value: number, windowOpen: boolean): { state: GameState; message: string } {
  if (!windowOpen) return { state, message: 'Loans only happen while the transfer window is open.' };
  const s = clone(state);
  const p = s.players.find(x => x.id === playerId);
  if (!p || p.loan || p.clubId === s.userClubId) return { state, message: 'Not available on loan.' };
  if (!loanTargets(s).some(x => x.id === p.id)) return { state, message: 'His club wants him in the team. Not available on loan.' };
  if (userSquad(s).length >= 28) return { state, message: 'Squad is full (28).' };
  const fee = loanFee(value);
  const u = userClub(s);
  if (u.budget < fee) return { state, message: `Not enough budget: £${fee}M.` };
  const from = s.clubs.find(c => c.id === p.clubId)!;
  u.budget = money(u.budget - fee);
  from.budget = money(from.budget + fee);
  p.loan = { from: from.id, to: s.userClubId, season: s.season };
  p.clubId = s.userClubId;
  s.log.push(`${p.name} arrives on loan from ${from.name} (£${fee}M) until the end of the season.`);
  return { state: s, message: `${p.name} joins on loan for £${fee}M.` };
}

/** Season end: every loan ends and players go home. */
export function endLoans(s: GameState): string[] {
  const back: string[] = [];
  for (const p of s.players) {
    if (!p.loan) continue;
    p.clubId = p.loan.from;
    if (p.loan.from === s.userClubId) back.push(p.name);
    delete p.loan;
  }
  return back;
}

/** The parent club wants their player back (January, 20% a window for a loanee in your XI). */
export function parentRecalls(s: GameState, rng: Rng): string[] {
  const out: string[] = [];
  if (s.week !== 19) return out;
  for (const p of s.players.filter(x => x.loan && x.loan.to === s.userClubId)) {
    if (rng.chance(0.2)) {
      p.clubId = p.loan!.from;
      const from = s.clubs.find(c => c.id === p.loan!.from)?.name ?? 'his club';
      delete p.loan;
      out.push(`${from} activate the recall clause: ${p.name} goes back.`);
    }
  }
  return out;
}

/** Academy intake week and parent recalls; called once a week before decisions are drawn. */
export function squadWeek(s: GameState, rng: Rng): string[] {
  ensureSquad(s);
  const notes = parentRecalls(s, rng);
  if (s.week === INTAKE_WEEK) {
    const kids = runIntake(s, rng);
    const best = [...kids].sort((a, b) => b.potHigh - a.potHigh)[0]!;
    notes.push(`Academy intake day: ${kids.length} prospects are waiting in Squad → Academy. The staff are excited about ${best.player.name} (potential ${best.potLow}–${best.potHigh}).`);
  }
  return notes;
}

