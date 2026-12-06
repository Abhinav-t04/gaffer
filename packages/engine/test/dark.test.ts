import { describe, expect, it } from 'vitest';
import {
  SEASON_WEEKS, backroomDeals, blackjackDeal, blackjackDouble, blackjackHit, blackjackStand, doDeal, handTotal, makeBid,
  makeGaffer, marketPlayers, newGame, playRocket, playRoulette, playSlots, playWeek, resolveDecision, roulettePays,
  rouletteWins, sanctionStep, slotRtp,
} from '../src/index';
import type { GameState } from '../src/index';

const gaffer = makeGaffer('Dark', 'Laptop tactician');
const rich = (difficulty: GameState['difficulty'] = 'Gaffer', seed = 5) => {
  const s = newGame({ seed, difficulty, gaffer });
  s.clubs.find(c => c.id === s.userClubId)!.budget = 10000;
  return s;
};
const budget = (s: GameState) => s.clubs.find(c => c.id === s.userClubId)!.budget;

describe('casino maths', () => {
  it('pays European roulette at the right odds', () => {
    expect(roulettePays({ type: 'number', value: 17 })).toBe(35);
    expect(roulettePays({ type: '2nd 12' })).toBe(2);
    expect(roulettePays({ type: 'Red' })).toBe(1);
    expect(rouletteWins({ type: 'Red' }, 0)).toBe(false);
    expect(rouletteWins({ type: 'Even' }, 0)).toBe(false);
    expect(rouletteWins({ type: 'Red' }, 1)).toBe(true);
    expect(rouletteWins({ type: 'Black' }, 2)).toBe(true);
  });

  it('returns exactly 96.0% on the slots', () => {
    expect(slotRtp()).toBeCloseTo(0.96, 3);
  });

  it('reaches a Rocket target about 97% / target of the time', () => {
    let s = rich();
    let wins = 0;
    const n = 1500;
    for (let i = 0; i < n; i++) { const r = playRocket(s, 0.5, 2); s = r.state; if (r.won) wins++; }
    expect(wins / n).toBeGreaterThan(0.45);
    expect(wins / n).toBeLessThan(0.52);
  });

  it('settles every bet against the club budget', () => {
    const s = rich();
    const r = playSlots(s, 1);
    expect(budget(r.state)).toBeCloseTo(budget(s) + r.profit, 2);
    const rl = playRoulette(s, 2, { type: 'Red' });
    expect(budget(rl.state)).toBeCloseTo(budget(s) + rl.profit, 2);
  });

  it('refuses a stake bigger than the budget', () => {
    const s = newGame({ seed: 1, difficulty: 'Gaffer', gaffer });
    s.clubs.find(c => c.id === s.userClubId)!.budget = 0.4;
    expect(() => playSlots(s, 0.5)).toThrow(/budget/);
  });
});

describe('blackjack', () => {
  it('plays a hand through to a result', () => {
    let s = rich();
    for (let i = 0; i < 40; i++) {
      let r = blackjackDeal(s, 1);
      s = r.state;
      while (!s.dark.blackjack!.done) {
        r = handTotal(s.dark.blackjack!.player) < 17 ? blackjackHit(s) : blackjackStand(s);
        s = r.state;
      }
      expect(handTotal(s.dark.blackjack!.dealer) >= 17 || handTotal(s.dark.blackjack!.player) > 21 || s.dark.blackjack!.player.length === 2).toBe(true);
    }
  });

  it('only doubles on the first two cards', () => {
    let s = rich();
    s = blackjackDeal(s, 1).state;
    if (!s.dark.blackjack!.done) {
      const hit = blackjackHit(s).state;
      if (!hit.dark.blackjack!.done) expect(() => blackjackDouble(hit)).toThrow();
    }
  });
});

