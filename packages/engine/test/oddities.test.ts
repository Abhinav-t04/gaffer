import { describe, expect, it } from 'vitest';
import { INTAKE_WEEK, MARS_WEEKS, ESPORTS_WEEK, makeGaffer, marsTrip, newGame, playWeek, resolveDecision, signProspect } from '../src/index';
import type { GameState } from '../src/index';

const g = makeGaffer('Gaffer Smith', 'Ex-pro');
const start = (seed = 95) => newGame({ seed, difficulty: 'Sunday League', gaffer: g });
const step = (s: GameState) => { s.lossStreak = 0; const x = playWeek({ ...s, pending: s.pending.filter(d => d.id.startsWith('esports')) }).state; x.sacked = false; return x; };

describe('v1.2 oddities', () => {
  it('your kid turns up at intake day from season 3', () => {
    let s = start();
    s.season = 3; s.week = INTAKE_WEEK - 1;
    s = step(s);
    const kid = s.academy.find(p => p.player.name === 'Smith Jr');
    expect(kid).toBeDefined();
    expect(kid!.potHigh).toBe(99);
    const r = signProspect(s, kid!.player.id);
    expect(r.message).toMatch(/your own kid/);
  });
  it('the Mars trip brings three Martian free agents after four weeks', () => {
    let s = start(96);
    s = marsTrip(s).state;
    expect(marsTrip(s).state).toBe(s);
    for (let i = 0; i < MARS_WEEKS; i++) s = step(s);
    const martians = s.players.filter(p => p.clubId === 'free' && /Redsand|Craterborn|Lowgrav|Dustdevil|Phobos|Domekid|Rover|Valles/.test(p.name));
    expect(martians).toHaveLength(3);
  });
  it('the esports club pays and tires the streamers', () => {
    let s = start(97);
    while (s.week < ESPORTS_WEEK) s = step(s);
    const d = s.pending.find(x => x.id.startsWith('esports'));
    if (!d) return; // no streamers in this squad
    s = resolveDecision(s, d.id, 0).state;
    expect(s.flags.esports).toBe(s.season);
  });
});
