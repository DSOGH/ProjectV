import { useEffect, useRef } from 'react';
import type { Game } from '../../engine/Game';
import { appStore, hudStore, type HudState } from '../../state/app';
import { settingsStore } from '../../state/settings';
import { useStore } from '../../state/store';
import { BuyMenu } from '../buy/BuyMenu';
import { TouchControls } from './TouchControls';

const fmt = (t: number) => {
  const s = Math.max(0, Math.ceil(t));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export function Hud({ game }: { game: Game }) {
  const h = useStore(hudStore, (s) => s);
  const showFps = useStore(settingsStore, (s) => s.showFps);
  const mm = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = mm.current;
    if (el) el.appendChild(game.minimap.canvas);
    return () => game.minimap.canvas.remove();
  }, [game]);
  const quit = () => appStore.set({ screen: 'menu' });
  const sideCol = h.side === 'atk' ? 'var(--coral)' : 'var(--teal)';
  return (
    <div className="hud">
      {h.flash > 0 && <div className="screen-flash" style={{ opacity: h.flash }} />}
      {h.zoom > 0 && <div className="scope" />}
      <div className="top-bar">
        <div className="team-score" style={{ color: sideCol }}>
          <b>{h.scoreUs}</b>
          <small>{h.side === 'atk' ? 'ATTACK' : 'DEFEND'} · {h.aliveUs} UP</small>
        </div>
        <div className={`clock cut ${h.planted ? 'planted' : ''}`}>
          {h.planted ? <span className="core-ico">◆</span> : null}
          <span className="num">{fmt(h.timer)}</span>
          <small>{h.phase === 'BUY' ? 'BUY PHASE' : h.phase === 'PLANTED' ? 'CORE ARMED' : `ROUND ${h.round}`}</small>
        </div>
        <div className="team-score them">
          <b>{h.scoreThem}</b>
          <small>{h.aliveThem} UP</small>
        </div>
      </div>
      <div className="minimap-wrap" ref={mm}>
        {h.callout && <div className="callout">{h.callout}</div>}
      </div>
      <div className="feed">
        {h.feed.map((f) => (
          <div key={f.id} className="feed-row">
            <span className={f.killerTeam < 0 ? '' : 'k'}>{f.killer}</span>
            <span className="w">{f.weapon}{f.headshot ? ' ◎' : ''}</span>
            <span className="v">{f.victim}</span>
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
        <div className="progress cut">
          <small>{h.progressLabel}</small>
          <div className="bar"><i style={{ width: `${h.progress * 100}%` }} /></div>
          {h.progressLabel === 'DEFUSING' && <div className="checkpoint" />}
        </div>
      )}
      {!h.alive && h.spectating && <div className="spectate">SPECTATING {h.spectating.toUpperCase()}</div>}
      <div className="vitals cut">
        <div className="hp"><span className="num">{h.health}</span><small>HP</small></div>
        <div className="sh"><span className="num">{h.shield}</span><small>SHIELD</small></div>
        {h.hasCharge && <div className="has-core">◆ CORE</div>}
      </div>
      <div className="ammo cut">
        <div className="wname">{h.weaponName}</div>
        {h.weaponId !== 'blade' && (
          <div><span className="num big">{h.ammo}</span><span className="num res"> / {h.reserve}</span></div>
        )}
        {h.reloading > 0 && <div className="bar thin"><i style={{ width: `${h.reloading * 100}%` }} /></div>}
      </div>
      {h.phase === 'BUY' && (
        <div className="buy-hint cut">
          <span className="num">{h.credits} ¢</span>
          {!game.isTouch && <small>B · BUY</small>}
          <button className="btn small" onClick={() => game.ready()}>Ready</button>
        </div>
      )}
      {(h.canPlant || h.canDefuse) && !game.isTouch && <div className="prompt">HOLD F · {h.canPlant ? 'PLANT CORE' : 'DEFUSE'}</div>}
      {h.canSwitch && !game.isTouch && <div className="prompt low">E · SHUT SITE DOOR (10s)</div>}
      {h.banner && (
        <div key={h.banner.key} className={`banner ${h.banner.won ? 'won' : 'lost'}`}>
          <div className="title">{h.banner.title}</div>
          <div className="subs">{h.banner.sub.map((b) => <span key={b}>{b}</span>)}</div>
        </div>
      )}
      {(h.banner || (!h.alive && h.phase !== 'BUY')) && h.report.length > 0 && <CombatReport h={h} />}
      {(h.scoreOpen || h.matchOver) && <Scoreboard h={h} />}
      {h.buyOpen && <BuyMenu game={game} />}
      {game.isTouch && !h.matchOver && <TouchControls game={game} h={h} />}
      {h.paused && !h.matchOver && (
        <div className="overlay">
          <div className="panel cut pause">
            <h2>Paused</h2>
            <button className="btn big" onClick={() => game.setPaused(false)}>Resume</button>
            <button className="btn ghost" onClick={quit}>Quit to menu</button>
            {!game.isTouch && <p className="hint">Click the game after resuming to lock the mouse.</p>}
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

function Crosshair({ h }: { h: HudState }) {
  const color = useStore(settingsStore, (s) => s.crosshairColor);
  const gap = 4 + Math.min(40, h.spread * 6);
  const hit = performance.now() - h.hitMarker < 160;
  const line = { background: color } as Record<string, string>;
  return (
    <div className="xhair">
      <i className="xl" style={{ ...line, transform: `translate(${-gap - 8}px,-1px)` }} />
      <i className="xl" style={{ ...line, transform: `translate(${gap}px,-1px)` }} />
      <i className="xv" style={{ ...line, transform: `translate(-1px,${-gap - 8}px)` }} />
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
            <tr><th>{t === mine ? 'Your team' : 'Enemy'}</th><th>K</th><th>D</th><th>A</th><th>Loadout</th><th>¢</th></tr>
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
    <div className="report cut">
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
