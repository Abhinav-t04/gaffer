/**
 * v1.2 odds and ends: your gaffer's kid in the academy, the esports side
 * club, and the Mars Colony scouting trip.
 */
import { makePlayer } from './generate';
import { overall } from './positions';
import { INTAKE_WEEK } from './squad';
import { absWeek } from './story';
import type { Rng } from './rng';
import type { Decision, GameState, Position } from './types';

const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
const money = (v: number) => Math.round(v * 100) / 100;
const nextId = (s: GameState) => [...s.players, ...(s.academy ?? []).map(a => a.player)].reduce((m, p) => Math.max(m, Number(p.id.slice(1)) || 0), 0) + 1;

// ---------- The gaffer's kid ----------

/** From season 3, your own kid turns up at intake day. Potential: anyone's guess. */
export function kidAtIntake(s: GameState, rng: Rng): string | null {
  if (s.season < 3 || s.week !== INTAKE_WEEK || s.flags.kid) return null;
  s.flags.kid = s.season;
  const pos = rng.pick(['CM', 'ST', 'CB', 'LW'] as Position[]);
  const kid = makePlayer(rng, `p${nextId(s)}`, s.userClubId, pos, s.clubs.find(c => c.id === s.userClubId)!.rep - 20, `${s.gaffer.name.split(' ').pop()} Jr`, 2);
  kid.age = 16; kid.wage = 2; kid.contractYears = 3; kid.academy = true; kid.morale = 90;
  kid.potential = Math.min(99, overall(kid) + rng.int(5, 35));
  s.academy = [...(s.academy ?? []), { player: kid, potLow: Math.max(overall(kid), 45), potHigh: 99 }];
  return `Your own kid, ${kid.name}, is at intake day. The staff say his potential is "somewhere between 45 and 99". Signing him will raise eyebrows.`;
}

/** Signing your kid: the dressing room grumbles unless he is genuinely good. */
export function onSignKid(s: GameState, playerId: string): string | null {
  const p = s.players.find(x => x.id === playerId);
  if (!p || !p.name.endsWith(' Jr') || s.flags.kidSigned) return null;
  s.flags.kidSigned = s.season;
  if (overall(p) < 60) {
    s.meters.spirit = clamp(s.meters.spirit - 4);
    return `You signed your own kid. The dressing room is muttering about nepotism. Spirit −4.`;
  }
  s.meters.fanMood = clamp(s.meters.fanMood + 4);
  return `You signed your own kid, and he is actually good. The fans love a family story. Fan mood +4.`;
}

// ---------- Esports side club ----------

export const ESPORTS_WEEK = 12;

export function esportsDecision(s: GameState): Decision | null {
  if (s.week !== ESPORTS_WEEK || s.flags.esportsAsked === s.season) return null;
  const streamers = s.players.filter(p => p.clubId === s.userClubId && (p.trait === 'Clown' || p.trait === 'Diva' || p.age <= 21));
  if (!streamers.length) return null;
  s.flags.esportsAsked = s.season;
  return {
    id: `esports-${s.season}`, kind: 'event', title: 'The squad streams',
    body: `${streamers[0]!.name} and ${streamers.length - 1} others have been streaming hover-FIFA until 3am. They want the club to launch an esports side club, "${s.clubs.find(c => c.id === s.userClubId)!.short} Gaming".`,
    options: [
      { label: 'Launch the esports club', hint: '+£0.12M a week and fans, but late nights cost fitness', effects: { fanMood: 6 }, action: 'esports-on' },
      { label: 'Ban streaming after 10pm', hint: 'Fitness safe; streamers sulk (morale −8)', effects: { spirit: -2 }, action: 'esports-ban' },
      { label: 'Ignore it', hint: 'Nothing changes. For now.', effects: {} },
    ],
    defaultIndex: 2,
  };
}

