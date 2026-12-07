/**
 * Story content as data (build step 4). Events, Legends moments, managers,
 * referees, rivalries and Chirpr lines live here, separate from the rules, so
 * new content is a data change. All names are fictional.
 */
import type { Club, DecisionOption, GameState, Personality, Player } from './types';

export const MANAGER_FIRST = ['Big Ron', 'Mick', 'Tony', 'Steve', 'Sam', 'Diego', 'Carlo', 'Sean', 'Neil', 'Barry', 'Ian', 'Phil', 'Dave', 'Graham', 'Roy', 'Kenny'] as const;
export const MANAGER_LAST = ['McFlipchart', 'Parkthebus', 'Mindgames', 'Touchline', 'Dugout', 'Pressman', 'Tikitaka', 'Longball', 'Clipboard', 'Whiteboard', 'Gegen', 'Teacup', 'Rotation', 'Pointer', 'Huddle', 'Sidelines'] as const;
export const PERSONALITIES: Personality[] = ['Mind-gamer', 'Purist', 'Bus-parker', 'Hothead'];

export const REFEREES: { name: string; strictness: number }[] = [
  { name: 'Neville Whistleby', strictness: 1.3 }, { name: 'Graham Pocketcards', strictness: 1.4 },
  { name: 'Mild Mike Leniency', strictness: 0.7 }, { name: 'Howard Var', strictness: 1 },
  { name: 'Sandra Strict', strictness: 1.25 }, { name: 'Phil Playon', strictness: 0.8 },
  { name: 'Dougie Diveboard', strictness: 1.1 }, { name: 'Keith Offsideflag', strictness: 1 },
  { name: 'Rita Redcard', strictness: 1.5 }, { name: 'Les Lenient', strictness: 0.75 },
];

/** Derbies: cards x2, bigger grudges, bigger Fan mood swings. */
export const RIVALRIES: [string, string][] = [
  ['mut', 'mct'], ['mut', 'lvp'], ['lvp', 'evt'], ['arn', 'ths'], ['cho', 'arn'],
  ['nts', 'sdl'], ['whm', 'ths'], ['avl', 'nfy'], ['cpl', 'bhv'], ['lui', 'mut'],
];

export const LEGENDS: Record<string, { name: string; inspired: string }> = {
  'hand-of-dios': { name: 'The Hand of Dios', inspired: 'Handball goal, 1986 World Cup' },
  hairdryer: { name: 'The Hairdryer', inspired: "A famous manager's half-time rants" },
  '9320': { name: '93:20', inspired: 'Last-minute title winner, 2012' },
  slip: { name: 'The Slip', inspired: 'Title-race slip, 2014' },
  '5000-1': { name: '5,000–1', inspired: 'Underdog title, 2016' },
  invincibles: { name: 'The Invincibles', inspired: 'Unbeaten league season, 2003–04' },
  kungfu: { name: 'The Kung-fu Kick', inspired: 'Player kicks a fan, 1995' },
  bite: { name: 'The Bite', inspired: 'Player bites an opponent, 2014' },
  halfway: { name: 'Halfway-line Wonder', inspired: 'Goal from the halfway line, 1996' },
  'ghost-goal': { name: 'The Ghost Goal', inspired: 'Shots over the line ruled out, 1966 and 2010' },
  panenka: { name: 'The Panenka', inspired: 'Chipped penalty to win the Euros, 1976' },
  fax: { name: 'The Fax That Never Came', inspired: 'Deadline-day paperwork failure, 2015' },
  pizza: { name: 'Pizza in the Tunnel', inspired: 'Post-derby tunnel food fight, 2004' },
  'cold-wet-night': { name: 'The Cold Wet Night', inspired: '“Can he do it on a cold, rainy night?”' },
  calciopolice: { name: 'Calciopolice', inspired: 'League-wide match-fixing scandal, 2006' },
  national: { name: 'Two Jobs, One Trophy', inspired: 'Club managers who also led national teams' },
  detective: { name: 'The Detective Partner', inspired: 'A footballer’s partner unmasks a leaker, 2019' },
};