describe('the board and the Watchdog', () => {
  it('loses 2% board trust for every £1M the casino is down', () => {
    let s = rich();
    const start = s.meters.boardTrust;
    for (let i = 0; i < 40 && s.dark.casinoNet > -3; i++) s = playRoulette(s, 1, { type: 'number', value: 0 }).state;
    if (s.dark.casinoNet <= -3) expect(s.meters.boardTrust).toBeLessThanOrEqual(start - 6 + 0.01);
  });

  it('flags about 2% of bets and costs 3 league points per flag', () => {
    let s = rich('Sunday League');
    for (let i = 0; i < 400; i++) s = playSlots(s, 0.5).state;
    expect(s.dark.watchdogFlags).toBeGreaterThan(1);
    expect(s.dark.watchdogFlags).toBeLessThan(20);
    const flags = s.dark.watchdogFlags;
    for (let w = 0; w < SEASON_WEEKS; w++) { s = playWeek(s).state; s.sacked = false; }
    expect(s.deductions[s.userClubId]).toBeGreaterThanOrEqual(3 * flags);
  });

  it('sacks you at three flags on Sacked by Christmas', () => {
    let s = rich('Sacked by Christmas');
    s.dark.watchdogFlags = 2;
    for (let i = 0; i < 2000 && !s.sacked; i++) s = playSlots(s, 0.5).state;
    expect(s.sacked).toBe(true);
  });
});

describe('the Backroom', () => {
  it('offers seven deals, each once a week', () => {
    let s = rich();
    expect(backroomDeals(s)).toHaveLength(7);
    s = doDeal(s, 'sabotage').state;
    expect(backroomDeals(s).find(d => d.id === 'sabotage')!.available).toBe(false);
    expect(s.dark.heat).toBeGreaterThan(0);
    expect(s.dark.evidence).toBe(2);
  });

  it('cools Heat by 3 a week and resets deals', () => {
    let s = rich();
    s.dark.heat = 30;
    s = playWeek(s).state;
    expect(s.dark.heat).toBeLessThanOrEqual(27);
    expect(s.dark.week.deals).toEqual([]);
  });

  it('never opens an investigation with zero Heat', () => {
    let s = rich();
    for (let w = 0; w < 20; w++) { s = playWeek(s).state; s.sacked = false; }
    expect(s.dark.investigation).toBeNull();
  });

  it('maps Evidence to the sanction ladder', () => {
    expect(sanctionStep(0)).toBe(-1);
    expect(sanctionStep(3)).toBe(0);
    expect(sanctionStep(8)).toBe(1);
    expect(sanctionStep(12)).toBe(2);
    expect(sanctionStep(18)).toBe(3);
    expect(sanctionStep(25)).toBe(4);
  });

  it('takes 6 points when an investigation closes on 6-10 Evidence', () => {
    let s = rich();
    s.dark.evidence = 8;
    s.dark.investigation = { weeksLeft: 1, mult: 1, lighter: 0, openedAbs: 1 };
    s = playWeek(s).state;
    expect(s.deductions[s.userClubId]).toBe(6);
    expect(s.dark.investigation).toBeNull();
  });

  it('drops the punishment one step when you cooperate', () => {
    let s = rich();
    s.dark.evidence = 12;
    s.dark.investigation = { weeksLeft: 2, mult: 1, lighter: 0, openedAbs: 1 };
    s = playWeek(s).state;
    const inv = s.pending.find(d => d.kind === 'investigation')!;
    expect(inv).toBeDefined();
    s = resolveDecision(s, inv.id, 0).state;
    s.dark.evidence = 12;
    s = playWeek(s).state;
    // 12 x 0.75 = 9 -> step 1 (-6), then one step lighter -> fine only.
    expect(s.deductions[s.userClubId] ?? 0).toBe(0);
  });

  it('bans you when they find a bet on your own match', () => {
    let s = rich();
    s = doDeal(s, 'own-bet').state;
    expect(s.dark.ownBetEver).toBe(true);
    s.dark.investigation = { weeksLeft: 1, mult: 1, lighter: 0, openedAbs: 1 };
    s = playWeek(s).state;
    expect(s.sacked).toBe(true);
  });

  it('blocks signings during a transfer ban', () => {
    const s = rich();
    s.dark.transferBanUntil = 999;
    const t = marketPlayers(s)[0]!;
    expect(makeBid(s, t.player.id, t.askingPrice * 2, 9999).result.status).toBe('closed');
  });
});
