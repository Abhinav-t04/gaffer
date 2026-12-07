/**
 * Two tiers and the Hyper Cuppa (v1.1).
 *
 * The user's tier is played with the full match engine. The other tier and
 * cup ties without the user use a quick Poisson result from team strength,
 * so a second league costs almost nothing per week.
 */
import { CLUBS, CLUBS2, generateLeague } from './generate';
import { pickEleven } from './positions';
import { Rng } from './rng';
import type { Club, CupState, Fixture, GameState } from './types';

export const CUP_NAME = 'Hyper Cuppa';
/** League week after which each cup round is played midweek. Replays go one week later. */
export const CUP_WEEKS: Record<number, number> = { 1: 6, 2: 12, 3: 20, 4: 28, 5: 36 };
export const CUP_ROUNDS = ['Round of 32', 'Round of 16', 'Quarter-final', 'Semi-final', 'Final'] as const;
/** Prize money (£M) for winning each round. */
const CUP_PRIZE: Record<number, number> = { 1: 0.5, 2: 1, 3: 2, 4: 3, 5: 6 };
/** Rounds that get a replay when level; later rounds go straight to penalties. */
const REPLAY_ROUNDS = 2;
export const UP_DOWN = 3;

const money = (v: number) => Math.round(v * 10) / 10;

export const tierOf = (s: GameState, id: string): 1 | 2 => s.clubs.find(c => c.id === id)?.tier ?? 1;
export const userTier = (s: GameState): 1 | 2 => tierOf(s, s.userClubId);
export const tierClubs = (s: GameState, tier: 1 | 2): Club[] => s.clubs.filter(c => (c.tier ?? 1) === tier);
export const tierName = (tier: 1 | 2) => (tier === 1 ? 'Hyperleague' : 'Second Division');
export const roundName = (r: number) => CUP_ROUNDS[r - 1] ?? 'Cup';

export function emptyCup(): CupState {
  return { alive: [], round: 1, userBest: 0 };
}

/** Average effective rating of a club's best eleven. */
export function strength(s: GameState, clubId: string): number {
  const squad = s.players.filter(p => p.clubId === clubId);
  const xi = pickEleven(squad, s.tactics[clubId]?.formation ?? '4-4-2');
  return xi.length ? xi.reduce((a, x) => a + x.rating, 0) / xi.length : 40;
}

function poisson(rng: Rng, lambda: number): number {
  const l = Math.exp(-lambda);
  let k = 0, p = 1;
  do { k++; p *= rng.next(); } while (p > l && k < 12);
  return k - 1;
}

/** Giant-killing: the lower-reputation side in a cup tie gets up to +8% strength. */
export function cupUnderdogBoost(s: GameState, a: string, b: string): { id: string; boost: number } | null {
  const ra = s.clubs.find(c => c.id === a)?.rep ?? 60, rb = s.clubs.find(c => c.id === b)?.rep ?? 60;
  if (ra === rb) return null;
  return { id: ra < rb ? a : b, boost: Math.min(0.08, Math.abs(ra - rb) * 0.004) };
}

/** A background result: about 2.7 goals a match, 44/26/30 home/draw/away between equal sides. */
export function quickResult(rng: Rng, s: GameState, home: string, away: string, neutral = false, cup = false): [number, number] {
  let sh = strength(s, home), sa = strength(s, away);
  if (cup) {
    const u = cupUnderdogBoost(s, home, away);
    if (u) { if (u.id === home) sh *= 1 + u.boost; else sa *= 1 + u.boost; }
  }
  const r = sh / sa;
  return [poisson(rng, (neutral ? 1.33 : 1.5) * Math.pow(r, 2.4)), poisson(rng, (neutral ? 1.33 : 1.15) * Math.pow(1 / r, 2.4))];
}

