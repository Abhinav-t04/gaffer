import { describe, expect, it } from 'vitest';
import {
  ACTIONS, DOG_RTP, SPONSOR_WEEK, bestHand, makeGaffer, newGame, planWeek, playDogs, playWeek, pokerAct, pokerLeave,
  pokerStart, raceCard, resolveDecision, titleParty, weeklyIncome, Rng,
} from '../src/index';
import type { Card, GameState } from '../src/index';

const gaffer = makeGaffer('Extras', 'Ex-pro');
const start = (seed = 31) => newGame({ seed, difficulty: 'Sunday League', gaffer });
const c = (x: string): Card => ({ r: x.slice(0, -1), s: x.slice(-1) });
const h = (...xs: string[]) => bestHand(xs.map(c));

describe('poker hands', () => {
  it('ranks the categories', () => {
    expect(h('A♠', 'K♠', 'Q♠', 'J♠', '10♠', '2♥', '3♦').name).toBe('Straight flush');
    expect(h('9♠', '9♥', '9♦', '9♣', '2♠').name).toBe('Four of a kind');
    expect(h('9♠', '9♥', '9♦', '4♣', '4♠').name).toBe('Full house');
    expect(h('2♠', '7♠', '9♠', 'J♠', 'K♠').name).toBe('Flush');
    expect(h('A♠', '2♥', '3♦', '4♣', '5♠').name).toBe('Straight');
    expect(h('8♠', '8♥', '8♦', 'K♣', '2♠').name).toBe('Three of a kind');
    expect(h('8♠', '8♥', '3♦', '3♣', '2♠').name).toBe('Two pair');
    expect(h('8♠', '8♥', '4♦', '3♣', '2♠').name).toBe('Pair');
    expect(h('8♠', 'J♥', '4♦', '3♣', '2♠').name).toBe('High card');
  });
  it('breaks ties on kickers and treats the wheel as a five-high straight', () => {
    expect(h('A♠', 'A♥', 'K♦', '3♣', '2♠').score).toBeGreaterThan(h('A♣', 'A♦', 'Q♦', '3♥', '2♥').score);
    expect(h('6♠', '2♥', '3♦', '4♣', '5♠').score).toBeGreaterThan(h('A♠', '2♥', '3♦', '4♣', '5♠').score);
  });
});

describe('poker night', () => {
  it('plays hands to the end and changes the meters on leaving', () => {
    let s = pokerStart(start());
    expect(s.poker?.hole).toHaveLength(2);
    expect(() => pokerStart({ ...s, poker: null })).toThrow();
    for (let i = 0; i < 40 && s.poker!.chips > 0 && s.poker!.oppChips > 0; i++) {
      const p = s.poker!;
      if (p.stage === 'done') s = pokerAct(s, 'next');
      else s = pokerAct(s, p.facing ? 'call' : i % 3 ? 'bet' : 'check');
    }
    const total = s.poker!.chips + s.poker!.oppChips + s.poker!.pot;
    expect(total).toBe(200);
    const r = pokerLeave(s);
    expect(r.state.poker).toBeNull();
    expect(r.message.length).toBeGreaterThan(5);
  });
});

describe('robo-dog racing', () => {
  it('keeps the same card all week and pays about 90%', () => {
    const s = start();
    expect(raceCard(s)).toEqual(raceCard(s));
    const card = raceCard(s);
    expect(card).toHaveLength(6);
    expect(card.reduce((a, d) => a + d.chance, 0)).toBeCloseTo(1, 1);
    // Expected return of every bet is about DOG_RTP by construction.
    for (const d of card) expect(Math.min(d.chance * d.odds, 1.2)).toBeGreaterThan(DOG_RTP - 0.15);
    // Played for real: backing the favourite 400 times returns roughly 90% (wide band, it is a random test).
    let x: GameState = { ...s, clubs: s.clubs.map(cl => (cl.id === 'mut' ? { ...cl, budget: 10000 } : cl)) };
    const fav = card.indexOf([...card].sort((a, b) => b.chance - a.chance)[0]!);
    let back = 0;
    for (let i = 0; i < 400; i++) { const r = playDogs(x, 1, fav); back += 1 + r.profit; x = r.state; x.sacked = false; x.dark.watchdogFlags = 0; }
    expect(back / 400).toBeGreaterThan(0.7);
    expect(back / 400).toBeLessThan(1.1);
  });
});

describe('sponsors, ultras and parties', () => {
  it('offers a sponsor in week 3 that pays every week', () => {
    let s = start(32);
    while (s.week < SPONSOR_WEEK) { s = playWeek({ ...s, pending: s.pending.filter(d => d.kind === 'offer') }).state; }
    const d = s.pending.find(x => x.id === `sponsor-${s.season}`);
    expect(d).toBeDefined();
    const club = s.clubs.find(x => x.id === 'mut')!;
    const before = weeklyIncome(s, club, false).sponsor;
    const r = resolveDecision(s, d!.id, 1);
    expect(weeklyIncome(r.state, club, false).sponsor).toBeCloseTo(before + 0.4, 1);
  });
  it('pyro needs a home game, and Family-friendly swaps it for a tifo', () => {
    const s = start(33);
    const home = s.fixtures.some(f => !f.comp && f.week === 1 && f.home === 'mut');
    if (home) expect(planWeek(s, ['pyro']).flags.pyroWeek).toBeDefined();
    else expect(() => planWeek(s, ['pyro'])).toThrow();
    expect(() => planWeek(s, ['tifo'])).toThrow();
    expect(ACTIONS.find(a => a.id === 'tifo')?.family).toBe(true);
  });
  it('a trophy brings a parade and a disaster', () => {
    const s = start(34);
    const notes = titleParty(s, new Rng(3), 'Cup');
    expect(notes[0]).toMatch(/parade/);
    expect(s.flags.bender).toBe(1);
  });
});

import { ACHIEVEMENTS, checkAchievements } from '../src/index';
describe('achievements', () => {
  it('awards each once, with Gaffer Points', () => {
    let s = start(35);
    for (let i = 0; i < 6; i++) { s = playWeek({ ...s, pending: [] }).state; s.sacked = false; }
    const before = s.gafferPoints;
    s.flags.cleanedOut = 1;
    const got = checkAchievements(s);
    expect(got.some(x => x.includes('Card shark'))).toBe(true);
    expect(s.gafferPoints).toBeGreaterThan(before);
    expect(checkAchievements(s)).toEqual([]);
    expect(new Set(ACHIEVEMENTS.map(a => a.id)).size).toBe(ACHIEVEMENTS.length);
  });
});
