import type { Game } from '../../engine/Game';
import { SHIELDS, WEAPONS, type WeaponId } from '../../config/weapons';
import { hudStore } from '../../state/app';
import { useStore } from '../../state/store';

const COLS: Array<[string, WeaponId[]]> = [
  ['Sidearms', ['pike', 'scatter', 'wasp', 'whisper', 'marshal']],
  ['SMGs', ['hornet', 'wraith']],
  ['Rifles', ['mastiff', 'warden', 'halcyon', 'ironclad']],
  ['Sniper', ['longbow']],
];

export function BuyMenu({ game }: { game: Game }) {
  const credits = useStore(hudStore, (s) => s.credits);
  useStore(hudStore, (s) => s.rows);
  const p = game.match.player;
  if (!p) return null;
  const owned = (id: WeaponId) => p.weapons.primary?.def.id === id || p.weapons.secondary?.def.id === id;
  const bought = (item: string) => p.purchases.some((x) => x.item === item);
  return (
    <div className="overlay buy" onClick={(e: Event) => { if (e.target === e.currentTarget) game.setBuyOpen(false); }}>
      <div className="panel cut buy-panel">
        <div className="buy-head">
          <h2>Armory</h2>
          <span className="num credits">{credits} ¢</span>
          <button className="btn small ghost" onClick={() => game.setBuyOpen(false)}>Close</button>
        </div>
        <div className="buy-cols">
          {COLS.map(([name, ids]) => (
            <div key={name} className="buy-col">
              <h3>{name}</h3>
              {ids.map((id) => {
                const w = WEAPONS[id];
                const can = credits >= w.cost || bought(id);
                return (
                  <button key={id} className={`buy-item cut ${owned(id) ? 'owned' : ''} ${can ? '' : 'poor'}`} onClick={() => game.buy(id)}>
                    <span className="n">{w.name}</span>
                    <span className="r">{w.role}</span>
                    <span className="c num">{bought(id) ? 'SELL' : `${w.cost}`}</span>
                  </button>
                );
              })}
            </div>
          ))}
          <div className="buy-col">
            <h3>Shields</h3>
            {(['light', 'heavy'] as const).map((k) => {
              const s = SHIELDS[k];
              const can = credits >= s.cost || bought(k);
              return (
                <button key={k} className={`buy-item cut ${p.shield >= s.amount ? 'owned' : ''} ${can ? '' : 'poor'}`} onClick={() => game.buy(k)}>
                  <span className="n">{s.name}</span>
                  <span className="r">+{s.amount} shield</span>
                  <span className="c num">{bought(k) ? 'SELL' : s.cost}</span>
                </button>
              );
            })}
          </div>
        </div>
        <p className="hint">Click again to sell back anything bought this phase.</p>
      </div>
    </div>
  );
}
