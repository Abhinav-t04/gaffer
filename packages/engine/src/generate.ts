import { Rng } from './rng';
import type { Attributes, Club, Player, Position, Trait } from './types';

/** The Hyperleague, 2089. Parody names only: no real clubs, crests or people. */
export const CLUBS: ReadonlyArray<Omit<Club, 'budget'>> = [
  { id: 'mct', name: 'Manchester Citeh', short: 'MCT', rep: 90, colour: '#6CABDD' },
  { id: 'lvp', name: 'Liverpuddle', short: 'LVP', rep: 88, colour: '#8B1E3F' },
  { id: 'arn', name: 'Arsenull', short: 'ARN', rep: 86, colour: '#D7263D' },
  { id: 'cho', name: 'Chelski Orbital', short: 'CHO', rep: 84, colour: '#1D3E8A' },
  { id: 'mut', name: 'Manchester Untied', short: 'MUT', rep: 80, colour: '#A02B2B' },
  { id: 'nts', name: 'Newcastle Toon Sovereign', short: 'NTS', rep: 79, colour: '#222222' },
  { id: 'ths', name: 'Tottenhum Hotspurt', short: 'THS', rep: 78, colour: '#E8E8E8' },
  { id: 'avl', name: 'Aston Viller', short: 'AVL', rep: 76, colour: '#7A1F3D' },
  { id: 'bhv', name: 'Brighton & Hovercraft', short: 'BHV', rep: 72, colour: '#1F5FAD' },
  { id: 'whm', name: 'West Hamm', short: 'WHM', rep: 70, colour: '#6B2737' },
  { id: 'nfy', name: 'Nottingham Foresty', short: 'NFY', rep: 67, colour: '#C8102E' },
  { id: 'evt', name: 'Evertoffee', short: 'EVT', rep: 66, colour: '#274488' },
  { id: 'cpl', name: 'Crystal Palass', short: 'CPL', rep: 66, colour: '#1B458F' },
  { id: 'wlv', name: 'Wolverhamptons', short: 'WLV', rep: 65, colour: '#C77700' },
  { id: 'fhm', name: 'Fulhum', short: 'FHM', rep: 64, colour: '#F5F3EA' },
  { id: 'bfj', name: 'Brentfjord', short: 'BFJ', rep: 63, colour: '#E30613' },
  { id: 'bmt', name: 'Bournemoth', short: 'BMT', rep: 63, colour: '#B50E12' },
  { id: 'lui', name: 'Leeds Unitedish', short: 'LUI', rep: 62, colour: '#FFCD00' },
  { id: 'sdl', name: 'Sunderlund', short: 'SDL', rep: 60, colour: '#EB172B' },
  { id: 'bnl', name: 'Burnlee', short: 'BNL', rep: 58, colour: '#6C1D45' },
];

