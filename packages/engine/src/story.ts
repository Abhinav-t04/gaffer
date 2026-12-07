/**
 * Story layer rules (build step 4): random events, Legends moments, rival
 * managers and grudges, derbies, referees, weather, Chirpr and loans.
 * Content lives in story-data.ts.
 */
import { hash01 } from './hash';
import type { HalfTimeResult, MatchOptions } from './match';
import { Rng } from './rng';
import {
  EVENTS, FAN_DRAW, FAN_HANDLES, FAN_LOSS, FAN_LOSS_ADULT, FAN_WIN, FAN_WIN_ADULT, LEGENDS, MANAGER_FIRST,
  MANAGER_LAST, PERSONALITIES, REFEREES, RIVALRIES, RIVAL_LINES, type EventCtx,
} from './story-data';
import type { Chirp, Club, Fixture, GameState, MatchResult, Player, Tactic, Weather } from './types';

const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
const money = (v: number) => Math.round(v * 10) / 10;
/** Weeks counted across seasons, so cooldowns and loans cross the summer. */
export const absWeek = (season: number, week: number) => (season - 1) * 38 + week;

/** Fill story fields for saves made before step 4. */
export function ensureStory(s: GameState): GameState {
  const x = s as Partial<GameState> & GameState;
  x.adultContent ??= true;
  x.grudges ??= {};
  x.moments ??= [];
  x.chirps ??= [];
  x.loan ??= null;
  x.eventLog ??= {};
  x.flags ??= {};
  if (!x.managers || Object.keys(x.managers).length === 0) {
    x.managers = {};
    for (const c of x.clubs) {
      if (c.id === x.userClubId) continue;
      const h = (k: string) => hash01(`${k}:${c.id}:${x.seed}`);
      x.managers[c.id] = {
        name: `${MANAGER_FIRST[Math.floor(h('f') * MANAGER_FIRST.length)]} ${MANAGER_LAST[Math.floor(h('l') * MANAGER_LAST.length)]}`,
        personality: PERSONALITIES[Math.floor(h('p') * PERSONALITIES.length)]!,
        media: 30 + Math.floor(h('m') * 60),
      };
    }
  }
  return x;
}

export function isDerby(a: string, b: string): boolean {
  return RIVALRIES.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
}

export function refereeFor(s: GameState, f: Fixture): (typeof REFEREES)[number] {
  return REFEREES[Math.floor(hash01(`ref:${s.seed}:${s.season}:${f.week}:${f.home}`) * REFEREES.length)]!;
}

export function weatherFor(s: GameState, f: Fixture): Weather {
  const h = hash01(`wx:${s.seed}:${s.season}:${f.week}:${f.home}`);
  const winter = f.week >= 14 && f.week <= 26;
  if (h < 0.55) return 'Clear';
  if (h < 0.77) return 'Rain';
  if (h < 0.87) return 'Wind';
  if (h < 0.95) return winter ? 'Snow' : 'Rain';
  return 'Fog';
}

/** AI tactics bend to the manager's personality. */
export function personalityTactic(s: GameState, clubId: string, t: Tactic): Tactic {
  const m = s.managers?.[clubId];
  if (!m) return t;
  switch (m.personality) {
    case 'Bus-parker': return { ...t, mentality: 'Cautious', style: 'Counter', line: 'Deep' };
    case 'Purist': return { ...t, style: 'Possession' };
    case 'Hothead': return { ...t, mentality: t.mentality === 'Cautious' ? 'Balanced' : 'Attacking', tempo: 'Fast' };
    default: return t;
  }
}

// ---------- Legends moments ----------

export function canMoment(s: GameState, id: string): boolean {
  const thisSeason = s.moments.filter(m => m.season === s.season).length;
  if (thisSeason >= 3) return false;
  return !s.moments.some(m => m.id === id && s.season - m.season < 2);
}

export function recordMoment(s: GameState, id: string, text: string): void {
  s.moments.push({ id, name: LEGENDS[id]?.name ?? id, season: s.season, week: s.week, text });
  s.log.push(`LEGENDS MOMENT: ${LEGENDS[id]?.name ?? id}. ${text}`);
}

