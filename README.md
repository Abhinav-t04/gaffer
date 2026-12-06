# Gaffer

A comic text football manager game set in 2089. Pick a parody club, make three calls a week, survive the board.

- Weekly loop: spend actions on Spirit, Stamina and Confidence, pick a focus, play matchday.
- Seeded match engine: same seed and same choices replay the same season.
- Formations, position fit, tactics triangle, cards, injuries and a seagull.
- Four difficulties, from Sunday League to Sacked by Christmas (ironman).

All clubs, players and money are fictional. No real-money gambling, ever.

## Run it

```bash
npm install
npm run dev        # play in the browser
npm test           # engine tests
npm run harness    # balancing: 1,000 seasons per difficulty
```

## Layout

- `packages/engine` – game rules in TypeScript, no UI
- `apps/web` – React + Vite browser game
