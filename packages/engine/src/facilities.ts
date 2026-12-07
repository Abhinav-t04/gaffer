/**
 * Stadium and facilities, and ownership (v1.2).
 *
 * Four facilities, 1-5 each, built over weeks: the stadium (gate money), the
 * training ground (recovery and growth), the medical centre (shorter
 * injuries) and the academy (better intakes). One project at a time.
 *
 * Owners change hands without asking you. Each type brings money and a
 * different amount of patience.
 */
import type { Rng } from './rng';
import type { Facility, GameState, OwnerType } from './types';

const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
const money = (v: number) => Math.round(v * 100) / 100;

export const FACILITIES: { id: Facility; name: string; does: string; weeks: number }[] = [
  { id: 'stadium', name: 'Stadium', does: 'Bigger crowds: gate money ×0.8 at level 1 up to ×1.2 at level 5. Building work costs 15% of gate.', weeks: 12 },
  { id: 'training', name: 'Training ground', does: '+1.5 weekly recovery and +0.4 youth growth per level above 2.', weeks: 8 },
  { id: 'medical', name: 'Medical centre', does: 'Injuries 8% shorter per level above 2.', weeks: 6 },
  { id: 'academy', name: 'Academy', does: 'Better intake quality and potential per level above 2.', weeks: 8 },
];

export const facilityLevel = (s: GameState, f: Facility) => s.facilities?.levels?.[f] ?? (f === 'stadium' ? 3 : 2);
export const upgradeCost = (level: number) => money(level * level * 4);
/** Weekly upkeep, £M: bigger facilities cost more to run. */
export const upkeep = (s: GameState) => money(FACILITIES.reduce((a, f) => a + facilityLevel(s, f.id), 0) * 0.004);

export function defaultFacilities(): GameState['facilities'] {
  return { levels: { stadium: 3, training: 2, medical: 2, academy: 2 }, build: null };
}

/** Start building the next level. Pays now; finishes after the facility's build time. */
export function startUpgrade(state: GameState, f: Facility): { state: GameState; message: string } {
  const s = structuredClone(state);
  s.facilities ??= defaultFacilities();
  if (s.facilities.build) return { state, message: 'One project at a time. The builders are already busy.' };
  const lvl = facilityLevel(s, f);
  if (lvl >= 5) return { state, message: 'Already the best in the galaxy.' };
  const cost = upgradeCost(lvl);
  const u = s.clubs.find(c => c.id === s.userClubId)!;
  if (u.budget < cost) return { state, message: `Not enough budget: £${cost}M needed.` };
  u.budget = money(u.budget - cost);
  const def = FACILITIES.find(x => x.id === f)!;
  s.facilities.build = { facility: f, weeksLeft: def.weeks };
  s.log.push(`Work starts on the ${def.name.toLowerCase()} (level ${lvl + 1}): £${cost}M, ${def.weeks} weeks.`);
  return { state: s, message: `Building the ${def.name.toLowerCase()} to level ${lvl + 1}. Done in ${def.weeks} weeks.` };
}

/** Gate multiplier from the stadium (and building work). */
export function stadiumGate(s: GameState): number {
  const m = 0.7 + facilityLevel(s, 'stadium') * 0.1;
  return s.facilities?.build?.facility === 'stadium' ? m * 0.85 : m;
}

/** Weekly: upkeep, building progress, owner events. Returns notes. */
export function facilitiesWeek(s: GameState, rng: Rng): string[] {
  s.facilities ??= defaultFacilities();
  const notes: string[] = [];
  const u = s.clubs.find(c => c.id === s.userClubId)!;
  u.budget = money(u.budget - upkeep(s));
  const b = s.facilities.build;
  if (b) {
    b.weeksLeft--;
    if (b.weeksLeft <= 0) {
      s.facilities.levels[b.facility] = facilityLevel(s, b.facility) + 1;
      s.facilities.build = null;
      const name = FACILITIES.find(x => x.id === b.facility)!.name;
      notes.push(`The new ${name.toLowerCase()} is open: level ${s.facilities.levels[b.facility]}.`);
      if (b.facility === 'stadium') s.meters.fanMood = clamp(s.meters.fanMood + 6);
    }
  }
  notes.push(...ownerWeek(s, rng));
  return notes;
}

// ---------- Ownership ----------

export const OWNERS: Record<OwnerType, { name: string; patience: number; blurb: string }> = {
  'Owner AI': { name: 'The Owner AI', patience: 1, blurb: 'Watches everything. Average patience.' },
  Megacorp: { name: 'OmniCorp Sports Division', patience: 1.1, blurb: 'Brings £15M. Wants results by Q3.' },
  'Fan co-op': { name: 'The Supporters’ Co-op', patience: 0.75, blurb: 'Brings £3M and loyal fans. Very patient.' },
  'Crypto bro': { name: 'Chad "To The Moon" Blockley', patience: 1.35, blurb: 'Brings £40M. Might vanish with £25M of it.' },
};

/** Board harshness multiplier from the current owner. */
export const ownerPatience = (s: GameState) => OWNERS[s.owner?.type ?? 'Owner AI'].patience;

/** Takeovers happen to you: a 20% chance at the halfway point of each season. A crypto owner can collapse any week. */
function ownerWeek(s: GameState, rng: Rng): string[] {
  s.owner ??= { type: 'Owner AI', since: 1 };
  const out: string[] = [];
  const u = s.clubs.find(c => c.id === s.userClubId)!;
  if (s.owner.type === 'Crypto bro' && rng.chance(0.03)) {
    u.budget = money(u.budget - 25);
    s.meters.boardTrust = clamp(s.meters.boardTrust - 10);
    s.owner = { type: 'Owner AI', since: s.season };
    s.flags.rugPull = s.season;
    out.push('RUG PULL. Your crypto owner has vanished, along with £25M of club money and the trophy cabinet. The Owner AI is back in charge. Board trust −10.');
    return out;
  }
  if (s.week === 19 && s.flags.takeoverChecked !== s.season) {
    s.flags.takeoverChecked = s.season;
    if (rng.chance(0.2)) {
      const types = (Object.keys(OWNERS) as OwnerType[]).filter(t => t !== s.owner!.type);
      const t = rng.pick(types);
      s.owner = { type: t, since: s.season };
      const cash = t === 'Megacorp' ? 15 : t === 'Fan co-op' ? 3 : t === 'Crypto bro' ? 40 : 0;
      u.budget = money(u.budget + cash);
      if (t === 'Fan co-op') s.meters.fanMood = clamp(s.meters.fanMood + 15);
      s.meters.boardTrust = clamp(50 + (s.meters.boardTrust - 50) * 0.5);
      out.push(`TAKEOVER. The club has been sold to ${OWNERS[t].name}. ${OWNERS[t].blurb} Nobody asked you. Board trust resets toward 50.`);
      s.log.push(`S${s.season}: takeover by ${OWNERS[t].name}.`);
    }
  }
  return out;
}
