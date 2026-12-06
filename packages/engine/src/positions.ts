import type { Attributes, FormationName, Group, Player, Position } from './types';

export const GROUP: Record<Position, Group> = {
  GK: 'G', CB: 'D', LB: 'F', RB: 'F', LWB: 'F', RWB: 'F',
  DM: 'M', CM: 'M', AM: 'A', LM: 'W', RM: 'W', LW: 'W', RW: 'W', ST: 'S',
};

/** Groups a player can cover reasonably well. */
const NEAR: Record<Group, readonly Group[]> = {
  G: [], D: ['M', 'F'], F: ['D', 'W'], M: ['A', 'D'], A: ['M', 'S', 'W'], W: ['F', 'A', 'S'], S: ['A', 'W'],
};

/** Position fit (bible: 100% natural, 94% same group, 84% neighbouring, 66% out of position). */
export function positionFit(natural: Position, slot: Position): number {
  if (natural === slot) return 1;
  const a = GROUP[natural], b = GROUP[slot];
  if (a === 'G' || b === 'G') return 0.3;
  if (a === b) return 0.94;
  return NEAR[a].includes(b) ? 0.84 : 0.66;
}

const WEIGHTS: Record<Group, Attributes> = {
  G: { att: 0, def: 0.45, pac: 0.1, tec: 0.1, men: 0.35 },
  D: { att: 0, def: 0.5, pac: 0.2, tec: 0.1, men: 0.2 },
  F: { att: 0.05, def: 0.35, pac: 0.35, tec: 0.15, men: 0.1 },
  M: { att: 0.15, def: 0.2, pac: 0.1, tec: 0.35, men: 0.2 },
  A: { att: 0.35, def: 0, pac: 0.15, tec: 0.35, men: 0.15 },
  W: { att: 0.3, def: 0, pac: 0.35, tec: 0.3, men: 0.05 },
  S: { att: 0.55, def: 0, pac: 0.2, tec: 0.15, men: 0.1 },
};

/** Overall rating of a player's attributes judged as a given position. */
export function ratingAs(attrs: Attributes, pos: Position): number {
  const w = WEIGHTS[GROUP[pos]];
  return attrs.att * w.att + attrs.def * w.def + attrs.pac * w.pac + attrs.tec * w.tec + attrs.men * w.men;
}

export function overall(p: Player): number {
  return Math.round(ratingAs(p.attrs, p.pos));
}

/** How much each slot group feeds defence, midfield and attack. */
export const UNIT_WEIGHTS: Record<Group, { def: number; mid: number; att: number }> = {
  G: { def: 1.5, mid: 0, att: 0 },
  D: { def: 1, mid: 0.1, att: 0 },
  F: { def: 0.7, mid: 0.3, att: 0.1 },
  M: { def: 0.35, mid: 1, att: 0.15 },
  A: { def: 0, mid: 0.7, att: 0.6 },
  W: { def: 0.05, mid: 0.4, att: 0.8 },
  S: { def: 0, mid: 0.15, att: 1.2 },
};

export interface Slot { pos: Position; x: number; y: number }

