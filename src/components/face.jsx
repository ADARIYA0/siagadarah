'use client';
/* Pembungkus tiap wajah: menyiapkan store di browser, kelas body, dan PWA. */
import { useEffect, useState } from 'react';
import { getApi } from './kit';

export function FaceGate({ face, bodyClass, children, always }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    getApi();
    document.body.className = bodyClass;
    document.body.dataset.face = face;
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && location.hostname !== 'localhost') {
      navigator.serviceWorker.register('/sw.js').catch(() => { /* tidak wajib */ });
    }
    setReady(true);
  }, [face, bodyClass]);
  if (!ready) return always ? children : null;
  return children;
}
