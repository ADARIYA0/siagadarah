'use client';
/* Hook pengambilan data async: { data, error, loading, reload }.
   - poll: interval (ms) untuk layar "live" sampai ada websocket.
   - Saat backend belum dipasang, ikut juga event store lokal agar tetap reaktif. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { SD } from './core.js';

export function useQuery(fn, deps = [], { poll = 0, enabled = true } = {}) {
  const [state, setState] = useState({ data: undefined, error: null, loading: true });
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const seq = useRef(0);

  const run = useCallback(async (silent) => {
    const my = ++seq.current;
    if (!silent) setState(s => ({ ...s, loading: true, error: null }));
    try {
      const data = await fnRef.current();
      if (my === seq.current) setState({ data, error: null, loading: false });
    } catch (e) {
      if (my === seq.current) setState(s => ({ ...s, error: e, loading: false }));
    }
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;
    run(false);
    const offs = [];
    if (poll) { const id = setInterval(() => run(true), poll); offs.push(() => clearInterval(id)); }
    if (SD.api && SD.api.subscribe) offs.push(SD.api.subscribe(() => run(true)));
    return () => offs.forEach(f => f());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, poll, run, ...deps]);

  const reload = useCallback(() => run(true), [run]);
  return { ...state, reload };
}