function userResults(s: GameState): ('W' | 'D' | 'L')[] {
  return s.fixtures
    .filter(f => f.homeGoals !== undefined && (f.home === s.userClubId || f.away === s.userClubId))
    .sort((a, b) => a.week - b.week)
    .map(f => {
      const home = f.home === s.userClubId;
      const mine = home ? f.homeGoals! : f.awayGoals!, theirs = home ? f.awayGoals! : f.homeGoals!;
      return mine > theirs ? 'W' : mine < theirs ? 'L' : 'D';
    });
}

function tableNow(s: GameState): { clubId: string; points: number }[] {
  const tier = s.clubs.find(c => c.id === s.userClubId)?.tier ?? 1;
  const pts = new Map(s.clubs.filter(c => (c.tier ?? 1) === tier).map(c => [c.id, 0]));
  for (const f of s.fixtures) {
    if (f.comp || f.homeGoals === undefined || f.awayGoals === undefined || !pts.has(f.home) || !pts.has(f.away)) continue;
    if (f.homeGoals > f.awayGoals) pts.set(f.home, pts.get(f.home)! + 3);
    else if (f.homeGoals < f.awayGoals) pts.set(f.away, pts.get(f.away)! + 3);
    else { pts.set(f.home, pts.get(f.home)! + 1); pts.set(f.away, pts.get(f.away)! + 1); }
  }
  return [...pts.entries()].map(([clubId, points]) => ({ clubId, points: points - (s.deductions?.[clubId] ?? 0) })).sort((a, b) => b.points - a.points);
}

export interface UserMatchSetup {
  options: MatchOptions;
  /** Edge change for the user before kick-off (Cold Wet Night). */
  edgeDelta: number;
  preNotes: string[];
}

/** Referee, weather, derby cards and which Legends moments may fire in the user's match. */
export function setupUserMatch(s: GameState, f: Fixture, rng: Rng): UserMatchSetup {
  const userSide: 'home' | 'away' = f.home === s.userClubId ? 'home' : 'away';
  const opp = userSide === 'home' ? f.away : f.home;
  const ref = refereeFor(s, f);
  const weather = weatherFor(s, f);
  const derby = isDerby(f.home, f.away);
  const allow = ['hand-of-dios', 'ghost-goal', 'panenka', 'kungfu', 'bite', 'halfway'].filter(id => canMoment(s, id));
  const opts: MatchOptions = { cardMultiplier: ref.strictness * (derby ? 2 : 1), weather, referee: ref.name, userSide, allowMoments: allow };
  const preNotes: string[] = [];
  let edgeDelta = 0;
  const squad = s.players.filter(p => p.clubId === s.userClubId);
  const t = tableNow(s);
  const myPos = t.findIndex(r => r.clubId === s.userClubId);
  // 93:20: final day, title on the line.
  if (f.week === 38 && myPos <= 1 && Math.abs(t[0]!.points - t[1]!.points) <= 3 && canMoment(s, '9320')) {
    opts.lateBoost = { side: userSide, from: 85, mult: 3 };
    opts.allowMoments = [...allow, '9320'];
  }
  // The Slip: title run-in, tired legs.
  if (f.week >= 34 && myPos <= 1 && s.meters.stamina < 75 && canMoment(s, 'slip') && rng.chance(0.15)) {
    opts.slip = true;
    opts.allowMoments = [...(opts.allowMoments ?? []), 'slip'];
  }
  // The Cold Wet Night: rain away, flair players, nobody hard as nails.
  if (weather === 'Rain' && userSide === 'away' && squad.some(p => p.attrs.tec >= 80) && !squad.some(p => p.trait === 'Hard as nails')
    && canMoment(s, 'cold-wet-night') && rng.chance(0.25)) {
    edgeDelta -= 6;
    const text = `Away at ${s.clubs.find(c => c.id === opp)?.name} in the pouring rain. Can your flair players do it on a cold wet night? Technique −15%.`;
    recordMoment(s, 'cold-wet-night', text);
    preNotes.push(text);
  }
  const hairdryerRoll = rng.next();
  opts.onHalfTime = (h, a) => halfTime(s, userSide, h, a, hairdryerRoll < 0.5);
  return { options: opts, edgeDelta, preNotes };
}

