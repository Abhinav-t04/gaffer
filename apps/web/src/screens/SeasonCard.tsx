import { useState } from 'react';
import { ACHIEVEMENTS, careerSummary, clubById, roundName, tierName, type GameState } from '@gaffer/engine';

/** Text for the card: also what "Copy" puts on the clipboard. */
export function cardLines(g: GameState): string[] {
  const s = careerSummary(g);
  const last = s.seasons[s.seasons.length - 1];
  const club = clubById(g, g.userClubId)?.name ?? '';
  const daily = g.flags.daily ? ` · Daily ${String(g.flags.daily).replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3')}` : '';
  return [
    `GAFFER 2089 · ${g.gaffer.name}`,
    `${club} · ${g.difficulty}${daily}`,
    last ? `Season ${last.season}${last.partial ? ' (so far)' : ''}: ${last.position}${['th', 'st', 'nd', 'rd'][last.position % 10 > 3 || [11, 12, 13].includes(last.position) ? 0 : last.position % 10]} in the ${tierName(last.tier ?? 1)}${last.move === 'up' ? ', promoted' : last.move === 'down' ? ', relegated' : ''}` : 'No matches yet',
    last ? `W${last.won} D${last.drawn} L${last.lost} · ${last.points} pts · Cup: ${last.cup === 6 ? 'winners' : last.cup ? roundName(last.cup) : '–'}` : '',
    `Legacy ${s.score.toLocaleString()} · ${s.titles} titles · ${s.cups} cups · ${Object.keys(g.achievements ?? {}).length}/${ACHIEVEMENTS.length} achievements`,
    `Seed ${g.seed}`,
  ].filter(Boolean);
}

function draw(g: GameState): string {
  const c = document.createElement('canvas');
  c.width = 1080; c.height = 1080;
  const x = c.getContext('2d');
  if (!x) return '';
  for (let i = 0; i < 9; i++) { x.fillStyle = i % 2 ? '#0C3427' : '#0A2E22'; x.fillRect(i * 120, 0, 120, 1080); }
  x.strokeStyle = 'rgba(245,243,234,0.25)'; x.lineWidth = 4;
  x.strokeRect(40, 40, 1000, 1000); x.beginPath(); x.arc(540, 540, 150, 0, Math.PI * 2); x.stroke();
  const [title, sub, ...rest] = cardLines(g);
  x.fillStyle = '#FFD23F'; x.font = '800 96px "Barlow Condensed", Arial Narrow, sans-serif';
  x.fillText('GAFFER', 90, 170);
  x.fillStyle = '#F5F3EA'; x.font = '700 52px "Barlow Condensed", Arial Narrow, sans-serif';
  x.fillText((title ?? '').replace('GAFFER 2089 · ', '').toUpperCase(), 90, 250);
  x.font = '400 34px Barlow, Arial, sans-serif'; x.fillStyle = '#B9D3C4';
  x.fillText(sub ?? '', 90, 305);
  x.font = '600 44px Barlow, Arial, sans-serif'; x.fillStyle = '#F5F3EA';
  rest.forEach((l, i) => x.fillText(l, 90, 760 + i * 66));
  x.fillStyle = '#FFD23F'; x.fillRect(90, 690, 160, 8);
  return c.toDataURL('image/png');
}

export function SeasonCard({ game }: { game: GameState }) {
  const [url, setUrl] = useState('');
  const [msg, setMsg] = useState('');
  const copy = async () => {
    try { await navigator.clipboard.writeText(cardLines(game).join('\n')); setMsg('Copied. Paste it anywhere.'); }
    catch { setMsg('Copy was blocked here: select the text below instead.'); }
  };
  return (
    <div className="card" style={{ borderTop: '3px solid var(--yellow)' }}>
      <h2>Season card</h2>
      <span className="muted" style={{ fontSize: 14 }}>A shareable card of your latest season. Right-click or long-press the image to save it.</span>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className="btn" onClick={() => setUrl(draw(game))}>Make the card</button>
        <button className="pill" onClick={copy}>Copy as text</button>
      </div>
      {msg && <span role="status" style={{ fontSize: 14 }}>{msg}</span>}
      {url && <img src={url} alt={cardLines(game).join('. ')} style={{ width: '100%', maxWidth: 420, border: '1px solid var(--line)' }} />}
      <pre className="mono" style={{ whiteSpace: 'pre-wrap', fontSize: 13, margin: 0, userSelect: 'all' }}>{cardLines(game).join('\n')}</pre>
    </div>
  );
}
