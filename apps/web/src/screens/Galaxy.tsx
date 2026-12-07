import { GALAXY_NAME, GALAXY_ROUNDS, GALAXY_WEEKS, clubById, galaxyClubName, galaxyGroups, type GameState } from '@gaffer/engine';

export function GalaxyScreen({ game }: { game: GameState }) {
  const name = (id: string) => clubById(game, id)?.name ?? galaxyClubName(id);
  const g = game.galaxy;
  const me = game.userClubId;
  const tables = galaxyGroups(game);
  const ko = game.fixtures.filter(f => f.comp === 'galaxy' && (f.round ?? 0) >= 4);
  const inIt = g.groups.some(x => x.includes(me));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="card" style={{ borderTop: '3px solid #7CC4FF' }}>
        <h1>{GALAXY_NAME}</h1>
        <span className="muted" style={{ fontSize: 14 }}>
          Last season's Hyperleague top four meet the best of the galaxy. Groups of four (one game each), top two go through, then one-off knockouts. Midweek, after weeks {Object.values(GALAXY_WEEKS).join(', ')}.
          Prize money: £1M a group win, £3M for the quarter-finals, £5M the semis, £10M the final.
        </span>
        <strong>{!g.groups.length ? 'No Galaxy Cup this season: finish in the top four to qualify.' : g.winner ? `${name(g.winner)} won it.` : inIt ? 'You are in it.' : 'You did not qualify this season. Finish in the top four.'}</strong>
      </div>
      {tables.length > 0 && (
        <div className="grid g4">
          {tables.map((t, i) => (
            <div key={i} className="card">
              <h2>Group {'ABCD'[i]}</h2>
              <table>
                <thead><tr><th>Club</th><th className="n">P</th><th className="n">GD</th><th className="n">Pts</th></tr></thead>
                <tbody>{t.map((r, j) => (
                  <tr key={r.id} className={r.id === me ? 'me' : ''}>
                    <td style={{ boxShadow: j < 2 ? 'inset 3px 0 0 var(--green)' : undefined }}>{name(r.id)}</td>
                    <td className="n">{r.p}</td><td className="n">{r.gd}</td><td className="n" style={{ fontWeight: 700 }}>{r.pts}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          ))}
        </div>
      )}
      {ko.length > 0 && (
        <div className="card">
          <h2>Knockouts</h2>
          {[4, 5, 6].map(r => {
            const games = ko.filter(f => f.round === r);
            if (!games.length) return null;
            return (
              <div key={r}>
                <h3 style={{ margin: '10px 0 4px' }}>{GALAXY_ROUNDS[r - 1]} <span className="muted mono" style={{ fontSize: 12 }}>· after week {GALAXY_WEEKS[r]}</span></h3>
                {games.map((f, j) => (
                  <div key={j} className={f.home === me || f.away === me ? 'me' : ''} style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', gap: 8, fontSize: 14, borderTop: '1px solid var(--line)', padding: '5px 4px' }}>
                    <span>{name(f.home)}</span>
                    <span className="mono">{f.homeGoals === undefined ? 'v' : `${f.homeGoals}–${f.awayGoals}`}{f.pens ? ` (p ${f.pens})` : ''}</span>
                    <span style={{ textAlign: 'right' }}>{name(f.away)}</span>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
