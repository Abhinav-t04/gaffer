export type Position =
  | 'GK' | 'CB' | 'LB' | 'RB' | 'LWB' | 'RWB'
  | 'DM' | 'CM' | 'AM' | 'LM' | 'RM' | 'LW' | 'RW' | 'ST';

/** Position groups used for fit and ratings. */
export type Group = 'G' | 'D' | 'F' | 'M' | 'A' | 'W' | 'S';

export type Trait =
  | 'Leader' | 'Diva' | 'Clown' | 'Big-game' | 'Unlucky' | 'Injury-prone'
  | 'Wonderkid' | 'Veteran' | 'Hard as nails' | 'Hothead' | 'None';

export interface Attributes {
  att: number;
  def: number;
  pac: number;
  tec: number;
  men: number;
}

export interface Player {
  id: string;
  name: string;
  age: number;
  pos: Position;
  attrs: Attributes;
  potential: number;
  trait: Trait;
  /** Match fitness 0-100; low means tired. */
  fitness: number;
  morale: number;
  contractYears: number;
  /** Weekly wage in £K. */
  wage: number;
  clubId: string;
  injuredWeeks: number;
  suspendedWeeks: number;
  yellowCards: number;
}

export interface Club {
  id: string;
  name: string;
  short: string;
  /** Reputation 1-100; drives squad quality and expectations. */
  rep: number;
  /** £M */
  budget: number;
  colour: string;
}

export type Mentality = 'Cautious' | 'Balanced' | 'Attacking' | 'All-out';
export type Line = 'Deep' | 'Normal' | 'High';
export type Tempo = 'Slow' | 'Normal' | 'Fast' | 'Chaos';
export type Style = 'Press' | 'Possession' | 'Counter';
export type FormationName = '4-3-3' | '4-4-2' | '3-5-2' | '4-2-3-1' | '5-3-2';

export interface Tactic {
  formation: FormationName;
  mentality: Mentality;
  line: Line;
  tempo: Tempo;
  style: Style;
}

export type Difficulty = 'Sunday League' | 'Gaffer' | 'Hard Graft' | 'Sacked by Christmas';

export interface Meters {
  spirit: number;
  stamina: number;
  confidence: number;
  boardTrust: number;
  fanMood: number;
}

export type GafferStat =
  | 'tactics' | 'motivation' | 'manManagement' | 'discipline' | 'media'
  | 'negotiation' | 'scouting' | 'youth' | 'fitness' | 'luck';

export type Backstory = 'Ex-pro' | 'Laptop tactician' | 'Influencer' | 'Ex-accountant';

export interface Gaffer {
  name: string;
  backstory: Backstory;
  stats: Record<GafferStat, number>;
}

export interface Fixture {
  week: number;
  home: string;
  away: string;
  homeGoals?: number;
  awayGoals?: number;
}

export interface TableRow {
  clubId: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  points: number;
}

export type MatchEventKind =
  | 'kickoff' | 'goal' | 'chance' | 'woodwork' | 'save' | 'yellow' | 'red'
  | 'penalty-goal' | 'penalty-miss' | 'injury' | 'own-goal' | 'howler'
  | 'seagull' | 'halftime' | 'fulltime';

export interface MatchEvent {
  minute: number;
  kind: MatchEventKind;
  side: 'home' | 'away' | 'none';
  playerId?: string;
  text: string;
}

export interface MatchResult {
  home: string;
  away: string;
  homeGoals: number;
  awayGoals: number;
  homeXg: number;
  awayXg: number;
  events: MatchEvent[];
  injuries: string[];
  reds: string[];
}

export interface GameState {
  version: 1;
  seed: number;
  rngState: number;
  difficulty: Difficulty;
  season: number;
  /** Next week to play, 1-based; > 38 means the season is over. */
  week: number;
  userClubId: string;
  gaffer: Gaffer;
  gafferPoints: number;
  meters: Meters;
  clubs: Club[];
  players: Player[];
  fixtures: Fixture[];
  tactics: Record<string, Tactic>;
  lossStreak: number;
  /** Edge from this week's actions, in win-chance percentage points. */
  weekEdge: number;
  sacked: boolean;
  log: string[];
}
