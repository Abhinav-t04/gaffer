/**
 * The Galaxy Cup (v1.2): the continental competition. Last season's top four
 * in the Hyperleague join twelve clubs from across the galaxy. Four groups of
 * four (one game against each), then quarter-finals, semis and a final, all
 * midweek. Foreign squads are generated from a fixed seed when needed, so
 * they never bloat the save.
 */
import { FIRST, LAST, makePlayer } from './generate';
import { hash01 } from './hash';
import { quickResult, shootout } from './leagues';
import { Rng } from './rng';
import type { Fixture, GalaxyState, GameState, Player, Position, Tactic } from './types';
export type { GalaxyState };

export const GALAXY_NAME = 'Galaxy Cup';
export const GALAXY_CLUBS: { id: string; name: string; rep: number }[] = [
  { id: 'gx-rmd', name: 'Real Madrid-on-Sea', rep: 92 }, { id: 'gx-bar', name: 'Barcelonaut', rep: 91 },
  { id: 'gx-bay', name: 'Bayern Moonich', rep: 90 }, { id: 'gx-psg', name: 'Paris Saint-Germaine 2', rep: 87 },
  { id: 'gx-juv', name: 'Juventoos', rep: 85 }, { id: 'gx-int', name: 'Inter Galactica', rep: 85 },
  { id: 'gx-atm', name: 'Atletico Madroid', rep: 84 }, { id: 'gx-acm', name: 'AC Milano Orbit', rep: 83 },
  { id: 'gx-bvb', name: 'Borussia Dortmoon', rep: 83 }, { id: 'gx-ajx', name: 'Ajax Amsterdome', rep: 79 },
  { id: 'gx-ben', name: 'Benfica Nova', rep: 79 }, { id: 'gx-por', name: 'FC Porto Station', rep: 78 },
];
/** League week after which each round is played midweek. Rounds 1-3 are the groups. */
export const GALAXY_WEEKS: Record<number, number> = { 1: 4, 2: 10, 3: 16, 4: 23, 5: 30, 6: 37 };
export const GALAXY_ROUNDS = ['Group matchday 1', 'Group matchday 2', 'Group matchday 3', 'Quarter-final', 'Semi-final', 'Final'];
const PRIZE: Record<number, number> = { 1: 1, 2: 1, 3: 1, 4: 3, 5: 5, 6: 10 };

const SHAPE: Position[] = ['GK', 'GK', 'CB', 'CB', 'CB', 'CB', 'LB', 'RB', 'RB', 'LB', 'DM', 'CM', 'CM', 'CM', 'AM', 'AM', 'LW', 'LW', 'RW', 'RW', 'ST', 'ST'];
const cache = new Map<string, Player[]>();

export const isGalaxyClub = (id: string) => id.startsWith('gx-');

/** A foreign club's squad, the same every time for that club. */
export function galaxySquad(id: string): Player[] {
  const hit = cache.get(id);
  if (hit) return hit.map(p => ({ ...p, attrs: { ...p.attrs }, fitness: 100 }));
  const c = GALAXY_CLUBS.find(x => x.id === id);
  const rng = new Rng(Math.floor(hash01(`galaxy:${id}`) * 2 ** 31));
  const seen: Partial<Record<Position, number>> = {};
  const squad = SHAPE.map((pos, i) => {
    const depth = seen[pos] ?? 0; seen[pos] = depth + 1;
    return makePlayer(rng, `${id}-${i}`, id, pos, c?.rep ?? 80, `${rng.pick(FIRST)} ${rng.pick(LAST)}`, depth);
  });
  cache.set(id, squad);
  return squad.map(p => ({ ...p, attrs: { ...p.attrs } }));
}

export function galaxyTactic(id: string): Tactic {
  const h = hash01(`gtac:${id}`);
  return { formation: h < 0.4 ? '4-3-3' : h < 0.7 ? '4-2-3-1' : '4-4-2', mentality: 'Balanced', line: 'Normal', tempo: 'Normal', style: h < 0.33 ? 'Possession' : h < 0.66 ? 'Press' : 'Counter' };
}