export const FORMATIONS: Record<FormationName, Slot[]> = {
  '4-3-3': [
    { pos: 'GK', x: 50, y: 92 }, { pos: 'LB', x: 14, y: 72 }, { pos: 'CB', x: 37, y: 78 }, { pos: 'CB', x: 63, y: 78 },
    { pos: 'RB', x: 86, y: 72 }, { pos: 'CM', x: 28, y: 50 }, { pos: 'CM', x: 50, y: 56 }, { pos: 'CM', x: 72, y: 50 },
    { pos: 'LW', x: 16, y: 24 }, { pos: 'ST', x: 50, y: 14 }, { pos: 'RW', x: 84, y: 24 },
  ],
  '4-4-2': [
    { pos: 'GK', x: 50, y: 92 }, { pos: 'LB', x: 14, y: 72 }, { pos: 'CB', x: 37, y: 78 }, { pos: 'CB', x: 63, y: 78 },
    { pos: 'RB', x: 86, y: 72 }, { pos: 'LM', x: 14, y: 46 }, { pos: 'CM', x: 38, y: 52 }, { pos: 'CM', x: 62, y: 52 },
    { pos: 'RM', x: 86, y: 46 }, { pos: 'ST', x: 38, y: 16 }, { pos: 'ST', x: 62, y: 16 },
  ],
  '3-5-2': [
    { pos: 'GK', x: 50, y: 92 }, { pos: 'CB', x: 28, y: 77 }, { pos: 'CB', x: 50, y: 80 }, { pos: 'CB', x: 72, y: 77 },
    { pos: 'LWB', x: 10, y: 50 }, { pos: 'CM', x: 32, y: 54 }, { pos: 'AM', x: 50, y: 38 }, { pos: 'CM', x: 68, y: 54 },
    { pos: 'RWB', x: 90, y: 50 }, { pos: 'ST', x: 38, y: 16 }, { pos: 'ST', x: 62, y: 16 },
  ],
  '4-2-3-1': [
    { pos: 'GK', x: 50, y: 92 }, { pos: 'LB', x: 14, y: 72 }, { pos: 'CB', x: 37, y: 78 }, { pos: 'CB', x: 63, y: 78 },
    { pos: 'RB', x: 86, y: 72 }, { pos: 'DM', x: 36, y: 60 }, { pos: 'DM', x: 64, y: 60 }, { pos: 'LW', x: 16, y: 32 },
    { pos: 'AM', x: 50, y: 36 }, { pos: 'RW', x: 84, y: 32 }, { pos: 'ST', x: 50, y: 14 },
  ],
  '5-3-2': [
    { pos: 'GK', x: 50, y: 92 }, { pos: 'LWB', x: 10, y: 62 }, { pos: 'CB', x: 30, y: 78 }, { pos: 'CB', x: 50, y: 80 },
    { pos: 'CB', x: 70, y: 78 }, { pos: 'RWB', x: 90, y: 62 }, { pos: 'CM', x: 28, y: 48 }, { pos: 'CM', x: 50, y: 52 },
    { pos: 'CM', x: 72, y: 48 }, { pos: 'ST', x: 38, y: 16 }, { pos: 'ST', x: 62, y: 16 },
  ],
};

export interface Selection { slot: Slot; player: Player; fit: number; rating: number }

/** Effective rating in a slot: ability x fit x fitness x morale. */
export function slotRating(p: Player, slot: Position): number {
  const fit = positionFit(p.pos, slot);
  const fitness = p.fitness >= 50 ? 1 : 1 - (50 - p.fitness) * 0.01;
  const morale = 0.95 + (p.morale / 100) * 0.1;
  return ratingAs(p.attrs, slot) * fit * fitness * morale;
}

/**
 * Pick an XI for a formation: fill the hardest slots first with the best
 * available fit, so a natural right-back is not wasted at centre-back.
 */
export function pickEleven(squad: Player[], formation: FormationName): Selection[] {
  const available = squad.filter(p => p.injuredWeeks === 0 && p.suspendedWeeks === 0);
  const slots = FORMATIONS[formation];
  const order = slots
    .map((s, i) => ({ s, i, naturals: available.filter(p => p.pos === s.pos).length }))
    .sort((a, b) => a.naturals - b.naturals);
  const used = new Set<string>();
  const out: (Selection | undefined)[] = new Array(slots.length);
  for (const { s, i } of order) {
    let best: Player | undefined;
    let bestR = -1;
    for (const p of available) {
      if (used.has(p.id)) continue;
      const r = slotRating(p, s.pos);
      if (r > bestR) { bestR = r; best = p; }
    }
    if (!best) continue;
    used.add(best.id);
    out[i] = { slot: s, player: best, fit: positionFit(best.pos, s.pos), rating: bestR };
  }
  return out.filter((x): x is Selection => x !== undefined);
}

export interface Units { def: number; mid: number; att: number }

/**
 * Weighted unit ratings. Divides by the full formation's weights, so a team
 * down to ten men (red card, no subs left) is weaker in the units it lost.
 */
export function unitStrength(xi: Selection[], formation: FormationName): Units {
  const sum = { def: 0, mid: 0, att: 0 };
  for (const s of xi) {
    const u = UNIT_WEIGHTS[GROUP[s.slot.pos]];
    sum.def += s.rating * u.def;
    sum.mid += s.rating * u.mid;
    sum.att += s.rating * u.att;
  }
  const full = { def: 0, mid: 0, att: 0 };
  for (const s of FORMATIONS[formation]) {
    const u = UNIT_WEIGHTS[GROUP[s.pos]];
    full.def += u.def; full.mid += u.mid; full.att += u.att;
  }
  return { def: sum.def / full.def, mid: sum.mid / full.mid, att: sum.att / full.att };
}
