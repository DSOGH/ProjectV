import { useEffect, useMemo, useRef } from 'react';
import { appStore, type MenuTab } from '../../state/app';
import { settingsStore, type Settings } from '../../state/settings';
import { useStore } from '../../state/store';
import { LobbyScene } from './Lobby';
import { MAPS } from '../../config/maps';
import { DIFFICULTIES, type Difficulty } from '../../config/bots';
import { MODES, type MatchMode } from '../../config/timings';
import { WEAPONS, type WeaponId } from '../../config/weapons';
import { weaponIcons } from '../../view/Icons';
import { audio } from '../../audio/AudioEngine';

export const TABS: Array<[MenuTab, string]> = [
  ['play', 'Play'],
  ['collection', 'Collection'],
  ['settings', 'Settings'],
];

export function MainMenu() {
  const tab = useStore(appStore, (s) => s.tab);
  const name = useStore(settingsStore, (s) => s.playerName);
  const host = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let lobby: LobbyScene | null = null;
    try {
      lobby = new LobbyScene(el);
      lobby.start();
      (window as unknown as { __pvLobby?: LobbyScene }).__pvLobby = lobby;
    } catch {
      lobby = null; // WebGL unavailable: the menu still works over the plain background.
    }
    return () => lobby?.dispose();
  }, []);
  const go = (t: MenuTab) => {
    audio.ensure();
    audio.ui('click');
    appStore.set({ tab: t });
  };
  return (
    <div className={`menu-root tab-${tab}`}>
      <div className="lobby-host" ref={host} />
      <div className="menu-shade" />
      <header className="menu-top">
        <div className="logo">
          <span className="logo-v">V</span>
          <span className="logo-t">PROJECT V</span>
        </div>
        <nav className="menu-nav">
          {TABS.map(([id, label]) => (
            <button key={id} className={`nav-btn ${tab === id ? 'active' : ''}`} onClick={() => go(id)}>
              {label}
            </button>
          ))}
        </nav>
        <div className="profile cut-sm">
          <span className="dot" />
          {name || 'You'}
        </div>
      </header>
      <main className="menu-body">
        {tab === 'play' && <PlayPanel />}
        {tab === 'collection' && <CollectionPanel />}
        {tab === 'settings' && <SettingsPanel />}
      </main>
    </div>
  );
}

function set<K extends keyof Settings>(k: K, v: Settings[K]) {
  settingsStore.set({ [k]: v } as Partial<Settings>);
}

function Seg<T extends string>({ value, options, onChange }: { value: T; options: Array<[T, string]>; onChange: (v: T) => void }) {
  return (
    <div className="seg">
      {options.map(([v, l]) => (
        <button key={v} className={value === v ? 'on' : ''} onClick={() => { audio.ui('click'); onChange(v); }}>
          {l}
        </button>
      ))}
    </div>
  );
}

function PlayPanel() {
  const s = useStore(settingsStore, (x) => x);
  const start = () => {
    audio.ensure();
    audio.ui('round');
    appStore.set({ screen: 'match' });
  };
  return (
    <div className="play-col">
      <div className="hero">
        <div className="hero-kicker">5v5 · Tactical · Mobile</div>
        <h1 className="hero-title">PROJECT<b>V</b></h1>
        <div className="hero-sub">Plant the core. Hold the site. Win the round.</div>
      </div>
      <div className="deploy cut">
        <div className="deploy-map">
          <div className="map-art" />
          <div>
            <div className="map-kicker">Map</div>
            <div className="map-name">{MAPS[0].name}</div>
            <div className="map-tag">2 sites · A / B</div>
          </div>
        </div>
        <div className="deploy-opts">
          <div className="opt">
            <span>Mode</span>
            <Seg<MatchMode> value={s.mode} options={[['swiftplay', `${MODES.swiftplay.label} · 5`], ['standard', `${MODES.standard.label} · 13`]]} onChange={(v) => set('mode', v)} />
          </div>
          <div className="opt">
            <span>Bots</span>
            <Seg<Difficulty> value={s.difficulty} options={(Object.keys(DIFFICULTIES) as Difficulty[]).map((d) => [d, DIFFICULTIES[d].label])} onChange={(v) => set('difficulty', v)} />
          </div>
          <div className="opt checks">
            <label><input type="checkbox" checked={s.infiniteCredits} onChange={(e: Event) => set('infiniteCredits', (e.target as HTMLInputElement).checked)} /> Infinite credits</label>
            <label><input type="checkbox" checked={s.infiniteAmmo} onChange={(e: Event) => set('infiniteAmmo', (e.target as HTMLInputElement).checked)} /> Infinite ammo</label>
          </div>
        </div>
        <button className="play-btn" data-play onClick={start}>
          <span>PLAY</span>
          <svg viewBox="0 0 24 24" width="26" height="26"><path d="M7 4l12 8-12 8z" fill="currentColor" /></svg>
        </button>
      </div>
      <p className="hint desk-only">Click the game to lock the mouse · WASD move · Shift walk · Ctrl crouch · Space jump · R reload · 1-3 weapons · hold F plant / defuse · E door switch · B buy · Tab scores · Esc pause</p>
    </div>
  );
}

