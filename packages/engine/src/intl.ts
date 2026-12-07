/**
 * International breaks (v1.2). Four a season. Your best players go away and
 * things happen that you cannot control: some good, some bad. Players who
 * stay home have their own week. Other clubs' players get the same rolls, so
 * the league stays fair. At the top, a national team may offer you a second job.
 */
import { overall } from './positions';
import { recordMoment } from './story';
import type { Rng } from './rng';
import type { Decision, GameState, Player } from './types';

/** A break follows these league weeks. */
export const BREAK_AFTER = [8, 15, 26, 33];

const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
const NATIONS = ['Hover-England', 'New Scotland', 'Lunar Wales', 'Greater Ireland', 'The Martian Republic', 'Neo-Brazil', 'Orbital France', 'Atlantis United', 'Space Spain', 'Deep-Sea Germany'];

import type { IntlBreak } from './types';
export type { IntlBreak };

/** Chance a player is called up: nobody below 68, almost everyone above 85. */
export const callUpChance = (p: Player) => Math.max(0, Math.min(0.95, (overall(p) - 66) / 20));

type Outcome = { w: number; tone: 'good' | 'bad' | 'mixed'; run: (p: Player, nation: string, adult: boolean) => string };

/** What happens to a called-up player. Weights favour the quiet outcomes. */
const AWAY: Outcome[] = [
  { w: 30, tone: 'mixed', run: (p, n) => { p.fitness = clamp(p.fitness - 8); return `${p.name} played twice for ${n}. Back a bit tired.`; } },
  { w: 10, tone: 'good', run: (p, n) => { p.morale = clamp(p.morale + 12); p.attrs.men = Math.min(99, p.attrs.men + 1); return `${p.name} scored the winner for ${n}. He is walking on air. Morale +12, Mentality +1.`; } },
  { w: 8, tone: 'good', run: (p, n) => { p.morale = clamp(p.morale + 8); return `${p.name} was named captain of ${n} for the first time. Morale +8.`; } },
  { w: 6, tone: 'good', run: (p) => { p.fitness = clamp(p.fitness + 5); p.morale = clamp(p.morale + 5); return `${p.name} sat on the bench all week and came back rested and smug.`; } },
  { w: 10, tone: 'bad', run: (p, n) => { p.injuredWeeks = Math.max(p.injuredWeeks, 1 + Math.floor(((p.attrs.pac + p.age) % 5))); return `${p.name} got injured playing for ${n}. Out for ${p.injuredWeeks} week${p.injuredWeeks === 1 ? '' : 's'}. Nobody asked you.`; } },
  { w: 8, tone: 'bad', run: (p) => { p.fitness = clamp(p.fitness - 22); return `${p.name} flew back from the Mars qualifier via three hyperloops. Jet-lagged to bits: fitness −22.`; } },
  { w: 6, tone: 'bad', run: (p, n) => { p.morale = clamp(p.morale - 12); return `${p.name} was dropped by ${n} and blames your training methods on national TV. Morale −12.`; } },
  { w: 5, tone: 'bad', run: (p, _n, a) => { p.morale = clamp(p.morale - 15); return a ? `${p.name}'s international teammates told him he is "too good for your club". He has started liking estate-agent posts in Madrid-on-Sea. Morale −15.` : `${p.name}'s international teammates told him he is "too good for your club". Morale −15.`; } },
  { w: 4, tone: 'bad', run: (p) => { p.morale = clamp(p.morale - 6); return `${p.name} was sent off in a friendly and is now a meme. Morale −6.`; } },
];

/** What happens to the players left at home. One of these per break. */
const HOME: Outcome[] = [
  { w: 10, tone: 'good', run: p => { p.attrs.tec = Math.min(99, p.attrs.tec + 1); return `With the stars away, ${p.name} trained with the first team all week. Technique +1.`; } },
  { w: 8, tone: 'good', run: p => { p.morale = clamp(p.morale + 10); return `${p.name} organised a squad paintball day. Morale +10.`; } },
  { w: 6, tone: 'bad', run: p => { p.injuredWeeks = Math.max(p.injuredWeeks, 1); return `${p.name} pulled a hamstring in a five-a-side against the kit men. Out for a week.`; } },
  { w: 5, tone: 'bad', run: (p, _n, a) => { p.morale = clamp(p.morale - 8); return a ? `${p.name} was photographed at a hover-casino at 3am during the break. The board is not amused.` : `${p.name} skipped recovery to go to a theme park. The board is not amused.`; } },
  { w: 6, tone: 'mixed', run: p => `${p.name} spent the break learning the bagpipes. The dressing room is divided.` },
];

function weighted(rng: Rng, xs: Outcome[]): Outcome {
  return rng.weighted(xs, xs.map(x => x.w));
}

