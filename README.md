# Gaffer

A comic text football manager for the browser, set in 2089. After the Great Rebrand of 2071, every club was sold to a megacorp and renamed in court. You take over Manchester Untied, make a few calls a week, and try not to get sacked by Christmas.

**[Play it in your browser](https://abhinav-t04.github.io/gaffer/)** (desktop or phone, saves stay in your browser)

![Gameplay](docs/gameplay.gif)

All clubs, players and money are fictional parodies. There is no real-money gambling anywhere in the game.

## What it does

| Area | What you get |
| --- | --- |
| Career | Create your gaffer with 1,000 Gaffer Points across 10 manager stats and a backstory; four difficulties from Sunday League to Sacked by Christmas (ironman) |
| Weekly loop | Pick actions (karaoke night, double sessions, recovery pods, ultras...), choose a focus, answer the press, the board and random events, then play the match |
| Match engine | Minute-by-minute text simulation: formations, position fit, the Press / Possession / Counter triangle, fitness drain, set pieces with named takers, cards, penalties, injuries, referees, weather, half-time team talks |
| Match analytics | After every match: shot map, xG timeline, an estimated pass network and animated 2D goal replays |
| Leagues and cups | Two tiers of 20 parody clubs with three up and three down; the Hyper Cuppa, a 32-club midweek knockout with replays, penalties and giant-killings; the Galaxy Cup against 12 parody clubs from across the galaxy for last season's top four |
| International breaks | Four a season, out of your hands: internationals come back injured, jet-lagged, unsettled or buzzing, rivals' players too; a national-team job with a summer tournament once you are good enough |
| Squad | Six backroom staff from one to five stars, youth academy intake day (your own kid turns up eventually), veteran mentors, loans in and out, a Mars Colony scouting trip |
| Club | Stadium, training ground, medical centre and academy built up over seasons; takeovers by a megacorp, a fans' co-op or a crypto bro who might vanish with the money; an esports side club |
| Club economy | Transferzon market with scout rating ranges, counters and agents; contract haggling against agents with hidden limits; wages, gate and TV money, shirt sponsors, pie quality, a spending cap with points deductions |
| Story | 22 random events (mascot brawls included), a weekly tabloid front page, 17 Legends moments inspired by football history (retold with made-up names), rival managers with personalities and grudges, the Chirpr fan feed, trophy parades that go wrong |
| Dark side | Lucky Boot Casino (roulette, blackjack, slots, crash, robo-dog racing) with real, shown odds; poker night against your own players; the Backroom with bribes, Heat, Evidence, investigations and sanctions |
| Legacy | Multi-season careers, a legacy score, 22 achievements, moment cards, a Hall of Fame kept on your device, a daily challenge seed and a shareable season card |
| Comfort | Plays on phones in portrait with no sideways scrolling (a bottom tab bar, a More page, column tabs on wide tables, a pinned Play bar), four colour themes (Pitch, Night, Retro, High contrast), three text sizes, match speed, save export and import, and a JSON database editor whose edits stay in your browser |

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
- **Tested.** 119 engine tests cover the RNG, fixtures, both tiers, the cup and the Galaxy Cup, international breaks, facilities and owners, match statistics, set pieces, staff, loans, the academy, the economy, events, every casino game's odds, poker hand ranking, contract haggling, the database editor, match analytics, the Backroom's sanctions, achievements and the legacy score.
- **Balanced by simulation.** `scripts/harness.ts` plays thousands of headless seasons per difficulty with two play styles and reports sacking rates, finishes and Gaffer Points.
- **Saves.** Autosave in the browser; export, copy or import a save file (not on ironman).

### Match engine in one line

Each minute, a side creates a chance with probability `0.12 x (midfield ratio)^0.9 x mentality x edges`, and scores it with probability `xG x finishing x confidence`, where xG comes from attack against defence. That gives about 2.9 goals a match, 42% home wins, 24% draws and 33% away wins, with the weakest clubs beating the strongest about 16% of the time.

### Balancing (400 simulated seasons per row, v1.2)

| Difficulty | Style | Sacked in season 1 | Sacked before week 17 | Avg finish (survivors) | Gaffer Points earned |
| --- | --- | --- | --- | --- | --- |
| Sunday League | average | 1.8% | 0.5% | 5.6 | 860 |
| Sunday League | good | 0.0% | 0.0% | 2.3 | 1040 |
| Gaffer | average | 18.3% | 7.2% | 4.9 | 464 |
| Gaffer | good | 4.0% | 1.0% | 2.6 | 608 |
| Hard Graft | average | 51.5% | 15.8% | 7.6 | 196 |
| Hard Graft | good | 8.0% | 2.3% | 3.8 | 403 |
| Sacked by Christmas | average | 98.3% | 75.3% | 5.9 | -11 |
| Sacked by Christmas | good | 63.0% | 37.5% | 3.2 | 124 |

Manchester Untied, starting reputation 5th, cup team on the default (rotate tired players). "Average" picks balanced actions; "good" also rotates tired players and matches tactics to the opponent. Reproduce with `npm run harness -- 400`.

### The odds in the casino

| Game | Return to player |
| --- | --- |
| European roulette | 97.3% |
| Blackjack (no splits, sensible play) | about 98.7% |
| Golden Boot slots | 96.0%, worked out from the reel weights |
| Hover-boot Rocket | 97% |
| Robo-dog racing | 90%, odds set from each dog's simulated chance |

## Licence

All rights reserved for now.