/** Weekly: esports money and the cost of late nights. */
export function esportsWeek(s: GameState, rng: Rng): string[] {
  if (s.flags.esports !== s.season) return [];
  const u = s.clubs.find(c => c.id === s.userClubId)!;
  u.budget = money(u.budget + 0.12);
  const out: string[] = [];
  const streamers = s.players.filter(p => p.clubId === s.userClubId && (p.trait === 'Clown' || p.trait === 'Diva' || p.age <= 21));
  for (const p of streamers) p.fitness = clamp(p.fitness - 3);
  if (rng.chance(0.06)) {
    s.meters.fanMood = clamp(s.meters.fanMood + 5);
    out.push(`${s.clubs.find(c => c.id === s.userClubId)!.short} Gaming win the Hover-FIFA Galaxy Open. More people watched it than your last home game.`);
  }
  return out;
}

export function applyEsports(s: GameState, on: boolean): string {
  if (on) { s.flags.esports = s.season; return 'Esports club launched. Ring lights have been installed in the physio room.'; }
  for (const p of s.players.filter(x => x.clubId === s.userClubId && (x.trait === 'Clown' || x.trait === 'Diva' || x.age <= 21))) p.morale = clamp(p.morale - 8);
  return 'Streaming is banned after 10pm. Chat is furious.';
}

// ---------- The Mars Colony scouting trip ----------

export const MARS_COST = 2;
export const MARS_WEEKS = 4;

/** Send the chief scout to Mars. Four weeks later, three Martian free agents appear in Transferzon. Once a season. */
export function marsTrip(state: GameState): { state: GameState; message: string } {
  const s = structuredClone(state);
  if (s.flags.marsSeason === s.season) return { state, message: 'The scout has been to Mars once this season already. His space-legs need a rest.' };
  const u = s.clubs.find(c => c.id === s.userClubId)!;
  if (u.budget < MARS_COST) return { state, message: `The rocket costs £${MARS_COST}M.` };
  u.budget = money(u.budget - MARS_COST);
  s.flags.marsSeason = s.season;
  s.flags.marsReturn = absWeek(s.season, s.week) + MARS_WEEKS;
  s.log.push('The chief scout boards a rocket to the Mars Colony.');
  return { state: s, message: `Your scout is off to Mars (£${MARS_COST}M). Back in ${MARS_WEEKS} weeks with a report.` };
}

const MARTIAN_FIRST = ['Zorp', 'Kel', 'Vrax', 'Ula', 'Dex-7', 'Olympus', 'Nix', 'Tharsis'];
const MARTIAN_LAST = ['Redsand', 'Craterborn', 'Lowgrav', 'Dustdevil', 'Phobos', 'Domekid', 'Rover', 'Valles'];

export function marsWeek(s: GameState, rng: Rng): string[] {
  if (!s.flags.marsReturn || absWeek(s.season, s.week) < s.flags.marsReturn) return [];
  delete s.flags.marsReturn;
  const names: string[] = [];
  let n = nextId(s);
  for (let i = 0; i < 3; i++) {
    const pos = rng.pick(['ST', 'LW', 'RW', 'CM', 'AM', 'CB'] as Position[]);
    const p = makePlayer(rng, `p${n++}`, 'free', pos, 62 + rng.int(0, 14), `${rng.pick(MARTIAN_FIRST)} ${rng.pick(MARTIAN_LAST)}`, 0);
    p.age = rng.int(18, 23);
    p.attrs.pac = Math.min(99, p.attrs.pac + 10); // grew up in low gravity
    p.potential = Math.min(99, overall(p) + rng.int(6, 18));
    p.contractYears = 0; p.wage = Math.max(10, Math.round(p.wage * 0.6));
    s.players.push(p);
    names.push(`${p.name} (${p.pos}, ${p.age})`);
  }
  return [`The scout is back from Mars. Three free agents to look at in Transferzon: ${names.join(', ')}. Low-gravity legs: pace +10.`];
}
