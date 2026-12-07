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
  /** On loan (v1.1): parent club, host club, season it ends. */
  loan?: { from: string; to: string; season: number };
  /** Academy graduate signed from an intake (v1.1). */
  academy?: boolean;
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
  /** League tier: 1 = Hyperleague, 2 = the Second Division. Missing means 1 (old saves). */
  tier?: 1 | 2;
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
  /** Missing = league match. 'cup' = a Hyper Cuppa tie, played midweek. */
  comp?: 'cup' | 'galaxy';
  /** Cup round, 1 = round of 32 ... 5 = final. */
  round?: number;
  replay?: boolean;
  /** Cup tie winner (after a replay or penalties when level). */
  winner?: string;
  /** Penalty shoot-out score, home first, e.g. "4-3". */
  pens?: string;
}

export interface GalaxyState {
  season: number;
  groups: string[][];
  /** Round being played, 1-6; 7 when over. 0 = not in it this season (no draw). */
  round: number;
  winner?: string;
  /** Best stage the user reached: 0 none, 1 groups, 4 QF, 5 SF, 6 final, 7 won. */
  userBest: number;
}

export interface CupState {
  /** Clubs still in the cup. */
  alive: string[];
  /** Round being played, 1-5; 6 when the final has been played. */
  round: number;
  winner?: string;
  /** Best round the user reached this season (6 = won it). */
  userBest: number;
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
  /** v1.1: every shot in the user's match, for the analytics page. */
  shots?: Shot[];
  /** v1.1: starting line-ups with pitch positions (x across 0-100, y 0 = attacking goal). */
  lineups?: { home: LineupSpot[]; away: LineupSpot[] };
}

export interface Shot {
  minute: number;
  side: 'home' | 'away';
  playerId: string;
  xg: number;
  outcome: 'goal' | 'miss' | 'post' | 'saved';
  kind: 'open' | 'corner' | 'fk' | 'pen';
  /** Across the pitch, 0-100. */
  x: number;
  /** Metres from goal. */
  d: number;
}

export interface LineupSpot { id: string; name: string; pos: Position; x: number; y: number; tec: number }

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
  /** Added in step 5 (casino and Backroom); `migrate()` fills it. */
  dark: DarkState;
  /** Added in step 6: one row per finished season. */
  career: CareerSeason[];
  /** Added in v1.1: the domestic cup. */
  cup: CupState;
  /** Added in v1.1: backroom staff, one per role. */
  staff: Record<StaffRole, StaffMember>;
  /** Named set-piece takers (player ids); empty = best available. */
  setPieces: SetPieces;
  /** This season's academy intake, waiting to be signed or released. */
  academy: Prospect[];
  /** Mentor pairs: young player id -> veteran id. */
  mentors: Record<string, string>;
  /** Poker night in progress (v1.1), or null. */
  poker: PokerNight | null;
  /** v1.2: your club's facilities and any building work. */
  facilities: { levels: Record<Facility, number>; build: { facility: Facility; weeksLeft: number } | null };
  /** v1.2: who owns the club. */
  owner: { type: OwnerType; since: number };
  /** v1.2: the Galaxy Cup this season. */
  galaxy: GalaxyState;
  /** v1.2: reports from the last few international breaks. */
  intlBreaks: IntlBreak[];
  /** Contract talks in progress (v1.1), or null. */
  haggle: Haggle | null;
  /** Achievements earned this career: id -> when. */
  achievements: Record<string, { season: number; week: number }>;
}

export interface PokerNight {
  opponentId: string;
  chips: number;
  oppChips: number;
  deck: Card[];
  hole: Card[];
  oppHole: Card[];
  board: Card[];
  pot: number;
  /** pre = before the flop, flop = after it, done = hand over. */
  stage: 'pre' | 'flop' | 'done';
  /** The opponent has bet this much and you must call or fold. */
  facing: number;
  message: string;
  hands: number;
  /** Shown after a showdown. */
  reveal: boolean;
}

export interface Haggle {
  playerId: string;
  /** What he is asking for now, £K a week. */
  ask: number;
  /** Hidden: the least he will take for his preferred length. */
  floor: number;
  /** Rounds left before he walks. */
  patience: number;
  prefYears: number;
  round: number;
  agent: AgentType;
  message: string;
}


export interface IntlBreak { season: number; afterWeek: number; lines: { text: string; tone: 'good' | 'bad' | 'mixed' }[] }

export type Facility = 'stadium' | 'training' | 'medical' | 'academy';
export type OwnerType = 'Owner AI' | 'Megacorp' | 'Fan co-op' | 'Crypto bro';

export type StaffRole = 'assistant' | 'coach' | 'physio' | 'scout' | 'analyst' | 'setpiece';

export interface StaffMember {
  name: string;
  /** 1-5 stars. */
  level: number;
  /** Weekly wage, £K. */
  wage: number;
}

export interface SetPieces {
  penalties?: string;
  corners?: string;
  freeKicks?: string;
}

export interface Prospect {
  player: Player;
  /** Potential as the academy staff see it. */
  potLow: number;
  potHigh: number;
}

export interface CareerSeason {
  season: number;
  clubId: string;
  position: number;
  points: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  /** League tier played in (v1.1; missing = 1). */
  tier?: 1 | 2;
  /** Best cup round reached (6 = won). */
  cup?: number;
  /** Best Galaxy Cup stage (7 = won). */
  galaxy?: number;
  /** 'up' promoted, 'down' relegated at the end of this season. */
  move?: 'up' | 'down';
}

export interface Card { r: string; s: string }

export interface BlackjackHand {
  player: Card[];
  dealer: Card[];
  stake: number;
  done: boolean;
  message: string;
}

export interface Investigation {
  weeksLeft: number;
  /** Multiplier on Evidence when it closes (cooperate 0.75, failed stonewall 1.25). */
  mult: number;
  /** Steps knocked off the sanction (cooperating). */
  lighter: number;
  openedAbs: number;
}

export interface DarkState {
  /** How hard people are looking, 0-100. Falls by 3 a week. */
  heat: number;
  /** What investigators would find. Falls by 1 every 6 weeks. */
  evidence: number;
  /** Spending Watchdog flags this season (casino). */
  watchdogFlags: number;
  /** Casino profit or loss this season, £M. */
  casinoNet: number;
  /** Worst casino position this season, £M (board trust falls per new £1M down). */
  casinoWorst: number;
  investigation: Investigation | null;
  /** Backroom deals done this week and their effect on your next match. */
  week: { deals: string[]; edge: number; ownBet?: { stake: number; odds: number } };
  lastDealAbs: number;
  ownBetEver: boolean;
  /** Absolute week a transfer ban ends. */
  transferBanUntil: number;
  blackjack: BlackjackHand | null;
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
    | 'loan-shark' | 'loan-bank' | 'drop-player' | 'squad-fitness' | 'post'
    | 'cooperate' | 'stonewall' | 'destroy' | 'blame' | 'report-fix' | 'ignore-fix'
    | 'sponsor-booze' | 'sponsor-bet' | 'detective' | 'national-yes' | 'esports-on' | 'esports-ban';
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
  kind: 'press' | 'board' | 'offer' | 'event' | 'chirp' | 'investigation';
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
