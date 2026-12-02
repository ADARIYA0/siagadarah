'use client';
/* Shell wajah pendonor: kolom 430px, bottom nav, guard sesi & onboarding. */
import { Suspense, createContext, useContext, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Icon } from '../kit';
import { useQuery } from '@/lib/useQuery';
import { donorService } from '@/lib/services/donor';

export const P = (p = '', q) => '/pendonor' + (p ? p + '/' : '/') + (q ? '?' + q : '');

const PUBLIC = ['/masuk', '/daftar', '/onboarding'];
const ONBOARD = ['/profil-awal', '/izin-notifikasi', '/selesai'];
const BARE = PUBLIC.concat(ONBOARD, ['/tawaran', '/skrining', '/komitmen', '/skrining-selesai']);
const TAB_OF = { '': 'beranda', '/riwayat': 'riwayat', '/tiket': 'riwayat', '/notifikasi': 'notifikasi', '/profil': 'profil' };
const TITLE = { '': 'Beranda', '/riwayat': 'Riwayat', '/tiket': 'Tiket', '/notifikasi': 'Notifikasi', '/profil': 'Profil', '/tawaran': 'Tawaran tiket', '/skrining': 'Praskrining', '/komitmen': 'Konfirmasi komitmen', '/masuk': 'Masuk', '/daftar': 'Daftar', '/onboarding': 'Pengenalan' };
const stepPath = d => ({ profile: '/profil-awal', notif: '/izin-notifikasi', finish: '/selesai' }[d.onboarding] || '/profil-awal');

export function useSub() {
  const path = usePathname() || '/pendonor/';
  return path.replace(/^\/pendonor/, '').replace(/\/$/, '');
}

/* Sesi pendonor dimuat sekali di shell lalu dibagikan lewat context.
   Layar memakai useDonor() → { me, reloadMe }. Setelah aksi yang mengubah
   profil/onboarding/sesi, panggil `await reloadMe()` sebelum pindah halaman. */
const DonorCtx = createContext({ me: null, reloadMe: async () => {} });
export const useDonor = () => useContext(DonorCtx);

export default function DonorShell({ children }) {
  const router = useRouter();
  const sub = useSub();
  const { data: s, loading, error, reload: reloadMe } = useQuery(() => donorService.me(), [], { poll: 60000 });
  const { data: unreadData } = useQuery(() => donorService.unreadCount(), [s && s.user.id], { poll: 30000, enabled: !!s });
  const ctx = useMemo(() => ({ me: s || null, reloadMe }), [s, reloadMe]);

  const ready = s !== undefined;
  let redirect = null;
  if (ready) {
    if (PUBLIC.includes(sub)) {
      if (s && s.donor.onboarding === 'done') redirect = '';
      else if (s && sub !== '/masuk') redirect = stepPath(s.donor);
    } else if (!s) redirect = '/masuk';
    else if (s.donor.onboarding !== 'done') { if (!ONBOARD.includes(sub)) redirect = stepPath(s.donor); }
    else if (ONBOARD.includes(sub)) redirect = '';
  }

  useEffect(() => { if (redirect !== null) router.replace(P(redirect)); }, [redirect, router]);
  useEffect(() => { document.title = `SIAGADARAH — ${TITLE[sub] || 'Pendonor'}`; }, [sub]);

  const bare = BARE.includes(sub);
  useEffect(() => { document.body.classList.toggle('no-tabbar', bare); }, [bare]);

  if (!ready) {
    if (error && !loading) return <p className="notice notice--warn" style={{ margin: 'var(--s-5)' }}>{error.message} <button className="btn" type="button" onClick={reloadMe}>Coba lagi</button></p>;
    return null;
  }
  if (redirect !== null) return null;

  const tab = TAB_OF[sub];
  const unread = s ? unreadData || 0 : 0;
  const tabs = [['', 'beranda', 'home', 'Beranda'], ['/riwayat', 'riwayat', 'history', 'Riwayat'], ['/notifikasi', 'notifikasi', 'bell', 'Notifikasi'], ['/profil', 'profil', 'user', 'Profil']];
  return (
    <DonorCtx.Provider value={ctx}>
    <div className={'shell' + (bare ? ' shell--bare' : '')} id="shell">
      <div id="view" key={sub} className="view-enter">
        <Suspense fallback={null}>{children}</Suspense>
      </div>
      {!bare && (
        <nav className="tabbar" aria-label="Navigasi utama">
          {tabs.map(([p, key, icon, label]) => (
            <Link key={key} className="tab" href={P(p)} aria-current={tab === key ? 'page' : undefined}>
              <Icon name={icon} className="icon--lg" />{label}
              {key === 'notifikasi' && unread > 0 && <span className="tab__badge" aria-label={`${unread} belum dibaca`}>{unread > 9 ? '9+' : unread}</span>}
            </Link>
          ))}
        </nav>
      )}
    </div>
    </DonorCtx.Provider>
  );
}

/* CTA menempel di bawah; memberi ruang di shell selama terpasang. */
export function CtaBar({ children }) {
  useEffect(() => {
    const sh = document.getElementById('shell');
    if (sh) sh.classList.add('shell--cta');
    document.body.classList.add('has-cta');
    return () => { if (sh) sh.classList.remove('shell--cta'); document.body.classList.remove('has-cta'); };
  }, []);
  return <div className="cta-bar">{children}</div>;
}