/** Half-time team talk; the Hairdryer when losing with Motivation 70+. */
function halfTime(s: GameState, side: 'home' | 'away', h: number, a: number, hairdryerLuck: boolean): HalfTimeResult {
  const mine = side === 'home' ? h : a, theirs = side === 'home' ? a : h;
  const adult = s.adultContent;
  const edgeKey = side === 'home' ? 'homeEdge' : 'awayEdge';
  if (mine < theirs && hairdryerLuck && s.gaffer.stats.motivation >= 70 && canMoment(s, 'hairdryer')) {
    for (const p of s.players.filter(x => x.clubId === s.userClubId && x.trait === 'Diva')) p.morale = clamp(p.morale - 15);
    recordMoment(s, 'hairdryer', 'A half-time rant so loud the hover-drones fled the stadium.');
    return {
      [edgeKey]: 10,
      lines: [{ kind: 'talk', momentId: 'hairdryer', text: adult
        ? 'THE HAIRDRYER. You scream so loud that the tactics board catches fire. “That was an absolute bloody disgrace!” The Divas are sulking. Everyone else is terrified.'
        : 'THE HAIRDRYER. You shout so loud that the tactics board falls over. “That was not good enough!” The Divas are sulking. Everyone else is terrified.' }],
    };
  }
  const text = mine < theirs
    ? (adult ? 'Team talk: “What the bloody hell was that? Same again and you are all walking home.”' : 'Team talk: “Not good enough. Same again and you are all walking home.”')
    : mine > theirs ? 'Team talk: “Keep it tight. Nobody do anything stupid. Especially you, Dropkick.”'
      : 'Team talk: “It is there for us. One goal. Go and get it.”';
  return { lines: [{ kind: 'talk', text }] };
}

// ---------- After the user's match ----------

const LATE_WINNER = '9320';

export function afterUserMatch(s: GameState, rng: Rng, m: MatchResult, gpMult: number): string[] {
  const notes: string[] = [];
  const home = m.home === s.userClubId;
  const opp = home ? m.away : m.home;
  const mine = home ? m.homeGoals : m.awayGoals, theirs = home ? m.awayGoals : m.homeGoals;
  const derby = isDerby(m.home, m.away);
  const oppName = s.clubs.find(c => c.id === opp)?.name ?? opp;

  // Moments that happened in the match.
  for (const mo of m.moments) {
    const ev = m.events.find(e => e.momentId === mo.id);
    if (mo.id === LATE_WINNER) continue;
    if (!s.moments.some(x => x.id === mo.id && x.season === s.season && x.week === s.week)) recordMoment(s, mo.id, ev?.text ?? LEGENDS[mo.id]?.name ?? mo.id);
    if (mo.id === 'kungfu') { s.meters.fanMood = clamp(s.meters.fanMood + 6); s.meters.boardTrust = clamp(s.meters.boardTrust - 8); }
    if (mo.id === 'bite') { const p = s.players.find(x => x.id === mo.playerId); if (p) p.morale = clamp(p.morale - 20); }
    if (mo.id === 'ghost-goal') s.grudges[opp] = clamp((s.grudges[opp] ?? 0) + 5);
  }
  // 93:20: a winner in the 89th minute or later on the final day.
  const lateGoal = m.events.some(e => (e.kind === 'goal' || e.kind === 'penalty-goal') && e.side === (home ? 'home' : 'away') && e.minute >= 89);
  if (s.week === 38 && mine === theirs + 1 && lateGoal && canMoment(s, LATE_WINNER)) {
    recordMoment(s, LATE_WINNER, `A winner in the dying seconds against ${oppName}. The title race goes to the wire.`);
    s.gafferPoints += Math.round(300 * gpMult);
  }

  // Grudges: they hate losing to you; you hate losing to them.
  const g = (derby ? 2 : 1) * (mine > theirs ? 4 : mine < theirs ? 6 : 1);
  s.grudges[opp] = clamp((s.grudges[opp] ?? 0) + g);
  if (derby) s.meters.fanMood = clamp(s.meters.fanMood + (mine > theirs ? 4 : mine < theirs ? -4 : 0));

  const results = userResults(s);
  // Pizza in the Tunnel: derby loss after 8 unbeaten.
  if (derby && mine < theirs && results.length >= 9 && results.slice(-9, -1).every(r => r !== 'L') && canMoment(s, 'pizza')) {
    const u = s.clubs.find(c => c.id === s.userClubId)!;
    u.budget = money(u.budget - 0.3);
    s.grudges[opp] = clamp((s.grudges[opp] ?? 0) + 20);
    s.meters.spirit = clamp(s.meters.spirit + 5);
    recordMoment(s, 'pizza', `After the defeat at ${oppName}, a slice of pizza flies down the tunnel. Fined £0.3M. Strangely bonding.`);
  }
  // 5,000-1: a bottom-half club top at Christmas.
  const t = tableNow(s);
  const myTier = s.clubs.find(c => c.id === s.userClubId)?.tier ?? 1;
  const repRank = s.clubs.filter(c => (c.tier ?? 1) === myTier).sort((a, b) => b.rep - a.rep).findIndex(c => c.id === s.userClubId) + 1;
  if (s.week === 19 && repRank > 10 && t[0]?.clubId === s.userClubId && canMoment(s, '5000-1')) {
    s.flags.fairytale = s.season;
    recordMoment(s, '5000-1', 'Top of the league at Christmas. The bookies had you at 5,000–1. Spirit will not drop below 70 this season.');
  }
  // The Invincibles: unbeaten after 30.
  if (s.week === 30 && results.length >= 30 && !results.includes('L') && canMoment(s, 'invincibles')) {
    s.flags.invincibles = s.season;
    recordMoment(s, 'invincibles', 'Unbeaten after 30 games. Finish the job for +500 Gaffer Points.');
  }

  addMatchChirps(s, rng, m, oppName, opp, mine, theirs);
  return notes;
}

