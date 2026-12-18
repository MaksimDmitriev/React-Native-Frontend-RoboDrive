import { useState } from 'react';

const backendUrl = process.env.EXPO_PUBLIC_ROBODRIVE_URL || 'http://127.0.0.1:8000';
const streamUrl = new URL('/api/stream.mjpg', backendUrl);

export default function App() {
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);

  function reconnect() {
    setFailed(false);
    setAttempt((previous) => previous + 1);
  }

  return (
    <main style={{
      maxWidth: 960,
      margin: '0 auto',
      padding: '32px 20px',
      fontFamily: 'system-ui, sans-serif',
      color: '#172033',
    }}>
      <header style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        marginBottom: 16,
      }}>
        <h1 style={{ margin: 0, fontSize: 'clamp(1.4rem, 4vw, 2rem)' }}>RoboDrive camera</h1>
        <button type="button" onClick={reconnect} style={{
          background: '#fff',
          border: '1px solid #64748b',
          borderRadius: 6,
          color: 'inherit',
          cursor: 'pointer',
          font: 'inherit',
          padding: '8px 14px',
        }}>
          Reconnect
        </button>
      </header>

      <div style={{
        display: 'grid',
        placeItems: 'center',
        aspectRatio: '16 / 9',
        overflow: 'hidden',
        borderRadius: 10,
        background: '#101826',
        color: '#fff',
      }}>
        {failed ? (
          <p role="alert" style={{ padding: 16, textAlign: 'center' }}>
            Camera feed unavailable. Check that the robot and its camera service are running, then reconnect.
          </p>
        ) : (
          <img
            key={attempt}
            src={`${streamUrl.href}?attempt=${attempt}`}
            alt="Live view from the robot camera"
            onError={() => setFailed(true)}
            style={{ width: '100%', height: '100%', minHeight: 0, objectFit: 'contain' }}
          />
        )}
      </div>
    </main>
  );
}
