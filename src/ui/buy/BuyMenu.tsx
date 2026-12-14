import { useMemo } from 'react';
import type { Game } from '../../engine/Game';
import { SHIELDS, WEAPONS, type WeaponId } from '../../config/weapons';
import { hudStore } from '../../state/app';
import { useStore } from '../../state/store';
import { weaponIcons } from '../../view/Icons';

const GROUPS: Array<[string, WeaponId[]]> = [
  ['Sidearms', ['pike', 'scatter', 'wasp', 'whisper', 'marshal']],
  ['SMGs', ['hornet', 'wraith']],
  ['Rifles', ['mastiff', 'warden', 'halcyon', 'ironclad']],
];

export function BuyMenu({ game }: { game: Game }) {
  const credits = useStore(hudStore, (s) => s.credits);
  const timer = useStore(hudStore, (s) => s.timer);
  useStore(hudStore, (s) => s.rows);
  const icons = useMemo(() => weaponIcons(), []);
  const p = game.match.player;
  if (!p) return null;
  const owned = (id: WeaponId) => p.weapons.primary?.def.id === id || p.weapons.secondary?.def.id === id;
  const bought = (item: string) => p.purchases.some((x) => x.item === item);
  const card = (id: WeaponId) => {
    const w = WEAPONS[id];
    const isBought = bought(id);
    const can = credits >= w.cost || isBought;
    return (
      <button key={id} className={`buy-card cut-sm ${owned(id) ? 'owned' : ''} ${can ? '' : 'poor'}`} onClick={() => game.buy(id)}>
        {icons.get(id) ? <img src={icons.get(id)} alt="" /> : <span className="noicon" />}
        <span className="n">{w.name}</span>
        <span className="c num">{isBought ? 'SELL' : w.cost === 0 ? 'FREE' : w.cost}</span>
        {owned(id) && <span className="tag">EQUIPPED</span>}
      </button>
    );
  };
  return (
    <div className="overlay buy" onClick={(e: Event) => { if (e.target === e.currentTarget) game.setBuyOpen(false); }}>
      <div className="buy-panel cut">
        <div className="buy-head">
          <h2>Armory</h2>
          <span className="buy-timer num">{Math.ceil(timer)}s</span>
          <span className="num credits">{credits}<small>¢</small></span>
          <button className="btn small ghost" onClick={() => game.setBuyOpen(false)}>Close</button>
        </div>
        <div className="buy-body">
          {GROUPS.map(([name, ids]) => (
            <section key={name} className={`buy-group ${name === 'Sidearms' ? 'full' : name === 'Rifles' ? 'rifles' : 'one'}`}>
              <h3>{name}</h3>
              <div className="buy-grid">
                {ids.map((id) => card(id))}
              </div>
            </section>
          ))}
          <section className="buy-group one">
            <h3>Sniper</h3>
            <div className="buy-grid">{card('longbow')}</div>
            <h3>Shields</h3>
            <div className="buy-grid">
              {(['light', 'heavy'] as const).map((k) => {
                const s = SHIELDS[k];
                const isBought = bought(k);
                const can = credits >= s.cost || isBought;
                return (
                  <button key={k} className={`buy-card shield cut-sm ${p.shield >= s.amount ? 'owned' : ''} ${can ? '' : 'poor'}`} onClick={() => game.buy(k)}>
                    <svg viewBox="0 0 40 40" className="shield-ico"><path d="M20 3l14 5v10c0 9-6 15-14 19C12 33 6 27 6 18V8z" fill="none" stroke="currentColor" strokeWidth="3" />{k === 'heavy' && <path d="M20 10l8 3v6c0 5-3 9-8 11-5-2-8-6-8-11v-6z" fill="currentColor" />}</svg>
                    <span className="n">{s.name}</span>
                    <span className="c num">{isBought ? 'SELL' : s.cost}</span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
        <p className="hint">Tap an item again to sell it back during the buy phase.</p>
      </div>
    </div>
  );
}