/** Penalty shoot-out: best of five, then sudden death. Returns [home, away]. */
export function shootout(rng: Rng, s: GameState, home: string, away: string): [number, number] {
  const skill = (id: string) => {
    const xi = pickEleven(s.players.filter(p => p.clubId === id), s.tactics[id]?.formation ?? '4-4-2');
    const takers = xi.map(x => x.player).sort((a, b) => b.attrs.tec + b.attrs.men - a.attrs.tec - a.attrs.men);
    return (n: number) => { const p = takers[n % Math.max(1, takers.length)]; return 0.68 + ((p ? (p.attrs.tec + p.attrs.men) / 2 : 60) - 60) * 0.004; };
  };
  const hs = skill(home), as = skill(away);
  let h = 0, a = 0;
  for (let i = 0; i < 5; i++) {
    if (rng.chance(hs(i))) h++;
    if (h > a + (5 - i)) break;
    if (rng.chance(as(i))) a++;
    if (a > h + (4 - i) || h > a + (4 - i)) break;
  }
  for (let i = 5; h === a && i < 40; i++) {
    const x = rng.chance(hs(i)), y = rng.chance(as(i));
    if (x) h++; if (y) a++;
  }
  if (h === a) h++;
  return [h, a];
}

/** Draw a round: pair the survivors at random, first out of the hat at home. */
export function drawRound(s: GameState, rng: Rng, round: number): Fixture[] {
  const ids = rng.shuffle([...s.cup.alive]);
  const out: Fixture[] = [];
  for (let i = 0; i + 1 < ids.length; i += 2) out.push({ week: CUP_WEEKS[round]!, home: ids[i]!, away: ids[i + 1]!, comp: 'cup', round });
  s.fixtures.push(...out);
  return out;
}

/** Season start: 32 entrants (the top tier plus the 12 best of the second, always including you), round 1 drawn. */
export function startCup(s: GameState, rng: Rng): void {
  const t1 = tierClubs(s, 1).map(c => c.id);
  const t2 = tierClubs(s, 2).sort((a, b) => b.rep - a.rep).map(c => c.id);
  const entrants = [...t1, ...t2.slice(0, 12)];
  if (!entrants.includes(s.userClubId)) entrants[entrants.length - 1] = s.userClubId;
  s.cup = { alive: entrants, round: 1, userBest: 0 };
  drawRound(s, rng, 1);
}

export interface CupWeekOutcome {
  /** Notes for the user's week report. */
  notes: string[];
  /** The user's tie this week, if any (already played by the caller). */
  userTie?: Fixture;
}

/**
 * Resolve this week's cup ties after the league round. `playUser` plays the
 * user's tie with the full engine and returns [home, away] goals.
 */
