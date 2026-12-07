import { describe, expect, it } from 'vitest';
import { BREAK_AFTER, Rng, SEASON_WEEKS, callUpChance, internationalBreak, makeGaffer, newGame, overall, playWeek, resolveDecision, startNextSeason, summerTournament } from '../src/index';
import type { GameState } from '../src/index';

const g = makeGaffer('Intl', 'Ex-pro');
const start = (seed = 71) => newGame({ seed, difficulty: 'Sunday League', gaffer: g });
const toWeek = (s: GameState, w: number) => { while (s.week < w) { s = playWeek({ ...s, pending: s.pending.filter(d => d.id.startsWith('national')) }).state; s.sacked = false; } return s; };

describe('international breaks', () => {
  it('happen after weeks 8, 15, 26 and 33 with a report', () => {
    const s = toWeek(start(), SEASON_WEEKS + 1);
    expect(s.intlBreaks.filter(b => b.season === 1).map(b => b.afterWeek)).toEqual(BREAK_AFTER);
    for (const b of s.intlBreaks) expect(b.lines.length).toBeGreaterThan(0);
  });
  it('only call up good players, and hit other clubs too', () => {
    const s = start(72);
    expect(s.players.filter(p => overall(p) < 66).every(p => callUpChance(p) === 0)).toBe(true);
    const before = s.players.filter(p => p.clubId !== 'mut' && p.injuredWeeks > 0).length;
    let hurt = 0;
    for (let i = 0; i < 20; i++) {
      const x = structuredClone(s);
      internationalBreak(x, new Rng(i), 8);
      hurt += x.players.filter(p => p.clubId !== 'mut' && p.injuredWeeks > 0).length - before;
    }
    expect(hurt).toBeGreaterThan(0);
  });
  it('brings both good and bad news over many breaks', () => {
    const s = start(73);
    const tones = new Set<string>();
    for (let i = 0; i < 30; i++) { const x = structuredClone(s); internationalBreak(x, new Rng(100 + i), 8); for (const l of x.intlBreaks.at(-1)!.lines) tones.add(l.tone); }
    expect(tones.has('good')).toBe(true);
    expect(tones.has('bad')).toBe(true);
  });
});

describe('national team job', () => {
  it('is offered after two top-four seasons, plays internationals and a summer tournament', () => {
    let s = start(74);
    s.career = [1, 2].map(n => ({ season: n, clubId: 'mut', position: 3, points: 70, won: 21, drawn: 7, lost: 10, gf: 60, ga: 40, tier: 1 as const }));
    s = toWeek(s, 2);
    const offer = s.pending.find(d => d.id.startsWith('national'))!;
    expect(offer).toBeDefined();
    s = resolveDecision(s, offer.id, 0).state;
    expect(s.flags.nationalJob).toBe(1);
    s = toWeek(s, 10);
    expect(s.intlBreaks.at(-1)!.lines.some(l => l.text.includes('Hover-England'))).toBe(true);
    let wins = 0;
    for (let i = 0; i < 200; i++) { const x = structuredClone(s); if (summerTournament(x, new Rng(i))[0]!.includes('WINNERS')) wins++; }
    expect(wins).toBeGreaterThan(5);
    expect(wins).toBeLessThan(120);
    void startNextSeason;
  });
});
