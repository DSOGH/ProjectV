import { useEffect, useRef, useState } from 'react';
import { appStore } from './state/app';
import { useStore } from './state/store';
import { MainMenu } from './ui/menus/MainMenu';
import { Hud } from './ui/hud/Hud';
import { Game } from './engine/Game';
import { MAPS } from './config/maps';
import { audio } from './audio/AudioEngine';
import { settingsStore } from './state/settings';

export function App() {
  const screen = useStore(appStore, (s) => s.screen);
  return screen === 'menu' ? <MainMenu /> : <MatchScreen />;
}

function MatchScreen() {
  const host = useRef<HTMLDivElement | null>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let g: Game | null = null;
    try {
      const s = settingsStore.get();
      audio.ensure();
      audio.setVolumes(s.masterVol, s.sfxVol);
      g = new Game(el, { map: MAPS[0] });
      g.start();
      setGame(g);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    return () => {
      g?.dispose();
    };
  }, []);
  return (
    <div className="match-root">
      <div className="game-host" ref={host} />
      {game && <Hud game={game} />}
      {error && (
        <div className="overlay">
          <div className="panel cut">
            <h2>Could not start the match</h2>
            <p>{error}</p>
            <button className="btn" onClick={() => appStore.set({ screen: 'menu' })}>Back</button>
          </div>
        </div>
      )}
    </div>
  );
}