export const galaxyClubName = (id: string) => GALAXY_CLUBS.find(c => c.id === id)?.name ?? id;

/** Draw the groups: each home club heads a group, three foreign clubs join it. */
export function startGalaxy(s: GameState, rng: Rng, qualifiers: string[]): void {
  const pot1 = qualifiers.slice(0, 4);
  const others = rng.shuffle(GALAXY_CLUBS.map(c => c.id));
  const groups = pot1.map((id, i) => [id, ...others.slice(i * 3, i * 3 + 3)]);
  s.galaxy = { season: s.season, groups, round: pot1.includes(s.userClubId) ? 1 : 1, userBest: pot1.includes(s.userClubId) ? 1 : 0 };
  for (const g of groups) {
    const [a, b, c, d] = g as [string, string, string, string];
    const add = (r: number, h: string, aw: string) => s.fixtures.push({ week: GALAXY_WEEKS[r]!, home: h, away: aw, comp: 'galaxy', round: r });
    add(1, a, b); add(1, c, d); add(2, c, a); add(2, b, d); add(3, a, d); add(3, b, c);
  }
}

export interface GroupRow { id: string; p: number; pts: number; gd: number; gf: number }

export function galaxyGroups(s: GameState): GroupRow[][] {
  const g = s.galaxy;
  if (!g) return [];
  return g.groups.map(ids => {
    const rows = new Map(ids.map(id => [id, { id, p: 0, pts: 0, gd: 0, gf: 0 }]));
    for (const f of s.fixtures) {
      if (f.comp !== 'galaxy' || (f.round ?? 9) > 3 || f.homeGoals === undefined || !rows.has(f.home)) continue;
      const h = rows.get(f.home)!, a = rows.get(f.away)!;
      h.p++; a.p++; h.gf += f.homeGoals; a.gf += f.awayGoals!; h.gd += f.homeGoals - f.awayGoals!; a.gd += f.awayGoals! - f.homeGoals;
      if (f.homeGoals > f.awayGoals!) h.pts += 3; else if (f.homeGoals < f.awayGoals!) a.pts += 3; else { h.pts++; a.pts++; }
    }
    return [...rows.values()].sort((x, y) => y.pts - x.pts || y.gd - x.gd || y.gf - x.gf || x.id.localeCompare(y.id));
  });
}

/** Strength for clubs that may be foreign: generated squads for galaxy clubs. */
function quick(rng: Rng, s: GameState, home: string, away: string, neutral: boolean): [number, number] {
  if (!isGalaxyClub(home) && !isGalaxyClub(away)) return quickResult(rng, s, home, away, neutral, true);
  // Put foreign squads in a scratch state so quickResult can rate them.
  const scratch = { ...s, players: [...s.players, ...(isGalaxyClub(home) ? galaxySquad(home) : []), ...(isGalaxyClub(away) ? galaxySquad(away) : [])],
    tactics: { ...s.tactics, ...(isGalaxyClub(home) ? { [home]: galaxyTactic(home) } : {}), ...(isGalaxyClub(away) ? { [away]: galaxyTactic(away) } : {}) },
    clubs: [...s.clubs, ...GALAXY_CLUBS.filter(c => c.id === home || c.id === away).map(c => ({ ...c, short: c.id.slice(3).toUpperCase(), colour: '#888888', budget: 0 }))] } as GameState;
  return quickResult(rng, scratch, home, away, neutral, true);
}

