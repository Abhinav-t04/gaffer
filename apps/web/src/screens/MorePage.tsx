import type { Screen } from '../store';

export const PRIMARY: { id: Screen; label: string; icon: string }[] = [
  { id: 'hub', label: 'Hub', icon: '⌂' }, { id: 'squad', label: 'Squad', icon: '☰' },
  { id: 'tactics', label: 'Tactics', icon: '◫' }, { id: 'table', label: 'Table', icon: '≡' },
];

const GROUPS: { title: string; items: { id: Screen; label: string; note: string }[] }[] = [
  { title: 'Competitions', items: [
    { id: 'table', label: 'League table', note: 'Both divisions' }, { id: 'cup', label: 'Hyper Cuppa', note: 'Midweek knockout' },
    { id: 'galaxy', label: 'Galaxy Cup', note: 'Top four vs the galaxy' },
  ] },
  { title: 'Club', items: [
    { id: 'transfers', label: 'Transfers', note: 'Transferzon, loans, Mars' }, { id: 'staff', label: 'Staff', note: 'Backroom team' },
    { id: 'facilities', label: 'Facilities', note: 'Stadium and owner' }, { id: 'finances', label: 'Finances', note: 'Contracts, pies, money' },
  ] },
  { title: 'Story', items: [
    { id: 'chirpr', label: 'Chirpr', note: 'Fans and rivals' }, { id: 'moments', label: 'Legends', note: 'Moment cards' },
    { id: 'career', label: 'Career', note: 'Legacy and achievements' },
  ] },
  { title: 'After dark', items: [
    { id: 'casino', label: 'Casino', note: 'Real odds' }, { id: 'backroom', label: 'Backroom', note: 'Heat and evidence' },
  ] },
  { title: 'Game', items: [{ id: 'settings', label: 'Settings', note: 'Themes, saves, database' }] },
];

/** Phone navigation: every section as a page, grouped. */
export function MorePage({ go }: { go: (s: Screen) => void }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {GROUPS.map(g => (
        <section key={g.title} className="card" aria-label={g.title}>
          <span className="label">{g.title}</span>
          <div className="grid g2">
            {g.items.map(i => (
              <button key={i.id} className="choice" style={{ minHeight: 72 }} onClick={() => go(i.id)}>
                <span className="t">{i.label}</span><span className="d">{i.note}</span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

/** Column groups for wide tables on phones: tabs instead of sideways scrolling. */
export function ColTabs({ labels, value, onChange, name }: { labels: string[]; value: number; onChange: (i: number) => void; name: string }) {
  return (
    <div className="coltabs" role="group" aria-label={`${name}: columns`}>
      {labels.map((l, i) => <button key={l} className="pill" aria-pressed={value === i + 1} onClick={() => onChange(i + 1)}>{l}</button>)}
    </div>
  );
}
