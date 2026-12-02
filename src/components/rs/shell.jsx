'use client';
/* Shell wajah RS / UTD: sidebar + topbar (shell-hospital.html), guard sesi, PWA petugas. */
import { Suspense, createContext, useContext, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { SD, F, Icon, Clock } from '../kit';
import { useQuery } from '@/lib/useQuery';
import { rsService, USE_BACKEND } from '@/lib/services/rs';
import { useModal, useToast } from '../providers';

export const R = (p = '', q) => '/rs' + (p ? p + '/' : '/') + (q ? '?' + q : '');
const NAV = [
  ['', 'dashboard', 'dash', 'Dashboard'], ['/permintaan', 'permintaan', 'list', 'Permintaan'],
  ['/stok', 'stok', 'box', 'Stok Darah'], ['/riwayat', 'riwayat', 'history', 'Riwayat'], ['/pengaturan', 'pengaturan', 'sliders', 'Pengaturan']
];
const BACKEND_ROUTES = ['', '/permintaan', '/permintaan/detail', '/permintaan/baru'];
const TITLE = { '': 'Dashboard', '/permintaan': 'Permintaan', '/permintaan/baru': 'Buat permintaan', '/permintaan/detail': 'Detail permintaan', '/stok': 'Stok darah', '/riwayat': 'Riwayat', '/pengaturan': 'Pengaturan', '/masuk': 'Masuk petugas', '/daftar': 'Daftar petugas' };

export function useRsSub() {
  return (usePathname() || '/rs/').replace(/^\/rs/, '').replace(/\/$/, '');
}
/* Status PWA ikut berubah saat browser siap menawarkan instal. */
export function usePwa() {
  const [, setV] = useState(0);
  useEffect(() => {
    const f = () => setV(v => v + 1);
    window.addEventListener('sd:pwa', f);
    return () => window.removeEventListener('sd:pwa', f);
  }, []);
  return { can: SD.pwa.canPrompt() && !SD.pwa.isStandalone(), standalone: SD.pwa.isStandalone() };
}

export function openGuide(modal) {
  const D = SD.DEFAULTS;
  modal({
    title: 'Panduan petugas', wide: true, cancelLabel: null, confirmLabel: 'Mengerti',
    body: USE_BACKEND ? (
      <div className="guide"><ol>
        <li><span><b>Buat permintaan</b> dengan golongan darah, rhesus, jumlah unit, urgensi, dan lokasi. Form hanya mengirim field yang didukung POST /nakes/requests.</span></li>
        <li><span><b>Pantau permintaan</b> dari daftar dan detail yang memakai GET /nakes/requests. Field yang tidak dikirim API akan ditandai tidak tersedia.</span></li>
        <li><span><b>Konfirmasi kedatangan</b> dengan kode QR melalui aksi pada detail permintaan.</span></li>
        <li><span><b>Selesaikan atau batalkan</b> permintaan aktif dari detail. Penyelesaian tersedia setelah jumlah unit tiba memenuhi jumlah yang diminta.</span></li>
        <li><span><b>Fitur yang belum tersedia:</b> stok, gelombang, tidak hadir, pengaturan RS/UTD, dan pengelolaan staf belum memiliki endpoint dalam koleksi API.</span></li>
      </ol></div>
    ) : (
      <div className="guide"><ol>
        <li><span><b>Buat permintaan</b> dari tombol “Buat permintaan”. Isi komponen, golongan, jumlah, urgensi. Formulir tidak punya kolom data pasien.</span></li>
        <li><span><b>Gelombang 1</b> langsung terkirim ke hingga {D.waveSize} pendonor cocok terdekat (radius {D.waveRadiusKmStart} km). Mereka punya {D.responseWindowMin} menit untuk merespons.</span></li>
        <li><span><b>Pantau tiket</b> di halaman permintaan. Status berubah langsung: dibuka → lolos praskrining → terkunci.</span></li>
        <li><span><b>Kurang pendonor?</b> Setelah window berakhir, kirim gelombang berikutnya. Radius dan jumlah tiket bertambah dua kali lipat.</span></li>
        <li><span><b>Pendonor datang:</b> cocokkan nama dan kode tiket, lalu “Tandai Tiba”. Pemeriksaan medis tetap di sistem RS.</span></li>
        <li><span><b>Tidak datang</b> sampai batas {D.arrivalWindowMin / 60} jam: “Tandai Tidak Hadir”. Skor pendonor turun {D.noShowPenalty} poin dan slot dibuka lagi.</span></li>
      </ol></div>
    )
  });
}

/* Sesi petugas dimuat sekali di shell dan dibagikan lewat context.
   Layar memakai useRs() → { me, reloadMe }. */
const RsCtx = createContext({ me: null, reloadMe: async () => {} });
export const useRs = () => useContext(RsCtx);

export default function RsShell({ children }) {
  const router = useRouter();
  const toast = useToast();
  const modal = useModal();
  const sub = useRsSub();
  const pwa = usePwa();
  const { data: s, loading, error, reload: reloadMe } = useQuery(() => rsService.me(), [], { poll: 60000 });
  const ready = s !== undefined;
  const isLogin = sub === '/masuk';
  const isRegister = sub === '/daftar';
  const isAuthPage = isLogin || isRegister;
  const inactive = !!s && s.hospital?.isActive === false;
  const redirect = !ready ? null : isAuthPage ? (s && !inactive ? '' : null) : (!s || inactive ? '/masuk' : null);
  const { data: openCount } = useQuery(() => rsService.openCount(), [], { poll: 15000, enabled: ready && !!s && !!s.hospital && !!s.staff && !isAuthPage && !USE_BACKEND });
  const ctx = useMemo(() => ({ me: s || null, reloadMe }), [s, reloadMe]);

  useEffect(() => {
    if (inactive) {
      rsService.logout().then(reloadMe);
      toast('Akun rumah sakit ini sedang dinonaktifkan admin.', { type: 'error' });
    }
    if (redirect !== null) router.replace(R(redirect));
  }, [redirect, inactive, router, toast, reloadMe]);
  useEffect(() => { document.title = `SIAGADARAH — ${TITLE[sub] || 'RS'}`; if (sub !== '/permintaan/detail') SD.demoContext = null; }, [sub]);
  if (!ready) {
    if (error && !loading) return <p className="alert" style={{ margin: 24 }}>{SD.errText(error)} <button className="btn" type="button" onClick={reloadMe}>Coba lagi</button></p>;
    return null;
  }
  if (redirect !== null) return null;
  if (isAuthPage) return <RsCtx.Provider value={ctx}><Suspense fallback={null}>{children}</Suspense></RsCtx.Provider>;
  if (USE_BACKEND && !BACKEND_ROUTES.includes(sub)) {
    return (
      <main className="auth" id="main">
        <div className="auth__card">
          <div className="auth__brand"><span className="mark" aria-hidden="true" /><span className="brand__name">SIAGADARAH</span></div>
          <div><h1 className="auth__title">Fitur belum tersedia</h1>
            <p className="auth__sub">Koleksi API nakes saat ini belum menyediakan endpoint untuk fitur ini. Halaman tidak mengirim permintaan ke endpoint yang belum didukung.</p></div>
          <Link className="btn btn--primary" href={R()}>Kembali ke dashboard</Link>
        </div>
      </main>
    );
  }
  if (!USE_BACKEND && (!s.hospital || !s.staff) && sub !== '') {
    return (
      <main className="auth" id="main">
        <div className="auth__card">
          <div className="auth__brand"><span className="mark" aria-hidden="true" /><span className="brand__name">SIAGADARAH</span></div>
          <div><h1 className="auth__title">Profil RS/UTD belum tersedia</h1>
            <p className="auth__sub">Sesi petugas berhasil dimuat, tetapi API belum mengirimkan profil staf dan RS/UTD yang dibutuhkan dashboard. Hubungi admin platform atau tim backend.</p></div>
          <button className="btn btn--danger" type="button" onClick={async () => {
            await rsService.logout();
            await reloadMe();
            router.replace(R('/masuk'));
          }}>Keluar</button>
        </div>
      </main>
    );
  }

  const h = s.hospital;
  const active = sub.startsWith('/permintaan') ? 'permintaan' : (NAV.find(n => n[0] === sub) || NAV[0])[1];
  async function install(e) {
    e.preventDefault();
    const ok = await SD.pwa.prompt();
    if (ok) toast('SIAGADARAH terpasang di perangkat ini.');
  }
  return (
    <RsCtx.Provider value={ctx}>
    <div className="app">
      <aside className="side">
        <div className="brand"><span className="mark" aria-hidden="true" /><span className="brand__name">SIAGADARAH</span></div>
        <div className="org"><p className="org__name">{h?.name || 'Nama RS/UTD tidak tersedia di data sesi'}</p><p className="org__kind">{h ? (h.unit || (h.kind === 'UTD' ? 'Unit Donor Darah' : 'Unit Transfusi Darah')) : 'Profil RS/UTD tidak tersedia di data sesi'}</p></div>
        <nav className="nav" aria-label="Navigasi dashboard">
          {NAV.filter(([p]) => !USE_BACKEND || !['/stok', '/riwayat', '/pengaturan'].includes(p)).map(([p, key, icon, label]) => (
            <Link key={key} className="nav__item" href={R(p)} aria-current={active === key ? 'page' : undefined}>
              <Icon name={icon} className="icon--sm" />{label}
              {key === 'permintaan' && openCount > 0 && <span className="nav__count">{openCount}</span>}
            </Link>
          ))}
        </nav>
        <div className="side__foot">
          {pwa.can && <a className="side__help" href="#" onClick={install}><Icon name="download" className="icon--sm" />Pasang aplikasi</a>}
          <a className="side__help" href="#" onClick={e => { e.preventDefault(); openGuide(modal); }}><Icon name="help" className="icon--sm" />Panduan petugas</a>
          <div className="staff">
            <span className="staff__avatar" aria-hidden="true">{F.initials(s.user?.name || 'Nakes')}</span>
            <span><span className="staff__name">{s.user?.name || 'Nama nakes tidak tersedia'}</span><span className="staff__role">{s.staff?.position || 'Profil staf tidak tersedia di data sesi'}</span></span>
          </div>
        </div>
      </aside>
      <div className="main">
        <Suspense fallback={null}>
          <div key={sub} className="view-enter" style={{ display: 'contents' }}>{children}</div>
        </Suspense>
      </div>
    </div>
    </RsCtx.Provider>
  );
}

export function Topbar({ title, meta, actions }) {
  return (
    <header className="topbar">
      <div>
        <h1 className="topbar__title">{title}</h1>
        <p className="topbar__meta">{meta || <>{F.dayLong(SD.now())} · <Clock /> WIB</>}</p>
      </div>
      <div className="topbar__actions">{actions}</div>
    </header>
  );
}