/** Play this week's Galaxy Cup games; `playUser` runs the user's game in full. */
export function playGalaxyWeek(s: GameState, rng: Rng, playUser: (f: Fixture) => [number, number]): { notes: string[]; userTie?: Fixture } {
  const g = s.galaxy;
  const notes: string[] = [];
  if (!g || g.round > 6) return { notes };
  const name = (id: string) => s.clubs.find(c => c.id === id)?.name ?? galaxyClubName(id);
  let userTie: Fixture | undefined;
  for (const f of s.fixtures.filter(x => x.comp === 'galaxy' && x.week === s.week && x.homeGoals === undefined)) {
    const isUser = f.home === s.userClubId || f.away === s.userClubId;
    const [h, a] = isUser ? playUser(f) : quick(rng, s, f.home, f.away, f.round === 6);
    f.homeGoals = h; f.awayGoals = a;
    if ((f.round ?? 1) >= 4) {
      if (h !== a) f.winner = h > a ? f.home : f.away;
      else { const [ph, pa] = shootout(rng, s, f.home, f.away); f.pens = `${ph}-${pa}`; f.winner = ph > pa ? f.home : f.away; }
    }
    // Prize money to home clubs only (foreign clubs have no budget here).
    const r = f.round ?? 1;
    const payee = r <= 3 ? (h > a ? f.home : h < a ? f.away : undefined) : f.winner;
    const club = payee ? s.clubs.find(c => c.id === payee) : undefined;
    if (club) club.budget = Math.round((club.budget + (PRIZE[r] ?? 0)) * 10) / 10;
    if (isUser) {
      userTie = f;
      const score = `${name(f.home)} ${h}–${a} ${name(f.away)}${f.pens ? ` (${f.pens} on penalties)` : ''}`;
      notes.push(`${GALAXY_NAME} ${GALAXY_ROUNDS[r - 1]}: ${score}.${r >= 4 ? (f.winner === s.userClubId ? (r === 6 ? ' GALAXY CHAMPIONS!' : ' Through!') : ' Out.') : ''}`);
      if (r >= 4) g.userBest = Math.max(g.userBest, f.winner === s.userClubId ? r + 1 : r);
    }
  }
  // Advance the competition once every game of the round is played.
  const round = g.round;
  const games = s.fixtures.filter(f => f.comp === 'galaxy' && f.round === round);
  if (games.length && games.every(f => f.homeGoals !== undefined)) {
    let next: string[][] = [];
    if (round === 3) {
      const tables = galaxyGroups(s);
      const w = tables.map(t => t[0]!.id), r2 = tables.map(t => t[1]!.id);
      next = [[w[0]!, r2[1]!], [w[1]!, r2[0]!], [w[2]!, r2[3]!], [w[3]!, r2[2]!]];
      const through = [...w, ...r2];
      if (g.userBest >= 1 && through.includes(s.userClubId)) g.userBest = Math.max(g.userBest, 4);
      else if (tables.some(t => t.some(x => x.id === s.userClubId))) notes.push(`${GALAXY_NAME}: out at the group stage.`);
    } else if (round >= 4 && round < 6) {
      const winners = games.map(f => f.winner!);
      for (let i = 0; i < winners.length; i += 2) next.push([winners[i]!, winners[i + 1]!]);
    } else if (round === 6) {
      g.winner = games[0]!.winner;
      g.round = 7;
      if (g.winner === s.userClubId) s.flags.galaxyWon = s.season;
      else notes.push(`${name(g.winner!)} win the ${GALAXY_NAME}.`);
      return { notes, ...(userTie ? { userTie } : {}) };
    }
    g.round = round + 1;
    for (const [h, a] of next) s.fixtures.push({ week: GALAXY_WEEKS[g.round]!, home: h!, away: a!, comp: 'galaxy', round: g.round });
    const mine = next.find(p => p.includes(s.userClubId));
    if (mine && round >= 3) notes.push(`${GALAXY_NAME} ${GALAXY_ROUNDS[g.round - 1]}: ${name(mine[0]!)} v ${name(mine[1]!)} (midweek after week ${GALAXY_WEEKS[g.round]}).`);
  }
  return { notes, ...(userTie ? { userTie } : {}) };
}
