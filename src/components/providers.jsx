'use client';
/* Toast (docs/09 §4) dan modal konfirmasi (docs/09 §3). Tidak ada alert()/confirm(). */
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { SD } from '@/lib/core';

const Ico = ({ name, className }) => (
  <svg className={'icon' + (className ? ' ' + className : '')} viewBox="0 0 24 24" aria-hidden="true" focusable="false"
    dangerouslySetInnerHTML={{ __html: SD.ICONS[name] || '' }} />
);

const ToastCtx = createContext(() => {});
const ModalCtx = createContext(() => Promise.resolve(false));
export const useToast = () => useContext(ToastCtx);
export const useModal = () => useContext(ModalCtx);

export default function Providers({ children }) {
  const [toasts, setToasts] = useState([]);
  const [modals, setModals] = useState([]);

  const toast = useCallback((message, opts = {}) => {
    const id = Math.random().toString(36).slice(2);
    setToasts(list => [...list.slice(-2), { id, message, type: opts.type || 'success', title: opts.title }]);
    setTimeout(() => setToasts(list => list.map(t => t.id === id ? { ...t, leaving: true } : t)), (opts.timeout || 4000) - 200);
    setTimeout(() => setToasts(list => list.filter(t => t.id !== id)), opts.timeout || 4000);
  }, []);
  SD.toast = toast;

  const openModal = useCallback(o => new Promise(resolve => {
    const id = Math.random().toString(36).slice(2);
    setModals(list => [...list, { ...o, id, resolve }]);
  }), []);
  const closeModal = useCallback((id, val) => {
    setModals(list => {
      const m = list.find(x => x.id === id);
      if (m) m.resolve(val);
      return list.filter(x => x.id !== id);
    });
  }, []);

  useEffect(() => {
    document.body.classList.toggle('has-modal', modals.length > 0);
  }, [modals.length]);

  return (
    <ToastCtx.Provider value={toast}>
      <ModalCtx.Provider value={openModal}>
        {children}
        {modals.map((m, i) => <Modal key={m.id} m={m} isTop={i === modals.length - 1} onDone={v => closeModal(m.id, v)} />)}
        <div className="toasts" role="status" aria-live="polite">
          {toasts.map(t => (
            <div className="toast" data-type={t.type} data-leaving={t.leaving ? 'true' : undefined} key={t.id}>
              <Ico name={t.type === 'error' ? 'alert' : t.type === 'info' ? 'info' : 'check'} className="icon--sm toast__icon" />
              <div className="toast__text">{t.title && <><b>{t.title}</b><br /></>}{t.message}</div>
              <button className="toast__close" type="button" aria-label="Tutup pemberitahuan"
                onClick={() => setToasts(list => list.filter(x => x.id !== t.id))}><Ico name="x" className="icon--sm" /></button>
            </div>
          ))}
        </div>
      </ModalCtx.Provider>
    </ToastCtx.Provider>
  );
}

/* m: { title, text, body(ctx)|node, confirmLabel, cancelLabel, tone, wide, busyLabel,
        initial, validate(values), onConfirm(values, ctx) → false = tetap terbuka } */
function Modal({ m, onDone, isTop }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [values, setValues] = useState(m.initial || {});
  const dlg = useRef(null);
  const prevFocus = useRef(typeof document !== 'undefined' ? document.activeElement : null);
  const done = useRef(false);
  const valid = m.validate ? !!m.validate(values) : true;

  const finish = useCallback(val => {
    if (done.current) return;
    done.current = true;
    setOpen(false);
    setTimeout(() => {
      onDone(val);
      const pf = prevFocus.current;
      if (pf && pf.isConnected && pf.focus) try { pf.focus(); } catch (e) { /* abaikan */ }
    }, 180);
  }, [onDone]);

  const ctx = {
    values, set: (k, v) => setValues(p => ({ ...p, [k]: v })), setError, close: finish
  };

  useEffect(() => {
    const r = requestAnimationFrame(() => {
      setOpen(true);
      const el = dlg.current;
      if (!el) return;
      const target = el.querySelector('[autofocus]') || el.querySelector('input, select, textarea') || el.querySelector('[data-confirm]') || el.querySelector('[data-close]');
      if (target) target.focus();
    });
    return () => cancelAnimationFrame(r);
  }, []);
  useEffect(() => {
    function onKey(e) {
      const el = dlg.current;
      if (!el || !isTop) return;
      if (e.key === 'Escape' && !busy) { e.preventDefault(); e.stopPropagation(); finish(false); }
      if (e.key === 'Tab') {
        const f = [...el.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select, textarea')];
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    }
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [busy, finish, isTop]);

  async function confirm() {
    if (busy || !valid) return;
    setError('');
    if (!m.onConfirm) { finish(true); return; }
    setBusy(true);
    const t0 = Date.now();
    let res;
    try { res = await m.onConfirm(values, ctx); }
    catch (x) { res = false; setError(SD.errText(x)); }
    const w = Math.max(0, 320 - (Date.now() - t0));
    if (w) await SD.wait(w);
    setBusy(false);
    if (res !== false) finish(res === undefined ? true : res);
  }

  const btnCls = m.tone === 'danger' ? 'btn--blood' : 'btn--primary';
  const body = typeof m.body === 'function' ? m.body(ctx) : m.body;
  return (
    <div className="modal-root" data-open={open ? '' : undefined}>
      <div className="modal-backdrop" onClick={() => !busy && finish(false)} />
      <div className={'modal' + (m.wide ? ' modal--wide' : '')} role="dialog" aria-modal="true" aria-labelledby={'mt-' + m.id} ref={dlg}>
        <div className="modal__head">
          <h2 className="modal__title" id={'mt-' + m.id}>{m.title}</h2>
          <button className="modal__x" type="button" aria-label="Tutup" data-close onClick={() => !busy && finish(false)}><Ico name="x" /></button>
        </div>
        {m.text && <p className="modal__text">{m.text}</p>}
        {body && <div className="modal__body">{body}</div>}
        {error && <div className="modal__error field__error" role="alert">{error}</div>}
        {!m.hideActions && (
          <div className="modal__actions">
            {m.cancelLabel !== null && <button className="btn" type="button" data-close disabled={busy} onClick={() => finish(false)}>{m.cancelLabel || 'Batal'}</button>}
            {m.confirmLabel && (
              <button className={`btn ${btnCls}`} type="button" data-confirm disabled={!valid || busy} onClick={confirm}
                data-loading={busy ? 'true' : undefined} aria-busy={busy || undefined}>
                {busy ? <><span className="spin" aria-hidden="true" /><span className="btn__label">{m.busyLabel || 'Memproses'}</span></>
                  : <span className="btn__label">{m.confirmLabel}</span>}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