// ---------- Random events ----------

export interface EventCtx {
  s: GameState;
  squad: Player[];
  opp?: Club;
  oppManager?: string;
  home: boolean;
  lastResult?: 'W' | 'D' | 'L';
  lostLastTwo: boolean;
  nightOutLastWeek: boolean;
  derby: boolean;
  /** Mature mode on (adult humour); off = Family-friendly swaps. */
  adult: boolean;
  pick: <T>(xs: readonly T[]) => T;
}

export interface EventSubject { player?: Player }

export interface EventDef {
  id: string;
  category: 'dressing' | 'board' | 'money' | 'medical' | 'media' | 'chaos';
  tone: 'bad' | 'good' | 'mixed';
  weight: number;
  when: (c: EventCtx) => EventSubject | null;
  title: string;
  body: (c: EventCtx, x: EventSubject) => string;
  options: (c: EventCtx, x: EventSubject) => DecisionOption[];
  defaultIndex: number;
}

const any = (): EventSubject => ({});
const withTrait = (c: EventCtx, traits: string[]): EventSubject | null => {
  const ps = c.squad.filter(p => traits.includes(p.trait));
  return ps.length ? { player: c.pick(ps) } : null;
};
const n = (x: EventSubject) => x.player?.name ?? 'Someone';

export const EVENTS: EventDef[] = [
  {
    id: 'mascot-brawl', category: 'chaos', tone: 'mixed', weight: 3, title: 'Mascot brawl',
    when: c => (c.derby ? {} : null),
    body: (c) => c.adult
      ? `Before the derby, your mascot Hover the Hedgehog and ${c.opp?.name ?? 'their'}'s giant robot badger had a proper scrap on the halfway line. The badger lost an eye. It was a button.`
      : `Before the derby, your mascot Hover the Hedgehog and ${c.opp?.name ?? 'their'}'s giant badger had a pillow-fight that got out of hand. The badger lost his hat.`,
    options: () => [
      { label: 'Back your hedgehog', hint: 'Fan mood +6, fine £0.1M, grudge +5', effects: { fanMood: 6, budget: -0.1 }, grudge: 5 },
      { label: 'Apologise to the badger', hint: 'Board trust +2, Fan mood −3', effects: { boardTrust: 2, fanMood: -3 } },
      { label: 'Sell the footage', hint: 'Budget +0.3, Spirit −2', effects: { budget: 0.3, spirit: -2 } },
    ], defaultIndex: 0,
  },
  {
    id: 'reality-show', category: 'media', tone: 'mixed', weight: 2, title: 'Partners on reality TV',
    when: c => (c.squad.length ? { player: c.pick(c.squad) } : null),
    body: (c, x) => c.adult
      ? `${n(x)}'s partner has signed the squad's other halves up for "Real Wags of the Hyperleague". Episode one is mostly hot-tub arguments.`
      : `${n(x)}'s partner has signed the squad's families up for a cooking show, "Bake Off: Hyperleague". Episode one is mostly burnt pies.`,
    options: () => [
      { label: 'Embrace it', hint: 'Fan mood +6, Spirit −3', effects: { fanMood: 6, spirit: -3 } },
      { label: 'Ban filming at the training ground', hint: 'His morale −10, Spirit +2', effects: { spirit: 2 }, playerMorale: -10 },
      { label: 'Sell the rights', hint: 'Budget +0.5, Board trust +2, Spirit −5', effects: { budget: 0.5, boardTrust: 2, spirit: -5 } },
    ], defaultIndex: 0,
  },
  {
    id: 'partner-feud', category: 'media', tone: 'bad', weight: 2, title: 'A feud on Chirpr',
    when: c => { const ps = c.squad.filter(p => p.trait === 'Diva' || p.trait === 'Big-game'); return ps.length ? { player: c.pick(ps) } : null; },
    body: (c, x) => c.adult
      ? `${n(x)}'s partner is sure someone in the squad is leaking her private posts to the tabloids. The dressing room has gone very quiet.`
      : `${n(x)}'s partner thinks someone is leaking family photos to the papers. The dressing room has gone very quiet.`,
    options: () => [
      { label: 'Let her investigate', hint: 'She has a plan. A very detailed plan.', effects: { spirit: -2 }, action: 'detective' },
      { label: 'Ban phones in the dressing room', hint: 'Spirit −4, Board trust +2', effects: { spirit: -4, boardTrust: 2 } },
      { label: 'Stay out of it', hint: 'His morale −8', effects: {}, playerMorale: -8 },
    ], defaultIndex: 2,
  },
  {
    id: 'robot-dog-mayor', category: 'dressing', tone: 'mixed', weight: 3, title: 'Robot dog elected mayor',
    when: c => withTrait(c, ['Clown']),
    body: (_c, x) => `${n(x)}'s robot dog has been elected mayor of Salford. He wants Tuesday off for the swearing-in.`,
    options: () => [
      { label: 'Give him the day off', hint: 'Spirit +6, his fitness −5', effects: { spirit: 6 }, playerFitness: -5 },
      { label: 'Refuse', hint: 'His morale −15', effects: {}, playerMorale: -15 },
      { label: 'Campaign together', hint: 'Fan mood +8, Confidence −2', effects: { fanMood: 8, confidence: -2 } },
    ], defaultIndex: 1,
  },
  {
    id: 'diva-armband', category: 'dressing', tone: 'bad', weight: 3, title: 'A Diva wants the armband',
    when: c => { const d = c.squad.filter(p => p.trait === 'Diva' && p.morale < 70); return d.length ? { player: c.pick(d) } : null; },
    body: (_c, x) => `${n(x)} has turned up to training in a gold armband he made himself. He wants to be captain.`,
    options: () => [
      { label: 'Give it to him', hint: 'His morale +20, Spirit −4', effects: { spirit: -4 }, playerMorale: 20 },
      { label: 'Refuse', hint: 'His morale −20', effects: {}, playerMorale: -20 },
      { label: 'Co-captains', hint: 'Media check: fan mood +4, or Chirpr mocks you', effects: { fanMood: 4 }, playerMorale: 5, mediaCheck: true, failEffects: { confidence: -4 } },
    ], defaultIndex: 1,
  },
  {
    id: 'night-out-photos', category: 'dressing', tone: 'bad', weight: 2, title: 'Night-out photos',
    when: c => (c.lastResult === 'W' && c.s.gaffer.stats.discipline < 60 ? { player: c.pick(c.squad) } : null),
    body: (c, x) => c.adult
      ? `Photos of ${n(x)} at 4am, dancing on a hover-karaoke bar with a traffic cone on his head, are all over Chirpr.`
      : `Photos of ${n(x)} losing a pub quiz very loudly are all over Chirpr.`,
    options: () => [
      { label: 'Fine him £0.2M', hint: 'Budget +0.2, Spirit −4', effects: { budget: 0.2, spirit: -4 } },
      { label: 'Drop him for a week', hint: 'He misses a match, morale −20', effects: {}, playerMorale: -20, action: 'drop-player' },
      { label: 'Ignore it', hint: 'Board trust −3', effects: { boardTrust: -3 } },
    ], defaultIndex: 2,
  },
  {
    id: 'hungover-training', category: 'dressing', tone: 'bad', weight: 6, title: 'Hungover at training',
    when: c => (c.nightOutLastWeek ? any() : null),
    body: c => c.adult
      ? 'Half the squad turned up to training in sunglasses. Someone is asleep in the ice bath. Someone else is still singing.'
      : 'The squad is exhausted after the team-bonding day. Someone fell asleep in the tactics meeting.',
    options: () => [
      { label: 'Run them into the ground', hint: 'Discipline lesson: fitness −10 squad, Confidence +3', effects: { confidence: 3 }, action: 'squad-fitness', playerFitness: -10 },
      { label: 'Recovery smoothies for all', hint: 'Budget −0.1, Spirit +3', effects: { budget: -0.1, spirit: 3 } },
      { label: 'Laugh it off', hint: 'Spirit +5, Board trust −2', effects: { spirit: 5, boardTrust: -2 } },
    ], defaultIndex: 1,
  },
  {
    id: 'star-wants-out', category: 'dressing', tone: 'bad', weight: 3, title: 'A player wants to leave',
    when: c => { const u = c.squad.filter(p => p.morale < 40); return u.length ? { player: c.pick(u) } : null; },
    body: (_c, x) => `${n(x)} has handed in a transfer request, written in lipstick on the dressing-room mirror.`,
    options: () => [
      { label: 'Promise him more minutes', hint: 'His morale +25', effects: {}, playerMorale: 25 },
      { label: 'Tell him to prove it', hint: 'His morale −10, Spirit −3', effects: { spirit: -3 }, playerMorale: -10 },
      { label: 'Freeze him out', hint: 'Spirit −8', effects: { spirit: -8 }, playerMorale: -30 },
    ], defaultIndex: 0,
  },
  {
    id: 'owner-pet', category: 'board', tone: 'mixed', weight: 2, title: 'The Owner AI wants a pet',
    when: any,
    body: () => 'The Owner AI has asked for a pet. Again. It has sent you a picture of a tiger with a heart emoji.',
    options: () => [
      { label: 'Buy a tiger (£2M)', hint: 'Board trust +8', effects: { budget: -2, boardTrust: 8 } },
      { label: 'Buy a goldfish', hint: 'Board trust +1', effects: { budget: -0.01, boardTrust: 1 } },
      { label: 'Refuse', hint: 'Board trust −5', effects: { boardTrust: -5 } },
    ], defaultIndex: 1,
  },
  {
    id: 'fans-protest', category: 'board', tone: 'bad', weight: 4, title: 'Fans protest the owner',
    when: c => (c.s.meters.fanMood < 40 ? any() : null),
    body: () => 'A banner reading “OWNER AI, OUT OF OUR CLOUD” is flown over the stadium by a drone.',
    options: () => [
      { label: 'Side with the fans', hint: 'Fan mood +12, Board trust −10', effects: { fanMood: 12, boardTrust: -10 } },
      { label: 'Side with the board', hint: 'Board trust +10, Fan mood −12', effects: { boardTrust: 10, fanMood: -12 } },
      { label: 'Stay quiet', hint: 'Both −3', effects: { boardTrust: -3, fanMood: -3 } },
    ], defaultIndex: 2,
  },
  {
    id: 'neon-kit', category: 'money', tone: 'mixed', weight: 3, title: 'Neon kit sponsor',
    when: c => (c.s.clubs.find(x => x.id === c.s.userClubId)!.budget < 20 ? any() : null),
    body: () => 'A hover-scooter brand will pay to print its logo on the kit. In neon. Glow-in-the-dark neon.',
    options: () => [
      { label: 'Accept (£6M)', hint: 'Fan mood −6', effects: { budget: 6, fanMood: -6 } },
      { label: 'Haggle', hint: 'Media check: £9M, or they walk', effects: { budget: 9, fanMood: -6 }, mediaCheck: true, failEffects: {} },
      { label: 'Refuse', hint: 'Nothing changes', effects: {} },
    ], defaultIndex: 2,
  },
  {
    id: 'roof-leak', category: 'money', tone: 'bad', weight: 1, title: 'Stadium roof leak',
    when: c => (c.home ? any() : null),
    body: () => 'The main stand roof is leaking onto the directors\' box. The Owner AI is short-circuiting slightly.',
    options: () => [
      { label: 'Repair it (£1.5M)', hint: 'Budget −1.5', effects: { budget: -1.5 } },
      { label: 'Buckets', hint: 'Fan mood −5, Board trust −3', effects: { fanMood: -5, boardTrust: -3 } },
    ], defaultIndex: 1,
  },
  {
    id: 'agent-threat', category: 'money', tone: 'bad', weight: 3, title: 'Agent threatens a move',
    when: c => { const p = c.squad.filter(x => x.contractYears <= 1).sort((a, b) => b.wage - a.wage)[0]; return p ? { player: p } : null; },
    body: (_c, x) => `${n(x)}'s agent says three clubs want him, and his contract is nearly up.`,
    options: () => [
      { label: 'Promise talks', hint: 'His morale +10', effects: {}, playerMorale: 10 },
      { label: 'Call the bluff', hint: 'His morale −15', effects: {}, playerMorale: -15 },
    ], defaultIndex: 0,
  },
  {
    id: 'food-poisoning', category: 'medical', tone: 'bad', weight: 2, title: 'Food poisoning on the away trip',
    when: c => (!c.home ? any() : null),
    body: () => 'The hotel prawns were a mistake. Several players are spending the night in a very small room.',
    options: () => [
      { label: 'Rest the sick ones', hint: 'Squad fitness −8', effects: {}, action: 'squad-fitness', playerFitness: -8 },
      { label: 'Investigate the hotel', hint: 'Media savvy check: Confidence +4 if you expose a rival, squad fitness −12', effects: { confidence: 4 }, mediaCheck: true, failEffects: { confidence: -2 }, action: 'squad-fitness', playerFitness: -12 },
    ], defaultIndex: 0,
  },
  {
    id: 'lucky-pants', category: 'medical', tone: 'mixed', weight: 2, title: 'Lucky pants lost',
    when: c => (c.s.gaffer.stats.luck < 50 ? any() : null),
    body: () => 'Your lucky pants are missing. The kitman swears he did not wash them. Nobody believes him.',
    options: () => [
      { label: 'Buy new ones', hint: 'Confidence −5', effects: { confidence: -5 } },
      { label: 'Search the laundry', hint: 'Confidence +4, Spirit +2', effects: { confidence: 4, spirit: 2 } },
    ], defaultIndex: 0,
  },
  {
    id: 'viral-blunder', category: 'media', tone: 'mixed', weight: 2, title: 'Viral training blunder',
    when: c => (c.squad.some(p => p.trait === 'Clown') || c.s.gaffer.stats.media < 40 ? any() : null),
    body: () => 'A clip of you falling over a training cone has 40 million views.',
    options: () => [
      { label: 'Laugh it off', hint: 'Fan mood +5', effects: { fanMood: 5 } },
      { label: 'Ban phones at training', hint: 'Spirit −5, Board trust +2', effects: { spirit: -5, boardTrust: 2 } },
    ], defaultIndex: 0,
  },
  {
    id: 'pundit-feud', category: 'media', tone: 'bad', weight: 4, title: 'Pundit feud',
    when: c => (c.lostLastTwo ? any() : null),
    body: c => (c.adult ? 'A pundit called your tactics “a dog\'s breakfast eaten by another dog”.' : 'A pundit called your tactics “a bit of a muddle”.'),
    options: () => [
      { label: 'Hit back on air', hint: 'Media check: Confidence +8, or −8', effects: { confidence: 8 }, mediaCheck: true, failEffects: { confidence: -8 } },
      { label: 'Ignore it', hint: 'Confidence −3', effects: { confidence: -3 } },
    ], defaultIndex: 1,
  },
  {
    id: 'rival-mind-games', category: 'media', tone: 'mixed', weight: 4, title: 'Rival mind games',
    when: c => (c.opp && (c.derby || c.oppManager === 'Mind-gamer') ? any() : null),
    body: c => `${c.opp?.name}'s manager says your team “bottles it when the hover-lights come on”.`,
    options: () => [
      { label: 'Fire back', hint: 'Media check: Confidence +6, or −6. Grudge +10', effects: { confidence: 6 }, mediaCheck: true, failEffects: { confidence: -6 }, grudge: 10 },
      { label: 'Rise above it', hint: 'Nothing changes', effects: {} },
    ], defaultIndex: 1,
  },
  {
    id: 'tabloid-sting', category: 'media', tone: 'bad', weight: 2, title: 'Tabloid sting',
    when: () => any(),
    body: c => (c.adult
      ? 'A “Space Sultan” in a gold suit wants to buy the club and asks you to say rude things about the Owner AI. On camera. With a fake beard on.'
      : 'A nosy blogger with a hidden camera asks what you really think of the Owner AI.'),
    options: () => [
      { label: 'Play along', hint: 'Media check: spot the sting, or front-page disaster', effects: { fanMood: 4 }, mediaCheck: true, failEffects: { boardTrust: -12, fanMood: -6 } },
      { label: 'Walk out', hint: 'Safe', effects: {} },
    ], defaultIndex: 1,
  },
  {
    id: 'bus-breakdown', category: 'chaos', tone: 'bad', weight: 2, title: 'Team bus breaks down',
    when: c => (!c.home ? any() : null),
    body: () => 'The team hover-bus has broken down on the M6 Skyway. A hover-taxi costs £0.5M because surge pricing.',
    options: () => [
      { label: 'Hover-taxis', hint: 'Budget −0.5', effects: { budget: -0.5 } },
      { label: 'Wait for the tow', hint: 'Squad fitness −10, Confidence −5', effects: { confidence: -5 }, action: 'squad-fitness', playerFitness: -10 },
    ], defaultIndex: 1,
  },
  {
    id: 'music-career', category: 'chaos', tone: 'mixed', weight: 2, title: 'A player launches a music career',
    when: c => withTrait(c, ['Clown', 'Diva']),
    body: (_c, x) => `${n(x)} has released a single called “Offside (Of My Heart)”. It is number 3 in Belgium.`,
    options: () => [
      { label: 'Support him', hint: 'His morale +15, his fitness −5', effects: {}, playerMorale: 15, playerFitness: -5 },
      { label: 'Forbid it', hint: 'His morale −20', effects: {}, playerMorale: -20 },
    ], defaultIndex: 0,
  },
  {
    id: 'testimonial', category: 'chaos', tone: 'good', weight: 2, title: "A legend's testimonial",
    when: c => { const v = c.squad.filter(p => p.age >= 33); return v.length ? { player: c.pick(v) } : null; },
    body: (_c, x) => `${n(x)} wants a testimonial match before he retires to open a hover-pub.`,
    options: () => [
      { label: 'Host it', hint: 'Budget +2, Spirit +5, squad fitness −10', effects: { budget: 2, spirit: 5 }, action: 'squad-fitness', playerFitness: -10 },
      { label: 'Decline', hint: 'Fan mood −5', effects: { fanMood: -5 } },
    ], defaultIndex: 0,
  },
];

