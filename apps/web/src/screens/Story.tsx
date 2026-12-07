import { LEGENDS, type Chirp, type GameState } from '@gaffer/engine';
import { collect } from '../store';

const KIND_COLOUR: Record<Chirp['kind'], string> = {
  fan: '#FF5A5F', rival: '#C9B8E8', player: '#FFD23F', owner: '#7CC4FF', rumour: '#FF9F1C', stats: '#7CE08A', you: '#F5F3EA',
};

function trending(game: GameState): { cat: string; tag: string; n: string }[] {
  const out: { cat: string; tag: string; n: string }[] = [];
  const recent = game.moments.filter(m => m.season === game.season).slice(-2).reverse();
  for (const m of recent) out.push({ cat: 'Legends moment', tag: `#${m.name.replace(/[^A-Za-z0-9]/g, '')}`, n: `${(20 + m.week * 3).toFixed(1)}K` });
  const rumour = game.chirps.filter(c => c.kind === 'rumour').at(-1);
  if (rumour) out.push({ cat: 'Transfers', tag: rumour.text.replace('EXCLUSIVE: ', '').split('.')[0]!.slice(0, 40), n: '17.3K' });
  const grudge = Object.entries(game.grudges).sort((a, b) => b[1] - a[1])[0];
  if (grudge && grudge[1] > 20) {
    const club = game.clubs.find(c => c.id === grudge[0]);
    out.push({ cat: 'Rivalry', tag: `#${club?.short ?? grudge[0]}vsYou`, n: `${(grudge[1] * 0.4).toFixed(1)}K` });
  }
  out.push({ cat: 'Trending in Salford', tag: 'Robot dog mayor approval rating', n: '9.4K' });
  return out.slice(0, 5);
}

export function Chirpr({ game }: { game: GameState }) {
  const mood = Math.round(game.meters.fanMood);
  const colour = mood >= 65 ? 'var(--green)' : mood >= 50 ? 'var(--yellow)' : 'var(--red)';
  const feed = [...game.chirps].reverse().slice(0, 30);
  return (
    <div className="row">
      <aside className="side" style={{ flex: '1 1 220px' }}>
        <div className="card">
          <span style={{ fontFamily: 'var(--display)', fontSize: 36, fontWeight: 800, color: '#7CC4FF' }}>chirpr</span>
          <span className="label">Fan mood</span>
          <span className="mono" style={{ fontSize: 34, color: colour }}>{mood}</span>
          <div className="bar"><span style={{ width: `${mood}%`, background: colour }} /></div>
          <span className="muted" style={{ fontSize: 13 }}>Sets gate money and how loud the home end is. Your posts after each match move it.</span>
        </div>
      </aside>
      <section className="grow" style={{ gap: 0 }}>
        <div className="card" style={{ gap: 0, padding: 0 }}>
          {feed.map(c => (
            <article key={c.id} style={{ display: 'grid', gridTemplateColumns: '44px 1fr', gap: 12, padding: '14px 16px', borderBottom: '1px solid var(--line)', background: c.kind === 'you' ? 'var(--raised)' : undefined }}>
              <div style={{ width: 44, height: 44, borderRadius: '50%', background: KIND_COLOUR[c.kind], color: 'var(--ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--display)', fontWeight: 800, fontSize: 18 }} aria-hidden="true">
                {c.author.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: 14 }}><strong>{c.author}</strong> <span className="muted">{c.handle} · S{c.season} W{c.week}</span></span>
                <span style={{ fontSize: 15, lineHeight: 1.45 }}>{c.text}</span>
                <span className="mono muted" style={{ fontSize: 12 }}>♡ {c.likes.toLocaleString()}</span>
              </div>
            </article>
          ))}
          {!feed.length && <p className="muted" style={{ padding: 16 }}>Nothing yet. Play a match and the internet will have opinions.</p>}
        </div>
      </section>
      <aside className="side" style={{ flex: '1 1 260px' }}>
        <div className="card">
          <h2>Trending</h2>
          {trending(game).map((t, i) => (
            <div key={i} style={{ borderTop: '1px solid var(--line)', paddingTop: 8, display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span className="muted" style={{ fontSize: 12 }}>{t.cat}</span>
              <span style={{ fontWeight: 700 }}>{t.tag}</span>
              <span className="muted" style={{ fontSize: 12 }}>{t.n} chirps</span>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}

export function Moments({ game }: { game: GameState }) {
  const seen = new Set(game.moments.map(m => m.id));
  const allCards = new Set(collect('cards', [...seen]));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="card" style={{ borderTop: '3px solid var(--yellow)' }}>
        <h1>Legends moments</h1>
        <span className="muted">Rare moments inspired by real football history, retold in 2089 with made-up names. At most three a season. This career: {seen.size} of {Object.keys(LEGENDS).length}. Moment cards from every career on this device: {allCards.size} of {Object.keys(LEGENDS).length}.</span>
      </div>
      <div className="grid g3">
        {Object.entries(LEGENDS).map(([id, l]) => {
          const got = [...game.moments].reverse().find(m => m.id === id);
          return (
            <div key={id} className="card" style={{ opacity: got || allCards.has(id) ? 1 : 0.55, borderTop: got ? '3px solid var(--yellow)' : allCards.has(id) ? '3px solid var(--line)' : '1px solid var(--line)' }}>
              <span className="label">{got ? `Season ${got.season}, week ${got.week}` : allCards.has(id) ? 'Card from another career' : 'Not yet'}</span>
              <h2>{got || allCards.has(id) ? l.name : '???'}</h2>
              <span className="muted" style={{ fontSize: 13 }}>Inspired by: {l.inspired}</span>
              {got && <span style={{ fontSize: 14, lineHeight: 1.45 }}>{got.text}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
