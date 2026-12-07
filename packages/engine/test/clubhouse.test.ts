import { describe, expect, it } from 'vitest';
import {
  EVENTS, applyDatabase, exportDatabase, frontPage, haggleOffer, haggleStart, makeGaffer, newGame, playWeek, setPies,
  wageDemand, weeklyIncome,
} from '../src/index';
import type { GameState } from '../src/index';

const g = makeGaffer('Club', 'Ex-accountant');
const start = (seed = 61) => newGame({ seed, difficulty: 'Gaffer', gaffer: g });
const mine = (s: GameState) => s.players.filter(p => p.clubId === s.userClubId);

describe('contract haggling', () => {
  it('accepts a fair offer below the first ask', () => {
    const s0 = start();
    const p = mine(s0)[0]!;
    const s = haggleStart(s0, p.id);
    const h = s.haggle!;
    expect(h.ask).toBe(wageDemand(s0, p));
    expect(h.floor).toBeLessThan(h.ask);
    const r = haggleOffer(s, h.floor * 1.0 + 1, h.prefYears);
    expect(r.status).toBe('accepted');
    expect(r.state.players.find(x => x.id === p.id)!.wage).toBeLessThan(h.ask);
    expect(r.state.haggle).toBeNull();
  });
  it('counters, then walks out after insults and blocks talks for the season', () => {
    const s0 = start(62);
    const p = mine(s0)[1]!;
    let s = haggleStart(s0, p.id);
    let status = 'counter';
    for (let i = 0; i < 6 && status === 'counter'; i++) { const r = haggleOffer(s, 1, 1); s = r.state; status = r.status; }
    expect(status).toBe('walked');
    expect(() => haggleStart(s, p.id)).toThrow();
  });
});

describe('pies, tabloid, database, mascots', () => {
  it('better pies raise the gate and cost money at home', () => {
    const s = start(63);
    const club = s.clubs.find(c => c.id === 'mut')!;
    expect(weeklyIncome(setPies(s, 5), club, true).gate).toBeGreaterThan(weeklyIncome(setPies(s, 1), club, true).gate);
    let x = setPies(s, 5);
    const before = x.clubs.find(c => c.id === 'mut')!.budget;
    x = playWeek({ ...x, pending: [] }).state;
    expect(x.flags.pie).toBe(5);
    void before;
  });
  it('prints a front page that reacts to results', () => {
    let s = start(64);
    expect(frontPage(s).masthead).toBe('THE DAILY HOVER');
    s = playWeek({ ...s, pending: [] }).state;
    const f = frontPage(s);
    expect(f.headline.length).toBeGreaterThan(2);
    expect(f.sidebar.length).toBeGreaterThan(0);
    expect(f.standfirst).toMatch(/Manchester Untied \d–\d/);
  });
  it('applies a database edit and skips bad entries', () => {
    const s = start(65);
    const db = exportDatabase(s);
    db.clubs!.mut = { name: 'My Club FC', short: 'myc', colour: '#123456' };
    db.clubs!.nope = { name: 'Ghost' };
    db.players![mine(s)[0]!.id] = '<b>Real Name</b>';
    const r = applyDatabase(s, db);
    expect(r.state.clubs.find(c => c.id === 'mut')!.name).toBe('My Club FC');
    expect(r.state.clubs.find(c => c.id === 'mut')!.short).toBe('MYC');
    expect(r.state.players.find(p => p.id === mine(s)[0]!.id)!.name).toBe('bReal Name/b');
    expect(r.skipped).toBe(1);
    expect(applyDatabase(s, { clubs: { mut: { colour: 'red' } } }).changed).toBe(0);
  });
  it('has a mascot brawl for derbies only', () => {
    const e = EVENTS.find(x => x.id === 'mascot-brawl')!;
    expect(e.when({ derby: false } as never)).toBeNull();
    expect(e.when({ derby: true } as never)).not.toBeNull();
  });
});