/** Play an international break. Returns notes; records a break report for the hub. */
export function internationalBreak(s: GameState, rng: Rng, afterWeek: number): string[] {
  const adult = s.adultContent;
  const lines: IntlBreak['lines'] = [];
  const nationOf = (p: Player) => NATIONS[(p.name.length * 7 + p.id.length) % NATIONS.length]!;
  // Everyone in the league rolls, so rivals lose players to injuries too.
  for (const p of s.players) {
    if (p.clubId === 'free' || p.injuredWeeks > 0 || rng.next() >= callUpChance(p)) continue;
    const o = weighted(rng, AWAY);
    const text = o.run(p, nationOf(p), adult);
    if (p.clubId === s.userClubId) lines.push({ text, tone: o.tone });
  }
  const home = s.players.filter(p => p.clubId === s.userClubId && callUpChance(p) < 0.2 && p.injuredWeeks === 0);
  if (home.length) {
    const o = weighted(rng, HOME);
    lines.push({ text: o.run(rng.pick(home), '', adult), tone: o.tone });
  }
  // Something nobody plans for.
  const roll = rng.next();
  if (roll < 0.08) {
    s.meters.spirit = clamp(s.meters.spirit - 4);
    lines.push({ text: 'A solar flare grounded every hyperloop for two days. Half your internationals got home on Thursday night. Spirit −4.', tone: 'bad' });
    for (const p of s.players.filter(x => x.clubId === s.userClubId && callUpChance(x) >= 0.4)) p.fitness = clamp(p.fitness - 10);
  } else if (roll < 0.14) {
    s.meters.fanMood = clamp(s.meters.fanMood + 5);
    lines.push({ text: 'Your club shop sold out of shirts after a viral clip from the internationals. Fan mood +5, budget +£0.3M.', tone: 'good' });
    const u = s.clubs.find(c => c.id === s.userClubId)!; u.budget = Math.round((u.budget + 0.3) * 10) / 10;
  }
  if (!lines.length) lines.push({ text: 'Nobody got called up. A very quiet week of training. Suspiciously quiet.', tone: 'mixed' });
  if (s.flags.nationalJob) lines.push(...nationalWindow(s, rng));
  s.intlBreaks = [...(s.intlBreaks ?? []), { season: s.season, afterWeek, lines }].slice(-6);
  const bad = lines.filter(l => l.tone === 'bad').length, good = lines.filter(l => l.tone === 'good').length;
  return [`International break: ${good} good, ${bad} bad. Full report on the hub.`];
}

// ---------- The national team job ----------

export function nationalJobOffer(s: GameState): Decision | null {
  if (s.flags.nationalJob || s.flags.nationalAsked === s.season) return null;
  const good = (s.career ?? []).filter(c => (c.tier ?? 1) === 1 && c.position <= 4).length;
  if (good < 2 && !(s.career ?? []).some(c => c.position === 1 && (c.tier ?? 1) === 1)) return null;
  s.flags.nationalAsked = s.season;
  return {
    id: `national-${s.season}`, kind: 'board', title: 'A national team calls',
    body: 'Hover-England want you as their manager, part time, alongside the club. Internationals in every break and a summer tournament. The Owner AI says it is "fine" in a voice that suggests it is not fine.',
    options: [
      { label: 'Take both jobs', hint: 'Internationals every break; spirit −2 each break; summer tournament glory', effects: { fanMood: 8, boardTrust: -4 }, action: 'national-yes' },
      { label: 'Club first', hint: 'Board trust +5', effects: { boardTrust: 5 } },
    ],
    defaultIndex: 1,
  };
}

function nationalWindow(s: GameState, rng: Rng): IntlBreak['lines'] {
  const out: IntlBreak['lines'] = [];
  s.meters.spirit = clamp(s.meters.spirit - 2);
  let w = 0, l = 0;
  for (let i = 0; i < 2; i++) {
    const opp = NATIONS[rng.int(1, NATIONS.length - 1)]!;
    const r = rng.next();
    if (r < 0.52) { w++; out.push({ text: `Hover-England beat ${opp} ${rng.int(1, 3)}–0.`, tone: 'good' }); }
    else if (r < 0.78) out.push({ text: `Hover-England drew with ${opp}.`, tone: 'mixed' });
    else { l++; out.push({ text: `Hover-England lost to ${opp}. The tabloids want your head on two jobs.`, tone: 'bad' }); }
  }
  s.flags.natWins = (s.flags.natWins ?? 0) + w;
  s.gafferPoints += w * 15;
  if (l === 2) s.meters.boardTrust = clamp(s.meters.boardTrust - 3);
  return out;
}

/** Season end: the summer tournament for a national manager. Four knockout rounds. */
export function summerTournament(s: GameState, rng: Rng): string[] {
  if (!s.flags.nationalJob) return [];
  const form = Math.min(0.75, 0.55 + (s.flags.natWins ?? 0) * 0.02);
  const rounds = ['group stage', 'quarter-final', 'semi-final', 'final'];
  for (let i = 0; i < rounds.length; i++) {
    if (!rng.chance(form)) {
      s.flags.natWins = 0;
      return [`Summer tournament: Hover-England go out in the ${rounds[i]}.`];
    }
  }
  s.flags.natWins = 0;
  s.gafferPoints += 300;
  s.flags.natTrophy = (s.flags.natTrophy ?? 0) + 1;
  recordMoment(s, 'national', `Hover-England win the summer tournament with you in charge. Open-top hover-bus, the lot.`);
  return ['SUMMER TOURNAMENT WINNERS. Hover-England lift the trophy. +300 Gaffer Points.'];
}

export const intlReport = (s: GameState): IntlBreak | undefined => (s.intlBreaks ?? [])[(s.intlBreaks ?? []).length - 1];
