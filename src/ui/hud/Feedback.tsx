import type { DamageIndicator, DeathRecap, KillBanner, KillFeedEntry, ReportRow, ZoneHits } from '../../state/app';

/** Original headshot glyph: a helmet dome with a crack through the visor line. */
export function HeadshotIcon({ size = 14 }: { size?: number }) {
  return (
    <svg className="hs-icon" viewBox="0 0 16 16" width={size} height={size} aria-label="Headshot">
      <path d="M2.5 10.5 C2.5 5.5 5 2.5 8 2.5 C11 2.5 13.5 5.5 13.5 10.5 L13.5 12 L2.5 12 Z" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M2.5 9 L13.5 9" stroke="currentColor" strokeWidth="1.4" />
      <path d="M9.5 2.8 L7.6 6.2 L9.4 7.4 L7.8 10.8" fill="none" stroke="#FFB547" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
}

function WallbangIcon() {
  return (
    <svg className="wb-icon" viewBox="0 0 16 16" width="13" height="13" aria-label="Through wall">
      <rect x="6" y="2" width="4" height="12" fill="currentColor" opacity="0.55" />
      <path d="M1 8 H15 M12 5.5 L15 8 L12 10.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

function CoreIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-label="Detonation">
      <path d="M8 1 L15 8 L8 15 L1 8 Z" fill="none" stroke="#FFB547" strokeWidth="1.6" />
      <circle cx="8" cy="8" r="2.4" fill="#FFB547" />
    </svg>
  );
}

export function WeaponGlyph({ id, icons, cls }: { id: string; icons: Map<string, string>; cls?: string }) {
  if (id === 'detonation') return <CoreIcon />;
  const src = icons.get(id);
  return src ? <img className={cls ?? 'feed-icon'} src={src} alt="" /> : null;
}

export function FeedRow({ f, mine, icons }: { f: KillFeedEntry; mine: number; icons: Map<string, string> }) {
  const killerCls = f.killerTeam < 0 ? 'core' : f.killerTeam === mine ? 'us' : 'them';
  return (
    <div className={`feed-row ${f.killerTeam === mine ? 'by-us' : f.killerTeam < 0 ? '' : 'by-them'}`}>
      <span className={killerCls}>{f.killer}</span>
      <span className="w" title={f.weapon}>
        <WeaponGlyph id={f.weaponId} icons={icons} />
        {f.wallbang && <WallbangIcon />}
        {f.headshot && <HeadshotIcon />}
      </span>
      <span className={f.victimTeam === mine ? 'us' : 'them'}>{f.victim}</span>
    </div>
  );
}

const LABELS = ['', 'TAKEDOWN', 'DOUBLE', 'TRIPLE', 'QUAD', 'ACE'];

/** Kill banner: hex emblem whose five segments light up with kills this round. */
export function KillBannerView({ b }: { b: KillBanner }) {
  // Five segments around a hexagon-ish ring (original emblem).
  const segs = [0, 1, 2, 3, 4].map((i) => {
    const a0 = -Math.PI / 2 + (i * 2 * Math.PI) / 5 + 0.12;
    const a1 = a0 + (2 * Math.PI) / 5 - 0.24;
    const p = (a: number, r: number) => `${(32 + Math.cos(a) * r).toFixed(1)},${(32 + Math.sin(a) * r).toFixed(1)}`;
    return `M${p(a0, 28)} L${p(a1, 28)} L${p(a1, 22)} L${p(a0, 22)} Z`;
  });
  return (
    <div key={b.key} className={`kill-banner k${b.count} ${b.headshot ? 'hs' : ''}`}>
      <svg viewBox="0 0 64 64" width="64" height="64">
        {segs.map((d, i) => <path key={i} d={d} className={i < b.count ? 'lit' : 'dim'} style={{ animationDelay: `${i * 40}ms` }} />)}
        <path d="M20 22 L32 44 L44 22 L38 22 L32 33 L26 22 Z" className="mark" />
        {b.headshot && <circle cx="32" cy="32" r="18.5" className="hs-ring" />}
      </svg>
      <div className="kb-txt">
        <b>{LABELS[b.count]}</b>
        <small>{b.headshot ? 'HEADSHOT · ' : ''}{b.victim}</small>
      </div>
    </div>
  );
}

/** Edge arcs pointing at whoever damaged you; they track your view and fade out. */
export function DamageIndicators({ dirs }: { dirs: DamageIndicator[] }) {
  return (
    <>
      {dirs.map((d) => (
        <div key={d.key} className="dmg-dir" style={{ transform: `translate(-50%,-50%) rotate(${-d.angle}rad)`, opacity: Math.max(0, 1 - d.age * d.age) }}>
          <i />
        </div>
      ))}
    </>
  );
}

function Hits({ z }: { z: ZoneHits }) {
  return (
    <span className="hits">
      <i className="zh" title="Head">{z.h}</i>
      <i className="zb" title="Body">{z.b}</i>
      <i className="zl" title="Legs">{z.l}</i>
    </span>
  );
}

export function DeathRecapView({ d, icons }: { d: DeathRecap; icons: Map<string, string> }) {
  const killerCls = d.killerTeam < 0 ? 'core' : 'them';
  return (
    <div className="recap cut-sm">
      <div className="recap-head">
        <small>KILLED BY</small>
        <b className={killerCls}>{d.killer}</b>
        {d.killerTeam >= 0 && (
          <span className="recap-hp num">{d.killerHp > 0 ? <>{d.killerHp}<em>HP</em>{d.killerShield > 0 && <> · {d.killerShield}<em>SH</em></>}</> : <em>DOWN</em>}</span>
        )}
      </div>
      <div className="recap-weapon">
        <WeaponGlyph id={d.weaponId} icons={icons} cls="recap-icon" />
        <span>{d.weapon}</span>
        {d.headshot && <span className="tag hs"><HeadshotIcon size={12} /> HEADSHOT</span>}
        {d.wallbang && <span className="tag">WALL</span>}
      </div>
      {d.killerTeam >= 0 && (
        <div className="recap-dmg">
          <div><small>YOU DEALT</small><span className="num">{d.dealt}</span><Hits z={d.dealtHits} /></div>
          <div><small>YOU TOOK</small><span className="num taken">{d.taken}</span><Hits z={d.takenHits} /></div>
        </div>
      )}
    </div>
  );
}

/** Round combat report: one line per enemy you traded damage with. */
export function CombatReport({ rows }: { rows: ReportRow[] }) {
  const list = rows.filter((r) => r.dealt > 0 || r.taken > 0).sort((a, b) => b.dealt + b.taken - (a.dealt + a.taken));
  if (!list.length) return null;
  return (
    <div className="report cut-sm">
      <div className="report-head"><span>COMBAT REPORT</span><span>DEALT</span><span>TAKEN</span></div>
      {list.map((r) => (
        <div key={r.id} className={`report-row ${r.killed ? 'killed' : ''} ${r.killedYou ? 'killer' : ''}`}>
          <span className="rn">{r.name}{r.killed && <em className="mk">✕</em>}{r.killedYou && <em className="mk ky">KILLED YOU</em>}</span>
          <span className="rd"><b className="num">{r.dealt}</b><Hits z={r.dealtHits} /></span>
          <span className="rt"><b className="num">{r.taken}</b><Hits z={r.takenHits} /></span>
        </div>
      ))}
      <div className="report-key"><i className="zh" />HEAD <i className="zb" />BODY <i className="zl" />LEGS</div>
    </div>
  );
}