export function chirp(s: GameState, c: Omit<Chirp, 'id' | 'season' | 'week'>): void {
  s.chirps.push({ ...c, id: `c${s.season}-${s.week}-${s.chirps.length}`, season: s.season, week: s.week });
  if (s.chirps.length > 60) s.chirps.splice(0, s.chirps.length - 60);
}

function addMatchChirps(s: GameState, rng: Rng, m: MatchResult, oppName: string, opp: string, mine: number, theirs: number): void {
  const adult = s.adultContent;
  const pool = mine > theirs ? (adult ? [...FAN_WIN, ...FAN_WIN_ADULT] : FAN_WIN) : mine < theirs ? (adult ? [...FAN_LOSS, ...FAN_LOSS_ADULT] : FAN_LOSS) : FAN_DRAW;
  const likes = () => rng.int(200, 40000);
  for (let i = 0; i < 2; i++) {
    const handle = rng.pick(FAN_HANDLES);
    chirp(s, { author: handle.slice(1).replace(/_/g, ' '), handle, text: rng.pick(pool), kind: 'fan', likes: likes() });
  }
  const scorer = m.events.filter(e => e.kind === 'goal' && e.side === (m.home === s.userClubId ? 'home' : 'away')).map(e => s.players.find(p => p.id === e.playerId)).find(Boolean) as Player | undefined;
  if (scorer) chirp(s, { author: scorer.name, handle: `@${scorer.name.toLowerCase().replace(/[^a-z]/g, '_')}`, text: rng.pick(mine > theirs ? ['Big goal. Bigger team. Bigger hover-boots.', 'For the fans. And my robot dog.', 'Never in doubt (it was in doubt).'] : mine < theirs ? ['Nice to score. Gutted with the result. We go again.', 'Goals mean nothing without the points. Back to work.'] : ['A point is a point. Glad to help.', 'Should have been three. Next week.']), kind: 'player', likes: likes() });
  const mgr = s.managers[opp];
  if (mgr && ((s.grudges[opp] ?? 0) > 30 || isDerby(m.home, m.away))) {
    chirp(s, { author: mgr.name, handle: `@${mgr.name.toLowerCase().replace(/[^a-z]/g, '_')}`, text: rng.pick(RIVAL_LINES[mgr.personality]), kind: 'rival', likes: likes() });
  }
  const xgMine = m.home === s.userClubId ? m.homeXg : m.awayXg, xgTheirs = m.home === s.userClubId ? m.awayXg : m.homeXg;
  chirp(s, { author: 'Hyperleague Stats', handle: '@hl_numbers', text: `Expected goals ${xgMine}–${xgTheirs} against ${oppName}. ${Math.abs(xgMine - xgTheirs) < 0.4 ? 'Coin flip.' : xgMine > xgTheirs ? 'Deserved.' : 'Daylight robbery.'}`, kind: 'stats', likes: likes() });
  const trust = s.meters.boardTrust;
  chirp(s, { author: 'Owner AI', handle: '@untied_board', text: trust > 65 ? 'Acceptable. Trust +2%. The pet request is still pending.' : trust > 40 ? 'Noted. Recalculating your future.' : 'Your contract has been moved to the recycle bin.', kind: 'owner', likes: likes() });
  const offer = s.pending.find(d => d.kind === 'offer');
  if (offer) chirp(s, { author: 'Transfer Gossip Bot', handle: '@itk_maybe', text: `EXCLUSIVE: ${offer.title}. Source: my cousin who parks hover-cars.`, kind: 'rumour', likes: likes() });

  // Post as the gaffer: hype starts grudges, humble is safe.
  s.pending.push({
    id: `chirp-${s.season}-${s.week}`, kind: 'chirp', title: 'Post on Chirpr', fromClubId: opp,
    body: `${mine}–${theirs} against ${oppName}. Say something?`, defaultIndex: 3,
    options: [
      { label: 'Proud of the lads.', hint: 'Fan mood +2', effects: { fanMood: 2 }, action: 'post', post: 'Proud of the lads. On to the next one.' },
      { label: mine > theirs ? `${oppName} are a pub team. Book the bus.` : 'The referee needs glasses. Hover-glasses.', hint: 'Fan mood +6, grudge +10, Board trust −2', effects: { fanMood: 6, boardTrust: -2 }, grudge: 10, action: 'post', post: mine > theirs ? `${oppName} are a pub team. Book the open-top bus.` : 'The referee needs glasses. Hover-glasses.' },
      { label: 'We were lucky. Lots to work on.', hint: 'Fan mood −2, Board trust +3', effects: { fanMood: -2, boardTrust: 3 }, action: 'post', post: 'We were lucky. Lots to work on.' },
      { label: 'Say nothing', hint: 'Nothing changes', effects: {} },
    ],
  });
}

