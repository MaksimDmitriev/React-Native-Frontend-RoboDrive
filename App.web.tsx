import { useEffect, useState } from 'react';
import { useFonts } from 'expo-font';
import { IBMPlexSans_500Medium } from '@expo-google-fonts/ibm-plex-sans/500Medium';
import { IBMPlexSans_600SemiBold } from '@expo-google-fonts/ibm-plex-sans/600SemiBold';
import { endpoint, request, useDrive, useRobotStatus } from './controller';
import './controller.css';

const keys = [
  { key: 'W', direction: 'forward', label: 'Forward' },
  { key: 'A', direction: 'left', label: 'Left' },
  { key: 'S', direction: 'reverse', label: 'Reverse' },
  { key: 'D', direction: 'right', label: 'Right' },
] as const;

const liveDot = require('./assets/controller/live-dot.svg');
const offlineDot = require('./assets/controller/offline-dot.svg');

function Status({ live, camera = false }: { live: boolean; camera?: boolean }) {
  return (
    <div className={`status ${camera ? 'camera-status' : ''} ${live ? '' : 'offline'}`} role="status">
      <img src={live ? liveDot : offlineDot} width={7} height={7} alt="" />
      {camera ? (live ? 'Camera live' : 'Video offline') : (live ? 'Connected' : 'Disconnected')}
    </div>
  );
}

function Camera({ reachable, onLive }: { reachable: boolean; onLive: (value: boolean) => void }) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<'loading' | 'live' | 'offline'>('loading');

  useEffect(() => {
    onLive(reachable && state === 'live');
    if (!reachable || state === 'live') return;
    const retry = window.setTimeout(() => {
      if (state === 'loading') setState('offline');
      else {
        setAttempt((previous) => previous + 1);
        setState('loading');
      }
    }, state === 'loading' ? 3500 : 1500);
    return () => window.clearTimeout(retry);
  }, [reachable, state, attempt, onLive]);

  useEffect(() => {
    if (!reachable || state !== 'live') return;
    const lifetime = new AbortController();
    let timer: ReturnType<typeof setTimeout>;

    async function checkCamera() {
      try {
        // Browsers can keep displaying the final MJPEG frame after the feed ends.
        await request('/api/camera.jpg', 1800, async () => undefined, { method: 'HEAD' }, lifetime.signal);
        if (!lifetime.signal.aborted) timer = setTimeout(checkCamera, 1000);
      } catch {
        if (!lifetime.signal.aborted) setState('offline');
      }
    }

    timer = setTimeout(checkCamera, 1000);
    return () => {
      lifetime.abort();
      clearTimeout(timer);
    };
  }, [reachable, state, attempt]);

  function reconnect() {
    setState('loading');
    setAttempt((previous) => previous + 1);
  }

  const videoLive = reachable && state === 'live';

  return (
    <section className="camera" aria-label="Front camera">
      {reachable && state !== 'offline' && (
        <img
          key={attempt}
          className={`feed ${videoLive ? '' : 'feed-loading'}`}
          src={endpoint(`/api/stream.mjpg?attempt=${attempt}`)}
          alt="Live view from the robot camera"
          onLoad={() => setState('live')}
          onError={() => setState('offline')}
        />
      )}
      <Status camera live={videoLive} />
      {!videoLive && (
        <div className="camera-message">
          <h2>{reachable ? 'Ready to race?' : 'Start the robot to begin a race'}</h2>
          <p>{reachable ? 'Waiting for the camera feed.' : 'Waiting for your robot to connect.'}</p>
          {reachable && <button type="button" onClick={reconnect}>Reconnect</button>}
        </div>
      )}
    </section>
  );
}

export default function App() {
  useFonts({ IBMPlexSans_500Medium, IBMPlexSans_600SemiBold });
  const { reachable, driveReady } = useRobotStatus();
  const [videoLive, setVideoLive] = useState(false);
  const connected = reachable && videoLive;
  const enabled = connected && driveReady;
  const { pressed, setHeld, releaseAll } = useDrive(enabled);

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      const mapping = keys.find(({ key }) => event.code === `Key${key}`);
      if (!mapping) return;
      if (event.type === 'keyup') {
        setHeld(mapping.direction, false);
        return;
      }
      if (
        !enabled || event.repeat || event.altKey || event.ctrlKey || event.metaKey ||
        (event.target instanceof HTMLElement && (
          event.target.isContentEditable || event.target.closest('input, textarea, select, button')
        ))
      ) return;
      event.preventDefault();
      setHeld(mapping.direction, true);
    }

    function onVisibilityChange() {
      if (document.hidden) releaseAll();
    }

    window.addEventListener('keydown', handleKey);
    window.addEventListener('keyup', handleKey);
    window.addEventListener('blur', releaseAll);
    window.addEventListener('pagehide', releaseAll);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('keyup', handleKey);
      window.removeEventListener('blur', releaseAll);
      window.removeEventListener('pagehide', releaseAll);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [enabled, setHeld, releaseAll]);

  return (
    <main className="controller">
      <header className="controller-header">
        <h1>RoboDrive</h1>
        <Status live={connected} />
      </header>
      <Camera key={String(reachable)} reachable={reachable} onLive={setVideoLive} />
      <section className="keyboard" aria-label="Keyboard controls" aria-disabled={!enabled}>
        {keys.map(({ key, direction, label }) => (
          <div className="mapping" key={key}>
            <kbd className={pressed.has(direction) ? 'held' : undefined}>{key}</kbd>
            {label}
          </div>
        ))}
      </section>
    </main>
  );
}
