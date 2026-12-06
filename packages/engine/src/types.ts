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
  | 'seagull' | 'halftime' | 'fulltime' | 'moment' | 'talk' | 'weather' | 'disallowed';

export interface MatchEvent {
  minute: number;
  kind: MatchEventKind;
  side: 'home' | 'away' | 'none';
  playerId?: string;
  text: string;
  /** Set when this event is a Legends moment. */
  momentId?: string;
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
  /** Legends moments that happened in this match. */
  moments: { id: string; side: 'home' | 'away'; playerId?: string }[];
  referee?: string;
  weather?: Weather;
}

export type Weather = 'Clear' | 'Rain' | 'Wind' | 'Snow' | 'Fog';
export type Personality = 'Mind-gamer' | 'Purist' | 'Bus-parker' | 'Hothead';

export interface Manager {
  name: string;
  personality: Personality;
  media: number;
}

export interface Chirp {
  id: string;
  author: string;
  handle: string;
  text: string;
  kind: 'fan' | 'rival' | 'player' | 'owner' | 'rumour' | 'stats' | 'you';
  likes: number;
  season: number;
  week: number;
}

export interface MomentRecord {
  id: string;
  name: string;
  season: number;
  week: number;
  text: string;
}

export interface Loan {
  owed: number;
  /** Absolute week the loan is due (see absWeek). */
  due: number;
  shark: boolean;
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
  /** Added in step 3; `migrate()` fills these for older saves. */
  finance: Finance;
  /** League points removed per club this season (spending cap breaches). */
  deductions: Record<string, number>;
  /** Press, board and transfer decisions waiting for the user. */
  pending: Decision[];
  /** Added in step 4 (story layer); `migrate()` fills these too. */
  adultContent: boolean;
  managers: Record<string, Manager>;
  /** Grudge 0-100 between each rival club and you. */
  grudges: Record<string, number>;
  moments: MomentRecord[];
  chirps: Chirp[];
  loan: Loan | null;
  /** Absolute week each random event last fired (see absWeek). */
  eventLog: Record<string, number>;
  flags: Record<string, number>;
}

export interface LedgerRow {
  season: number;
  week: number;
  gate: number;
  tv: number;
  sponsor: number;
  wages: number;
  transfers: number;
}

export interface Finance {
  ledger: LedgerRow[];
  seasonTransferSpend: number;
  seasonTransferIncome: number;
  seasonRevenue: number;
  seasonWages: number;
}

export type MeterEffects = Partial<Record<'spirit' | 'confidence' | 'fanMood' | 'boardTrust' | 'budget', number>>;

export interface DecisionOption {
  label: string;
  hint: string;
  effects: MeterEffects;
  /** Extra engine action when picked. */
  action?: 'accept-offer' | 'reject-offer' | 'promise-high' | 'promise-low'
    | 'loan-shark' | 'loan-bank' | 'drop-player' | 'squad-fitness' | 'post';
  /** Morale / fitness change for the decision's subject player. */
  playerMorale?: number;
  playerFitness?: number;
  /** Change in grudge with the decision's rival club. */
  grudge?: number;
  /** Text posted to Chirpr when picked. */
  post?: string;
  /** Media savvy check: chance the answer lands; on a miss `failEffects` apply instead. */
  mediaCheck?: boolean;
  failEffects?: MeterEffects;
}

export interface Decision {
  id: string;
  kind: 'press' | 'board' | 'offer' | 'event' | 'chirp';
  title: string;
  body: string;
  options: DecisionOption[];
  defaultIndex: number;
  playerId?: string;
  fromClubId?: string;
  fee?: number;
  /** Board target: finish at or above this position. */
  target?: number;
}

export type AgentType = 'Shark' | 'Friend' | 'Ghost' | 'Standard';

export interface MarketEntry {
  player: Player;
  clubName: string;
  /** Scout's rating range; narrower with a better scouting stat. */
  ovrLow: number;
  ovrHigh: number;
  askingPrice: number;
  wageDemand: number;
  agent: AgentType;
}

export interface BidResult {
  status: 'accepted' | 'countered' | 'rejected' | 'player-refused' | 'collapsed' | 'closed';
  message: string;
  counterFee?: number;
}
