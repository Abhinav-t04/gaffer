# Gaffer

A comic text football manager for the browser, set in 2089. After the Great Rebrand of 2071, every club was sold to a megacorp and renamed in court. You take over Manchester Untied, make a few calls a week, and try not to get sacked by Christmas.

![Gameplay](docs/gameplay.gif)

All clubs, players and money are fictional parodies. There is no real-money gambling anywhere in the game.

## What it does

| Area | What you get |
| --- | --- |
| Career | Create your gaffer with 1,000 Gaffer Points across 10 manager stats and a backstory; four difficulties from Sunday League to Sacked by Christmas (ironman) |
| Weekly loop | Pick actions (karaoke night, double sessions, recovery pods...), choose a focus, answer the press, the board and random events, then play the match |
| Match engine | Minute-by-minute text simulation: formations, position fit, the Press / Possession / Counter triangle, fitness drain, cards, penalties, injuries, referees, weather, half-time team talks |
| Club economy | Transferzon market with scout rating ranges, counters and agents; contracts, wages, gate and TV money, a spending cap with points deductions |
| Story | 19 random events, 15 Legends moments inspired by football history (retold with made-up names), rival managers with personalities and grudges, the Chirpr fan feed |
| Dark side | Lucky Boot Casino (roulette, blackjack, slots, crash) with real, shown odds; the Backroom with bribes, Heat, Evidence, investigations and sanctions |
| Legacy | Multi-season careers, a legacy score, a local Hall of Fame |

Adult humour is on by default. A Family-friendly switch in Settings swaps every adult feature for a clean version without changing the numbers.

## Screenshots

| | |
| --- | --- |
| ![Club hub](docs/hub.png) | ![Matchday](docs/matchday.png) |
| ![Tactics](docs/tactics.png) | ![Transfers](docs/transfers.png) |
| ![Casino](docs/casino.png) | ![Backroom](docs/backroom.png) |

## Run it

```bash
npm install
npm run dev        # play at http://localhost:5173
npm test           # engine tests (Vitest)
npm run typecheck  # engine and web
npm run build      # static build in apps/web/dist
npm run harness -- 200 Gaffer   # balancing: seasons per setting, optional difficulty
```

Node 20 or later.

## How it is built

```
packages/engine   game rules in TypeScript, no UI, fully seeded
apps/web          React + Vite browser game
docs              screenshots and the gameplay GIF
```

- **Seeded and replayable.** Every random number comes from one seeded generator stored in the save, so the same seed and the same choices replay the same season.
- **Pure engine.** Each step (`planWeek`, `playWeek`, `makeBid`, `doDeal`...) takes a game state and returns a new one; the web app only renders and saves it.
- **Tested.** 70 engine tests cover the RNG, fixtures, match statistics, the economy, events, every casino game's odds, the Backroom's sanctions and the legacy score.
- **Balanced by simulation.** `scripts/harness.ts` plays thousands of headless seasons per difficulty with two play styles and reports sacking rates, finishes and Gaffer Points.
- **Saves.** Autosave in the browser; export, copy or import a save file (not on ironman).

### Match engine in one line

Each minute, a side creates a chance with probability `0.12 x (midfield ratio)^0.9 x mentality x edges`, and scores it with probability `xG x finishing x confidence`, where xG comes from attack against defence. That gives about 2.9 goals a match, 42% home wins, 24% draws and 33% away wins, with the weakest clubs beating the strongest about 16% of the time.

### Balancing (1,000 simulated seasons per row)

| Difficulty | Style | Sacked in season 1 | Sacked before week 17 | Avg finish (survivors) | Gaffer Points earned |
| --- | --- | --- | --- | --- | --- |
| Sunday League | average | 1.7% | 0.2% | 5.9 | 697 |
| Sunday League | good | 0.0% | 0.0% | 2.3 | 816 |
| Gaffer | average | 16.5% | 4.5% | 5.0 | 385 |
| Gaffer | good | 4.2% | 1.5% | 2.8 | 477 |
| Hard Graft | average | 47.9% | 14.3% | 7.6 | 167 |
| Hard Graft | good | 7.8% | 2.5% | 3.6 | 328 |
| Sacked by Christmas | average | 97.3% | 68.8% | 5.1 | -21 |
| Sacked by Christmas | good | 65.4% | 33.5% | 3.2 | 86 |

Manchester Untied, starting reputation 5th. "Average" picks balanced actions; "good" also rotates tired players and matches tactics to the opponent. Reproduce with `npm run harness -- 1000`.

### The odds in the casino

| Game | Return to player |
| --- | --- |
| European roulette | 97.3% |
| Blackjack (no splits, sensible play) | about 98.7% |
| Golden Boot slots | 96.0%, worked out from the reel weights |
| Hover-boot Rocket | 97% |

## Licence

All rights reserved for now.
