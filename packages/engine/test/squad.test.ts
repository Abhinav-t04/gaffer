import { describe, expect, it } from 'vitest';
import {
  INTAKE_WEEK, SEASON_WEEKS, assistantAdvice, growthBonus, hireStaff, loanIn, loanOut, loanTargets, makeGaffer,
  marketPlayers, newGame, playWeek, playerValue, recallLoan, setMentor, setTakers, signProspect, simulateMatch,
  staffCandidates, staffWeeklyWages, startNextSeason, Rng,
} from '../src/index';
import type { GameState, Side } from '../src/index';

const gaffer = makeGaffer('Squad', 'Ex-pro');
const start = (seed = 21) => newGame({ seed, difficulty: 'Sunday League', gaffer });
const toWeek = (s: GameState, w: number) => { while (s.week < w) { s.pending = []; s = playWeek(s).state; s.sacked = false; } return s; };
const mine = (s: GameState) => s.players.filter(p => p.clubId === s.userClubId);

describe('staff', () => {
  it('starts with one-star staff and charges their wages', () => {
    const s = start();
    expect(Object.values(s.staff).every(m => m.level === 1)).toBe(true);
    expect(staffWeeklyWages(s)).toBeCloseTo(0.036, 3);
  });
  it('hires a better coach for a fee and pays off the old one', () => {
    const s = start();
    const budget = s.clubs.find(c => c.id === 'mut')!.budget;
    const c = staffCandidates(s, 'physio').find(x => x.level === 3)!;
    const r = hireStaff(s, 'physio', 3);
    expect(r.state.staff.physio).toEqual(c);
    expect(r.state.clubs.find(x => x.id === 'mut')!.budget).toBeCloseTo(budget - 1.35 - 0.0, 0);
  });
  it('a better assistant gives a tighter estimate', () => {
    const s = start();
    const lo = assistantAdvice(s, 'mct', true);
    s.staff.assistant.level = 5; s.staff.analyst.level = 3;
    const hi = assistantAdvice(s, 'mct', true);
    expect(hi.plusMinus).toBeLessThan(lo.plusMinus);
    expect(hi.oppStyle).toBeDefined();
    expect(lo.oppStyle).toBeUndefined();
  });
});

describe('set pieces', () => {
  it('named takers take the penalties, and a set-piece coach adds goals', () => {
    const s = start();
    const squad = mine(s);
    const taker = squad.find(p => p.pos === 'GK')!;
    const r = setTakers(s, { penalties: taker.id });
    expect(r.setPieces.penalties).toBe(taker.id);
    // Coach effect, many matches: 5★ set-piece coach scores more than 1★ on average.
    const side = (st: GameState, coach: number): Side => ({ clubId: 'mut', clubName: 'MUT', squad: mine(st).map(p => ({ ...p, fitness: 100 })), tactic: st.tactics.mut!, edge: 0, confidence: 60, setPieces: { coach } });
    const opp = (st: GameState): Side => ({ clubId: 'bnl', clubName: 'BNL', squad: st.players.filter(p => p.clubId === 'bnl').map(p => ({ ...p, fitness: 100 })), tactic: st.tactics.bnl!, edge: 0, confidence: 60 });
    let g1 = 0, g5 = 0;
    for (let i = 0; i < 600; i++) {
      g1 += simulateMatch(new Rng(i), side(s, 1), opp(s)).homeGoals;
      g5 += simulateMatch(new Rng(i), side(s, 5), opp(s)).homeGoals;
    }
    expect(g5).toBeGreaterThan(g1);
  });
});

describe('academy', () => {
  it('holds intake day in week 30 and lets you sign a prospect', () => {
    const s = toWeek(start(22), INTAKE_WEEK + 1);
    expect(s.academy).toHaveLength(5);
    const pr = s.academy[0]!;
    expect(pr.player.age).toBeLessThanOrEqual(17);
    expect(pr.potLow).toBeLessThanOrEqual(pr.potHigh);
    const r = signProspect(s, pr.player.id);
    expect(mine(r.state).some(p => p.id === pr.player.id)).toBe(true);
    expect(r.state.academy).toHaveLength(4);
    // Unsigned prospects are gone next season.
    const n = startNextSeason(toWeek(r.state, SEASON_WEEKS + 1));
    expect(n.academy).toHaveLength(0);
    expect(n.players.some(p => p.id === pr.player.id)).toBe(true);
  });
  it('mentors need a veteran and a youngster, and add growth', () => {
    const s = start(23);
    const young = mine(s).find(p => p.age <= 21) ?? Object.assign(mine(s)[0]!, { age: 19 });
    const vet = mine(s).find(p => p.age >= 31) ?? Object.assign(mine(s)[1]!, { age: 33 });
    expect(setMentor(s, vet.id, young.id).state).toBe(s);
    const r = setMentor(s, young.id, vet.id);
    expect(r.state.mentors[young.id]).toBe(vet.id);
    expect(growthBonus(r.state, young)).toBeGreaterThan(growthBonus(s, young));
  });
});

describe('loans', () => {
  it('loans a youngster out, recalls him, and brings players back at season end', () => {
    const s = start(24);
    const kid = mine(s).find(p => p.age <= 23)!;
    kid.contractYears = 3;
    const out = loanOut(s, kid.id, true).state;
    const p = out.players.find(x => x.id === kid.id)!;
    expect(p.clubId).not.toBe('mut');
    expect(p.loan?.from).toBe('mut');
    expect(marketPlayers(out).some(m => m.player.id === kid.id)).toBe(false);
    expect(recallLoan(out, kid.id, true).state.players.find(x => x.id === kid.id)!.clubId).toBe('mut');
    expect(loanOut(s, kid.id, false).state).toBe(s);
    const end = startNextSeason(toWeek(out, SEASON_WEEKS + 1));
    expect(end.players.find(x => x.id === kid.id)!.clubId).toBe('mut');
    expect(end.players.find(x => x.id === kid.id)!.loan).toBeUndefined();
  });
  it('loans a squad player in for a fee, and he goes home at season end', () => {
    const s = start(25);
    const t = loanTargets(s)[0]!;
    const from = t.clubId;
    const r = loanIn(s, t.id, playerValue(t), true);
    expect(r.state.players.find(x => x.id === t.id)!.clubId).toBe('mut');
    const end = startNextSeason(toWeek(r.state, SEASON_WEEKS + 1));
    const back = end.players.find(x => x.id === t.id)!;
    expect(back.clubId === from || back.clubId === 'free').toBe(true);
  });
});
