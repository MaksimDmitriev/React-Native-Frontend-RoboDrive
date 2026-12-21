import { useCallback, useEffect, useRef, useState } from 'react';

const backend = process.env.EXPO_PUBLIC_ROBODRIVE_URL || 'http://127.0.0.1:8000';
const driveKey = process.env.EXPO_PUBLIC_ROBODRIVE_DRIVE_KEY;
const driveHeaders: Record<string, string> = driveKey ? { 'X-RoboDrive-Key': driveKey } : {};

export const endpoint = (path: string) => new URL(path, backend).href;
export type Direction = 'forward' | 'reverse' | 'left' | 'right';

export async function request<T>(
  path: string,
  timeout: number,
  read: (response: Response) => Promise<T>,
  options: RequestInit = {},
  signal?: AbortSignal,
) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timer = setTimeout(abort, timeout);
  signal?.addEventListener('abort', abort, { once: true });
  if (signal?.aborted) abort();
  try {
    const response = await fetch(endpoint(path), { ...options, signal: controller.signal });
    if (!response.ok) throw new Error(`RoboDrive returned HTTP ${response.status}`);
    return await read(response);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

export function useRobotStatus(active = true) {
  const [status, setStatus] = useState({ reachable: false, driveReady: false });

  useEffect(() => {
    if (!active) return;
    const lifetime = new AbortController();
    let timer: ReturnType<typeof setTimeout>;

    async function poll() {
      try {
        const result = await request('/api/status', 900, (response) => response.json(),
          { headers: driveHeaders }, lifetime.signal);
        if (!lifetime.signal.aborted) {
          setStatus({ reachable: true, driveReady: result.driveReady === true });
        }
      } catch {
        if (!lifetime.signal.aborted) setStatus({ reachable: false, driveReady: false });
      }
      if (!lifetime.signal.aborted) timer = setTimeout(poll, 650);
    }

    void poll();
    return () => {
      lifetime.abort();
      clearTimeout(timer);
    };
  }, [active]);

  return status;
}

export function useDrive(enabled: boolean) {
  const held = useRef(new Set<Direction>());
  const [pressed, setPressed] = useState<ReadonlySet<Direction>>(new Set());
  const sending = useRef(false);
  const robotMayBeMoving = useRef(false);

  const pump = useCallback(async function sendMotion() {
    if (sending.current) return;
    const keys = held.current;
    const throttle = Number(keys.has('forward')) - Number(keys.has('reverse'));
    const steering = Number(keys.has('right')) - Number(keys.has('left'));
    const moving = throttle !== 0 || steering !== 0;
    if (!moving && !robotMayBeMoving.current) return;

    sending.current = true;
    robotMayBeMoving.current = moving;
    try {
      await request('/api/drive', 300, async () => undefined, {
        method: 'POST',
        headers: { ...driveHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({ throttle, steering }),
      });
    } catch {
      keys.clear();
      setPressed(new Set());
    } finally {
      sending.current = false;
      if (keys.size === 0 && robotMayBeMoving.current) void sendMotion();
    }
  }, []);

  const releaseAll = useCallback(() => {
    held.current.clear();
    setPressed(new Set());
    void pump();
  }, [pump]);

  useEffect(() => {
    if (!enabled) releaseAll();
    const heartbeat = setInterval(pump, 100);
    return () => {
      clearInterval(heartbeat);
      held.current.clear();
      void pump();
    };
  }, [enabled, pump, releaseAll]);

  const setHeld = useCallback((direction: Direction, down: boolean) => {
    if (down && !enabled) return;
    const keys = held.current;
    if (keys.has(direction) === down) return;
    if (down) keys.add(direction);
    else keys.delete(direction);
    setPressed(new Set(keys));
    void pump();
  }, [enabled, pump]);

  return { pressed, setHeld, releaseAll };
}