export function playCupWeek(s: GameState, rng: Rng, playUser: (f: Fixture) => [number, number]): CupWeekOutcome {
  const notes: string[] = [];
  const name = (id: string) => s.clubs.find(c => c.id === id)?.name ?? id;
  const ties = s.fixtures.filter(f => f.comp === 'cup' && f.week === s.week && f.homeGoals === undefined);
  let userTie: Fixture | undefined;
  for (const f of ties) {
    const isUser = f.home === s.userClubId || f.away === s.userClubId;
    const neutral = f.round === 5;
    const [h, a] = isUser ? playUser(f) : quickResult(rng, s, f.home, f.away, neutral, true);
    f.homeGoals = h; f.awayGoals = a;
    if (h !== a) f.winner = h > a ? f.home : f.away;
    else if (!f.replay && (f.round ?? 1) <= REPLAY_ROUNDS) {
      s.fixtures.push({ week: s.week + 1, home: f.away, away: f.home, comp: 'cup', round: f.round, replay: true });
    } else {
      const [ph, pa] = shootout(rng, s, f.home, f.away);
      f.pens = `${ph}-${pa}`;
      f.winner = ph > pa ? f.home : f.away;
    }
    if (isUser) userTie = f;
    if (f.winner) {
      const prize = CUP_PRIZE[f.round ?? 1] ?? 0;
      const w = s.clubs.find(c => c.id === f.winner);
      if (w) w.budget = money(w.budget + prize);
      if (isUser) {
        const won = f.winner === s.userClubId;
        s.cup.userBest = Math.max(s.cup.userBest, won ? (f.round ?? 1) + 1 : (f.round ?? 1));
        const score = `${name(f.home)} ${h}–${a} ${name(f.away)}${f.pens ? ` (${f.pens} on penalties)` : ''}`;
        notes.push(`${CUP_NAME} ${roundName(f.round ?? 1)}${f.replay ? ' replay' : ''}: ${score}. ${won ? (f.round === 5 ? 'CUP WINNERS!' : `Through. £${prize}M prize money.`) : 'Knocked out.'}`);
      }
    } else if (isUser) {
      notes.push(`${CUP_NAME} ${roundName(f.round ?? 1)}: ${name(f.home)} ${h}–${a} ${name(f.away)}. Replay next week.`);
    }
  }
  // When every tie of the round is settled (first match or its replay), the survivors go into the next draw.
  const round = s.cup.round;
  const firsts = s.fixtures.filter(f => f.comp === 'cup' && f.round === round && !f.replay);
  const settledBy = (f: Fixture) => f.winner ?? s.fixtures.find(r => r.comp === 'cup' && r.replay && r.round === round && r.home === f.away && r.away === f.home)?.winner;
  if (round <= 5 && firsts.length && firsts.every(settledBy)) {
    const winners = firsts.map(f => settledBy(f)!);
    s.cup.alive = winners;
    if (round === 5) {
      s.cup.winner = winners[0];
      s.cup.round = 6;
      if (s.cup.winner !== s.userClubId) notes.push(`${name(s.cup.winner!)} win the ${CUP_NAME}.`);
    } else {
      s.cup.round = round + 1;
      const drawn = drawRound(s, rng, round + 1);
      const mine = drawn.find(f => f.home === s.userClubId || f.away === s.userClubId);
      if (mine) notes.push(`${CUP_NAME} ${roundName(round + 1)} draw: ${name(mine.home)} v ${name(mine.away)} (midweek after week ${mine.week}).`);
    }
  }
  return { notes, ...(userTie ? { userTie } : {}) };
}

/** Clubs going up and down at the end of the season, from final tables. */
export function movers(t1: { clubId: string }[], t2: { clubId: string }[]): { down: string[]; up: string[] } {
  return { down: t1.slice(-UP_DOWN).map(r => r.clubId), up: t2.slice(0, UP_DOWN).map(r => r.clubId) };
}

/** Old saves: add the Second Division (squads, managers come from ensureStory) and a cup from next season. */
export function ensureLeagues(s: GameState): void {
  if (!s.clubs.some(c => c.tier === 2)) {
    for (const c of s.clubs) c.tier ??= 1;
    const rng = new Rng((s.seed ^ 0x2d1e) >>> 0);
    const n = s.players.reduce((m, p) => Math.max(m, Number(p.id.slice(1)) || 0), 0);
    const used = new Set(s.players.map(p => p.name));
    const extra = generateLeague(rng, 0, s.userClubId, CLUBS2, n, used);
    s.clubs.push(...extra.clubs);
    s.players.push(...extra.players);
    // Second Division fixtures for this season; weeks already played get quick results.
    const ids = rng.shuffle(CLUBS2.map(c => c.id));
    const fx: Fixture[] = [];
    const m = ids.length;
    for (let r = 0; r < m - 1; r++) {
      for (let i = 0; i < m / 2; i++) {
        const a = ids[i]!, b = ids[m - 1 - i]!;
        fx.push(r % 2 === 0 ? { week: r + 1, home: a, away: b } : { week: r + 1, home: b, away: a });
        fx.push(r % 2 === 0 ? { week: r + m, home: b, away: a } : { week: r + m, home: a, away: b });
      }
      ids.splice(1, 0, ids.pop()!);
    }
    for (const f of fx) if (f.week < s.week) [f.homeGoals, f.awayGoals] = quickResult(rng, s, f.home, f.away);
    s.fixtures.push(...fx);
  }
  for (const c of s.clubs) c.tier ??= CLUBS.some(x => x.id === c.id) ? 1 : 2;
  // No cup in a season that began before v1.1: it starts next season.
  s.cup ??= { alive: [], round: 6, userBest: 0 };
}
