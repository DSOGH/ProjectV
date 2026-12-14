import { useEffect, useMemo, useRef } from 'react';
import type { Game } from '../../engine/Game';
import { appStore, hudStore, type HudState } from '../../state/app';
import { settingsStore } from '../../state/settings';
import { useStore } from '../../state/store';
import { weaponIcons } from '../../view/Icons';
import { BuyMenu } from '../buy/BuyMenu';
import { TouchControls } from './TouchControls';

const fmt = (t: number) => {
  const s = Math.max(0, Math.ceil(t));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export function Hud({ game }: { game: Game }) {
  const h = useStore(hudStore, (s) => s);
  const showFps = useStore(settingsStore, (s) => s.showFps);
  const icons = useMemo(() => weaponIcons(), []);
  const mm = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = mm.current;
    if (el) el.prepend(game.minimap.canvas);
    return () => game.minimap.canvas.remove();
  }, [game]);
  const quit = () => appStore.set({ screen: 'menu' });
  const touch = game.isTouch;
  const mine = h.rows.find((r) => r.isPlayer)?.team ?? 0;
  const us = h.rows.filter((r) => r.team === mine);
  const them = h.rows.filter((r) => r.team !== mine);
  const usCls = h.side === 'atk' ? 'atk' : 'def';
  const themCls = h.side === 'atk' ? 'def' : 'atk';
  const lowAmmo = h.weaponId !== 'blade' && h.ammo <= 5;
  return (
    <div className={`hud ${touch ? 'is-touch' : 'is-desk'}`}>
      {h.flash > 0 && <div className="screen-flash" style={{ opacity: h.flash }} />}
      {h.zoom > 0 && <div className="scope" />}

      <div className="top-bar">
        <div className={`pips ${usCls}`}>
          {us.map((r) => <i key={r.id} className={r.alive ? 'on' : ''} />)}
        </div>
        <div className={`tscore ${usCls}`}>{h.scoreUs}</div>
        <div className={`clock ${h.planted ? 'planted' : ''}`}>
          <span className="num">{h.planted ? fmt(h.chargeTimer) : fmt(h.timer)}</span>
          <small>{h.phase === 'BUY' ? 'BUY PHASE' : h.planted ? '◆ CORE ARMED' : `ROUND ${h.round}`}</small>
        </div>
        <div className={`tscore ${themCls}`}>{h.scoreThem}</div>
        <div className={`pips ${themCls}`}>
          {them.map((r) => <i key={r.id} className={r.alive ? 'on' : ''} />)}
        </div>
      </div>
      <div className={`side-tag ${usCls}`}>{h.side === 'atk' ? 'ATTACKING' : 'DEFENDING'}</div>

      <div className="minimap-wrap" ref={mm}>
        {h.callout && <div className="callout">{h.callout}</div>}
      </div>

      <div className="feed">
        {h.feed.map((f) => (
          <div key={f.id} className="feed-row">
            <span className={f.killerTeam === mine ? 'us' : f.killerTeam < 0 ? '' : 'them'}>{f.killer}</span>
            <span className="w">{f.weapon}{f.headshot ? ' ◉' : ''}</span>
            <span className={f.victimTeam === mine ? 'us' : 'them'}>{f.victim}</span>
          </div>
        ))}
      </div>
      {showFps && <div className="fps">{h.fps} FPS</div>}

      {h.alive && h.zoom === 0 && <Crosshair h={h} />}
      {h.damageDir && performance.now() - h.damageDir.key < 900 && (
        <div className="dmg-dir" style={{ transform: `translate(-50%,-50%) rotate(${-h.damageDir.angle}rad)` }} />
      )}
      {h.centerMsg && <div className="center-msg">{h.centerMsg}</div>}
      {h.progress > 0 && (
        <div className="progress cut-sm">
          <small>{h.progressLabel}</small>
          <div className="bar"><i style={{ width: `${h.progress * 100}%` }} />{h.progressLabel === 'DEFUSING' && <b className="checkpoint" />}</div>
        </div>
      )}
      {!h.alive && h.spectating && <div className="spectate">SPECTATING <b>{h.spectating}</b></div>}

      <div className="vitals">
        <div className="vrow">
          <span className="num hp">{h.health}</span>
          <div className="vbars">
            <div className="vbar sh"><i style={{ width: `${Math.min(100, h.shield * 2)}%` }} /></div>
            <div className={`vbar hpbar ${h.health <= 30 ? 'low' : ''}`}><i style={{ width: `${h.health}%` }} /></div>
          </div>
          {h.shield > 0 && <span className="num shn">{h.shield}</span>}
        </div>
        {h.hasCharge && <div className="has-core">◆ CARRYING CORE</div>}
      </div>

      <div className="ammo">
        {icons.get(h.weaponId) && <img className="ammo-icon" src={icons.get(h.weaponId)} alt="" />}
        <div className="ammo-txt">
          {h.weaponId !== 'blade' ? (
            <div><span className={`num big ${lowAmmo ? 'low' : ''}`}>{h.ammo}</span><span className="num res">{h.reserve}</span></div>
          ) : <div className="num big">—</div>}
          <div className="wname">{h.weaponName}</div>
        </div>
        {h.reloading > 0 && <div className="bar thin"><i style={{ width: `${h.reloading * 100}%` }} /></div>}
      </div>

      {h.phase === 'BUY' && (
        <div className="buy-hint cut-sm">
          <span className="num">{h.credits}<small>¢</small></span>
          {!touch && <button className="btn small ghost" onClick={() => game.setBuyOpen(true)}>B · Buy</button>}
          <button className="btn small" onClick={() => game.ready()}>Ready</button>
        </div>
      )}
      {(h.canPlant || h.canDefuse) && !touch && <div className="prompt">HOLD <kbd>F</kbd> {h.canPlant ? 'PLANT CORE' : 'DEFUSE'}</div>}
      {h.canSwitch && !touch && <div className="prompt low"><kbd>E</kbd> SHUT SITE DOOR</div>}

      {h.banner && (
        <div key={h.banner.key} className={`banner ${h.banner.won ? 'won' : 'lost'}`}>
          <div className="title">{h.banner.title}</div>
          <div className="subs">{h.banner.sub.map((b) => <span key={b}>{b}</span>)}</div>
        </div>
      )}
      {(h.banner || (!h.alive && h.phase !== 'BUY')) && h.report.some((r) => r.dealt > 0 || r.taken > 0) && <CombatReport h={h} />}
      {(h.scoreOpen || h.matchOver) && <Scoreboard h={h} />}
      {h.buyOpen && <BuyMenu game={game} />}
      {touch && !h.matchOver && !h.buyOpen && <TouchControls game={game} h={h} />}
      {h.paused && !h.matchOver && (
        <div className="overlay">
          <div className="panel cut pause">
            <h2>Paused</h2>
            <button className="btn big" onClick={() => game.setPaused(false)}>Resume</button>
            <button className="btn ghost" onClick={quit}>Quit to menu</button>
            {!touch && <p className="hint">Click the game after resuming to lock the mouse.</p>}
          </div>
        </div>
      )}
      {h.matchOver && (
        <div className="overlay transparent">
          <div className={`match-over ${h.matchOver.won ? 'won' : 'lost'}`}>
            <div className="title">{h.matchOver.won ? 'VICTORY' : 'DEFEAT'}</div>
            <div className="num score">{h.matchOver.score}</div>
            <button className="btn big" onClick={quit}>Back to menu</button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Crosshair whose gap shows the real firing error (tan(spread) mapped through the camera FOV). */
function Crosshair({ h }: { h: HudState }) {
  const color = useStore(settingsStore, (s) => s.crosshairColor);
  const halfH = window.innerHeight / 2;
  const px = (Math.tan((h.spread * Math.PI) / 180) / Math.tan((h.fov * Math.PI) / 360)) * halfH;
  const gap = Math.min(60, 3 + px);
  const hit = performance.now() - h.hitMarker < 160;
  const line = { background: color } as Record<string, string>;
  return (
    <div className="xhair">
      <i className="xl" style={{ ...line, transform: `translate(${-gap - 7}px,-1px)` }} />
      <i className="xl" style={{ ...line, transform: `translate(${gap}px,-1px)` }} />
      <i className="xv" style={{ ...line, transform: `translate(-1px,${-gap - 7}px)` }} />
      <i className="xv" style={{ ...line, transform: `translate(-1px,${gap}px)` }} />
      <i className="xd" style={line} />
      {hit && <div className="hitmark" />}
    </div>
  );
}

function Scoreboard({ h }: { h: HudState }) {
  const mine = h.rows.find((r) => r.isPlayer)?.team ?? 0;
  const teams = [mine, mine === 0 ? 1 : 0];
  return (
    <div className="scoreboard cut">
      {teams.map((t) => (
        <table key={t} className={t === mine ? 'us' : 'them'}>
          <thead>
            <tr><th>{t === mine ? 'Your team' : 'Enemy team'}</th><th>K</th><th>D</th><th>A</th><th>Loadout</th><th>¢</th></tr>
          </thead>
          <tbody>
            {h.rows.filter((r) => r.team === t).map((r) => (
              <tr key={r.id} className={`${r.alive ? '' : 'dead'} ${r.isPlayer ? 'me' : ''}`}>
                <td>{r.name}</td><td>{r.k}</td><td>{r.d}</td><td>{r.a}</td>
                <td>{r.weapon}{r.shield ? ` · ${r.shield}` : ''}</td>
                <td>{r.credits >= 0 ? r.credits : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ))}
    </div>
  );
}

function CombatReport({ h }: { h: HudState }) {
  return (
    <div className="report cut-sm">
      <h4>Combat report</h4>
      <table>
        <thead>
          <tr><th>Enemy</th><th>Dealt</th><th>H/B/L</th><th>Taken</th><th>H/B/L</th></tr>
        </thead>
        <tbody>
          {h.report.filter((r) => r.dealt > 0 || r.taken > 0).map((r) => (
            <tr key={r.name}><td>{r.name}</td><td>{r.dealt}</td><td>{r.dealtHits}</td><td>{r.taken}</td><td>{r.takenHits}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
