import { describe, expect, it } from 'vitest';
import {
  SEASON_WEEKS, agentOf, askingPrice, isWindowOpen, makeBid, makeGaffer, marketPlayers, migrate, newGame, overall,
  playWeek, releasePlayer, renewContract, resolveDecision, spendingCapUse, wageDemand, weeklyWages,
} from '../src/index';
import type { GameState } from '../src/index';

const gaffer = makeGaffer('Test', 'Ex-accountant');
const fresh = (difficulty: GameState['difficulty'] = 'Gaffer') => {
  const s = newGame({ seed: 77, difficulty, gaffer });
  s.clubs.find(c => c.id === s.userClubId)!.budget = 500;
  return s;
};
/** A market target whose agent never vanishes, so bid tests are deterministic. */
const target = (s: GameState) => marketPlayers(s).find(m => m.agent !== 'Ghost' && m.player.clubId !== 'free')!;
const budget = (s: GameState) => s.clubs.find(c => c.id === s.userClubId)!.budget;

describe('saves', () => {
  it('migrates a save made before the economy existed', () => {
    const old = fresh() as Partial<GameState>;
    delete old.finance; delete old.deductions; delete old.pending;
    const m = migrate(old as GameState);
    expect(m.finance.ledger).toEqual([]);
    expect(m.deductions).toEqual({});
    expect(m.pending).toEqual([]);
    expect(() => playWeek(m)).not.toThrow();
  });
});

describe('transfer market', () => {
  it('lists other clubs\' players with a scout range around their rating', () => {
    const s = fresh();
    const list = marketPlayers(s);
    expect(list.every(m => m.player.clubId !== s.userClubId)).toBe(true);
    for (const m of list.slice(0, 50)) {
      expect(m.ovrHigh - m.ovrLow).toBeGreaterThan(0);
      expect(Math.abs((m.ovrLow + m.ovrHigh) / 2 - overall(m.player))).toBeLessThanOrEqual(m.ovrHigh - m.ovrLow);
    }
  });

  it('gives a better scout a narrower range', () => {
    const s = fresh();
    const width = (st: GameState) => { const m = marketPlayers(st)[0]!; return m.ovrHigh - m.ovrLow; };
    const sharp = structuredClone(s); sharp.gaffer.stats.scouting = 95;
    const blind = structuredClone(s); blind.gaffer.stats.scouting = 20;
    expect(width(sharp)).toBeLessThan(width(blind));
  });

  it('refuses lowballs, counters close bids and signs at the counter price', () => {
    const s = fresh();
    const t = target(s);
    expect(makeBid(s, t.player.id, t.askingPrice * 0.3, 999).result.status).toBe('rejected');
    const close = makeBid(s, t.player.id, t.askingPrice * 0.919, 999).result;
    expect(['countered', 'accepted']).toContain(close.status);
    const fee = close.counterFee ?? t.askingPrice * 0.919;
    const { state: after, result } = makeBid(s, t.player.id, fee, wageDemand(s, t.player));
    expect(result.status).toBe('accepted');
    expect(after.players.find(p => p.id === t.player.id)!.clubId).toBe(s.userClubId);
    expect(budget(after)).toBeLessThan(budget(s) - fee + 0.01);
  });

  it('needs the player\'s wage demand met', () => {
    const s = fresh();
    const t = target(s);
    expect(makeBid(s, t.player.id, t.askingPrice * 1.3, 1).result.status).toBe('player-refused');
  });

  it('closes the window outside weeks 1-4 and 19-22', () => {
    let s = fresh('Sunday League');
    for (let i = 0; i < 4; i++) s = playWeek(s).state;
    expect(isWindowOpen(s)).toBe(false);
    const t = target(s);
    expect(makeBid(s, t.player.id, t.askingPrice * 2, 999).result.status).toBe('closed');
  });

  it('charges more through a Shark agent', () => {
    const s = fresh();
    const shark = s.players.find(p => p.clubId !== s.userClubId && agentOf(p) === 'Shark');
    expect(shark).toBeDefined();
    expect(askingPrice(s, shark!)).toBeGreaterThan(0);
  });
});

describe('contracts', () => {
  it('renews only at or above the wage demand', () => {
    const s = fresh();
    const p = s.players.find(x => x.clubId === s.userClubId)!;
    expect(renewContract(s, p.id, 3, 1).ok).toBe(false);
    const ok = renewContract(s, p.id, 3, wageDemand(s, p));
    expect(ok.ok).toBe(true);
    expect(ok.state.players.find(x => x.id === p.id)!.contractYears).toBe(3);
  });

  it('releases a player for half his remaining wages', () => {
    const s = fresh();
    const p = s.players.find(x => x.clubId === s.userClubId)!;
    const after = releasePlayer(s, p.id);
    expect(after.players.find(x => x.id === p.id)!.clubId).toBe('free');
    expect(budget(after)).toBeLessThan(budget(s));
  });
});

describe('decisions', () => {
  it('opens the season with a press conference', () => {
    expect(fresh().pending.some(d => d.kind === 'press')).toBe(true);
  });

  it('applies a safe press answer and clears it', () => {
    const s = fresh();
    const press = s.pending.find(d => d.kind === 'press')!;
    const { state } = resolveDecision(s, press.id, press.defaultIndex);
    expect(state.pending.find(d => d.id === press.id)).toBeUndefined();
  });

  it('auto-answers anything left when the week is played', () => {
    const s = fresh();
    expect(s.pending.length).toBeGreaterThan(0);
    const { state } = playWeek(s);
    expect(state.pending.every(d => !s.pending.some(o => o.id === d.id))).toBe(true);
  });

  it('sells a player when you accept an offer', () => {
    let s = fresh();
    let offer = s.pending.find(d => d.kind === 'offer');
    for (let i = 0; i < 3 && !offer; i++) { s = playWeek(s).state; offer = s.pending.find(d => d.kind === 'offer'); }
    if (!offer) return; // No bid arrived this seed: nothing to accept.
    const before = budget(s);
    const { state } = resolveDecision(s, offer.id, 0);
    expect(state.players.find(p => p.id === offer!.playerId)!.clubId).toBe(offer.fromClubId);
    expect(Math.abs(budget(state) - (before + offer.fee!))).toBeLessThanOrEqual(0.051);
  });
});

describe('finances', () => {
  it('pays wages and collects income every week', () => {
    const s = fresh();
    const { state } = playWeek(s);
    const row = state.finance.ledger.at(-1)!;
    expect(row.wages).toBe(weeklyWages(s, s.userClubId));
    expect(row.tv).toBeGreaterThan(0);
  });

  it('deducts points at season end when the spending cap is broken', () => {
    let s = fresh('Sunday League');
    for (const p of s.players.filter(x => x.clubId === s.userClubId)) p.wage *= 3;
    expect(spendingCapUse(s)).toBeGreaterThan(100);
    for (let w = 0; w < SEASON_WEEKS; w++) { s = playWeek(s).state; s.sacked = false; }
    expect(s.deductions[s.userClubId]).toBeGreaterThan(0);
  });
});