// ---------- Chirpr ----------

export const FAN_WIN = ['WE ARE SO BACK.', 'Best team in the Hyperleague. Fight me.', 'Gaffer in. Gaffer forever.', 'Book the open-top hover-bus.'];
export const FAN_WIN_ADULT = ['Absolutely bloody magnificent.', 'Get in, you beauties! Drinks are on me (they are not).'];
export const FAN_DRAW = ['A point is a point. A boring, boring point.', 'Fine. Whatever. See you Saturday.'];
export const FAN_LOSS = ['Gaffer out? Gaffer out.', 'My nan presses better than our midfield. She is a hologram.', 'Cancel my season ticket. Actually, do not, it is non-refundable.'];
export const FAN_LOSS_ADULT = ['What the bloody hell was that?', 'That was a pile of absolute rubbish and I paid £90 for a pie.'];
export const FAN_HANDLES = ['@stretford_endgame', '@hover_ultra_89', '@pie_critic', '@season_ticket_sue', '@dropkick_fanclub', '@untied_til_i_die'];

export const RIVAL_LINES: Record<Personality, string[]> = {
  'Mind-gamer': ['Interesting result for them. Very interesting. I say no more.', 'I hear their dressing room is not happy. I hear things.'],
  Purist: ['Football should be played on the grass, not in the air. Some teams forget.', 'Respect to them, but they will never pass the ball like us.'],
  'Bus-parker': ['A point away is a win. Three points is greedy.', 'We came for a 0–0 and we nearly got it.'],
  Hothead: ['The referee was a disgrace. I will not be fined for saying this. I will be fined anyway.', 'I would like to fight the fourth official. Respectfully.'],
};