/** The Second Division: 20 more parody clubs, a level below. */
export const CLUBS2: ReadonlyArray<Omit<Club, 'budget'>> = [
  { id: 'lcz', name: 'Leicester Cityzen', short: 'LCZ', rep: 58, colour: '#003090', tier: 2 },
  { id: 'sto', name: 'Southamptoff', short: 'STO', rep: 57, colour: '#D71920', tier: 2 },
  { id: 'ips', name: 'Ipswitch Town', short: 'IPS', rep: 56, colour: '#0044A9', tier: 2 },
  { id: 'swd', name: 'Sheffield Wednesdaze', short: 'SWD', rep: 55, colour: '#1E5EB3', tier: 2 },
  { id: 'nrw', name: 'Norwitch', short: 'NRW', rep: 54, colour: '#FFF200', tier: 2 },
  { id: 'wfj', name: 'Watfjord', short: 'WFJ', rep: 54, colour: '#FBEE23', tier: 2 },
  { id: 'mbr', name: 'Middlesbrugh', short: 'MBR', rep: 53, colour: '#E11B22', tier: 2 },
  { id: 'wbr', name: 'West Bromance', short: 'WBR', rep: 53, colour: '#122F67', tier: 2 },
  { id: 'stk', name: 'Stoke-on-Trend', short: 'STK', rep: 52, colour: '#E03A3E', tier: 2 },
  { id: 'cov', name: 'Coventree', short: 'COV', rep: 51, colour: '#59CBE8', tier: 2 },
  { id: 'hul', name: 'Hullo City', short: 'HUL', rep: 51, colour: '#F5A12D', tier: 2 },
  { id: 'swa', name: 'Swanzee', short: 'SWA', rep: 50, colour: '#EEEEEE', tier: 2 },
  { id: 'cdf', name: 'Cardiff Citadel', short: 'CDF', rep: 50, colour: '#0070B5', tier: 2 },
  { id: 'bcy', name: 'Bristol Simcity', short: 'BCY', rep: 49, colour: '#E21F26', tier: 2 },
  { id: 'mlw', name: 'Millwall-E', short: 'MLW', rep: 49, colour: '#001D5E', tier: 2 },
  { id: 'qps', name: 'Queens Park Strangers', short: 'QPS', rep: 48, colour: '#1D5BA4', tier: 2 },
  { id: 'pne', name: 'Preston North Endless', short: 'PNE', rep: 48, colour: '#F4F4F4', tier: 2 },
  { id: 'bbr', name: 'Blackburn Roversaurus', short: 'BBR', rep: 47, colour: '#009EE0', tier: 2 },
  { id: 'dbc', name: 'Derby Countdown', short: 'DBC', rep: 46, colour: '#E6E6E6', tier: 2 },
  { id: 'ltn', name: 'Luton Towm', short: 'LTN', rep: 45, colour: '#F78F1E', tier: 2 },
];

export const FIRST = [
  'Kevin', 'Olu', 'Barry', 'Sven', 'Rico', 'Pip', 'Dex', 'Marco', 'Tomás', 'Gus', 'Dmitri', 'Jonno', 'Ivo',
  'Ayo', 'Zippy', 'Les', 'Terry', 'Hands', 'Fenwick', 'Big Sam', 'Lenny', 'Kaz', 'Bjorn', 'Dimi', 'Rafa',
  'Nico', 'Kwame', 'Yuki', 'Paddy', 'Ozzy', 'Jimmy', 'Hugo', 'Mo', 'Stan', 'Vinnie', 'Arlo', 'Teddy',
  'Luka', 'Sami', 'Chip',
] as const;

export const LAST = [
  'Dropkick', 'Panenka', 'Nutmeg', 'Shinpad', 'Rabona', 'Crossbar', 'Hattrick', 'Offside', 'Keepy-Uppy',
  'Groundhopper', 'Overlap', 'Brickwall', 'Metronome', 'McStepover', 'Tapin', 'Header', 'Volley', 'Backheel',
  'Slidetackle', 'Cleansheet', 'Throwin', 'Cornerflag', 'Studs', 'Toepoke', 'Scissorkick', 'Linesman',
  'Wallpass', 'Dummy', 'Chipshot', 'Halfway', 'Goalhanger', 'Sweeper', 'Libero', 'Targetman', 'Bootroom',
  'Hairdryer', 'McGlove', 'Tackleworth', 'Trivela', 'Gegenpress',
] as const;

/** 22-man squad shape: everyone has natural cover, including full-backs. */
const SQUAD_SHAPE: Position[] = [
  'GK', 'GK', 'CB', 'CB', 'CB', 'CB', 'LB', 'LB', 'RB', 'RB',
  'DM', 'CM', 'CM', 'CM', 'AM', 'AM', 'LW', 'LW', 'RW', 'RW', 'ST', 'ST',
];

