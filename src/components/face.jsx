'use client';
/* Pembungkus tiap wajah: menyiapkan store di browser, kelas body, panel demo. */
import { useEffect, useState } from 'react';
import { SD, getApi, useLive, Icon, BusyButton } from './kit';
import { useModal, useToast } from './providers';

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
  return <>{children}{SD.CONFIG.DEMO_MODE && <DemoPanel face={face} />}</>;
}

const FACES = [
  { key: 'donor', label: 'Pendonor', icon: 'smartphone', href: '/pendonor/' },
  { key: 'nakes', label: 'RS / UTD', icon: 'building', href: '/rs/' },
  { key: 'admin', label: 'Admin', icon: 'dash', href: '/admin/' }
];
function offsetText(min) {
  if (!min) return 'Jam normal';
  const h = Math.floor(min / 60), m = min % 60;
  return `Jam demo +${h ? h + ' j ' : ''}${m ? m + ' mnt' : ''}`.trim();
}

/* Panel demo (docs/11 §4). Simulator & jam demo hidup di service layer. */
export function DemoPanel({ face }) {
  const api = useLive();
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const modal = useModal();
  const current = FACES.find(f => f.key === face);
  const ds = api.demoState();

  useEffect(() => {
    if (!open) return;
    const onDoc = e => { if (!e.target.closest('.demo') && !e.target.closest('.modal-root')) setOpen(false); };
    const onKey = e => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('click', onDoc);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('click', onDoc); document.removeEventListener('keydown', onKey); };
  }, [open]);

  function goFace(e, f) {
    e.preventDefault();
    if (!api.me(f.key)) api.loginAsDemo(f.key);
    window.location.href = f.href;
  }
  async function reset() {
    setOpen(false);
    const ok = await modal({
      title: 'Reset data demo?',
      text: 'Semua perubahan selama demo dihapus dan data contoh ditulis ulang. Sesi masuk juga dikembalikan ke akun demo.',
      confirmLabel: 'Reset data', tone: 'danger', busyLabel: 'Menulis ulang',
      onConfirm: async () => { api.resetDemo(); await SD.wait(200); }
    });
    if (ok) {
      if (face !== 'landing') api.loginAsDemo(face);
      window.location.href = current ? current.href : '/';
    }
  }

  return (
    <div className="demo">
      <button className="demo__fab" type="button" aria-expanded={open} aria-controls="demoPanel" onClick={() => setOpen(o => !o)}>
        <span className="demo__dot" aria-hidden="true" />
        Demo<span className="demo__face">· {current ? current.label : 'Publik'}</span>
      </button>
      {open && (
        <div className="demo__panel" id="demoPanel" role="dialog" aria-label="Kontrol demo">
          <p className="demo__title">Kontrol demo <span>{offsetText(ds.offsetMin)}</span></p>
          <div>
            <p className="demo__label">Pindah wajah</p>
            <div className="demo__faces">
              {FACES.map(f => (
                <a key={f.key} href={f.href} aria-current={f.key === face} onClick={e => goFace(e, f)}>
                  <Icon name={f.icon} />{f.label}
                </a>
              ))}
            </div>
          </div>
          <div className="demo__actions">
            <p className="demo__label">Skenario</p>
            <BusyButton className="btn" busyLabel="Menjadwalkan" onClick={async () => {
              const n = api.simulate(SD.demoContext && SD.demoContext.requestId);
              if (n) toast(`${n} pendonor akan merespons dalam beberapa detik.`, { type: 'info', title: 'Simulator berjalan' });
              else toast('Tidak ada gelombang yang sedang berjalan untuk disimulasikan.', { type: 'info' });
            }}><Icon name="play" className="icon--sm" /><span className="btn__label">Simulasikan gelombang</span></BusyButton>
            <div className="demo__row">
              <button className="btn" type="button" onClick={() => { api.advanceTime(16); toast('Waktu demo dimajukan 15 menit.', { type: 'info' }); }}><Icon name="forward" className="icon--sm" />+15 menit</button>
              <button className="btn" type="button" onClick={() => { api.advanceTime(121); toast('Waktu demo dimajukan 2 jam.', { type: 'info' }); }}><Icon name="forward" className="icon--sm" />+2 jam</button>
            </div>
            <button className="switch" role="switch" type="button" aria-checked={!!ds.auto} onClick={() => api.setSimAuto(!ds.auto)}>
              <span className="switch__track"><span className="switch__thumb" /></span>
              Pendonor lain merespons otomatis
            </button>
            <button className="btn btn--danger" type="button" onClick={reset}><Icon name="rotate" className="icon--sm" />Reset data demo</button>
          </div>
          <p className="demo__meta">+15 menit melewati window respons (tiket kedaluwarsa). +2 jam melewati batas kedatangan, sehingga “Tidak Hadir” bisa dipakai.</p>
        </div>
      )}
    </div>
  );
}