function CollectionPanel() {
  const cats: Array<[string, WeaponId[]]> = [
    ['Sidearms', ['pike', 'scatter', 'wasp', 'whisper', 'marshal']],
    ['SMGs', ['hornet', 'wraith']],
    ['Rifles', ['mastiff', 'warden', 'halcyon', 'ironclad']],
    ['Sniper', ['longbow']],
  ];
  const icons = useMemo(() => weaponIcons(), []);
  return (
    <div className="panel cut collection">
      <h2>Arsenal</h2>
      {cats.map(([name, ids]) => (
        <section key={name}>
          <h3>{name}</h3>
          <div className="grid">
            {ids.map((id) => {
              const w = WEAPONS[id];
              return (
                <div key={id} className="wcard cut">
                  {icons.get(id) && <img className="wicon" src={icons.get(id)} alt="" />}
                  <div className="wname">{w.name}</div>
                  <div className="wrole">{w.role}</div>
                  <div className="wstats">
                    <span>{w.cost} ¢</span>
                    <span>{w.mag} rds</span>
                    <span>{w.damage[0].head}/{w.damage[0].body}/{w.damage[0].leg}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

function Slider({ label, k, min, max, step }: { label: string; k: keyof Settings; min: number; max: number; step: number }) {
  const v = useStore(settingsStore, (s) => s[k]) as number;
  return (
    <label className="row">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={v} onChange={(e: Event) => set(k, Number((e.target as HTMLInputElement).value) as never)} />
      <b className="num">{v.toFixed(2)}</b>
    </label>
  );
}

function Toggle({ label, k }: { label: string; k: keyof Settings }) {
  const v = useStore(settingsStore, (s) => s[k]) as boolean;
  return (
    <label className="row">
      <span>{label}</span>
      <input type="checkbox" checked={v} onChange={(e: Event) => set(k, (e.target as HTMLInputElement).checked as never)} />
    </label>
  );
}

const XHAIR_COLORS = ['#2EC4B6', '#7CFC5A', '#EFEBE4', '#FF5A4E', '#FFE45A'];

export function SettingsPanel() {
  const s = useStore(settingsStore, (x) => x);
  return (
    <div className="panel cut settings">
      <h2>Settings</h2>
      <h3>Controls</h3>
      <Slider label="Sensitivity X" k="sensX" min={0.1} max={3} step={0.05} />
      <Slider label="Sensitivity Y" k="sensY" min={0.1} max={3} step={0.05} />
      <Slider label="ADS multiplier" k="adsMult" min={0.3} max={1.5} step={0.05} />
      <label className="row">
        <span>Touch controls</span>
        <Seg<Settings['touch']> value={s.touch} options={[['auto', 'Auto'], ['on', 'On'], ['off', 'Off']]} onChange={(v) => set('touch', v)} />
      </label>
      <Slider label="Touch look" k="touchSens" min={0.3} max={2.5} step={0.05} />
      <Slider label="Button scale" k="buttonScale" min={0.7} max={1.4} step={0.05} />
      <Toggle label="Touch aim assist" k="aimAssist" />
      <Toggle label="Left-handed" k="leftHanded" />
      <h3>Crosshair</h3>
      <label className="row">
        <span>Color</span>
        <span className="swatches">
          {XHAIR_COLORS.map((c) => (
            <button key={c} className={`swatch ${s.crosshairColor === c ? 'on' : ''}`} style={{ background: c }} onClick={() => set('crosshairColor', c)} />
          ))}
        </span>
      </label>
      <h3>Video</h3>
      <Slider label="Render scale" k="renderScale" min={0.5} max={1} step={0.05} />
      <Toggle label="Shadows" k="shadows" />
      <Toggle label="FPS counter" k="showFps" />
      <h3>Audio</h3>
      <Slider label="Master" k="masterVol" min={0} max={1} step={0.05} />
      <Slider label="Effects" k="sfxVol" min={0} max={1} step={0.05} />
      <h3>Profile</h3>
      <label className="row">
        <span>Name</span>
        <input className="text" maxLength={14} value={s.playerName} onChange={(e: Event) => set('playerName', (e.target as HTMLInputElement).value)} />
      </label>
    </div>
  );
}
