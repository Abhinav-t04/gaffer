import { describe, expect, it } from 'vitest';
import {
  SEASON_WEEKS, isDerby, makeGaffer, migrate, newGame, personalityTactic, planWeek, playWeek, refereeFor,
  resolveDecision, weatherFor,
} from '../src/index';
import type { GameState } from '../src/index';

const gaffer = makeGaffer('Story', 'Ex-pro', { motivation: 80 });
const start = (seed = 9) => newGame({ seed, difficulty: 'Sunday League', gaffer });
const budget = (s: GameState) => s.clubs.find(c => c.id === s.userClubId)!.budget;
const answerAll = (s: GameState) => {
  for (const d of [...s.pending]) s = resolveDecision(s, d.id, d.defaultIndex).state;
  return s;
};

describe('story setup', () => {
  it('migrates saves made before the story layer', () => {
    const old = start() as Partial<GameState>;
    for (const k of ['adultContent', 'managers', 'grudges', 'moments', 'chirps', 'loan', 'eventLog', 'flags'] as const) delete old[k];
    const s = migrate(old as GameState);
    expect(s.adultContent).toBe(true);
    expect(Object.keys(s.managers)).toHaveLength(19);
    expect(() => playWeek(s)).not.toThrow();
  });

  it('gives every rival club a manager whose personality shapes their tactics', () => {
    const s = start();
    const busParker = Object.entries(s.managers).find(([, m]) => m.personality === 'Bus-parker');
    if (busParker) {
      const t = personalityTactic(s, busParker[0], s.tactics[busParker[0]]!);
      expect(t.mentality).toBe('Cautious');
      expect(t.style).toBe('Counter');
    }
  });

  it('knows the derbies', () => {
    expect(isDerby('mut', 'mct')).toBe(true);
    expect(isDerby('mct', 'mut')).toBe(true);
    expect(isDerby('mut', 'bnl')).toBe(false);
  });

  it('picks the same referee and weather for a fixture every time', () => {
    const s = start();
    const f = s.fixtures[0]!;
    expect(refereeFor(s, f)).toEqual(refereeFor(s, f));
    expect(weatherFor(s, f)).toBe(weatherFor(s, f));
  });
});

describe('weekly events', () => {
  it('brings random events and applies their effects to the player they are about', () => {
    let s = start(4);
    for (let w = 0; w < 12; w++) {
      const ev = s.pending.find(d => d.kind === 'event' && d.playerId && d.options.some(o => o.playerMorale));
      if (ev) {
        const i = ev.options.findIndex(o => o.playerMorale);
        const p = s.players.find(x => x.id === ev.playerId)!;
        const after = resolveDecision(s, ev.id, i).state.players.find(x => x.id === ev.playerId)!;
        expect(after.morale).toBe(Math.max(0, Math.min(100, p.morale + ev.options[i]!.playerMorale!)));
      }
      s = playWeek(answerAll(s)).state;
    }
    expect(Object.keys(s.eventLog).length).toBeGreaterThan(0);
  });

  it('posts on Chirpr after every match and lets you reply', () => {
    const { state } = playWeek(start());
    expect(state.chirps.length).toBeGreaterThan(2);
    const post = state.pending.find(d => d.kind === 'chirp')!;
    const hype = resolveDecision(state, post.id, 1).state;
    expect(hype.chirps.at(-1)!.kind).toBe('you');
    expect(hype.grudges[post.fromClubId!]).toBeGreaterThan(state.grudges[post.fromClubId!] ?? 0);
  });

  it('never fires more than three Legends moments in a season', () => {
    for (const seed of [1, 2, 3]) {
      let s = start(seed);
      for (let w = 0; w < SEASON_WEEKS; w++) { s = playWeek(s).state; s.sacked = false; }
      const ids = s.moments.filter(m => m.season === 1).map(m => m.id);
      expect(ids.length).toBeLessThanOrEqual(3);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
});

describe('match feed', () => {
  it('counts every goal in the commentary, moments included, so the live score matches the result', () => {
    for (const seed of [31, 32, 33]) {
      let s = start(seed);
      for (let w = 0; w < SEASON_WEEKS; w++) {
        const { state, report } = playWeek(s);
        const m = report.userMatch!;
        const scored = (side: string) => m.events.filter(e => ['goal', 'penalty-goal', 'own-goal', 'howler'].includes(e.kind) && e.side === side).length;
        expect(scored('home')).toBe(m.homeGoals);
        expect(scored('away')).toBe(m.awayGoals);
        s = state; s.sacked = false;
      }
    }
  });
});

describe('Family-friendly mode', () => {
  it('blocks the night out and keeps commentary clean', () => {
    let s = start(12);
    s.adultContent = false;
    expect(() => planWeek(s, ['nightout'])).toThrow();
    for (let w = 0; w < 10; w++) { s = playWeek(s).state; s.sacked = false; }
    const text = [...s.chirps.map(c => c.text), ...s.log].join(' ');
    expect(text).not.toMatch(/bloody|rubbish and I paid/);
  });

  it('offers a strict bank instead of a loan shark', () => {
    const s = start();
    s.adultContent = false;
    s.clubs.find(c => c.id === s.userClubId)!.budget = -5;
    const { state } = playWeek(s);
    const loan = state.pending.find(d => d.id.startsWith('loan-'));
    expect(loan?.title).toBe('The bank calls');
  });
});

describe('loans', () => {
  it('lends £10M from the shark and redecorates the training ground if you miss the payment', () => {
    let s = start();
    s.clubs.find(c => c.id === s.userClubId)!.budget = -5;
    s = playWeek(s).state;
    const offer = s.pending.find(d => d.id.startsWith('loan-'))!;
    expect(offer.title).toBe('A friendly man with a loan');
    const before = budget(s);
    s = resolveDecision(s, offer.id, 0).state;
    expect(budget(s)).toBeCloseTo(before + 10, 1);
    expect(s.loan?.owed).toBe(14);
    // Spend it all so the payment is missed.
    for (let w = 0; w < 5; w++) { s.clubs.find(c => c.id === s.userClubId)!.budget = -20; s = playWeek(s).state; s.sacked = false; }
    expect(s.loan?.owed).toBeGreaterThan(14);
    expect(s.log.some(l => l.includes('redecorated'))).toBe(true);
  });
});