// ---------- Weekly random events and loans ----------

export function generateStoryEvents(s: GameState, rng: Rng, badShare: number): void {
  ensureStory(s);
  if (s.sacked || s.week > 38) return;
  const user = s.clubs.find(c => c.id === s.userClubId)!;
  const fx = s.fixtures.find(f => !f.comp && f.week === s.week && (f.home === s.userClubId || f.away === s.userClubId));
  const oppId = fx ? (fx.home === s.userClubId ? fx.away : fx.home) : undefined;
  const opp: Club | undefined = oppId ? s.clubs.find(c => c.id === oppId) : undefined;
  const results = userResults(s);
  const ctx: EventCtx = {
    s, squad: s.players.filter(p => p.clubId === s.userClubId), ...(opp ? { opp } : {}),
    ...(oppId && s.managers[oppId] ? { oppManager: s.managers[oppId]!.personality } : {}),
    home: fx?.home === s.userClubId, ...(results.length ? { lastResult: results[results.length - 1]! } : {}),
    lostLastTwo: results.length >= 2 && results.slice(-2).every(r => r === 'L'),
    nightOutLastWeek: s.flags.nightOut === absWeek(s.season, s.week - 1),
    derby: !!fx && isDerby(fx.home, fx.away), adult: s.adultContent,
    pick: xs => rng.pick(xs),
  };

  // Loans when the budget is below zero: a loan shark (or a strict bank in Family-friendly mode).
  if (user.budget < 0 && !s.loan && !s.pending.some(d => d.id.startsWith('loan-'))) {
    const shark = s.adultContent;
    s.pending.push({
      id: `loan-${s.season}-${s.week}`, kind: 'event', title: shark ? 'A friendly man with a loan' : 'The bank calls', defaultIndex: 1,
      body: shark
        ? 'A man in a very shiny tracksuit offers £10M, “no questions asked”. You owe £14M in 4 weeks. He mentions your training ground is “very flammable”.'
        : 'The Hyperbank offers £10M. You owe £11M in 8 weeks, with late fees if you miss it.',
      options: [
        { label: 'Take the £10M', hint: shark ? 'Owe £14M in 4 weeks' : 'Owe £11M in 8 weeks', effects: {}, action: shark ? 'loan-shark' : 'loan-bank' },
        { label: 'No thanks', hint: 'Stay in the red', effects: {} },
      ],
    });
  }
  checkLoan(s);

  const roll = rng.next();
  const count = roll < 0.35 ? 0 : roll < 0.85 ? 1 : 2;
  const used = new Set<string>();
  for (let i = 0; i < count; i++) {
    const now = absWeek(s.season, s.week);
    const eligible = EVENTS.flatMap(e => {
      if (used.has(e.category)) return [];
      const last = s.eventLog[e.id];
      if (last !== undefined && now - last < 8) return [];
      const subj = e.when(ctx);
      return subj ? [{ e, subj }] : [];
    });
    if (!eligible.length) break;
    const weights = eligible.map(({ e }) => e.weight * (e.tone === 'bad' ? badShare / 0.4 : 1));
    const { e, subj } = rng.weighted(eligible, weights);
    used.add(e.category);
    s.eventLog[e.id] = now;
    s.pending.push({
      id: `ev-${e.id}-${s.season}-${s.week}`, kind: 'event', title: e.title, body: e.body(ctx, subj),
      options: e.options(ctx, subj), defaultIndex: e.defaultIndex,
      ...(subj.player ? { playerId: subj.player.id } : {}), ...(oppId ? { fromClubId: oppId } : {}),
    });
  }
}

