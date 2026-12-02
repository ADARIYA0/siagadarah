'use client';
/* SIAGADARAH — komponen kecil bersama: ikon, golongan darah, waktu, tombol loading. */
import { useEffect, useRef, useState } from 'react';
import { SD, initStore } from '@/lib/store';
import { useToast } from './providers';

const F = SD.fmt;

/* Store: dibuat sekali di browser. useLive() me-render ulang saat data berubah
   (termasuk dari tab lain lewat event storage). */
export function getApi() { return SD.api || initStore(); }
export function useLive() {
  const api = getApi();
  const [, setV] = useState(0);
  useEffect(() => api.subscribe(() => setV(v => v + 1)), [api]);
  return api;
}

/* Jam aplikasi (ikut jam demo yang bisa dipercepat). */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => SD.now());
  useEffect(() => {
    const id = setInterval(() => setNow(SD.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}
export const secLeft = (deadline, now) => (new Date(deadline).getTime() - now) / 1000;

export function Icon({ name, className }) {
  return (
    <svg className={'icon' + (className ? ' ' + className : '')} viewBox="0 0 24 24" aria-hidden="true" focusable="false"
      dangerouslySetInnerHTML={{ __html: SD.ICONS[name] || '' }} />
  );
}

/* Golongan + rhesus, minus memakai tanda minus tipografis. */
export function Bt({ t, rh }) {
  return <>{t}<sup>{rh === '-' ? '−' : '+'}</sup></>;
}
export const BtKey = ({ k }) => <Bt t={k.slice(0, -1)} rh={k.slice(-1)} />;

export function Art({ name, scale = 1 }) {
  const svg = (SD.art[name] || '').replace('width="72" height="48"', `width="${72 * scale}" height="${48 * scale}"`);
  return <span style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: svg }} />;
}

export function Empty({ art, title, body, action }) {
  return (
    <div className="empty">
      <div className="empty__art"><Art name={art} /></div>
      <p className="empty__title">{title}</p>
      {body && <p className="empty__body">{body}</p>}
      {action && <div style={{ marginTop: 'var(--s-2)' }}>{action}</div>}
    </div>
  );
}

export function SkelList({ n = 3 }) {
  return Array.from({ length: n }, (_, i) => (
    <div className="skel-row" key={i}>
      <span className="skel" style={{ width: 46, height: 46 }} />
      <span className="skel-lines">
        <span className="skel" style={{ width: '62%', height: 12 }} />
        <span className="skel" style={{ width: '40%', height: 10 }} />
      </span>
    </div>
  ));
}

/* Waktu relatif ("6 mnt lalu"), diperbarui berkala. */
export function Rel({ at }) {
  useNow(30000);
  return <>{F.rel(at)}</>;
}
/* Hitung mundur mm:ss / hh:mm:ss, tabular-nums. */
export function Cd({ deadline, className = 'cd' }) {
  const now = useNow(1000);
  const left = secLeft(deadline, now);
  return <span className={className + (left > 0 && left < 120 ? ' is-soon' : '')}>{F.countdown(left)}</span>;
}
export function Clock() {
  const now = useNow(1000);
  return <>{F.time(now)}</>;
}

/* Tombol dengan state loading → (opsional) sukses, mencegah klik ganda. */
export function BusyButton({ onClick, busyLabel = 'Memproses', success, keep, min = 320, className = 'btn', children, disabled, type = 'button', ...rest }) {
  const [st, setSt] = useState('idle');
  const alive = useRef(true);
  const toast = useToast();
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  async function handle(e) {
    if (st !== 'idle') return;
    if (type === 'submit') e.preventDefault();
    setSt('busy');
    const t0 = Date.now();
    let res, err = null;
    try { res = await onClick(e); } catch (x) { err = x; }
    const w = Math.max(0, min - (Date.now() - t0));
    if (w) await SD.wait(w);
    if (!alive.current) return;
    if (err) { setSt('idle'); toast(SD.errText(err), { type: 'error' }); return; }
    if (success && res !== false) {
      setSt('ok');
      await SD.wait(1100);
      if (keep || !alive.current) return;
    }
    if (alive.current) setSt('idle');
  }
  return (
    <button type={type} className={className} onClick={handle} disabled={disabled || st !== 'idle'}
      data-loading={st === 'busy' ? 'true' : undefined} data-success={st === 'ok' ? 'true' : undefined}
      aria-busy={st === 'busy' || undefined} {...rest}>
      {st === 'busy' ? <><span className="spin" aria-hidden="true" /><span className="btn__label">{busyLabel}</span></>
        : st === 'ok' ? <><Icon name="check" className="icon--sm" /><span>{success}</span></>
          : children}
    </button>
  );
}

export function UrgBadge({ level }) {
  return <span className={`badge badge--${level}`}><span className="badge__dot" />{SD.URGENCY[level].label}</span>;
}
export function StateBadge({ state }) {
  const s = SD.STATE[state];
  return <span className={`badge badge--${s.badge}`}><span className="badge__dot" />{s.label}</span>;
}

/* Satuan unit terkunci; slot baru beranimasi saat angka naik. */
const prevLocked = new Map();
export function Units({ id, locked, needed, text = true }) {
  const before = prevLocked.has(id) ? prevLocked.get(id) : locked;
  useEffect(() => { prevLocked.set(id, locked); }, [id, locked]);
  const n = Math.min(needed, 12);
  return (
    <span className="units">
      <span className="units__slots" aria-hidden="true">
        {Array.from({ length: n }, (_, i) => (
          <span key={i} className={'units__slot' + (i < locked ? ' units__slot--on' : '') + (i < locked && i >= before ? ' units__slot--pop' : '')} />
        ))}
      </span>
      {text && <span className="units__text">{locked}/{needed}</span>}
    </span>
  );
}

export function Select({ id, value, onChange, children, ...rest }) {
  return (
    <span className="select">
      <select className="input" id={id} value={value} onChange={e => onChange(e.target.value)} {...rest}>{children}</select>
      <Icon name="chevDown" className="icon--sm" />
    </span>
  );
}

export { SD, F };