/** Attribute focus per position: the position's key stats get a bonus. */
const FOCUS: Record<Position, Partial<Attributes>> = {
  GK: { def: 12, men: 8, att: -30 }, CB: { def: 12, men: 4, att: -15 },
  LB: { pac: 8, def: 6, att: -6 }, RB: { pac: 8, def: 6, att: -6 },
  LWB: { pac: 10, def: 2 }, RWB: { pac: 10, def: 2 },
  DM: { def: 8, tec: 2, att: -8 }, CM: { tec: 6, men: 4 }, AM: { tec: 10, att: 6, def: -12 },
  LM: { pac: 6, tec: 4 }, RM: { pac: 6, tec: 4 },
  LW: { pac: 10, att: 6, def: -15 }, RW: { pac: 10, att: 6, def: -15 }, ST: { att: 14, pac: 4, def: -20 },
};

const TRAITS: Trait[] = ['Leader', 'Diva', 'Clown', 'Big-game', 'Unlucky', 'Injury-prone', 'Hard as nails', 'Hothead'];

const clamp = (v: number, lo = 20, hi = 99) => Math.max(lo, Math.min(hi, Math.round(v)));

export function makePlayer(rng: Rng, id: string, clubId: string, pos: Position, clubRep: number, name: string, depth: number): Player {
  const age = rng.int(18, 34);
  // Starters (first choice in each slot) are better than backups.
  const base = 42 + clubRep * 0.36 - depth * 4 + rng.gauss() * 4;
  const f = FOCUS[pos];
  const attrs: Attributes = {
    att: clamp(base + (f.att ?? 0) + rng.gauss() * 5),
    def: clamp(base + (f.def ?? 0) + rng.gauss() * 5),
    pac: clamp(base + (f.pac ?? 0) + rng.gauss() * 5 - Math.max(0, age - 29) * 2),
    tec: clamp(base + (f.tec ?? 0) + rng.gauss() * 5),
    men: clamp(base + (f.men ?? 0) + rng.gauss() * 5 + Math.max(0, age - 24)),
  };
  const young = age <= 21;
  const trait: Trait = young && rng.chance(0.25) ? 'Wonderkid' : age >= 32 && rng.chance(0.4) ? 'Veteran' : rng.chance(0.35) ? rng.pick(TRAITS) : 'None';
  const ovr = (attrs.att + attrs.def + attrs.pac + attrs.tec + attrs.men) / 5;
  return {
    id, name, age, pos, attrs,
    potential: clamp(ovr + (young ? rng.int(6, 20) : rng.int(0, 4)) + (trait === 'Wonderkid' ? 8 : 0)),
    trait,
    fitness: rng.int(80, 100),
    morale: rng.int(55, 85),
    contractYears: rng.int(1, 5),
    wage: Math.round(Math.max(5, (ovr - 45) * 4.2 + rng.gauss() * 10)),
    clubId, injuredWeeks: 0, suspendedWeeks: 0, yellowCards: 0,
  };
}

export function generateLeague(rng: Rng, startBudget: number, userClubId: string, only?: ReadonlyArray<Omit<Club, 'budget'>>, startN = 0, usedNames?: Set<string>): { clubs: Club[]; players: Player[] } {
  const used = usedNames ?? new Set<string>();
  const players: Player[] = [];
  const clubs: Club[] = [
    ...CLUBS.map(c => ({ ...c, tier: 1 as const, budget: c.id === userClubId ? startBudget : Math.round(20 + (c.rep - 55) * 1.6) })),
    ...CLUBS2.map(c => ({ ...c, tier: 2 as const, budget: c.id === userClubId ? startBudget : Math.round(8 + (c.rep - 40) * 0.8) })),
  ].filter(c => !only || only.some(o => o.id === c.id));
  let n = startN;
  for (const club of clubs) {
    const seen: Partial<Record<Position, number>> = {};
    for (const pos of SQUAD_SHAPE) {
      let name = '';
      for (let tries = 0; tries < 50; tries++) {
        name = `${rng.pick(FIRST)} ${rng.pick(LAST)}`;
        if (!used.has(name)) break;
      }
      used.add(name);
      const depth = seen[pos] ?? 0;
      seen[pos] = depth + 1;
      players.push(makePlayer(rng, `p${++n}`, club.id, pos, club.rep, name, depth));
    }
  }
  return { clubs, players };
}
