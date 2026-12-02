'use client';
/* Wajah admin A01–A05 + log. Ringkasan (A02) mengikuti shell-admin.html apa adanya. */
import { Suspense, createContext, useContext, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { SD, F, Icon, Bt, Empty, Rel, Cd, BusyButton, UrgBadge, StateBadge, Select, Clock, SkelList } from '../kit';
import { useModal, useToast } from '../providers';
import { useQuery } from '@/lib/useQuery';
import { adminService, PER_PAGE, USE_BACKEND } from '@/lib/services/admin';

export const A = (p = '') => '/admin' + (p ? p + '/' : '/');
const PAGE = PER_PAGE;
const LIVE = 15000; // polling halaman admin (ms)

/* Sesi admin dimuat sekali di shell; layar memakai useAdmin(). */
const AdminCtx = createContext({ me: null, reloadMe: async () => {} });
const useAdmin = () => useContext(AdminCtx);

/* Pola semua layar: data dari adminService lewat useQuery → <Loading /> / <LoadError /> / isi. */
function Loading({ title }) {
  return <><Topbar title={title} /><main className="content" id="main" aria-busy="true"><section className="panel"><div className="panel__body"><SkelList n={4} /></div></section></main></>;
}
function LoadError({ title, error, onRetry }) {
  return (
    <><Topbar title={title} /><main className="content" id="main"><section className="panel">
      <Empty art="search" title="Data belum bisa dimuat." body={SD.errText(error)} action={<button className="btn" type="button" onClick={onRetry}>Coba lagi</button>} />
    </section></main></>
  );
}
const NAV = [['', 'ringkasan', 'dash', 'Ringkasan'], ['/rs', 'rs', 'building', USE_BACKEND ? 'Verifikasi Nakes' : 'RS & UTD'], ['/pendonor', 'pendonor', 'users', 'Pendonor'], ['/permintaan', 'permintaan', 'list', 'Permintaan']];
const TITLE = { '': 'Ringkasan platform', '/rs': USE_BACKEND ? 'Verifikasi Nakes' : 'RS & UTD', '/pendonor': 'Pendonor', '/permintaan': 'Permintaan', '/log': 'Log aktivitas', '/masuk': 'Masuk admin' };
const useSub = () => (usePathname() || '/admin/').replace(/^\/admin/, '').replace(/\/$/, '');

const AccBadge = ({ h }) => h.isActive ? <span className="badge badge--ok"><span className="badge__dot" />Aktif</span>
  : h.deactivatedAt ? <span className="badge badge--muted"><span className="badge__dot" />Nonaktif</span>
    : <span className="badge badge--mendesak"><span className="badge__dot" />Menunggu verifikasi</span>;
const UserBadge = ({ on }) => on ? <span className="badge badge--ok"><span className="badge__dot" />Aktif</span> : <span className="badge badge--muted"><span className="badge__dot" />Nonaktif</span>;
const QuietBtn = ({ onClick, children }) => <button className="btn btn--quiet" type="button" onClick={onClick} style={{ minHeight: 30, padding: '0 8px', fontSize: 'var(--fs-xs)' }}>{children} <Icon name="chev" className="icon--sm" /></button>;
function ScoreCell({ s }) {
  const cls = s >= 85 ? 'ok' : s >= 70 ? 'mendesak' : 'kritis';
  return <><span className="num" style={{ fontWeight: 700 }}>{s}</span> <span className={`badge badge--${cls}`}>{SD.trustLabel(s)}</span></>;
}
function ReqStatus({ v }) {
  const map = { running: ['normal', 'Berjalan'], waiting: ['normal', 'Menunggu gelombang'], attention: ['mendesak', 'Butuh perhatian'], locked_full: ['ok', 'Menunggu kedatangan'], fulfilled: ['ok', 'Terpenuhi'], cancelled: ['muted', v.req.cancelReason && v.req.cancelReason.startsWith('Ditutup') ? 'Tidak terpenuhi' : 'Dibatalkan'] };
  const [c, t] = map[v.uiStatus] || ['muted', v.uiStatus];
  return <span className={`badge badge--${c}`}><span className="badge__dot" />{t}</span>;
}
function Pager({ total, page, onPage, pageSize = PAGE }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <div className="pager"><span>{F.num(page * pageSize + 1)}–{F.num(Math.min(total, (page + 1) * pageSize))} dari {F.num(total)}</span>
      <span className="pager__btns">
        <button className="btn btn-sm" type="button" disabled={page <= 0} aria-label="Halaman sebelumnya" onClick={() => onPage(page - 1)}><Icon name="back" className="icon--sm" /></button>
        <span className="num">{page + 1} / {pages}</span>
        <button className="btn btn-sm" type="button" disabled={page >= pages - 1} aria-label="Halaman berikutnya" onClick={() => onPage(page + 1)}><Icon name="arrow" className="icon--sm" /></button>
      </span></div>
  );
}
const Filter = ({ id, label, value, onChange, opts }) => (
  <label className="filter"><span className="visually-hidden">{label}</span>
    <Select id={id} value={value} onChange={onChange}>{opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></label>
);

/* ---- Shell admin ------------------------------------------------------ */
export function AdminShell({ children }) {
  const router = useRouter();
  const modal = useModal();
  const sub = useSub();
  const { data: s, loading, error, reload: reloadMe } = useQuery(() => adminService.me(), [], { poll: 60000 });
  const ctx = useMemo(() => ({ me: s || null, reloadMe }), [s, reloadMe]);
  const ready = s !== undefined;
  const isLogin = sub === '/masuk';
  const redirect = !ready ? null : isLogin ? (s ? '' : null) : (s ? null : '/masuk');
  useEffect(() => { if (redirect !== null) router.replace(A(redirect)); }, [redirect, router]);
  useEffect(() => { document.title = `SIAGADARAH — ${TITLE[sub] || 'Admin'}`; }, [sub]);
  if (!ready) {
    if (error && !loading) return <p className="alert" style={{ margin: 24 }}>{SD.errText(error)} <button className="btn" type="button" onClick={reloadMe}>Coba lagi</button></p>;
    return null;
  }
  if (redirect !== null) return null;
  if (isLogin) return <AdminCtx.Provider value={ctx}><Suspense fallback={null}>{children}</Suspense></AdminCtx.Provider>;
  const active = sub === '/log' ? 'ringkasan' : (NAV.find(n => n[0] === sub) || NAV[0])[1];
  async function logout() {
    const ok = await modal({ title: 'Keluar dari panel admin?', text: 'Kamu perlu masuk lagi untuk mengelola akun.', confirmLabel: 'Keluar', tone: 'danger', busyLabel: 'Keluar',
      onConfirm: async () => { await adminService.logout(); } });
    if (ok) { await reloadMe(); router.push(A('/masuk')); }
  }
  return (
    <AdminCtx.Provider value={ctx}>
    <div className="app">
      <aside className="side">
        <div className="brand"><span className="mark" aria-hidden="true" /><span><span className="brand__name">SIAGADARAH</span><span className="brand__tag">Admin platform</span></span></div>
        <nav className="nav" aria-label="Navigasi admin">
          {NAV.map(([p, key, icon, label]) => <Link key={key} className="nav__item" href={A(p)} aria-current={active === key ? 'page' : undefined}><Icon name={icon} className="icon--sm" />{label}</Link>)}
        </nav>
        <div className="side__foot">
          <div className="staff"><span className="staff__avatar" aria-hidden="true">{F.initials(s.user.name)}</span>
            <span><span className="staff__name">{s.user.name}</span><span className="staff__role">{s.user.position || 'Operator platform'}</span></span></div>
        </div>
      </aside>
      <div className="main">
        <p className="mobile-note"><Icon name="alert" className="icon--sm" />Panel admin dirancang untuk layar lebar. Buka di desktop (1280px ke atas) untuk pengalaman penuh.</p>
        <Suspense fallback={null}>{children}</Suspense>
      </div>
      <LogoutBridge onLogout={logout} />
    </div>
    </AdminCtx.Provider>
  );
}
/* Tombol "Keluar" di topbar tiap halaman memanggil ini lewat event. */
let logoutFn = null;
function LogoutBridge({ onLogout }) { logoutFn = onLogout; return null; }
function Topbar({ title, actions }) {
  return (
    <header className="topbar">
      <div><h1 className="topbar__title">{title}</h1><p className="topbar__meta">{F.dayLong(SD.now())} · <Clock /> WIB</p></div>
      <div className="topbar__actions">{actions}<button className="btn" type="button" onClick={() => logoutFn && logoutFn()}>Keluar</button></div>
    </header>
  );
}

/* ---- Aksi bersama: kelola RS, detail pendonor ------------------------- */
/* onDone dipanggil setelah aksi berhasil, untuk memuat ulang daftar di layar. */
function useAdminActions(onDone) {
  const modal = useModal();
  const toast = useToast();
  /* Ambil data untuk modal; tampilkan toast bila gagal. */
  async function fetchOr(fn) {
    try { return await fn(); } catch (e) { toast(SD.errText(e), { type: 'error' }); return null; }
  }
  async function manageHospital(id) {
    const x = await fetchOr(() => adminService.hospitalDetail(id));
    if (!x) return;
    const { hospital: h, staff } = x;
    const open = x.openRequests;
    const reqs = { length: x.totalRequests };
    const ok = await modal({
      title: h.name, wide: true, cancelLabel: 'Tutup',
      confirmLabel: h.isActive ? 'Nonaktifkan akun' : 'Aktifkan akun', tone: h.isActive ? 'danger' : 'primary',
      body: (
        <>
          <dl className="kv" style={{ border: '1px solid var(--line)', borderRadius: 'var(--r-1)', padding: '0 var(--s-4)' }}>
            <div className="kv__row"><dt>Jenis</dt><dd>{h.kind === 'UTD' ? 'Unit Transfusi Darah (UTD)' : 'Rumah sakit'} · {h.unit || ''}</dd></div>
            <div className="kv__row"><dt>Alamat</dt><dd>{h.address}, {h.city}</dd></div>
            <div className="kv__row"><dt>Koordinat</dt><dd className="num">{h.lat}, {h.lng} · <a href={F.mapUrl(h.lat, h.lng)} target="_blank" rel="noopener noreferrer">peta</a></dd></div>
            <div className="kv__row"><dt>Telepon</dt><dd>{F.phone(h.phone)}</dd></div>
            <div className="kv__row"><dt>Jam layanan</dt><dd>{h.openHours}</dd></div>
            <div className="kv__row"><dt>Permintaan</dt><dd>{open} aktif · {reqs.length} total</dd></div>
            <div className="kv__row"><dt>Status</dt><dd><AccBadge h={h} /></dd></div>
          </dl>
          <div><p className="field__label" style={{ marginBottom: 6 }}>Akun staf ({staff.length})</p>
            <div className="table-scroll" style={{ border: '1px solid var(--line)', borderRadius: 'var(--r-1)' }}><table className="data"><thead><tr><th scope="col">Nama</th><th scope="col">Jabatan</th><th scope="col">HP</th></tr></thead>
              <tbody>{staff.length ? staff.map(x => <tr key={x.userId}><td className="cell-strong">{x.user.name}</td><td>{x.position}</td><td className="num">{F.phone(x.user.phone)}</td></tr>) : <tr><td colSpan={3} className="cell-muted">Belum ada staf.</td></tr>}</tbody></table></div></div>
        </>
      ),
      onConfirm: async () => {
        const sure = await modal({
          title: h.isActive ? `Nonaktifkan ${h.name}?` : `Aktifkan ${h.name}?`,
          text: h.isActive ? `Staf tidak bisa masuk dan permintaan baru tidak bisa dibuat.${open ? ` ${open} permintaan aktif tetap berjalan sampai selesai.` : ''}` : 'Staf rumah sakit ini bisa masuk dan membuat permintaan darah.',
          confirmLabel: h.isActive ? 'Nonaktifkan' : 'Aktifkan', tone: h.isActive ? 'danger' : 'primary'
        });
        if (!sure) return false;
        await adminService.setHospitalActive(h.id, !h.isActive);
      }
    });
    if (ok) { toast(`Akun ${h.name} ${h.isActive ? 'dinonaktifkan' : 'diaktifkan'}.`); if (onDone) onDone(); }
  }
  async function adjustScore(id) {
    const x = await fetchOr(() => adminService.donorDetail(id));
    if (!x) return;
    const cur = x.donor.trustScore;
    const ok = await modal({
      title: `Sesuaikan skor ${x.user.name}`,
      text: 'Penyesuaian tercatat sebagai riwayat skor dan pendonor menerima pemberitahuan berisi alasanmu.',
      initial: { delta: '', note: '' },
      body: ctx => {
        const dv = Math.round(+ctx.values.delta || 0);
        return (
          <div className="fgrid">
            <div className="field"><label className="field__label" htmlFor="as-delta">Perubahan poin</label><input className="input num" id="as-delta" type="number" step="1" min="-100" max="100" placeholder="mis. 15 atau -10" value={ctx.values.delta} onChange={e => ctx.set('delta', e.target.value)} /></div>
            <div className="field"><span className="field__label">Hasil</span><p className="adj-preview"><span className="num">{cur}</span> → <span className="num">{Math.max(0, Math.min(100, cur + dv))}</span></p></div>
            <div className="field full"><label className="field__label" htmlFor="as-note">Alasan (wajib)</label><textarea className="input" id="as-note" rows={2} placeholder="mis. Koreksi: pendonor sudah hadir, salah tandai petugas" value={ctx.values.note} onChange={e => ctx.set('note', e.target.value)} />
              <p className="field__hint">Rentang skor 0–100. Jangan menuliskan data kesehatan pendonor.</p></div>
          </div>
        );
      },
      validate: v => Math.round(+v.delta || 0) !== 0 && v.note.trim().length >= 8,
      confirmLabel: 'Simpan penyesuaian', tone: 'danger', busyLabel: 'Menyimpan',
      onConfirm: async (v, ctx) => {
        const dv = Math.round(+v.delta);
        if (cur + dv > 100 && cur === 100) { ctx.setError('Skor sudah maksimal 100.'); return false; }
        try { await adminService.adjustTrustScore(id, dv, v.note.trim()); }
        catch (e) { if (e.errors) { ctx.setError(Object.values(e.errors)[0][0]); return false; } throw e; }
      }
    });
    if (ok) { toast('Penyesuaian skor tersimpan.', { title: x.user.name }); if (onDone) onDone(); }
  }
  async function toggleUser(id) {
    const x = await fetchOr(() => adminService.donorDetail(id));
    if (!x) return;
    const u = x.user;
    const ok = await modal({
      title: u.active ? `Nonaktifkan akun ${u.name}?` : `Aktifkan akun ${u.name}?`,
      text: u.active ? 'Pendonor tidak bisa masuk dan tidak menerima tiket baru. Riwayat tetap tersimpan.' : 'Pendonor bisa masuk dan kembali menerima tiket yang cocok.',
      confirmLabel: u.active ? 'Nonaktifkan' : 'Aktifkan', tone: u.active ? 'danger' : 'primary',
      onConfirm: async () => { await adminService.setUserActive(id, !u.active); }
    });
    if (ok) { toast(`Akun ${u.name} ${u.active ? 'dinonaktifkan' : 'diaktifkan'}.`); if (onDone) onDone(); }
  }
  async function donorDetail(id) {
    const x = await fetchOr(() => adminService.donorDetail(id));
    if (!x) return;
    const { user: u, donor: d, tickets, events } = x;
    await modal({
      title: u.name, wide: true, cancelLabel: 'Tutup',
      body: ctx => (
        <>
          <div className="detail-head">
            <span className="btype-sm"><span>{d.bloodType ? <Bt t={d.bloodType} rh={d.rhesus} /> : '?'}</span></span>
            <div><p className="cell-strong"><ScoreCell s={d.trustScore} /></p><p className="panel__meta">{F.phone(u.phone)} · Kec. {d.district || '—'} · terdaftar {F.date(u.createdAt)} · {u.active ? 'akun aktif' : 'akun nonaktif'}</p></div>
          </div>
          <div className="detail-actions">
            <button className="btn" type="button" onClick={() => { ctx.close(false); setTimeout(() => adjustScore(id), 200); }}><Icon name="edit" className="icon--sm" />Sesuaikan skor</button>
            <button className={'btn' + (u.active ? ' btn--danger' : '')} type="button" onClick={() => { ctx.close(false); setTimeout(() => toggleUser(id), 200); }}>
              <Icon name={u.active ? 'userx' : 'usercheck'} className="icon--sm" />{u.active ? 'Nonaktifkan akun' : 'Aktifkan akun'}</button>
          </div>
          <div><p className="field__label" style={{ marginBottom: 6 }}>Riwayat skor</p>
            <div className="table-scroll" style={{ border: '1px solid var(--line)', borderRadius: 'var(--r-1)', maxHeight: 200 }}>
              <table className="data"><thead><tr><th scope="col">Waktu</th><th scope="col">Perubahan</th><th scope="col">Alasan</th></tr></thead>
                <tbody>{events.length ? events.map(e => (
                  <tr key={e.id}><td className="cell-muted">{F.dt(e.createdAt)}</td>
                    <td className="num cell-strong" style={{ color: e.delta < 0 ? 'var(--blood-ink)' : e.delta > 0 ? 'var(--ok-ink)' : 'var(--ink-3)' }}>{e.delta > 0 ? '+' : e.delta < 0 ? '−' : '±'}{Math.abs(e.delta)}</td>
                    <td>{e.reason === 'manual_adjust' ? 'Penyesuaian admin: ' : ''}{e.note || (e.reason === 'seed' ? 'Skor awal' : e.reason)}</td></tr>
                )) : <tr><td colSpan={3} className="cell-muted">Belum ada perubahan.</td></tr>}</tbody></table></div></div>
          <div><p className="field__label" style={{ marginBottom: 6 }}>Riwayat tiket ({tickets.length})</p>
            <div className="table-scroll" style={{ border: '1px solid var(--line)', borderRadius: 'var(--r-1)', maxHeight: 220 }}>
              <table className="data"><thead><tr><th scope="col">Dikirim</th><th scope="col">Tiket</th><th scope="col">Rumah sakit</th><th scope="col">Status</th></tr></thead>
                <tbody>{tickets.length ? tickets.map(t => <tr key={t.id}><td className="cell-muted">{F.dt(t.sentAt)}</td><td className="num">{t.code}</td><td>{t.hospitalName}</td><td><StateBadge state={t.state} /></td></tr>)
                  : <tr><td colSpan={4} className="cell-muted">Belum pernah menerima tiket.</td></tr>}</tbody></table></div></div>
        </>
      )
    });
  }
  return { manageHospital, donorDetail };
}

/* ---- A02 Ringkasan ---------------------------------------------------- */
function DemoSummary() {
  const { data, error, reload } = useQuery(async () => {
    const [st, act, hs] = await Promise.all([adminService.stats(), adminService.recentActivity(5), adminService.hospitals()]);
    return { st, act, hs: hs.slice(0, 4) };
  }, [], { poll: LIVE });
  const acts = useAdminActions(reload);
  const [tip, setTip] = useState(null);
  if (!data) return error ? <LoadError title="Ringkasan platform" error={error} onRetry={reload} /> : <Loading title="Ringkasan platform" />;
  const { st, act, hs } = data;
  const days = st.days;
  const max = Math.max(1, ...days.map(d => d.value));
  // Dari server, `peak` adalah salinan objek, jadi dicari lewat tanggal (bukan referensi).
  const peakIdx = days.findIndex(d => d.date === st.peak.date);
  const total = days.reduce((a, d) => a + d.value, 0);
  const grid = [max, Math.round(max * 0.7), Math.round(max * 0.3), 0].filter((v, i, a) => a.indexOf(v) === i);
  const xIdx = [0, 8, 15, 22, 29];
  const pd = new Date(st.peak.date);
  const note = st.peak.value ? `Puncak ${pd.getDate()} ${F.BULAN[pd.getMonth()]}: ${st.peak.value} permintaan${st.peak.note ? ', ' + st.peak.note : ''}.` : 'Belum ada permintaan dalam 30 hari terakhir.';
  const showTip = (e, d) => {
    const host = e.currentTarget.closest('.chart').getBoundingClientRect(), r = e.currentTarget.getBoundingClientRect();
    setTip({ d, left: r.left - host.left + r.width / 2, top: Math.max(26, r.top - host.top - 6) });
  };
  return (
    <>
      <Topbar title="Ringkasan platform" />
      <main className="content" id="main">
        <section className="stats" aria-label="Statistik platform">
          <div className="stat"><p className="stat__label">Pendonor terdaftar</p><p className="stat__value num">{F.num(st.donors)}</p><p className="stat__sub"><b>+{st.newDonors}</b> bulan ini</p></div>
          <div className="stat"><p className="stat__label">RS &amp; UTD aktif</p><p className="stat__value num">{st.activeH}</p><p className="stat__sub">{st.pendingH ? `${st.pendingH} menunggu verifikasi` : 'Semua terverifikasi'}</p></div>
          <div className="stat"><p className="stat__label">Permintaan bulan ini</p><p className="stat__value num">{st.monthReq}</p><p className="stat__sub">Puncak {st.peak.value} pada {F.dateShort(st.peak.date)}</p></div>
          <div className="stat"><p className="stat__label">Tingkat pemenuhan</p><p className="stat__value num">{Math.round(st.rate)}%</p><p className="stat__sub">Target platform 85%</p></div>
        </section>
        <div className="grid">
          <section className="panel" aria-labelledby="chart-title">
            <div className="panel__head"><div><h2 className="panel__title" id="chart-title">Permintaan per hari</h2>
              <p className="panel__meta">30 hari terakhir · {F.dateShort(days[0].date)} – {F.date(days[29].date)} · total {total}</p></div></div>
            <div className="panel__body chart">
              <div className="chart__plot">
                <div className="chart__grid" aria-hidden="true">{grid.map(g => <div className="gridline" key={g} style={{ bottom: `${(g / max * 100).toFixed(1)}%` }}><span>{g}</span></div>)}</div>
                <div className="bars">{days.map((d, i) => (
                  <button key={d.date} type="button" className={'bar' + (i === peakIdx && d.value ? ' bar--peak' : '')} style={{ height: `${Math.max(3, d.value / max * 100)}%` }}
                    aria-label={`${F.dateShort(d.date)}: ${d.value} permintaan`} onMouseEnter={e => showTip(e, d)} onFocus={e => showTip(e, d)} onMouseLeave={() => setTip(null)} onBlur={() => setTip(null)} />
                ))}</div>
              </div>
              <div className="chart__x" aria-hidden="true">{xIdx.map(i => <span key={i}>{F.dateShort(days[i].date)}</span>)}</div>
              <div className="chart__note"><span className="swatch" aria-hidden="true" /><span>{note}</span></div>
              <details className="tableview"><summary>Tampilkan sebagai tabel</summary>
                <div className="tableview__wrap"><table><caption className="visually-hidden">Jumlah permintaan per hari, 30 hari terakhir</caption>
                  <thead><tr><th scope="col">Tanggal</th><th scope="col">Permintaan</th></tr></thead>
                  <tbody>{days.map(d => <tr key={d.date}><td>{F.date(d.date)}</td><td>{d.value}</td></tr>)}</tbody></table></div>
              </details>
              <div className="tip" aria-hidden="true" data-show={tip ? 'true' : 'false'} style={tip ? { left: tip.left, top: tip.top } : undefined}>
                {tip && <><b>{tip.d.value}</b> permintaan · {F.dateShort(tip.d.date)}</>}
              </div>
            </div>
          </section>
          <section className="panel" aria-labelledby="act-title">
            <div className="panel__head"><h2 className="panel__title" id="act-title">Aktivitas terbaru</h2><Link className="panel__link" href={A('/log')}>Log lengkap</Link></div>
            <div className="feed">{act.length ? act.map(a => <FeedItem key={a.id} a={a} />) : <Empty art="bell" title="Belum ada aktivitas" body="Aktivitas RS dan pendonor akan muncul di sini." />}</div>
          </section>
        </div>
        <section className="panel" aria-labelledby="rs-title">
          <div className="panel__head"><div><h2 className="panel__title" id="rs-title">RS &amp; UTD terbaru</h2><p className="panel__meta">Akun diterbitkan dan diverifikasi oleh admin</p></div>
            <Link className="panel__link" href={A('/rs')}>Kelola semua</Link></div>
          <div className="table-scroll"><table className="data">
            <thead><tr><th scope="col">Nama</th><th scope="col">Kota</th><th scope="col">Staf</th><th scope="col">Status akun</th><th scope="col">Terdaftar</th><th scope="col"><span className="visually-hidden">Aksi</span></th></tr></thead>
            <tbody>{hs.map(h => (
              <tr key={h.id}><td className="cell-strong">{h.name}</td><td>{h.city.replace('Kota ', '')}</td><td className="num">{h.staffCount}</td>
                <td><AccBadge h={h} /></td><td className="cell-muted">{F.date(h.createdAt)}</td><td><QuietBtn onClick={() => acts.manageHospital(h.id)}>Kelola</QuietBtn></td></tr>
            ))}</tbody>
          </table></div>
        </section>
      </main>
    </>
  );
}
function BackendSummary() {
  const { data: stats, error, reload } = useQuery(() => adminService.stats(), [], { poll: LIVE });
  if (!stats) return error ? <LoadError title="Ringkasan platform" error={error} onRetry={reload} /> : <Loading title="Ringkasan platform" />;
  const nakes = stats.nakesByVerificationStatus;
  const requests = stats.requestsByStatus;
  return (
    <>
      <Topbar title="Ringkasan platform" />
      <main className="content" id="main">
        <section className="stats" aria-label="Statistik platform">
          <div className="stat"><p className="stat__label">Pendonor terdaftar</p><p className="stat__value num">{F.num(stats.donors || 0)}</p><p className="stat__sub">Akun dengan role user</p></div>
          <div className="stat"><p className="stat__label">Permintaan aktif</p><p className="stat__value num">{F.num(requests.active || 0)}</p><p className="stat__sub">Seluruh permintaan darah</p></div>
          <div className="stat"><p className="stat__label">Nakes menunggu verifikasi</p><p className="stat__value num">{F.num(nakes.pending || 0)}</p><p className="stat__sub">{F.num(nakes.approved || 0)} terverifikasi · {F.num(nakes.rejected || 0)} ditolak</p></div>
          <div className="stat"><p className="stat__label">Pendonor dalam cooldown</p><p className="stat__value num">{F.num(stats.activeDonorsInCooldown)}</p><p className="stat__sub">Akun aktif dengan cooldown</p></div>
        </section>
        <section className="panel">
          <div className="panel__head"><div><h2 className="panel__title">Data yang tersedia</h2>
            <p className="panel__meta">Ringkasan mengikuti statistik yang dikembalikan API saat ini.</p></div></div>
          <div className="panel__body">
            <p className="cell-muted">Pengelolaan RS/UTD, log aktivitas, trust score, dan metrik permintaan historis belum tersedia pada endpoint admin yang didokumentasikan.</p>
          </div>
        </section>
      </main>
    </>
  );
}
export function Summary() {
  return USE_BACKEND ? <BackendSummary /> : <DemoSummary />;
}
function FeedItem({ a, full }) {
  const today = F.sameDay(new Date(a.at), new Date(SD.now()));
  return (
    <div className="feed__item"><span className={'feed__dot' + (a.kind ? ' feed__dot--' + a.kind : '')} aria-hidden="true" />
      <div>
        {/* Teks aktivitas sudah di-escape saat dibuat di service layer; hanya <b> yang dipakai. */}
        <p className="feed__text" dangerouslySetInnerHTML={{ __html: a.text }} />
        <p className="feed__time">{full ? F.dt(a.at) : today ? <>{F.time(a.at)} · <Rel at={a.at} /></> : <Rel at={a.at} />}{a.actor ? ` · oleh ${a.actor}` : ''}</p>
      </div>
    </div>
  );
}

/* ---- A03 RS & UTD ----------------------------------------------------- */
function DemoHospitals() {
  const modal = useModal();
  const toast = useToast();
  const { data: hs, error, reload } = useQuery(() => adminService.hospitals(), [], { poll: LIVE });
  const acts = useAdminActions(reload);
  async function newHospital() {
    const ok = await modal({
      title: 'Terbitkan akun RS / UTD', wide: true, confirmLabel: 'Terbitkan akun', busyLabel: 'Menerbitkan',
      initial: { name: '', kind: 'RS', phone: '', addr: '', lat: '-6.9175', lng: '107.6191', hours: 'Setiap hari, 24 jam', sname: '', sphone: '' },
      body: ctx => {
        const v = ctx.values, inp = (k, extra = {}) => ({ value: v[k], onChange: e => ctx.set(k, e.target.value), ...extra });
        return (
          <>
            <div className="fgrid">
              <div className="field full"><label className="field__label" htmlFor="nh-name">Nama</label><input className="input" id="nh-name" placeholder="mis. RS Edelweiss Bandung" {...inp('name')} /></div>
              <div className="field"><label className="field__label" htmlFor="nh-kind">Jenis</label><Select id="nh-kind" value={v.kind} onChange={x => ctx.set('kind', x)}><option value="RS">Rumah sakit</option><option value="UTD">UTD</option></Select></div>
              <div className="field"><label className="field__label" htmlFor="nh-phone">Telepon</label><input className="input" id="nh-phone" type="tel" placeholder="(022) …" {...inp('phone')} /></div>
              <div className="field full"><label className="field__label" htmlFor="nh-addr">Alamat</label><input className="input" id="nh-addr" {...inp('addr')} /></div>
              <div className="field"><label className="field__label" htmlFor="nh-lat">Lintang</label><input className="input num" id="nh-lat" inputMode="decimal" {...inp('lat')} /></div>
              <div className="field"><label className="field__label" htmlFor="nh-lng">Bujur</label><input className="input num" id="nh-lng" inputMode="decimal" {...inp('lng')} /></div>
              <div className="field full"><label className="field__label" htmlFor="nh-hours">Jam layanan</label><input className="input" id="nh-hours" {...inp('hours')} /></div>
              <div className="field"><label className="field__label" htmlFor="nh-sname">Staf pertama</label><input className="input" id="nh-sname" placeholder="Nama petugas" {...inp('sname')} /></div>
              <div className="field"><label className="field__label" htmlFor="nh-sphone">HP staf</label><input className="input" id="nh-sphone" type="tel" placeholder="08xx xxxx xxxx" {...inp('sphone')} /></div>
            </div>
            <p className="field__hint">Kata sandi awal staf: nakes123. Akun langsung aktif setelah diterbitkan.</p>
          </>
        );
      },
      onConfirm: async (v, ctx) => {
        if (v.name.trim().length < 3) { ctx.setError('Isi nama rumah sakit.'); return false; }
        if (v.addr.trim().length < 8) { ctx.setError('Isi alamat lengkap.'); return false; }
        if (v.phone.replace(/\D/g, '').length < 8) { ctx.setError('Isi telepon rumah sakit.'); return false; }
        const lat = +v.lat, lng = +v.lng;
        if (isNaN(lat) || isNaN(lng)) { ctx.setError('Koordinat tidak valid.'); return false; }
        if (v.sname.trim() && !/^08\d{8,11}$/.test(v.sphone.replace(/\D/g, '').replace(/^62/, '0'))) { ctx.setError('Nomor HP staf tidak valid.'); return false; }
        try { await adminService.createHospital({ name: v.name, kind: v.kind, address: v.addr, phone: v.phone, lat, lng, openHours: v.hours, staffName: v.sname, staffPhone: v.sphone }); }
        catch (e) { if (e.errors) { ctx.setError(Object.values(e.errors)[0][0]); return false; } throw e; }
      }
    });
    if (ok) { reload(); toast('Akun rumah sakit diterbitkan.', { title: 'Berhasil' }); }
  }
  if (!hs) return error ? <LoadError title="RS & UTD" error={error} onRetry={reload} /> : <Loading title="RS & UTD" />;
  return (
    <>
      <Topbar title="RS & UTD" actions={<button className="btn btn--primary" type="button" onClick={newHospital}><Icon name="plus" className="icon--sm" />Terbitkan akun RS</button>} />
      <main className="content" id="main">
        <section className="panel" aria-labelledby="h-title">
          <div className="panel__head"><div><h2 className="panel__title" id="h-title">Semua RS &amp; UTD</h2>
            <p className="panel__meta">{hs.filter(h => h.isActive).length} aktif · {hs.filter(h => !h.isActive).length} nonaktif. Akun RS hanya diterbitkan oleh admin.</p></div></div>
          <div className="table-scroll"><table className="data">
            <thead><tr><th scope="col">Nama</th><th scope="col">Jenis</th><th scope="col">Kota</th><th scope="col">Staf</th><th scope="col">Telepon</th><th scope="col">Status akun</th><th scope="col">Terdaftar</th><th scope="col"><span className="visually-hidden">Aksi</span></th></tr></thead>
            <tbody>{hs.map(h => (
              <tr key={h.id}>
                <td className="cell-strong">{h.name}<span className="cell-sub">{h.address}</span></td>
                <td>{h.kind}</td><td>{h.city.replace('Kota ', '')}</td><td className="num">{h.staffCount}</td><td className="num">{F.phone(h.phone)}</td>
                <td><AccBadge h={h} /></td><td className="cell-muted">{F.date(h.createdAt)}</td><td><QuietBtn onClick={() => acts.manageHospital(h.id)}>Kelola</QuietBtn></td>
              </tr>
            ))}</tbody>
          </table></div>
        </section>
      </main>
    </>
  );
}
function BackendNakes() {
  const [page, setPage] = useState(0);
  const modal = useModal();
  const toast = useToast();
  const { data, error, reload } = useQuery(() => adminService.nakes({ status: 'pending', page: page + 1 }), [page], { poll: LIVE });
  if (!data) return error ? <LoadError title="Verifikasi Nakes" error={error} onRetry={reload} /> : <Loading title="Verifikasi Nakes" />;

  async function approve(nakes) {
    try {
      const ok = await modal({
        title: `Setujui STR ${nakes.user.name}?`,
        text: 'Status verifikasi nakes akan diubah menjadi disetujui.',
        confirmLabel: 'Setujui',
        onConfirm: async () => { await adminService.approveNakes(nakes.user.id); }
      });
      if (ok) { toast('Verifikasi nakes disetujui.'); reload(); }
    } catch (e) { toast(SD.errText(e), { type: 'error' }); }
  }
  async function reject(nakes) {
    try {
      const ok = await modal({
        title: `Tolak STR ${nakes.user.name}?`,
        initial: { reason: '' },
        body: ctx => <div className="field"><label className="field__label" htmlFor="reject-reason">Alasan penolakan</label>
          <textarea className="input" id="reject-reason" rows={3} value={ctx.values.reason} onChange={e => ctx.set('reason', e.target.value)} /></div>,
        validate: values => values.reason.trim().length > 0,
        confirmLabel: 'Tolak verifikasi',
        tone: 'danger',
        onConfirm: async values => { await adminService.rejectNakes(nakes.user.id, values.reason.trim()); }
      });
      if (ok) { toast('Verifikasi nakes ditolak.'); reload(); }
    } catch (e) { toast(SD.errText(e), { type: 'error' }); }
  }
  async function downloadStr(nakes) {
    try {
      const blob = await adminService.nakesStr(nakes.user.id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `STR-${nakes.user.id}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) { toast(SD.errText(e), { type: 'error' }); }
  }
  const rows = data.data;
  return (
    <>
      <Topbar title="Verifikasi Nakes" />
      <main className="content" id="main">
        <section className="panel" aria-labelledby="nakes-title">
          <div className="panel__head"><div><h2 className="panel__title" id="nakes-title">Antrian verifikasi STR</h2>
            <p className="panel__meta">{F.num(data.meta.total)} nakes menunggu pemeriksaan</p></div></div>
          <div className="table-scroll"><table className="data">
            <thead><tr><th scope="col">Nama</th><th scope="col">Email</th><th scope="col">Dokumen STR</th><th scope="col"><span className="visually-hidden">Aksi</span></th></tr></thead>
            <tbody>{rows.length ? rows.map(nakes => (
              <tr key={nakes.user.id}>
                <td className="cell-strong">{nakes.user.name}</td>
                <td>{nakes.user.email}</td>
                <td>{nakes.str_available ? 'Tersedia' : <span className="cell-muted">Belum diunggah</span>}</td>
                <td><div className="topbar__actions">
                  <button className="btn btn-sm" type="button" disabled={!nakes.str_available} onClick={() => downloadStr(nakes)}>Unduh STR</button>
                  <button className="btn btn-sm btn--primary" type="button" onClick={() => approve(nakes)}>Setujui</button>
                  <button className="btn btn-sm btn--danger" type="button" onClick={() => reject(nakes)}>Tolak</button>
                </div></td>
              </tr>
            )) : <tr><td colSpan={4}><Empty art="table" title="Tidak ada verifikasi tertunda" body="Semua berkas STR pada antrian ini sudah ditinjau." /></td></tr>}</tbody>
          </table></div>
          <Pager total={data.meta.total} page={page} pageSize={data.meta.perPage} onPage={setPage} />
        </section>
      </main>
    </>
  );
}
export function Hospitals() {
  return USE_BACKEND ? <BackendNakes /> : <DemoHospitals />;
}

/* ---- A04 Pendonor ----------------------------------------------------- */
function DemoDonors() {
  const [f, setF] = useState({ q: '', bt: '', label: '', status: '', page: 0 });
  const [q, setQ] = useState('');
  // Ketikan ditunda 300 ms sebelum dikirim ke server.
  useEffect(() => { const t = setTimeout(() => setF(x => (x.q === q ? x : { ...x, q, page: 0 })), 300); return () => clearTimeout(t); }, [q]);
  // page di UI mulai 0; di API mulai 1.
  const { data, error, reload, loading } = useQuery(() => adminService.donors({ ...f, page: f.page + 1 }), [f.q, f.bt, f.label, f.status, f.page], { poll: 30000 });
  const acts = useAdminActions(reload);
  const setK = k => v => setF(x => ({ ...x, [k]: v, page: 0 }));
  if (!data) return error ? <LoadError title="Pendonor" error={error} onRetry={reload} /> : <Loading title="Pendonor" />;
  const slice = data.data;
  const rows = { length: data.meta.total };
  return (
    <>
      <Topbar title="Pendonor" />
      <main className="content" id="main">
        <section className="panel" aria-labelledby="d-title" aria-busy={loading} style={{ opacity: loading ? 0.6 : 1, transition: 'opacity .15s' }}>
          <div className="panel__head"><div><h2 className="panel__title" id="d-title">Pendonor</h2><p className="panel__meta">{F.num(rows.length)} ditampilkan · penyesuaian skor selalu tercatat dengan alasan</p></div></div>
          <div className="filters">
            <label className="searchbox"><Icon name="search" className="icon--sm" /><span className="visually-hidden">Cari nama, HP, atau kecamatan</span>
              <input className="input" type="search" placeholder="Cari nama, HP, kecamatan" value={q} autoComplete="off" onChange={e => setQ(e.target.value)} /></label>
            <Filter id="df-bt" label="Golongan darah" value={f.bt} onChange={setK('bt')} opts={[['', 'Semua golongan']].concat(SD.BT_KEYS.map(k => [k, F.btKeyText(k)]))} />
            <Filter id="df-label" label="Label skor" value={f.label} onChange={setK('label')} opts={[['', 'Semua skor'], ['Andal', 'Andal (≥85)'], ['Cukup', 'Cukup (70–84)'], ['Perlu pemantauan', 'Perlu pemantauan (<70)']]} />
            <Filter id="df-status" label="Status akun" value={f.status} onChange={setK('status')} opts={[['', 'Semua status'], ['active', 'Akun aktif'], ['inactive', 'Akun nonaktif']]} />
          </div>
          <div className="table-scroll"><table className="data">
            <thead><tr><th scope="col">Nama</th><th scope="col">Kecamatan</th><th scope="col">Gol./Rh</th><th scope="col">Trust Score</th><th scope="col">Ketersediaan</th><th scope="col">Akun</th><th scope="col">Terdaftar</th><th scope="col"><span className="visually-hidden">Aksi</span></th></tr></thead>
            <tbody>{!slice.length ? <tr className="empty-row"><td colSpan={8}><Empty art="search" title="Tidak ada pendonor yang cocok" body="Ubah kata kunci atau saringan." /></td></tr>
              : slice.map(({ d, u }) => (
                <tr key={u.id}>
                  <td><span className="cell-strong" style={{ display: 'block' }}>{u.name}</span><span className="cell-sub">{F.phone(u.phone)}</span></td>
                  <td>{d.district || '—'}<span className="cell-sub">{(d.city || '').replace('Kota ', '')}</span></td>
                  <td className="cell-strong">{d.bloodType ? <Bt t={d.bloodType} rh={d.rhesus} /> : <span className="cell-muted">Belum diisi</span>}</td>
                  <td><ScoreCell s={d.trustScore} /></td>
                  <td>{d.isAvailable ? 'Siap' : <span className="cell-muted">Tidak siap</span>}</td>
                  <td><UserBadge on={u.active} /></td>
                  <td className="cell-muted">{F.date(u.createdAt)}</td>
                  <td><QuietBtn onClick={() => acts.donorDetail(u.id)}>Detail</QuietBtn></td>
                </tr>
              ))}</tbody>
          </table></div>
          <Pager total={rows.length} page={f.page} onPage={p => { setF(x => ({ ...x, page: p })); window.scrollTo(0, 0); }} />
        </section>
      </main>
    </>
  );
}
function BackendDonors() {
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(0);
  const modal = useModal();
  const toast = useToast();
  const { data, error, reload, loading } = useQuery(() => adminService.users({ status, page: page + 1 }), [status, page], { poll: 30000 });
  if (!data) return error ? <LoadError title="Pendonor" error={error} onRetry={reload} /> : <Loading title="Pendonor" />;

  async function showDetails(user) {
    try {
      const detail = await adminService.userDetail(user.id);
      const profile = detail.donor_profile || {};
      await modal({
        title: detail.name,
        cancelLabel: 'Tutup',
        body: (
          <dl className="kv">
            <div className="kv__row"><dt>Email</dt><dd>{detail.email || '—'}</dd></div>
            <div className="kv__row"><dt>Telepon</dt><dd>{F.phone(profile.phone || '') || '—'}</dd></div>
            <div className="kv__row"><dt>Golongan darah</dt><dd>{profile.blood_type ? <Bt t={profile.blood_type} rh={profile.rhesus === 'negative' ? '-' : '+'} /> : 'Belum diisi'}</dd></div>
            <div className="kv__row"><dt>Lokasi</dt><dd>{profile.location_text || '—'}</dd></div>
            <div className="kv__row"><dt>Cooldown</dt><dd>{profile.cooldown_until ? F.date(profile.cooldown_until) : 'Tidak ada'}</dd></div>
            <div className="kv__row"><dt>Status akun</dt><dd>{detail.is_active ? 'Aktif' : 'Nonaktif'}</dd></div>
          </dl>
        )
      });
    } catch (e) { toast(SD.errText(e), { type: 'error' }); }
  }
  async function deactivate(user) {
    try {
      const ok = await modal({
        title: `Nonaktifkan akun ${user.name}?`,
        text: 'Pendonor tidak bisa masuk ke aplikasi. Riwayat akun tetap tersimpan.',
        confirmLabel: 'Nonaktifkan',
        tone: 'danger',
        onConfirm: async () => { await adminService.setUserActive(user.id, false); }
      });
      if (ok) { toast(`Akun ${user.name} dinonaktifkan.`); reload(); }
    } catch (e) { toast(SD.errText(e), { type: 'error' }); }
  }
  return (
    <>
      <Topbar title="Pendonor" />
      <main className="content" id="main">
        <section className="panel" aria-labelledby="accounts-title" aria-busy={loading}>
          <div className="panel__head"><div><h2 className="panel__title" id="accounts-title">Akun pendonor</h2>
            <p className="panel__meta">{F.num(data.meta.total)} akun · pencarian dan trust score tidak tersedia pada API saat ini</p></div></div>
          <div className="filters">
            <Filter id="account-status" label="Status akun" value={status} onChange={value => { setStatus(value); setPage(0); }}
              opts={[['', 'Semua status'], ['active', 'Akun aktif'], ['inactive', 'Akun nonaktif']]} />
          </div>
          <div className="table-scroll"><table className="data">
            <thead><tr><th scope="col">Nama</th><th scope="col">Gol./Rh</th><th scope="col">Telepon</th><th scope="col">Lokasi</th><th scope="col">Status akun</th><th scope="col"><span className="visually-hidden">Aksi</span></th></tr></thead>
            <tbody>{data.data.length ? data.data.map(user => {
              const profile = user.donor_profile || {};
              return (
                <tr key={user.id}>
                  <td><span className="cell-strong" style={{ display: 'block' }}>{user.name}</span><span className="cell-sub">{user.email}</span></td>
                  <td>{profile.blood_type ? <Bt t={profile.blood_type} rh={profile.rhesus === 'negative' ? '-' : '+'} /> : <span className="cell-muted">Belum diisi</span>}</td>
                  <td className="num">{F.phone(profile.phone || '') || '—'}</td>
                  <td>{profile.location_text || '—'}</td>
                  <td><UserBadge on={user.is_active} /></td>
                  <td><div className="topbar__actions">
                    <button className="btn btn-sm" type="button" onClick={() => showDetails(user)}>Detail</button>
                    {user.is_active && <button className="btn btn-sm btn--danger" type="button" onClick={() => deactivate(user)}>Nonaktifkan</button>}
                  </div></td>
                </tr>
              );
            }) : <tr><td colSpan={6}><Empty art="search" title="Tidak ada akun" body="Tidak ditemukan akun dengan status ini." /></td></tr>}</tbody>
          </table></div>
          <Pager total={data.meta.total} page={page} pageSize={data.meta.perPage} onPage={setPage} />
        </section>
      </main>
    </>
  );
}
export function Donors() {
  return USE_BACKEND ? <BackendDonors /> : <DemoDonors />;
}

/* ---- A05 Permintaan lintas RS ----------------------------------------- */
function DemoRequests() {
  const [f, setF] = useState({ component: '', status: '', hospitalId: '', page: 0 });
  const { data, error, reload, loading } = useQuery(() => adminService.requests({ ...f, page: f.page + 1 }), [f.component, f.status, f.hospitalId, f.page], { poll: LIVE });
  const hsQ = useQuery(() => adminService.hospitalsSimple(), []);
  const setK = k => v => setF(x => ({ ...x, [k]: v, page: 0 }));
  if (!data) return error ? <LoadError title="Permintaan" error={error} onRetry={reload} /> : <Loading title="Permintaan" />;
  const slice = data.data;
  const rows = { length: data.meta.total };
  const hs = hsQ.data || [];
  return (
    <>
      <Topbar title="Permintaan" />
      <main className="content" id="main">
        <section className="panel" aria-labelledby="r-title" aria-busy={loading} style={{ opacity: loading ? 0.6 : 1, transition: 'opacity .15s' }}>
          <div className="panel__head"><div><h2 className="panel__title" id="r-title">Semua permintaan lintas RS</h2>
            <p className="panel__meta">{F.num(rows.length)} permintaan · hanya baca. Tindakan dilakukan petugas RS masing-masing.</p></div></div>
          <div className="filters">
            <Filter id="rf-h" label="Rumah sakit" value={f.hospitalId} onChange={setK('hospitalId')} opts={[['', 'Semua RS & UTD']].concat(hs.map(h => [h.id, h.name]))} />
            <Filter id="rf-c" label="Komponen" value={f.component} onChange={setK('component')} opts={[['', 'Semua komponen'], ['PRC', 'PRC'], ['TC', 'TC'], ['FFP', 'FFP']]} />
            <Filter id="rf-s" label="Status" value={f.status} onChange={setK('status')} opts={[['', 'Semua status'], ['matching', 'Berjalan'], ['fulfilled', 'Terpenuhi'], ['cancelled', 'Dibatalkan / ditutup']]} />
          </div>
          {slice.length ? <>
            <div className="table-scroll"><table className="data">
              <thead><tr><th scope="col">Dibuat</th><th scope="col">Rumah sakit</th><th scope="col">Komponen</th><th scope="col">Gol./Rh</th><th scope="col">Urgensi</th><th scope="col">Terkunci / tiba</th><th scope="col">Gelombang</th><th scope="col">Status</th></tr></thead>
              <tbody>{slice.map(v => {
                const r = v.req;
                return (
                  <tr key={r.id} className={r.status === 'matching' && r.urgencyLevel === 'kritis' && v.stats.locked < r.donorsNeeded ? 'row-crit' : ''}>
                    <td className="cell-muted">{F.time(r.createdAt)}<span className="cell-sub">{F.date(r.createdAt)}</span></td>
                    <td className="cell-strong">{v.hosp.name}</td>
                    <td><span className="cell-strong">{r.component}</span><span className="cell-sub">{SD.COMPONENTS[r.component].name}</span></td>
                    <td className="cell-strong"><Bt t={r.bloodType} rh={r.rhesus} /></td>
                    <td><UrgBadge level={r.urgencyLevel} /></td>
                    <td className="num">{v.stats.locked}/{r.donorsNeeded}{v.stats.arrived !== v.stats.locked && <span className="cell-sub">{v.stats.arrived} tiba</span>}</td>
                    <td className="cell-muted">{r.summary ? r.summary.waves : v.waves.length} gel.{v.lastWave && v.lastWave.running && <> · sisa <Cd deadline={v.lastWave.endsAt} /></>}</td>
                    <td><ReqStatus v={v} /></td>
                  </tr>
                );
              })}</tbody>
            </table></div>
            <Pager total={rows.length} page={f.page} onPage={p => { setF(x => ({ ...x, page: p })); window.scrollTo(0, 0); }} />
          </> : <Empty art="table" title="Tidak ada permintaan yang cocok" body="Ubah saringan untuk melihat data lain." />}
        </section>
      </main>
    </>
  );
}
function BackendRequests() {
  const [page, setPage] = useState(0);
  const { data, error, reload, loading } = useQuery(() => adminService.requests({ page: page + 1 }), [page], { poll: LIVE });
  if (!data) return error ? <LoadError title="Permintaan" error={error} onRetry={reload} /> : <Loading title="Permintaan" />;
  const statusLabel = { active: 'Aktif', fulfilled: 'Terpenuhi', cancelled: 'Dibatalkan' };
  return (
    <>
      <Topbar title="Permintaan" />
      <main className="content" id="main">
        <section className="panel" aria-labelledby="requests-title" aria-busy={loading}>
          <div className="panel__head"><div><h2 className="panel__title" id="requests-title">Semua permintaan darah</h2>
            <p className="panel__meta">{F.num(data.meta.total)} permintaan · tampilan hanya-baca; filter belum didokumentasikan oleh API</p></div></div>
          <div className="table-scroll"><table className="data">
            <thead><tr><th scope="col">Dibuat</th><th scope="col">Gol./Rh</th><th scope="col">Urgensi</th><th scope="col">Unit diminta / tiba</th><th scope="col">Lokasi</th><th scope="col">Nakes</th><th scope="col">Status</th></tr></thead>
            <tbody>{data.data.length ? data.data.map(request => (
              <tr key={request.id}>
                <td className="cell-muted">{request.created_at ? F.dt(request.created_at) : '—'}</td>
                <td className="cell-strong"><Bt t={request.blood_type || '?'} rh={request.rhesus === 'negative' ? '-' : '+'} /></td>
                <td><span className="badge badge--mendesak"><span className="badge__dot" />{request.urgency || '—'}</span></td>
                <td className="num">{request.requested_units ?? '—'} / {request.arrived_units ?? 0}</td>
                <td>{request.hospital_location && request.hospital_location.text || '—'}</td>
                <td>{request.nakes && request.nakes.name || '—'}</td>
                <td><span className={`badge ${request.status === 'active' ? 'badge--normal' : request.status === 'fulfilled' ? 'badge--ok' : 'badge--muted'}`}>
                  <span className="badge__dot" />{statusLabel[request.status] || request.status || '—'}</span></td>
              </tr>
            )) : <tr><td colSpan={7}><Empty art="table" title="Belum ada permintaan" body="Permintaan darah akan muncul di sini." /></td></tr>}</tbody>
          </table></div>
          <Pager total={data.meta.total} page={page} pageSize={data.meta.perPage} onPage={setPage} />
        </section>
      </main>
    </>
  );
}
export function Requests() {
  return USE_BACKEND ? <BackendRequests /> : <DemoRequests />;
}

/* ---- Log aktivitas ---------------------------------------------------- */
function DemoLog() {
  const [page, setPage] = useState(0);
  const { data, error, reload } = useQuery(() => adminService.activityPage(page + 1), [page], { poll: LIVE });
  if (!data) return error ? <LoadError title="Log aktivitas" error={error} onRetry={reload} /> : <Loading title="Log aktivitas" />;
  const all = { length: data.meta.total };
  return (
    <>
      <Topbar title="Log aktivitas" />
      <main className="content" id="main">
        <section className="panel" aria-labelledby="l-title">
          <div className="panel__head"><div><h2 className="panel__title" id="l-title">Log aktivitas</h2><p className="panel__meta">{F.num(all.length)} entri, terbaru di atas</p></div><Link className="panel__link" href={A()}>Kembali ke ringkasan</Link></div>
          <div className="feed">{data.data.map(a => <FeedItem key={a.id} a={a} full />)}</div>
          <Pager total={all.length} page={page} onPage={p => { setPage(p); window.scrollTo(0, 0); }} />
        </section>
      </main>
    </>
  );
}
export function Log() {
  if (!USE_BACKEND) return <DemoLog />;
  return (
    <>
      <Topbar title="Log aktivitas" />
      <main className="content" id="main"><section className="panel">
        <Empty art="table" title="Log aktivitas belum tersedia" body="Koleksi API backend saat ini tidak mendokumentasikan endpoint untuk membaca log aktivitas." />
      </section></main>
    </>
  );
}

/* ---- A01 Masuk admin -------------------------------------------------- */
export function LoginAdmin() {
  const router = useRouter();
  const { reloadMe } = useAdmin();
  const [demo] = useState(() => adminService.demoAccount());
  const [id, setId] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  return (
    <main className="auth" id="main"><div className="auth__card">
      <div className="brand" style={{ padding: 0 }}><span className="mark" aria-hidden="true" /><span><span className="brand__name">SIAGADARAH</span><span className="brand__tag">Admin platform</span></span></div>
      <div><h1 className="auth__title">Masuk admin</h1><p className="auth__sub">Mengelola akun RS, pendonor, dan kesehatan platform.</p></div>
      <form noValidate onSubmit={e => e.preventDefault()}>
        <div className="field"><label className="field__label" htmlFor="af-id">Email</label><input className="input" id="af-id" type="email" autoComplete="username" value={id} onChange={e => setId(e.target.value)} /></div>
        <div className="field"><label className="field__label" htmlFor="af-pw">Kata sandi</label><input className="input" id="af-pw" type="password" autoComplete="current-password" value={pw} onChange={e => setPw(e.target.value)} />
          {err && <p className="field__error" role="alert">{err}</p>}</div>
        <BusyButton type="submit" className="btn btn--primary btn--lg" busyLabel="Masuk" min={450} onClick={async () => {
          setErr('');
          if (!id.trim() || !pw) { setErr('Isi email dan kata sandi.'); return false; }
          try { await adminService.login(id, pw); }
          catch (x) { if (x.status === 0 || x.status >= 500) throw x; setErr(SD.errText(x)); return false; }
          await reloadMe();
          router.push(A());
        }}><span className="btn__label">Masuk</span></BusyButton>
      </form>
      {demo && <div className="auth__hint"><span>Akun demo: <b>{demo.email}</b> · <b>admin123</b></span><button className="btn" type="button" style={{ minHeight: 30, fontSize: 'var(--fs-xs)' }} onClick={() => { setId(demo.email); setPw('admin123'); }}>Isi otomatis</button></div>}
      <p className="auth__foot"><a href="/">Beranda SIAGADARAH</a></p>
    </div></main>
  );
}