/** Loan due: repay automatically if you can, otherwise pay the price. */
function checkLoan(s: GameState): void {
  const loan = s.loan;
  if (!loan || absWeek(s.season, s.week) < loan.due) return;
  const user = s.clubs.find(c => c.id === s.userClubId)!;
  if (user.budget >= loan.owed) {
    user.budget = money(user.budget - loan.owed);
    s.log.push(`Loan repaid: £${loan.owed}M.`);
    s.loan = null;
    return;
  }
  if (loan.shark) {
    for (const p of s.players.filter(x => x.clubId === s.userClubId)) p.fitness = clamp(p.fitness - 20);
    s.meters.spirit = clamp(s.meters.spirit - 10);
    loan.owed = money(loan.owed + 4);
    s.log.push(`Missed the loan payment. The training ground has been “redecorated”. Fitness −20, Spirit −10. You now owe £${loan.owed}M in 2 weeks.`);
    chirp(s, { author: 'Local News', handle: '@salford_hover_news', text: 'Mysterious overnight “redecoration” at Untied\'s training ground. Police are “not interested”.', kind: 'rumour', likes: 5200 });
  } else {
    s.meters.boardTrust = clamp(s.meters.boardTrust - 10);
    loan.owed = money(loan.owed + 1);
    s.log.push(`Missed the bank payment. Late fee added and the board is furious. You now owe £${loan.owed}M in 2 weeks.`);
  }
  loan.due = absWeek(s.season, s.week) + 2;
}

export function takeLoan(s: GameState, shark: boolean): void {
  const user = s.clubs.find(c => c.id === s.userClubId)!;
  user.budget = money(user.budget + 10);
  s.loan = { owed: shark ? 14 : 11, shark, due: absWeek(s.season, s.week) + (shark ? 4 : 8) };
  s.log.push(shark ? 'Took £10M from the man in the shiny tracksuit. Owe £14M in 4 weeks.' : 'Took a £10M bank loan. Owe £11M in 8 weeks.');
}

export { EVENTS, LEGENDS };
export const rngFrom = Rng.fromState;
