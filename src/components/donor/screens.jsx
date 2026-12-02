'use client';
/* Layar pendonor D02–D16. Beranda (D08) mengikuti shell-donor.html apa adanya. */
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { SD, F, useNow, secLeft, Icon, Bt, Art, Empty, SkelList, Rel, BusyButton, UrgBadge, StateBadge, Select } from '../kit';
import { useModal, useToast } from '../providers';
import { P, CtaBar, useDonor } from './shell';
import { useQuery } from '@/lib/useQuery';
import { notificationsService } from '@/lib/services/notifications';
import { donorService } from '@/lib/services/donor';

/* Pola semua layar: data dari donorService lewat useQuery → tampilkan
   <Loading /> saat memuat, <LoadError /> saat gagal, lalu isinya. */
const LIVE = 5000; // interval polling layar tiket yang berubah cepat (ms)
function Loading({ title }) {
  return (
    <>
      {title && <TopNav back={P()} title={title} />}
      <main id="main" className="page" aria-busy="true"><SkelList n={3} /></main>
    </>
  );
}
function LoadError({ error, onRetry, title }) {
  return (
    <>
      {title && <TopNav back={P()} title={title} />}
      <main id="main" className="page"><Empty art="search" title="Data belum bisa dimuat." body={SD.errText(error)}
        action={<button className="btn" type="button" onClick={onRetry}>Coba lagi</button>} /></main>
    </>
  );
}
/* Data satu tiket milik pendonor, diperbarui berkala. */
function useTicket(id, poll = LIVE) {
  return useQuery(() => donorService.ticket(id), [id], { poll });
}

const CITY = SD.CONFIG.CITY;
const firstName = n => String(n).split(/\s+/)[0];
const compLabel = c => `${SD.COMPONENTS[c].donor} (${c})`;
const useId = () => useSearchParams().get('id');

/* Pertanyaan praskrining pindah ke donorService (kunci jawaban tidak lagi di komponen). */
const DISCLAIMER = 'Skrining awal ini bukan keputusan medis. Pemeriksaan final dilakukan petugas medis di lokasi.';

function Back({ href, label = 'Kembali' }) {
  return <Link className="iconbtn" href={href} aria-label={label}><Icon name="back" /></Link>;
}
function TopNav({ back, title, meta }) {
  return (
    <header className="topnav">
      {back ? <Back href={back} /> : <span />}
      <p className="topnav__title">{title}</p>
      <span className="topnav__meta">{meta}</span>
    </header>
  );
}
function Stub({ v, big }) {
  const tag = { kritis: 'KRITIS', mendesak: 'MENDESAK', normal: 'NORMAL' }[v.urgency.level];
  return (
    <div className="docket__stub" aria-hidden="true">
      <span className="docket__type"><Bt t={v.bloodType} rh={v.rhesus} /></span>
      <span className="docket__comp">{v.component}</span>
      {big && <span className="docket__tag">{tag}</span>}
    </div>
  );
}
function ScoreChip({ d }) {
  const label = SD.trustLabel(d.trustScore);
  return (
    <Link className="score tap-target" href={P('/profil', 'skor=1')} title="Trust Score turun hanya jika kamu tidak hadir setelah mengunci jadwal."
      aria-label={`Trust Score ${d.trustScore} dari 100, label ${label}. Buka profil.`}>
      <span className="score__value num">{d.trustScore}</span>
      <span className="score__label">{label}</span>
    </Link>
  );
}
function NotFound() {
  return (
    <>
      <TopNav back={P()} title="Tiket" />
      <main id="main" className="page"><Empty art="search" title="Tiket tidak ditemukan" body="Mungkin tiket ini milik akun lain atau sudah dihapus saat reset demo." action={<Link className="btn" href={P()}>Ke beranda</Link>} /></main>
    </>
  );
}
function Redirect({ to }) {
  const router = useRouter();
  useEffect(() => { router.replace(to); }, [to, router]);
  return null;
}

function ActiveDocket({ v }) {
  const t = v.ticket, u = v.urgency;
  const now = useNow();
  const locked = t.state === 'locked';
  const left = locked ? secLeft(t.arrivalDeadline, now) : 0;
  return (
    <article className="docket">
      <Stub v={v} />
      <div className="docket__body">
        <div>
          <p className="docket__kicker">Tiket {t.code} · Gelombang {t.waveNumber}</p>
          <h3 className="docket__title">{v.hospitalName}</h3>
          <p className="docket__sub">{compLabel(v.component)} · {F.btText(v.bloodType, v.rhesus)} · {u.donorsLocked} dari {u.donorsNeeded} unit sudah terkunci</p>
        </div>
        {locked ? (
          <div className={'countdown' + (left > 0 && left < 120 ? ' countdown--soon' : '')}>
            <Icon name="clock" className="icon--sm" />
            <span className="countdown__label">Datang sebelum {F.time(t.arrivalDeadline)}</span>
            <span className="countdown__value num">{F.countdown(left)}</span>
          </div>
        ) : (
          <div className="countdown"><Icon name="check" className="icon--sm" /><span className="countdown__label">Lolos praskrining. Kunci jadwalmu supaya slot tersimpan.</span></div>
        )}
        <div className="docket__foot">
          <StateBadge state={t.state} />
          <Link className="btn btn--primary" href={P(locked ? '/tiket' : '/komitmen', 'id=' + t.id)}>{locked ? 'Lihat tiket' : 'Lanjutkan'}<Icon name="arrow" className="icon--sm" /></Link>
        </div>
      </div>
    </article>
  );
}

/* ---- D08 Beranda ------------------------------------------------------ */
export function Home() {
  const toast = useToast();
  const { me: s, reloadMe } = useDonor();
  const feedQ = useQuery(async () => {
    const [active, offers] = await Promise.all([donorService.activeTicket(), donorService.offers()]);
    return { active, offers, at: new Date(SD.now()).toISOString() };
  }, [], { poll: 15000 });
  const [refreshing, setRefreshing] = useState(false);
  const [togglingAvail, setTogglingAvail] = useState(false);
  const known = useRef(null);
  const lastVib = useRef('');
  if (!s) return null;
  const d = s.donor;
  const active = feedQ.data ? feedQ.data.active : null;
  const offers = feedQ.data ? feedQ.data.offers : [];
  const updatedAt = feedQ.data ? feedQ.data.at : null;
  const ids = offers.map(o => o.ticket.id);
  const fresh = known.current ? ids.filter(id => !known.current.has(id)) : [];
  if (feedQ.data) known.current = new Set(ids);
  const freshKey = fresh.join(',');
  if (freshKey && lastVib.current !== freshKey) { lastVib.current = freshKey; setTimeout(() => SD.vibrate([30, 40, 30]), 0); }
  const radius = offers.reduce((m, o) => Math.max(m, o.ticket.waveRadiusKm || 0), 0);
  const refresh = async () => { setRefreshing(true); try { await feedQ.reload(); } finally { setRefreshing(false); } };
  const RefreshBtn = ({ quiet }) => (
    <button className={quiet ? 'btn btn--quiet tap-target' : 'btn'} type="button" onClick={refresh} disabled={refreshing}
      style={quiet ? { minHeight: 32, padding: '0 8px', fontSize: 'var(--fs-xs)' } : undefined}>
      <Icon name="refresh" className="icon--sm" />{refreshing ? 'Memperbarui…' : 'Perbarui'}
    </button>
  );
  async function toggleAvail() {
    const on = !d.isAvailable;
    setTogglingAvail(true);
    try {
      await donorService.setAvailability(on);
      await reloadMe();
      toast(on ? 'Kamu siap menerima panggilan lagi.' : 'Panggilan baru dihentikan. Tiket yang terkunci tetap berlaku.', { type: 'info' });
    } catch (e) { toast(SD.errText(e), { type: 'error' }); }
    finally { setTogglingAvail(false); }
  }

  let feed;
  if (!feedQ.data && feedQ.error) feed = <div className="feed"><Empty art="docket" title="Permintaan belum bisa dimuat." body={SD.errText(feedQ.error)} action={<RefreshBtn />} /></div>;
  else if (!feedQ.data || refreshing) feed = <div className="feed feed--skel" aria-busy="true" aria-label="Memuat permintaan"><SkelList n={3} /></div>;
  else if (!d.bloodTypeConfirmed) feed = <div className="feed"><Empty art="docket" title="Golongan darah belum diisi" body="Kamu baru bisa menerima panggilan setelah golongan darah diisi di Profil." action={<Link className="btn" href={P('/profil')}>Isi golongan darah</Link>} /></div>;
  else if (!offers.length && !d.isAvailable) feed = <div className="feed"><Empty art="bell" title="Kamu sedang tidak menerima panggilan" body="Nyalakan “Siap menerima panggilan” di atas kapan saja kamu siap." /></div>;
  else if (!offers.length) feed = <div className="feed"><Empty art="docket" title="Belum ada permintaan darurat di sekitarmu" body="Kami akan memberitahumu begitu ada." action={<RefreshBtn />} /></div>;
  else feed = (
    <ul className="feed">
      {offers.map(o => (
        <li key={o.ticket.id}>
          <Link className={'req' + (fresh.includes(o.ticket.id) ? ' req--new' : '')} href={P('/tawaran', 'id=' + o.ticket.id)}>
            <span className="req__type" aria-hidden="true"><Bt t={o.bloodType} rh={o.rhesus} /></span>
            <span className="req__body">
              <span className="req__title">{o.hospitalName}</span>
              <span className="req__meta"><span className="req__comp">{o.component}</span> · {F.km(o.ticket.distanceKm)} · stok {o.urgency.stockRemaining} unit · butuh {o.urgency.donorsNeeded}</span>
              <span className="visually-hidden">Golongan {F.btText(o.bloodType, o.rhesus)}.</span>
            </span>
            <span className="req__side"><UrgBadge level={o.urgency.level} /><span className="req__age"><Rel at={o.ticket.sentAt} /></span></span>
          </Link>
        </li>
      ))}
    </ul>
  );

  return (
    <>
      <header className="head">
        <div className="head__top">
          <p className="head__date">{F.dayLong(SD.now())} · {CITY}</p>
          <ScoreChip d={d} />
        </div>
        <h1 className="head__greet">{F.greet()}, {firstName(s.user.name)}.</h1>
      </header>
      <main id="main">
        {!d.bloodTypeConfirmed && <p className="notice notice--warn"><Icon name="info" className="icon--sm" /><span>Lengkapi golongan darah supaya kamu bisa menerima panggilan. <Link href={P('/profil')}>Buka profil</Link></span></p>}
        <section className="avail" aria-labelledby="avail-label">
          <div className="avail__text">
            <span className="avail__label" id="avail-label">Siap menerima panggilan</span>
            <span className="avail__hint">Kalau dimatikan, kamu tidak menerima tiket baru. Tiket yang sudah terkunci tetap berlaku.</span>
          </div>
          <button className="switch" role="switch" aria-checked={d.isAvailable} aria-labelledby="avail-label" type="button" disabled={togglingAvail} onClick={toggleAvail}><span className="switch__track"><span className="switch__thumb" /></span></button>
        </section>
        {active && (
          <section className="section active" aria-labelledby="active-title">
            <div className="section__head">
              <h2 className="section__title" id="active-title">Tiket aktif</h2>
              <Link className="section__link tap-target" href={P('/riwayat')}>Semua tiket</Link>
            </div>
            <ActiveDocket v={active} />
          </section>
        )}
        <section className="section" aria-labelledby="feed-title">
          <div className="section__head">
            <h2 className="section__title" id="feed-title">Permintaan darurat di sekitarmu</h2>
            <RefreshBtn quiet />
          </div>
          <p className="section__meta">{offers.length ? `${offers.length} permintaan${radius ? ` dalam radius ${radius} km` : ''}` : 'Tidak ada permintaan aktif'}{updatedAt && <> · diperbarui <Rel at={updatedAt} /></>}</p>
          {feed}
          <p className="privacy"><Icon name="shield" className="icon--sm" /><span>Hanya 7 informasi yang dibagikan ke pendonor. Data pasien tidak pernah terlihat olehmu.</span></p>
        </section>
      </main>
    </>
  );
}

/* ---- D09 Notifikasi -------------------------------------------------- */
const NOTIF_ICON = { ticket_new: ['drop', 'blood'], ticket_status: ['tag', ''], score: ['alert', 'warn'], thanks: ['check', 'ok'], info: ['info', ''] };
/* Contoh layar yang sudah async (siap backend Laravel). Pola yang sama dipakai
   untuk layar lain: service → useQuery → tampilkan loading / error / data. */
export function Notifications() {
  const toast = useToast();
  const { data: list, error, loading, reload } = useQuery(() => notificationsService.list(), [], { poll: 15000 });
  const [busyAll, setBusyAll] = useState(false);

  const markAll = async () => {
    setBusyAll(true);
    try { await notificationsService.markAllRead(); await reload(); toast('Semua pemberitahuan ditandai dibaca.'); }
    catch (e) { toast(e.message, { type: 'error' }); }
    finally { setBusyAll(false); }
  };
  // Tidak menunggu: navigasi jalan terus, kegagalan tandai-baca tidak penting bagi pengguna.
  const markOne = id => { notificationsService.markRead(id).catch(() => {}); };

  const header = (unread) => (
    <header className="head">
      <div className="head__top">
        <p className="head__date">{list ? (unread ? `${unread} belum dibaca` : 'Semua sudah dibaca') : ' '}</p>
        {unread > 0 && <button className="btn btn--quiet" type="button" disabled={busyAll} style={{ minHeight: 32, padding: '0 8px', fontSize: 'var(--fs-xs)' }}
          onClick={markAll}>{busyAll ? 'Menandai…' : 'Tandai semua dibaca'}</button>}
      </div>
      <h1 className="ptitle">Notifikasi</h1>
    </header>
  );

  if (loading && !list) {
    return <>{header(0)}<main id="main" aria-busy="true"><div className="list"><SkelList n={4} /></div></main></>;
  }
  if (error && !list) {
    return (
      <>{header(0)}
        <main id="main"><div className="list">
          <Empty art="bell" title="Notifikasi belum bisa dimuat." body={error.message}
            action={<button className="btn" type="button" onClick={reload}>Coba lagi</button>} />
        </div></main>
      </>
    );
  }

  const now = new Date(SD.now());
  const groups = [['Hari ini', []], ['Kemarin', []], ['Sebelumnya', []]];
  list.forEach(n => { const dd = F.dayDiff(new Date(n.createdAt), now); groups[dd <= 0 ? 0 : dd === 1 ? 1 : 2][1].push(n); });
  const unread = list.filter(n => !n.isRead).length;
  const href = n => {
    const tid = n.payload && n.payload.ticketId;
    if (n.type === 'score' && !tid) return P('/profil', 'skor=1');
    if (!tid) return P();
    const st = n.payload.ticketState;
    if (!st) return P();
    if (st === 'sent' || st === 'opened') return P('/tawaran', 'id=' + tid);
    if (n.type === 'score') return P('/profil', 'skor=1');
    return P('/tiket', 'id=' + tid);
  };
  return (
    <>
      {header(unread)}
      <main id="main" style={{ paddingBottom: 'var(--s-6)' }}>
        {!list.length ? <div className="list"><Empty art="bell" title="Tidak ada pemberitahuan." body="Tiket baru dan perubahan status akan muncul di sini." action={<Link className="btn" href={P()}>Ke beranda</Link>} /></div>
          : groups.filter(g => g[1].length).map(([g, arr]) => (
            <section aria-label={g} key={g}>
              <h2 className="group-label">{g}</h2>
              <ul className="list">
                {arr.map(n => {
                  const [icon, tone] = NOTIF_ICON[n.type] || NOTIF_ICON.info;
                  return (
                    <li key={n.id}>
                      <Link className={'notif ' + (n.isRead ? 'notif--read' : 'notif--unread')} href={href(n)} onClick={() => markOne(n.id)}>
                        <span className={'notif__icon' + (tone ? ' notif__icon--' + tone : '')} aria-hidden="true"><Icon name={icon} className="icon--sm" /></span>
                        <span>
                          <span className="notif__title" style={{ display: 'block' }}>{n.title}{!n.isRead && <span className="visually-hidden"> (belum dibaca)</span>}</span>
                          <span className="notif__text" style={{ display: 'block' }}>{n.body}</span>
                          <span className="notif__time" style={{ display: 'block' }}>{F.sameDay(new Date(n.createdAt), now) ? <>{F.time(n.createdAt)} · <Rel at={n.createdAt} /></> : F.dt(n.createdAt)}</span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
      </main>
    </>
  );
}

/* ---- D10 Detail tawaran ---------------------------------------------- */
function SevenFields({ v }) {
  return (
    <dl className="fields kv">
      <div className="kv__row"><dt>Golongan darah</dt><dd>{v.bloodType}</dd></div>
      <div className="kv__row"><dt>Rhesus</dt><dd>{v.rhesus === '+' ? 'Positif (+)' : 'Negatif (−)'}</dd></div>
      <div className="kv__row"><dt>Komponen</dt><dd>{compLabel(v.component)}</dd></div>
      <div className="kv__row"><dt>Rumah sakit</dt><dd>{v.hospitalName}</dd></div>
      <div className="kv__row"><dt>Kontak</dt><dd><a href={F.tel(v.hospitalPhone)}>{F.phone(v.hospitalPhone)}</a></dd></div>
      <div className="kv__row"><dt>Lokasi</dt><dd>{v.hospitalAddress}<span className="sub">{F.km(v.ticket.distanceKm)} dari lokasimu</span>
        <span className="linkrow"><a className="btn" href={F.mapUrl(v.hospitalLat, v.hospitalLng)} target="_blank" rel="noopener noreferrer"><Icon name="map" className="icon--sm" />Buka peta</a></span></dd></div>
    </dl>
  );
}
function UrgencyBlock({ v }) {
  const u = v.urgency;
  return (
    <section className={`urg urg--${u.level}`} aria-label="Urgensi">
      <div className="urg__head"><UrgBadge level={u.level} /><span className="urg__note">{SD.URGENCY[u.level].desc}</span></div>
      <div className="urg__nums">
        <div className="urg__cell"><p className="urg__num">{u.stockRemaining}<small>unit</small></p><p className="urg__label">Sisa stok di rumah sakit</p></div>
        <div className="urg__cell"><p className="urg__num">{u.donorsNeeded}<small>orang</small></p><p className="urg__label">Pendonor dibutuhkan</p>
          <span className="units"><span className="units__slots" aria-hidden="true">{Array.from({ length: Math.min(u.donorsNeeded, 12) }, (_, i) => <span key={i} className={'units__slot' + (i < u.donorsLocked ? ' units__slot--on' : '')} />)}</span><span className="units__text">{u.donorsLocked}/{u.donorsNeeded} terkunci</span></span></div>
      </div>
    </section>
  );
}
export function Offer() {
  const modal = useModal();
  const toast = useToast();
  const router = useRouter();
  const id = useId();
  const now = useNow();
  const { data: v, error, reload } = useTicket(id);
  if (v === undefined) return error ? <LoadError error={error} onRetry={reload} title="Tawaran tiket" /> : <Loading title="Tawaran tiket" />;
  if (!v) return <NotFound />;
  const t = v.ticket;
  if (t.state === 'screened_ok') return <Redirect to={P('/komitmen', 'id=' + t.id)} />;
  if (['locked', 'arrived', 'no_show'].includes(t.state)) return <Redirect to={P('/tiket', 'id=' + t.id)} />;
  const isOffer = (t.state === 'sent' || t.state === 'opened') && v.requestOpen;
  const total = SD.DEFAULTS.responseWindowMin * 60;
  const left = secLeft(t.responseDeadline, now);
  const endedText = t.state === 'expired' ? 'Window respons sudah lewat. Tidak apa-apa — skormu tidak berubah.'
    : t.state === 'cancelled' ? (t.cancelBy === 'system' ? 'Slot sudah terisi pendonor lain. Terima kasih sudah bersedia.' : t.cancelBy === 'rs' ? 'Rumah sakit membatalkan permintaan ini.' : 'Kamu melewati tawaran ini. Skormu tidak berubah.')
      : t.state === 'screened_failed' ? 'Kamu belum bisa melanjutkan kali ini. Tidak ada penalti.' : 'Permintaan ini sudah ditutup rumah sakit.';
  async function decline() {
    const ok = await modal({
      title: 'Lewati tawaran ini?',
      text: 'Tidak apa-apa. Tiket ini kami tutup dan skormu tidak berubah. Panggilan berikutnya tetap akan datang.',
      confirmLabel: 'Ya, lewati', cancelLabel: 'Kembali', busyLabel: 'Menutup',
      onConfirm: async () => { await donorService.decline(t.id); }
    });
    if (ok) { toast('Tawaran dilewati. Terima kasih sudah mempertimbangkan.', { type: 'info' }); router.push(P()); }
  }
  return (
    <>
      <TopNav back={P()} title="Tawaran tiket" meta={t.code} />
      <main id="main" className="page">
        <article className="docket docket--lg">
          <Stub v={v} big />
          <div className="docket__body"><div>
            <p className="docket__kicker">Gelombang {t.waveNumber} · dikirim <Rel at={t.sentAt} /></p>
            <h1 className="docket__title">{v.hospitalName}</h1>
            <p className="docket__sub">{compLabel(v.component)} · golongan {F.btText(v.bloodType, v.rhesus)}</p>
          </div></div>
        </article>
        <UrgencyBlock v={v} />
        {isOffer ? (
          <div className={'respond' + (left > 0 && left < 120 ? ' is-soon' : '') + (left <= 0 ? ' is-over' : '')} style={{ '--p': Math.max(0, Math.min(1, left / total)).toFixed(4) }}>
            <div className="respond__row"><Icon name="clock" className="icon--sm" /><span>Tawaran berlaku</span><span className="respond__value">{F.countdown(left)}</span></div>
            <div className="cdbar" aria-hidden="true"><span /></div>
          </div>
        ) : <p className="notice" style={{ margin: 0 }}><Icon name="info" className="icon--sm" /><span>{endedText}</span></p>}
        <SevenFields v={v} />
        <p className="privacy privacy--card"><Icon name="shield" className="icon--sm" /><span>Data pasien tidak dibagikan. Kamu hanya melihat 7 informasi di atas.</span></p>
      </main>
      {isOffer ? (
        <CtaBar>
          <BusyButton className="btn btn--primary btn--lg btn--block" busyLabel="Membuka" onClick={async () => {
            try { await donorService.open(t.id); } catch (e) { reload(); throw e; }
            router.push(P('/skrining', 'id=' + t.id));
          }}>
            {t.state === 'opened' ? 'Lanjutkan praskrining' : 'Terima & Skrining'}
          </BusyButton>
          <button className="btn btn--quiet btn--block" type="button" onClick={decline}>Tidak sekarang</button>
        </CtaBar>
      ) : <CtaBar><Link className="btn btn--lg btn--block" href={P()}>Kembali ke beranda</Link></CtaBar>}
    </>
  );
}

/* ---- D11 Praskrining 30 detik --------------------------------------- */
export function Screening() {
  const toast = useToast();
  const router = useRouter();
  const id = useId();
  const { me: s } = useDonor();
  const [i, setI] = useState(0);
  const [phase, setPhase] = useState('in');
  const [picked, setPicked] = useState(null);
  const [done, setDone] = useState(false);
  const [left, setLeft] = useState(30);
  const answers = useRef([]);
  const started = useRef(null);
  const finishing = useRef(false);
  // Tanpa polling: status tiket tidak boleh berubah di tengah praskrining.
  const tq = useTicket(id, 0);
  const qq = useQuery(() => donorService.screeningQuestions(s && s.donor.gender), [s && s.donor.gender], { enabled: !!s });
  const v = tq.data;
  const qs = qq.data || [];
  const ready = !!(v && v.ticket.state === 'opened' && qq.data);

  async function finish(timedOut) {
    if (finishing.current) return;
    finishing.current = true;
    setDone(true);
    let st;
    try {
      [st] = await Promise.all([donorService.submitScreening(id, answers.current, timedOut), SD.wait(380)]);
    } catch (e) { toast(SD.errText(e), { type: 'error' }); router.replace(P('/tawaran', 'id=' + id)); return; }
    router.replace(st === 'screened_ok' ? P('/komitmen', 'id=' + id) : P('/skrining-selesai', 'id=' + id + (timedOut ? '&waktu=1' : '')));
  }
  useEffect(() => {
    if (!ready) return;
    // Timer 30 detik baru mulai setelah tiket & pertanyaan termuat.
    if (started.current == null) started.current = Date.now();
    const tmr = setInterval(() => {
      const l = Math.max(0, 30000 - (Date.now() - started.current)) / 1000;
      setLeft(l);
      if (l <= 0) { clearInterval(tmr); finish(true); }
    }, 250);
    return () => clearInterval(tmr);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  if (!s) return null;
  const err = tq.error || qq.error;
  if (v === undefined || (v && v.ticket.state === 'opened' && !qq.data)) {
    return err ? <LoadError error={err} onRetry={() => { tq.reload(); qq.reload(); }} title="Praskrining" /> : <Loading />;
  }
  if (!v) return <NotFound />;
  const t = v.ticket;
  if (!finishing.current) {
    if (t.state === 'sent') return <OpenThen id={t.id} onOpened={tq.reload} />;
    else if (t.state === 'screened_ok') return <Redirect to={P('/komitmen', 'id=' + t.id)} />;
    else if (t.state === 'screened_failed') return <Redirect to={P('/skrining-selesai', 'id=' + t.id)} />;
    else if (t.state !== 'opened') return <Redirect to={P('/tawaran', 'id=' + t.id)} />;
  }

  async function answer(yes) {
    if (picked !== null || done) return;
    setPicked(yes ? 'yes' : 'no');
    const q = qs[i];
    answers.current.push({ questionId: q.id, answer: yes, answeredAt: new Date(SD.now()).toISOString() });
    await SD.wait(140);
    if (i + 1 >= qs.length) { finish(false); return; }
    setPhase('out');
    await SD.wait(SD.reducedMotion() ? 0 : 180);
    setI(i + 1); setPhase('in'); setPicked(null);
  }
  return (
    <div className="scr">
      <div className="scr__top">
        <div className="scr__bar">
          <Link className="iconbtn" href={P('/tawaran', 'id=' + t.id)} aria-label="Keluar dari praskrining" style={{ marginLeft: -12 }}><Icon name="x" /></Link>
          <p className="scr__title">Praskrining 30 detik</p>
          <span className={'scr__timer num' + (left <= 10 ? ' is-soon' : '')}><Icon name="clock" className="icon--sm" /><span>{F.countdown(Math.ceil(left))}</span></span>
        </div>
        <div className="scr__dots" style={{ gridTemplateColumns: `repeat(${qs.length},1fr)` }} aria-hidden="true">
          {qs.map((_, k) => <span key={k} className={'scr__dot' + (k < i || (k === i && picked !== null) ? ' scr__dot--done' : k === i ? ' scr__dot--now' : '')} />)}
        </div>
      </div>
      <main id="main" className="scr__body" aria-live="polite">
        <div className={'scr__qwrap' + (phase === 'out' ? ' is-out' : ' is-in')} key={done ? 'done' : i}>
          {done ? <><p className="scr__count">Menghitung hasil</p><h1 className="scr__q">Sebentar…</h1></>
            : <><p className="scr__count">Pertanyaan {i + 1} dari {qs.length}</p><h1 className="scr__q">{qs[i].text}</h1></>}
        </div>
      </main>
      <div>
        <div className="scr__answers">
          <button className="answer" type="button" disabled={picked !== null || done} data-picked={picked === 'yes' ? 'true' : undefined} onClick={() => answer(true)}>Ya</button>
          <button className="answer" type="button" disabled={picked !== null || done} data-picked={picked === 'no' ? 'true' : undefined} onClick={() => answer(false)}>Tidak</button>
        </div>
        <p className="scr__foot"><Icon name="shield" className="icon--sm" /><span>{DISCLAIMER}</span></p>
      </div>
    </div>
  );
}

/* Tiket masih 'sent' (mis. dibuka lewat tautan langsung): buka dulu di efek, bukan saat render. */
function OpenThen({ id, onOpened }) {
  const router = useRouter();
  useEffect(() => {
    let alive = true;
    donorService.open(id)
      .then(() => { if (alive) onOpened(); })
      .catch(() => { if (alive) router.replace(P('/tawaran', 'id=' + id)); });
    return () => { alive = false; };
  }, [id, onOpened, router]);
  return <Loading />;
}

/* ---- D12 Konfirmasi komitmen ----------------------------------------- */
export function Commit() {
  const router = useRouter();
  const id = useId();
  const now = useNow();
  const [agree, setAgree] = useState(false);
  const locking = useRef(false);
  const { me: s } = useDonor();
  const { data: v, error, reload } = useTicket(id);
  if (!s) return null;
  if (v === undefined) return error ? <LoadError error={error} onRetry={reload} title="Konfirmasi komitmen" /> : <Loading title="Konfirmasi komitmen" />;
  if (!v) return <NotFound />;
  const t = v.ticket;
  if (!locking.current) {
    if (t.state === 'locked' || t.state === 'arrived') return <Redirect to={P('/tiket', 'id=' + t.id)} />;
    if (t.state !== 'screened_ok') return <Redirect to={P('/tawaran', 'id=' + t.id)} />;
  }
  const arriveBy = now + SD.DEFAULTS.arrivalWindowMin * 60000;
  return (
    <>
      <TopNav back={P()} title="Konfirmasi komitmen" meta={t.code} />
      <main id="main" className="page">
        <div className="stack-3">
          <span className="okmark okmark--pop" aria-hidden="true"><Icon name="check" /></span>
          <h1 className="voice">Kamu bisa melanjutkan, {firstName(s.user.name)}.</h1>
          <p className="lead">Skrining awal selesai. Kunci jadwalmu supaya {v.hospitalName} tahu kamu akan datang.</p>
        </div>
        <article className="docket">
          <Stub v={v} />
          <div className="docket__body"><div>
            <p className="docket__kicker">Tiket {t.code} · Gelombang {t.waveNumber}</p>
            <h2 className="docket__title">{v.hospitalName}</h2>
            <p className="docket__sub">{compLabel(v.component)} · {F.btText(v.bloodType, v.rhesus)} · {SD.URGENCY[v.urgency.level].label.toLowerCase()} · stok {v.urgency.stockRemaining} unit · butuh {v.urgency.donorsNeeded}</p>
          </div></div>
        </article>
        <div className="window">
          <span className="window__label">Jendela kedatangan</span>
          <span className="window__value">Datang sebelum {F.time(arriveBy)}</span>
          <span className="window__hint">{SD.DEFAULTS.arrivalWindowMin / 60} jam setelah kamu mengunci jadwal · {v.hospitalName}</span>
        </div>
        <div className="contact">
          <a className="contact__row" href={F.mapUrl(v.hospitalLat, v.hospitalLng)} target="_blank" rel="noopener noreferrer"><Icon name="pin" className="icon--sm" /><span>{v.hospitalAddress}<span className="contact__sub">{F.km(t.distanceKm)} dari lokasimu · buka peta</span></span><Icon name="external" className="icon--sm" /></a>
          <a className="contact__row" href={F.tel(v.hospitalPhone)}><Icon name="phone" className="icon--sm" /><span>{F.phone(v.hospitalPhone)}<span className="contact__sub">Kontak rumah sakit</span></span><Icon name="chev" className="icon--sm" /></a>
        </div>
        <label className="check" htmlFor="agree"><input type="checkbox" id="agree" checked={agree} onChange={e => setAgree(e.target.checked)} /><span>Saya bersedia datang ke {v.hospitalName} dalam jendela waktu ini.</span></label>
        <p className="edu">Kalau ternyata tidak bisa datang, batalkan saja dari tiket — supaya kami bisa mencari pengganti.</p>
      </main>
      <CtaBar>
        <BusyButton className="btn btn--primary btn--lg btn--block" disabled={!agree} busyLabel="Mengunci" success="Terkunci" keep min={450}
          onClick={async () => {
            try { sessionStorage.setItem('siagadarah.step.' + t.id, 'screened_ok'); } catch (e) { /* abaikan */ }
            locking.current = true;
            try { await donorService.lock(t.id); } catch (e) { locking.current = false; reload(); throw e; }
            setTimeout(() => { SD.vibrate(30); router.push(P('/tiket', 'id=' + t.id)); }, 1100);
          }}>
          <Icon name="lock" className="icon--sm" /><span className="btn__label">Kunci Jadwal Saya</span>
        </BusyButton>
      </CtaBar>
    </>
  );
}

/* ---- D13 Belum lolos praskrining ------------------------------------- */
export function ScreenFail() {
  const q = useSearchParams();
  const { me: s } = useDonor();
  const { data: v, error, reload } = useTicket(q.get('id'), 0);
  if (!s) return null;
  if (v === undefined) return error ? <LoadError error={error} onRetry={reload} /> : <Loading />;
  if (!v) return <NotFound />;
  return (
    <main id="main" className="page" style={{ minHeight: '100dvh', alignContent: 'center', paddingBlock: 'var(--s-10)' }}>
      <span className="okmark okmark--neutral" aria-hidden="true"><Icon name="shield" /></span>
      <h1 className="voice">Tidak masalah.</h1>
      <p className="lead">Skrining awal ini bukan penilaian kesehatanmu — keputusan donor dilakukan petugas medis saat pemeriksaan di lokasi.</p>
      <p className="lead">{q.get('waktu') ? 'Waktu praskrining habis, jadi kamu belum bisa melanjutkan kali ini.' : 'Kamu belum bisa melanjutkan kali ini.'} Tiket ini kami tutup tanpa penalti, dan skormu tetap <b className="num">{s.donor.trustScore}</b>.</p>
      <p className="small">Panggilan berikutnya tetap akan datang saat ada kebutuhan yang cocok di sekitarmu.</p>
      <Link className="btn btn--primary btn--lg btn--block" href={P()}>Tutup</Link>
    </main>
  );
}

/* ---- D14 Tiket aktif / tracking --------------------------------------- */
const STEP_DEF = [
  { s: 'sent', label: 'Tiket terkirim', at: 'sentAt' },
  { s: 'opened', label: 'Kamu menerima tawaran', at: 'openedAt' },
  { s: 'screened_ok', label: 'Lolos praskrining', at: 'screenedAt' },
  { s: 'locked', label: 'Jadwal terkunci', at: 'lockedAt' },
  { s: 'arrived', label: 'Tiba & dikonfirmasi petugas', at: 'resolvedAt' }
];
const RANK = { sent: 0, opened: 1, screened_ok: 2, locked: 3, arrived: 4 };
function stepModel(t, st) {
  st = st || t.state;
  if (st in RANK) {
    const r = RANK[st];
    return STEP_DEF.map((d, i) => ({ label: d.label, at: i <= r ? t[d.at] : null, cls: i < r || st === 'arrived' ? 'done' : i === r ? 'now' : '' }));
  }
  const r = t.lockedAt ? 3 : t.screenedAt ? 2 : t.openedAt ? 1 : 0;
  const endLabel = { no_show: 'Tidak hadir sampai batas waktu', cancelled: t.cancelBy === 'rs' ? 'Dibatalkan rumah sakit' : t.cancelBy === 'system' ? 'Slot sudah terpenuhi' : 'Dibatalkan', expired: 'Kedaluwarsa', screened_failed: 'Belum bisa melanjutkan' }[st];
  return STEP_DEF.slice(0, r + 1).map(d => ({ label: d.label, at: t[d.at], cls: 'done' })).concat([{ label: endLabel, at: t.resolvedAt, cls: st === 'no_show' ? 'fail' : 'end' }]);
}
function Steps({ model }) {
  return (
    <ol className="steps" aria-label="Status tiket">
      {model.map((m, i) => (
        <li key={i} className={'step' + (m.cls ? ' step--' + m.cls : '')}>
          <span className="step__dot" aria-hidden="true"><Icon name={m.cls === 'fail' ? 'x' : 'check'} /></span>
          <span>
            <span className="step__label" style={{ display: 'block' }}>{m.label}{m.cls === 'now' && <span className="visually-hidden"> (status saat ini)</span>}</span>
            {m.at && <span className="step__time" style={{ display: 'block' }}>{F.time(m.at)} · {F.dateShort(m.at)}</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}
export function Ticket() {
  const modal = useModal();
  const toast = useToast();
  const id = useId();
  const now = useNow();
  const { me: s, reloadMe } = useDonor();
  const { data: v, error, reload } = useTicket(id);
  const state = v && v.ticket.state;
  // Skor di profil ikut berubah saat tiket jadi no_show.
  useEffect(() => { if (state === 'no_show') reloadMe(); }, [state, reloadMe]);
  const [shown, setShown] = useState(null);
  useEffect(() => {
    if (!state) return;
    let prev = null;
    try { prev = sessionStorage.getItem('siagadarah.step.' + id); sessionStorage.setItem('siagadarah.step.' + id, state); } catch (e) { /* abaikan */ }
    if (prev && prev !== state && prev in RANK && !SD.reducedMotion()) {
      setShown(prev);
      const tm = setTimeout(() => setShown(null), 90);
      return () => clearTimeout(tm);
    }
  }, [state, id]);
  if (!s) return null;
  if (v === undefined) return error ? <LoadError error={error} onRetry={reload} title="Tiket" /> : <Loading title="Tiket" />;
  if (!v) return <NotFound />;
  const t = v.ticket;
  if (t.state === 'sent' || t.state === 'opened') return <Redirect to={P('/tawaran', 'id=' + t.id)} />;
  if (t.state === 'screened_ok') return <Redirect to={P('/komitmen', 'id=' + t.id)} />;
  const model = stepModel(t, shown);
  const name = firstName(s.user.name);
  const left = t.arrivalDeadline ? secLeft(t.arrivalDeadline, now) : 0;

  let hero;
  if (t.state === 'locked') {
    hero = (
      <>
        <article className="docket docket--lg">
          <Stub v={v} />
          <div className="docket__body">
            <div>
              <p className="docket__kicker">Tiket {t.code} · Gelombang {t.waveNumber}</p>
              <h1 className="docket__title">{v.hospitalName}</h1>
              <p className="docket__sub">{compLabel(v.component)} · {F.btText(v.bloodType, v.rhesus)} · {v.urgency.donorsLocked} dari {v.urgency.donorsNeeded} unit sudah terkunci</p>
            </div>
            <div className={'countdown' + (left > 0 && left < 120 ? ' countdown--soon' : '')}>
              <Icon name="clock" className="icon--sm" />
              <span className="countdown__label">Datang sebelum {F.time(t.arrivalDeadline)}</span>
              <span className="countdown__value num">{F.countdown(left)}</span>
            </div>
            <div className="docket__foot"><StateBadge state="locked" /><span className="docket__hint">Terkunci {F.time(t.lockedAt)}</span></div>
          </div>
        </article>
        <div className="codebox"><span className="codebox__label">Tunjukkan kode ini ke petugas saat tiba</span><span className="codebox__value">{t.code}</span></div>
      </>
    );
  } else if (t.state === 'arrived') {
    hero = (
      <div className="stack-3"><span className="okmark okmark--pop" aria-hidden="true"><Icon name="check" /></span>
        <h1 className="voice">Terima kasih, {name}.</h1>
        <p className="lead">Petugas {v.hospitalName} sudah mengonfirmasi kedatanganmu. Donasimu ikut memenuhi kebutuhan {SD.COMPONENTS[v.component].donor.toLowerCase()} {F.btText(v.bloodType, v.rhesus)} hari ini.</p></div>
    );
  } else if (t.state === 'no_show') {
    hero = (
      <div className="stack-3"><span className="okmark okmark--blood" aria-hidden="true"><Icon name="alert" /></span>
        <h1 className="ptitle">Kamu tercatat tidak hadir</h1>
        <p className="lead">Jadwal pada tiket {t.code} tidak didatangi sampai {F.time(t.arrivalDeadline)}, jadi Trust Score turun {SD.DEFAULTS.noShowPenalty} poin. Skormu sekarang <b className="num">{s.donor.trustScore}</b> ({SD.trustLabel(s.donor.trustScore)}).</p>
        <p className="edu">Lain kali, kalau berhalangan, batalkan saja dari tiket — tanpa penalti — supaya rumah sakit bisa mencari pengganti lebih cepat.</p>
        <Link className="section__link" href={P('/profil', 'skor=1')} style={{ width: 'fit-content' }}>Cara kerja skor</Link></div>
    );
  } else {
    const txt = {
      cancelled: t.cancelBy === 'rs' ? 'Rumah sakit membatalkan permintaan ini. Tidak perlu datang, dan skormu tidak berubah.'
        : t.cancelBy === 'system' ? 'Slot sudah terisi pendonor lain. Terima kasih sudah bersedia — skormu tidak berubah.'
          : 'Kamu membatalkan tiket ini. Skormu tidak berubah, dan slotnya sudah dibuka untuk pendonor lain.',
      expired: 'Window respons sudah lewat sebelum tiket diselesaikan. Tidak apa-apa — skormu tidak berubah.',
      screened_failed: 'Kamu belum bisa melanjutkan kali ini. Skrining awal bukan penilaian kesehatanmu, dan tidak ada penalti.'
    }[t.state];
    hero = <div className="stack-3"><span className="okmark okmark--neutral" aria-hidden="true"><Icon name="tag" /></span><h1 className="ptitle">{SD.STATE[t.state].label}</h1><p className="lead">{txt}</p></div>;
  }

  const REASONS = ['Mendadak tidak enak badan', 'Ada keperluan mendesak', 'Tidak bisa mencapai lokasi tepat waktu', 'Lainnya'];
  async function cancel() {
    const ok = await modal({
      title: 'Batalkan tiket ini?',
      text: `Slot di ${v.hospitalName} akan dibuka lagi untuk pendonor lain. Skormu tidak berubah.`,
      body: ctx => (
        <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="field__label" style={{ marginBottom: 4 }}>Alasan (opsional)</legend>
          {REASONS.map(r => (
            <label className="check" style={{ minHeight: 40, padding: '4px 0' }} key={r}>
              <input type="radio" name="reason" checked={ctx.values.reason === r} onChange={() => ctx.set('reason', r)} /><span>{r}</span>
            </label>
          ))}
        </fieldset>
      ),
      confirmLabel: 'Batalkan tiket', cancelLabel: 'Tetap datang', tone: 'danger', busyLabel: 'Membatalkan',
      onConfirm: async vals => { await donorService.cancel(t.id, vals.reason || ''); }
    });
    if (ok) reload();
    if (ok) toast('Tiket dibatalkan. Terima kasih sudah memberi kabar.', { type: 'info' });
  }
  return (
    <>
      <TopNav back={P('/riwayat')} title="Tiket" meta={t.code} />
      <main id="main" className="page">
        {hero}
        <section className="psec" aria-labelledby="st-title"><h2 className="psec__title" id="st-title">Status</h2><Steps model={model} /></section>
        <section className="psec" aria-labelledby="rs-title">
          <h2 className="psec__title" id="rs-title">{v.hospitalName}</h2>
          <div className="contact">
            <a className="contact__row" href={F.mapUrl(v.hospitalLat, v.hospitalLng)} target="_blank" rel="noopener noreferrer"><Icon name="pin" className="icon--sm" /><span>{v.hospitalAddress}<span className="contact__sub">{F.km(t.distanceKm)} dari lokasimu · buka peta</span></span><Icon name="external" className="icon--sm" /></a>
            <a className="contact__row" href={F.tel(v.hospitalPhone)}><Icon name="phone" className="icon--sm" /><span>{F.phone(v.hospitalPhone)}<span className="contact__sub">Telepon rumah sakit</span></span><Icon name="chev" className="icon--sm" /></a>
          </div>
        </section>
        {t.state === 'locked' ? <>
          <button className="btn btn--danger btn--lg btn--block" type="button" onClick={cancel}>Batalkan tiket</button>
          <p className="small" style={{ marginTop: 'calc(-1 * var(--s-3))' }}>Membatalkan tidak mengurangi skor. Yang mengurangi skor hanya tidak hadir tanpa membatalkan.</p>
        </> : <Link className="btn btn--lg btn--block" href={P()}>Kembali ke beranda</Link>}
      </main>
    </>
  );
}

/* ---- D15 Riwayat ------------------------------------------------------ */
function Scorecard({ d, style }) {
  const tone = d.trustScore >= 85 ? '' : d.trustScore >= 70 ? ' scorecard--warn' : ' scorecard--crit';
  return (
    <section className={'scorecard' + tone} aria-label="Trust Score" style={style}>
      <span className="scorecard__num">{d.trustScore}</span>
      <span><span className="scorecard__label" style={{ display: 'block' }}>{SD.trustLabel(d.trustScore)}</span>
        <span className="scorecard__rule" style={{ display: 'block' }}>Skor mulai dari 100 dan hanya turun bila tidak hadir setelah mengunci jadwal.</span></span>
    </section>
  );
}
function DateBox({ at }) {
  const dt = new Date(at);
  return <span className="item__date" aria-hidden="true"><b>{dt.getDate()}</b><span>{F.BLN[dt.getMonth()]}</span></span>;
}
function EventsList({ events }) {
  if (!events.length) return <div className="list"><Empty art="tag" title="Belum ada perubahan skor" body="Skormu masih di titik awal." /></div>;
  return (
    <ul className="list">
      {events.map(e => {
        const cls = e.delta < 0 ? 'down' : e.delta > 0 ? 'up' : 'zero';
        const reason = e.reason === 'no_show' ? e.note : e.reason === 'manual_adjust' ? `Penyesuaian admin: ${e.note}` : e.note || 'Skor awal';
        return (
          <li key={e.id}><div className="item">
            <DateBox at={e.createdAt} />
            <span className="item__body"><span className="item__title">{reason}</span><span className="item__meta">{F.dt(e.createdAt)}</span></span>
            <span className="item__side"><span className={'delta delta--' + cls}>{e.delta > 0 ? '+' : e.delta < 0 ? '−' : '±'}{Math.abs(e.delta)}</span></span>
          </div></li>
        );
      })}
    </ul>
  );
}
export function History() {
  const { me: s } = useDonor();
  const { data, error, reload } = useQuery(async () => {
    const [tickets, events] = await Promise.all([donorService.tickets(), donorService.trustEvents()]);
    return { tickets, events };
  }, [], { poll: 30000 });
  if (!s) return null;
  if (!data) return error ? <LoadError error={error} onRetry={reload} /> : <Loading />;
  const { tickets, events } = data;
  const arrived = tickets.filter(v => v.ticket.state === 'arrived').length;
  return (
    <>
      <header className="head">
        <div className="head__top"><p className="head__date">{arrived} donasi tercatat · {tickets.length} tiket</p></div>
        <h1 className="ptitle">Riwayat</h1>
      </header>
      <main id="main" style={{ paddingBottom: 'var(--s-6)' }}>
        <Scorecard d={s.donor} />
        <section aria-labelledby="h-t"><h2 className="group-label" id="h-t">Tiket</h2>
          {tickets.length ? (
            <ul className="list">
              {tickets.map(v => {
                const t = v.ticket;
                const href = (t.state === 'sent' || t.state === 'opened') ? P('/tawaran', 'id=' + t.id) : t.state === 'screened_ok' ? P('/komitmen', 'id=' + t.id) : P('/tiket', 'id=' + t.id);
                return (
                  <li key={t.id}><Link className="item" href={href}>
                    <DateBox at={t.sentAt} />
                    <span className="item__body"><span className="item__title">{v.hospitalName}</span>
                      <span className="item__meta">{v.component} · {F.btText(v.bloodType, v.rhesus)} · {t.code} · {F.date(t.sentAt)}</span></span>
                    <span className="item__side"><StateBadge state={t.state} /></span>
                  </Link></li>
                );
              })}
            </ul>
          ) : <div className="list"><Empty art="tag" title="Belum ada riwayat donasi" body="Tiket pertamamu bisa datang kapan saja." action={<Link className="btn" href={P()}>Ke beranda</Link>} /></div>}
        </section>
        <section aria-labelledby="h-s"><h2 className="group-label" id="h-s">Perubahan skor</h2><EventsList events={events} /></section>
      </main>
    </>
  );
}

/* ---- Pemilih golongan darah (D04, D16) ------------------------------- */
function BtPicker({ bt, rh, onChange }) {
  return (
    <>
      <div className="bt-grid" role="radiogroup" aria-label="Golongan darah">
        {SD.BLOOD_TYPES.map(t => <button key={t} className="bt" type="button" role="radio" aria-checked={bt === t} onClick={() => onChange(t, rh)}>{t}</button>)}
      </div>
      <div className="seg seg--block" role="radiogroup" aria-label="Rhesus" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <button className="seg__btn" type="button" role="radio" disabled={!bt} aria-checked={rh === '+'} onClick={() => onChange(bt, '+')}>Positif (+)</button>
        <button className="seg__btn" type="button" role="radio" disabled={!bt} aria-checked={rh === '-'} onClick={() => onChange(bt, '-')}>Negatif (−)</button>
      </div>
      <button className="linkbtn" type="button" aria-pressed={bt === null} onClick={() => onChange(null, null)}>Saya belum tahu golongan darah saya</button>
    </>
  );
}
/* Daftar kecamatan jarang berubah: dimuat sekali per sesi halaman. */
let districtsCache = null;
function DistrictOptions() {
  const { data } = useQuery(async () => {
    if (!districtsCache) districtsCache = await donorService.districts();
    return districtsCache;
  }, []);
  if (!data) return <option value="" disabled>Memuat kecamatan…</option>;
  return data.map(d => <option key={d[0]} value={d[0]}>{d[0]}</option>);
}

/* ---- D16 Profil ------------------------------------------------------- */
export function Profile() {
  const toast = useToast();
  const modal = useModal();
  const router = useRouter();
  const q = useSearchParams();
  const { me: s, reloadMe } = useDonor();
  const evQ = useQuery(() => donorService.trustEvents(), [s && s.donor.trustScore]);
  const [togglingNotif, setTogglingNotif] = useState(false);
  const skorRef = useRef(null);
  const [form, setForm] = useState(() => s ? { name: s.user.name, dob: s.donor.dob || '', gender: s.donor.gender, w: s.donor.weightKg || '', dist: s.donor.district || '' } : {});
  const [nameErr, setNameErr] = useState('');
  useEffect(() => {
    if (q.get('skor') && skorRef.current) setTimeout(() => skorRef.current && skorRef.current.scrollIntoView({ behavior: SD.reducedMotion() ? 'auto' : 'smooth', block: 'start' }), 80);
  }, [q]);
  if (!s) return null;
  const u = s.user, d = s.donor;
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  async function toggleNotif() {
    const on = d.notifPermission !== 'granted';
    setTogglingNotif(true);
    try {
      await donorService.updateProfile({ notifPermission: on ? 'granted' : 'later' });
      await reloadMe();
      toast(on ? 'Pemberitahuan tiket dinyalakan.' : 'Pemberitahuan dimatikan. Tiket tetap muncul di beranda.', { type: 'info' });
    } catch (e) { toast(SD.errText(e), { type: 'error' }); }
    finally { setTogglingNotif(false); }
  }
  async function editBt() {
    const ok = await modal({
      title: 'Ubah golongan darah?',
      text: 'Perubahan memengaruhi pencocokan: kamu hanya menerima tiket untuk golongan yang dipilih di sini.',
      initial: { bt: d.bloodType, rh: d.rhesus },
      body: ctx => (
        <>
          <div className="stack-3"><BtPicker bt={ctx.values.bt} rh={ctx.values.rh} onChange={(bt, rh) => { ctx.set('bt', bt); ctx.set('rh', bt ? rh : null); }} /></div>
          <p className="field__hint">Kalau ragu, pilih “belum tahu”. Kamu tidak menerima panggilan sampai golongan darah diisi.</p>
        </>
      ),
      validate: vals => vals.bt === null || !!(vals.bt && vals.rh),
      confirmLabel: 'Simpan perubahan', busyLabel: 'Menyimpan',
      onConfirm: async vals => { await donorService.updateProfile({ bloodType: vals.bt, rhesus: vals.rh }); await reloadMe(); }
    });
    if (ok) toast('Golongan darah diperbarui.');
  }
  async function logout() {
    const ok = await modal({ title: 'Keluar dari akun?', text: 'Kamu tidak menerima tiket di perangkat ini sampai masuk lagi.', confirmLabel: 'Keluar', tone: 'danger', busyLabel: 'Keluar',
      onConfirm: async () => { await donorService.logout(); } });
    if (ok) { await reloadMe(); router.push(P('/masuk')); }
  }
  return (
    <>
      <header className="head">
        <div className="head__top"><p className="head__date">{F.phone(u.phone)} · terdaftar {F.date(u.createdAt)}</p></div>
        <h1 className="ptitle">{u.name}</h1>
      </header>
      <main id="main" className="page" style={{ paddingTop: 0 }}>
        <section className="psec" aria-labelledby="p-bt">
          <div className="psec__head"><h2 className="psec__title" id="p-bt">Golongan darah</h2></div>
          <div className="pcard">
            <div className="btype">
              <span className={'btype__box' + (d.bloodType ? '' : ' btype__box--unknown')}><span>{d.bloodType ? <Bt t={d.bloodType} rh={d.rhesus} /> : 'Belum'}</span></span>
              <span className="stack-1"><b>{d.bloodType ? `Golongan ${F.btText(d.bloodType, d.rhesus)}` : 'Belum diisi'}</b>
                <span className="small">{d.bloodTypeConfirmed ? 'Dipakai untuk mencocokkan tiket darurat.' : 'Isi supaya kamu bisa menerima panggilan.'}</span></span>
            </div>
            <button className="btn" type="button" onClick={editBt}><Icon name="edit" className="icon--sm" />{d.bloodType ? 'Ubah golongan darah' : 'Isi golongan darah'}</button>
          </div>
        </section>

        <section className="psec" aria-labelledby="p-data">
          <h2 className="psec__title" id="p-data">Data diri</h2>
          <form className="pcard" noValidate onSubmit={e => e.preventDefault()}>
            <div className="field"><label className="field__label" htmlFor="pf-name">Nama lengkap</label>
              <input className="input" id="pf-name" value={form.name} autoComplete="name" aria-invalid={!!nameErr} onChange={e => set('name', e.target.value)}
                onBlur={() => setNameErr(form.name.trim().length < 3 ? 'Nama minimal 3 huruf.' : '')} />
              {nameErr && <p className="field__error">{nameErr}</p>}</div>
            <div className="field"><label className="field__label" htmlFor="pf-dob">Tanggal lahir</label><input className="input" id="pf-dob" type="date" value={form.dob} onChange={e => set('dob', e.target.value)} /></div>
            <div className="field"><span className="field__label" id="pf-g">Jenis kelamin</span>
              <div className="seg seg--block" role="radiogroup" aria-labelledby="pf-g" style={{ gridTemplateColumns: '1fr 1fr' }}>
                <button className="seg__btn" type="button" role="radio" aria-checked={form.gender === 'L'} onClick={() => set('gender', 'L')}>Laki-laki</button>
                <button className="seg__btn" type="button" role="radio" aria-checked={form.gender === 'P'} onClick={() => set('gender', 'P')}>Perempuan</button>
              </div></div>
            <div className="field"><label className="field__label" htmlFor="pf-w">Berat badan (opsional)</label><div className="suffix"><input className="input" id="pf-w" type="number" inputMode="numeric" min="30" max="200" value={form.w} onChange={e => set('w', e.target.value)} /><span>kg</span></div></div>
            <div className="field"><label className="field__label" htmlFor="pf-dist">Lokasi (kecamatan, {CITY})</label>
              <Select id="pf-dist" value={form.dist} onChange={v => set('dist', v)}><DistrictOptions /></Select>
              <p className="field__hint">Dipakai untuk menghitung jarak ke rumah sakit. Lokasi persis tidak pernah ditampilkan.</p></div>
            <BusyButton type="submit" className="btn btn--primary btn--lg" busyLabel="Menyimpan" success="Tersimpan" onClick={async () => {
              if (form.name.trim().length < 3) { setNameErr('Nama minimal 3 huruf.'); return false; }
              await donorService.updateProfile({ name: form.name, dob: form.dob || null, gender: form.gender, weightKg: +form.w || null, district: form.dist });
              await reloadMe();
              toast('Profil disimpan.');
            }}><span className="btn__label">Simpan perubahan</span></BusyButton>
          </form>
        </section>

        <section className="psec" aria-labelledby="p-n">
          <h2 className="psec__title" id="p-n">Pemberitahuan</h2>
          <div className="pcard" style={{ gap: 'var(--s-2)' }}>
            <div className="avail" style={{ padding: 0, border: 0, background: 'none' }}>
              <div className="avail__text"><span className="avail__label" id="nf-label">Pemberitahuan tiket darurat</span>
                <span className="avail__hint">Tiket datang mendadak. Kalau dimatikan, tiket tetap muncul di beranda.</span></div>
              <button className="switch" role="switch" type="button" aria-labelledby="nf-label" aria-checked={d.notifPermission === 'granted'} disabled={togglingNotif} onClick={toggleNotif}><span className="switch__track"><span className="switch__thumb" /></span></button>
            </div>
          </div>
        </section>

        <section className="psec" aria-labelledby="skor" ref={skorRef}>
          <h2 className="psec__title" id="skor">Trust Score</h2>
          <Scorecard d={d} style={{ margin: 0 }} />
          <div className="pcard faq" style={{ gap: 0, paddingBlock: 'var(--s-1)' }}>
            <details open={!!q.get('skor')}><summary>Bagaimana skor dihitung?<Icon name="chevDown" className="icon--sm" /></summary>
              <p>Semua pendonor mulai dari 100. Skor hanya turun {SD.DEFAULTS.noShowPenalty} poin bila kamu tidak hadir setelah mengunci jadwal. Melewati tawaran, membatalkan tiket, atau belum lolos praskrining tidak mengurangi skor.</p></details>
            <details><summary>Apa arti labelnya?<Icon name="chevDown" className="icon--sm" /></summary>
              <p>85 ke atas: Andal. 70–84: Cukup. Di bawah 70: Perlu pemantauan — untuk sementara kamu belum menerima panggilan baru sampai skor dipulihkan admin.</p></details>
          </div>
          <h3 className="field__label" style={{ marginTop: 'var(--s-2)' }}>Riwayat perubahan</h3>
          <div style={{ marginInline: 'calc(-1 * var(--s-5))' }}>
            {evQ.data ? <EventsList events={evQ.data} />
              : evQ.error ? <p className="small">{SD.errText(evQ.error)} <button className="linkbtn" type="button" onClick={evQ.reload}>Coba lagi</button></p>
                : <div className="list"><SkelList n={2} /></div>}
          </div>
        </section>

        <section className="psec" aria-labelledby="p-help">
          <h2 className="psec__title" id="p-help">Bantuan</h2>
          <div className="pcard faq" style={{ gap: 0, paddingBlock: 'var(--s-1)' }}>
            <details><summary>Apakah rumah sakit melihat data saya?<Icon name="chevDown" className="icon--sm" /></summary><p>Ya, petugas melihat nama, jarak, dan skormu supaya bisa menghubungi dan mencocokkan saat kamu tiba. Sebaliknya, kamu tidak pernah melihat data pasien.</p></details>
            <details><summary>Bagaimana kalau saya berhalangan?<Icon name="chevDown" className="icon--sm" /></summary><p>Batalkan dari halaman tiket. Slot dibuka untuk pendonor lain dan skormu tidak berubah.</p></details>
            <details><summary>Apakah praskrining menentukan saya boleh donor?<Icon name="chevDown" className="icon--sm" /></summary><p>Tidak. {DISCLAIMER}</p></details>
          </div>
        </section>
        <button className="btn btn--danger btn--lg" type="button" onClick={logout}><Icon name="logout" className="icon--sm" />Keluar</button>
      </main>
    </>
  );
}

/* ---- D02 Onboarding --------------------------------------------------- */
const SLIDE_ART = [
  `<svg viewBox="0 0 300 150" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><rect x="40" y="34" width="220" height="82" rx="2"/><path d="M98 34v82" stroke-dasharray="4 4"/><circle cx="98" cy="34" r="5" fill="var(--paper)"/><circle cx="98" cy="116" r="5" fill="var(--paper)"/><rect x="41" y="35" width="56" height="80" fill="var(--blood-tint)" stroke="none"/><text x="69" y="80" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="24" font-weight="700" fill="var(--blood-ink)" stroke="none">AB+</text><path d="M114 58h110M114 74h70M114 90h90"/></svg>`,
  `<svg viewBox="0 0 300 150" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="150" cy="78" r="10" fill="var(--blood)" stroke="var(--blood)"/><circle cx="150" cy="78" r="34" stroke-dasharray="3 5"/><circle cx="150" cy="78" r="62" stroke-dasharray="3 7" opacity=".7"/><circle cx="196" cy="58" r="5" fill="var(--ink)" stroke="none"/><circle cx="118" cy="100" r="5" fill="var(--ink)" stroke="none"/><circle cx="214" cy="112" r="5" fill="currentColor" stroke="none"/><circle cx="92" cy="44" r="5" fill="currentColor" stroke="none"/></svg>`,
  `<svg viewBox="0 0 300 150" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M150 132s46-23 46-57V36l-46-17-46 17v39c0 34 46 57 46 57z"/><path d="m130 74 14 14 26-28" stroke="var(--ok)" stroke-width="2.5"/><path d="M40 56h40M40 74h28M220 56h40M232 74h28"/></svg>`
];
const SLIDES = [
  ['Panggilan darah, sampai ke orang yang tepat.', 'SIAGADARAH menghubungkan rumah sakit dengan pendonor yang cocok di sekitarnya, tepat saat stok darah menipis.'],
  ['Kamu dihubungi hanya saat dibutuhkan.', 'Bila ada permintaan darurat yang cocok dengan golonganmu di sekitarmu, tiket datang ke ponselmu. Kamu bebas menerima atau melewatinya.'],
  ['Data pasien tidak pernah dibagikan.', 'Kamu hanya melihat 7 informasi yang sudah disaring: golongan, rhesus, komponen, rumah sakit, kontak, lokasi, dan tingkat urgensi.']
];
export function Onboarding() {
  const router = useRouter();
  const track = useRef(null);
  const [idx, setIdx] = useState(0);
  const go = i => track.current.scrollTo({ left: i * track.current.clientWidth, behavior: SD.reducedMotion() ? 'auto' : 'smooth' });
  return (
    <div className="ob">
      <div className="ob__top">
        <span className="brandline"><span className="brandmark" aria-hidden="true" /><span className="brandname">SIAGADARAH</span></span>
        <Link className="btn btn--quiet" href={P('/daftar')}>Lewati</Link>
      </div>
      <main id="main" className="slides" tabIndex={0} aria-label="Pengenalan" aria-roledescription="carousel" ref={track}
        onScroll={e => { const el = e.currentTarget; setIdx(Math.round(el.scrollLeft / Math.max(1, el.clientWidth))); }}
        onKeyDown={e => { if (e.key === 'ArrowRight') go(Math.min(idx + 1, 2)); if (e.key === 'ArrowLeft') go(Math.max(idx - 1, 0)); }}>
        {SLIDES.map((sl, i) => (
          <section className="slide" aria-roledescription="slide" aria-label={`${i + 1} dari 3`} key={i}>
            <div className="slide__art" dangerouslySetInnerHTML={{ __html: SLIDE_ART[i] }} />
            <h1 className="slide__title">{sl[0]}</h1>
            <p className="slide__text">{sl[1]}</p>
          </section>
        ))}
      </main>
      <div className="ob__foot">
        <div className="dots" role="tablist" aria-label="Pilih slide">
          {SLIDES.map((_, i) => <button key={i} type="button" role="tab" aria-label={`Slide ${i + 1}`} aria-current={i === idx} onClick={() => go(i)} />)}
        </div>
        <button className="btn btn--primary btn--lg btn--block" type="button" onClick={() => { if (idx >= SLIDES.length - 1) router.push(P('/daftar')); else go(idx + 1); }}>
          {idx === SLIDES.length - 1 ? 'Daftar sekarang' : 'Lanjut'}
        </button>
        <p className="small" style={{ textAlign: 'center' }}>Sudah punya akun? <Link href={P('/masuk')}>Masuk</Link></p>
      </div>
    </div>
  );
}

/* ---- D03 Registrasi --------------------------------------------------- */
export function Register() {
  const toast = useToast();
  const router = useRouter();
  const { reloadMe } = useDonor();
  const [taken, setTaken] = useState({}); // nomor → true/false hasil cek server
  const otpToken = useRef(null);
  const [f, setF] = useState({ name: '', phone: '', otp: '', pw: '' });
  const [touched, setTouched] = useState({});
  const [otpSent, setOtpSent] = useState(false);
  const [otpErr, setOtpErr] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [showPw, setShowPw] = useState(false);
  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown(c => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);
  const phoneDigits = f.phone.replace(/\D/g, '').replace(/^62/, '0');
  const phoneOk = /^08\d{8,11}$/.test(phoneDigits);
  // Cek nomor terdaftar ke server, ditunda 400 ms setelah berhenti mengetik.
  useEffect(() => {
    if (!phoneOk || phoneDigits in taken) return;
    const tm = setTimeout(() => {
      donorService.phoneAvailable(phoneDigits)
        .then(av => setTaken(x => ({ ...x, [phoneDigits]: !av })))
        .catch(() => { /* biarkan server menolak saat daftar */ });
    }, 400);
    return () => clearTimeout(tm);
  }, [phoneDigits, phoneOk, taken]);
  const errs = {
    name: f.name.trim().length >= 3 ? '' : 'Nama minimal 3 huruf.',
    phone: !phoneOk ? 'Gunakan nomor HP Indonesia, mis. 0812 3456 7890.' : taken[phoneDigits] ? 'Nomor ini sudah terdaftar. Silakan masuk.' : '',
    otp: otpErr || (!otpSent ? 'Kirim kode verifikasi dulu.' : /^\d{4}$/.test(f.otp.trim()) ? '' : 'Masukkan 4 digit kode.'),
    pw: f.pw.length >= 8 ? '' : 'Kata sandi minimal 8 karakter.'
  };
  const bad = Object.values(errs).some(Boolean);
  const set = (k, v) => { setF(x => ({ ...x, [k]: v })); if (k === 'otp' || k === 'phone') { setOtpErr(''); otpToken.current = null; } };
  const blur = k => setTouched(t => ({ ...t, [k]: true }));
  const Err = ({ k }) => touched[k] && errs[k] ? <p className="field__error">{errs[k]}</p> : null;
  return (
    <>
      <TopNav back={P('/onboarding')} title="Daftar sebagai pendonor" meta="1 dari 3" />
      <main id="main" className="page">
        <p className="lead">Cukup nama, nomor HP, dan kata sandi. Data kesehatan diisi di langkah berikutnya.</p>
        <form className="form" noValidate onSubmit={e => e.preventDefault()}>
          <div className="field"><label className="field__label" htmlFor="rg-name">Nama lengkap</label>
            <input className="input" id="rg-name" autoComplete="name" placeholder="Sesuai KTP" value={f.name} aria-invalid={!!(touched.name && errs.name)} onChange={e => set('name', e.target.value)} onBlur={() => blur('name')} /><Err k="name" /></div>
          <div className="field"><label className="field__label" htmlFor="rg-phone">Nomor HP</label>
            <div className="inline">
              <input className="input" id="rg-phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="08xx xxxx xxxx" value={f.phone} aria-invalid={!!(touched.phone && errs.phone)} onChange={e => set('phone', e.target.value)} onBlur={() => blur('phone')} />
              <BusyButton className="btn" style={{ minHeight: 44 }} disabled={!!errs.phone || cooldown > 0} busyLabel="Mengirim" onClick={async () => {
                const code = await donorService.requestOtp(phoneDigits);
                setOtpSent(true); setCooldown(30);
                if (code) toast(`Kode verifikasi: ${code}`, { type: 'info', title: 'Mode demo — SMS tidak dikirim', timeout: 7000 });
                else toast('Kode verifikasi dikirim lewat SMS.', { type: 'info' });
                setTimeout(() => { const el = document.getElementById('rg-otp'); if (el) el.focus(); }, 50);
              }}>{cooldown > 0 ? `Kirim ulang ${cooldown}` : otpSent ? 'Kirim ulang' : 'Kirim kode'}</BusyButton>
            </div>
            <p className="field__hint">Kode verifikasi dikirim lewat SMS.</p><Err k="phone" /></div>
          {otpSent && <div className="field"><label className="field__label" htmlFor="rg-otp">Kode verifikasi</label>
            <input className="input num" id="rg-otp" inputMode="numeric" autoComplete="one-time-code" maxLength={4} placeholder="4 digit" style={{ letterSpacing: '0.3em', fontWeight: 700 }}
              value={f.otp} aria-invalid={!!(touched.otp && errs.otp)} onChange={e => set('otp', e.target.value)} onBlur={() => blur('otp')} /><Err k="otp" /></div>}
          <div className="field"><label className="field__label" htmlFor="rg-pw">Kata sandi</label>
            <div className="pwwrap"><input className="input" id="rg-pw" type={showPw ? 'text' : 'password'} autoComplete="new-password" placeholder="Minimal 8 karakter" value={f.pw} aria-invalid={!!(touched.pw && errs.pw)} onChange={e => set('pw', e.target.value)} onBlur={() => blur('pw')} />
              <button className="iconbtn" type="button" aria-label={showPw ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'} onClick={() => setShowPw(x => !x)}><Icon name="eye" className="icon--sm" /></button></div><Err k="pw" /></div>
          <BusyButton type="submit" className="btn btn--primary btn--lg btn--block" disabled={bad} busyLabel="Memverifikasi" min={600} onClick={async () => {
            if (!otpToken.current) otpToken.current = await donorService.verifyOtp(phoneDigits, f.otp.trim());
            if (!otpToken.current) { setOtpErr('Kode tidak cocok. Periksa lagi atau kirim ulang.'); setTouched(t => ({ ...t, otp: true })); return false; }
            try {
              await donorService.register({ name: f.name.trim(), phone: phoneDigits, password: f.pw, otpToken: otpToken.current });
            } catch (e) {
              // Tampilkan error validasi Laravel (422) di field yang sesuai.
              if (e.errors && e.errors.phone) { setTaken(x => ({ ...x, [phoneDigits]: true })); setTouched(t => ({ ...t, phone: true })); return false; }
              throw e;
            }
            await reloadMe();
            toast('Akun dibuat. Lengkapi profilmu.');
            router.push(P('/profil-awal'));
          }}><span className="btn__label">Daftar</span></BusyButton>
          <p className="small" style={{ textAlign: 'center' }}>Sudah punya akun? <Link href={P('/masuk')}>Masuk</Link></p>
        </form>
      </main>
    </>
  );
}

/* ---- D04 Profil awal -------------------------------------------------- */
export function Setup() {
  const toast = useToast();
  const router = useRouter();
  const { me: s, reloadMe } = useDonor();
  const [st, setSt] = useState({ bt: undefined, rh: null, g: null, dob: '', w: '', dist: '', avail: true });
  const [touched, setTouched] = useState({});
  if (!s) return null;
  const today = new Date(SD.now()), y = today.getFullYear();
  const isoD = d => d.toISOString().slice(0, 10);
  const maxDob = isoD(new Date(y - 17, today.getMonth(), today.getDate()));
  const minDob = isoD(new Date(y - 65, today.getMonth(), today.getDate()));
  const age = v => { if (!v) return null; const b = new Date(v); let a = y - b.getFullYear(); const m = today.getMonth() - b.getMonth(); if (m < 0 || (m === 0 && today.getDate() < b.getDate())) a--; return a; };
  const a = age(st.dob);
  const errs = {
    bt: st.bt === undefined ? 'Pilih golongan darah, atau “belum tahu”.' : st.bt && !st.rh ? 'Pilih rhesus.' : '',
    dob: a == null ? 'Isi tanggal lahir.' : a < 17 || a > 65 ? 'Usia pendonor 17–65 tahun.' : '',
    g: st.g ? '' : 'Pilih jenis kelamin.',
    dist: st.dist ? '' : 'Pilih kecamatan.'
  };
  const bad = Object.values(errs).some(Boolean);
  const set = (k, v) => { setSt(x => ({ ...x, [k]: v })); setTouched(t => ({ ...t, [k === 'rh' ? 'bt' : k]: true })); };
  const Err = ({ k }) => touched[k] && errs[k] ? <p className="field__error">{errs[k]}</p> : null;
  return (
    <>
      <TopNav title="Profil pendonor" meta="2 dari 3" />
      <main id="main" className="page">
        <p className="lead">Halo, {firstName(s.user.name)}. Data ini dipakai untuk mencocokkan tiket darurat denganmu.</p>
        <form className="form" noValidate onSubmit={e => e.preventDefault()}>
          <fieldset className="field" style={{ border: 0, padding: 0, margin: 0, gap: 'var(--s-3)' }}>
            <legend className="field__label" style={{ marginBottom: 6 }}>Golongan darah</legend>
            <BtPicker bt={st.bt} rh={st.rh} onChange={(bt, rh) => { setSt(x => ({ ...x, bt, rh: bt ? rh : null })); setTouched(t => ({ ...t, bt: true })); }} />
            {st.bt === null && <p className="notice" style={{ margin: 0 }}><Icon name="info" className="icon--sm" /><span>Kamu baru bisa menerima panggilan setelah golongan darah diisi. Kamu bisa mengisinya nanti di Profil.</span></p>}
            <Err k="bt" />
          </fieldset>
          <div className="field"><label className="field__label" htmlFor="su-dob">Tanggal lahir</label>
            <input className="input" id="su-dob" type="date" min={minDob} max={maxDob} value={st.dob} aria-invalid={!!(touched.dob && errs.dob)} onChange={e => set('dob', e.target.value)} />
            <p className="field__hint">Usia pendonor 17–65 tahun.</p><Err k="dob" /></div>
          <div className="field"><span className="field__label" id="su-g">Jenis kelamin</span>
            <div className="seg seg--block" role="radiogroup" aria-labelledby="su-g" style={{ gridTemplateColumns: '1fr 1fr' }}>
              <button className="seg__btn" type="button" role="radio" aria-checked={st.g === 'L'} onClick={() => set('g', 'L')}>Laki-laki</button>
              <button className="seg__btn" type="button" role="radio" aria-checked={st.g === 'P'} onClick={() => set('g', 'P')}>Perempuan</button>
            </div><Err k="g" /></div>
          <div className="field"><label className="field__label" htmlFor="su-w">Berat badan (opsional)</label>
            <div className="suffix"><input className="input" id="su-w" type="number" inputMode="numeric" min="30" max="200" placeholder="mis. 55" value={st.w} onChange={e => setSt(x => ({ ...x, w: e.target.value }))} /><span>kg</span></div>
            <p className="field__hint">Minimal 45 kg untuk mendonor. Petugas tetap menimbang ulang di lokasi.</p></div>
          <div className="field"><label className="field__label" htmlFor="su-dist">Lokasi (kecamatan, {CITY})</label>
            <Select id="su-dist" value={st.dist} onChange={v => set('dist', v)}><option value="">Pilih kecamatan</option><DistrictOptions /></Select>
            <BusyButton className="btn" style={{ width: 'fit-content' }} busyLabel="Mencari lokasi" onClick={async () => {
              await SD.wait(700); set('dist', 'Coblong'); toast('Lokasi terdeteksi: Kec. Coblong (simulasi GPS).', { type: 'info' });
            }}><Icon name="target" className="icon--sm" /><span className="btn__label">Pakai lokasi saya</span></BusyButton>
            <Err k="dist" /></div>
          <div className="avail" style={{ padding: 'var(--s-3) var(--s-4)', border: '1px solid var(--line)', borderRadius: 'var(--r-2)' }}>
            <div className="avail__text"><span className="avail__label" id="su-av">Siap mendonor</span><span className="avail__hint">Bisa dimatikan kapan saja dari beranda.</span></div>
            <button className="switch" role="switch" type="button" aria-checked={st.avail} aria-labelledby="su-av" onClick={() => setSt(x => ({ ...x, avail: !x.avail }))}><span className="switch__track"><span className="switch__thumb" /></span></button>
          </div>
          <div className="stat-strip" aria-label="Pratinjau skor"><div><b>100</b><span>Trust Score awalmu</span></div><div><b>Andal</b><span>Turun hanya jika tidak hadir</span></div></div>
          <BusyButton type="submit" className="btn btn--primary btn--lg btn--block" disabled={bad} busyLabel="Menyimpan" onClick={async () => {
            await donorService.completeProfile({ bloodType: st.bt, rhesus: st.rh, dob: st.dob, gender: st.g, weightKg: +st.w || null, district: st.dist, isAvailable: st.avail });
            await reloadMe();
            router.push(P('/izin-notifikasi'));
          }}><span className="btn__label">Simpan &amp; lanjut</span></BusyButton>
        </form>
      </main>
    </>
  );
}

/* ---- D05 Izin notifikasi ---------------------------------------------- */
export function NotifPermission() {
  const toast = useToast();
  const router = useRouter();
  const { me: s, reloadMe } = useDonor();
  if (!s) return null;
  const choose = async perm => {
    await donorService.setOnboarding('finish', { notifPermission: perm });
    await reloadMe();
    if (perm === 'granted') toast('Pemberitahuan diizinkan.');
    router.push(P('/selesai'));
  };
  return (
    <>
      <TopNav title="Pemberitahuan" meta="3 dari 3" />
      <main id="main" className="page" style={{ paddingTop: 'var(--s-10)' }}>
        <div className="slide__art" style={{ color: 'var(--ink-3)' }}><Art name="bell" scale={2} /></div>
        <h1 className="ptitle">Izinkan pemberitahuan?</h1>
        <p className="lead">Tiket darurat datang mendadak — izinkan pemberitahuan supaya tidak terlewat.</p>
        <p className="small">Kami hanya mengirim tiket yang cocok dengan golonganmu dan perubahan status tiketmu. Bisa diubah kapan saja di Profil.</p>
        <div className="stack-2" style={{ marginTop: 'var(--s-4)' }}>
          <BusyButton className="btn btn--primary btn--lg btn--block" busyLabel="Meminta izin" onClick={async () => {
            // TODO backend: minta Notification.requestPermission() + daftarkan PushSubscription (API.md §3.2).
            await choose('granted');
          }}><span className="btn__label">Izinkan</span></BusyButton>
          <BusyButton className="btn btn--quiet btn--lg btn--block" busyLabel="Menyimpan" onClick={() => choose('later')}><span className="btn__label">Nanti</span></BusyButton>
        </div>
      </main>
    </>
  );
}

/* ---- D06 Selesai onboarding ------------------------------------------- */
export function Done() {
  const router = useRouter();
  const { me: s, reloadMe } = useDonor();
  if (!s) return null;
  const d = s.donor;
  return (
    <main id="main" className="page" style={{ paddingTop: 'var(--s-10)' }}>
      <span className="okmark okmark--pop" aria-hidden="true"><Icon name="check" /></span>
      <h1 className="voice">Selamat bergabung, {firstName(s.user.name)}.</h1>
      <article className="docket">
        <div className="docket__stub" aria-hidden="true"><span className="docket__type">{d.bloodType ? <Bt t={d.bloodType} rh={d.rhesus} /> : '?'}</span><span className="docket__comp">{d.bloodType ? 'GOL.' : 'BELUM'}</span></div>
        <div className="docket__body">
          <div><p className="docket__kicker">Profil pendonor</p><h2 className="docket__title">{s.user.name}</h2>
            <p className="docket__sub">{d.bloodType ? `Golongan ${F.btText(d.bloodType, d.rhesus)}` : 'Golongan darah belum diisi'} · Kec. {d.district || '-'}, {CITY}</p></div>
          <div className="docket__foot"><span className={`badge badge--${d.isAvailable ? 'ok' : 'muted'}`}><span className="badge__dot" />{d.isAvailable ? 'Siap menerima panggilan' : 'Belum menerima panggilan'}</span></div>
        </div>
      </article>
      <div className="stat-strip"><div><b>100</b><span>Trust Score awal</span></div><div><b>−{SD.DEFAULTS.noShowPenalty}</b><span>hanya jika tidak hadir</span></div></div>
      <p className="lead">Skormu mulai dari 100 dan hanya turun bila tidak hadir setelah mengunci jadwal. Melewati tawaran atau membatalkan tiket tidak mengurangi skor.</p>
      <BusyButton className="btn btn--primary btn--lg btn--block" busyLabel="Menyiapkan" onClick={async () => {
        await donorService.setOnboarding('done'); await reloadMe(); router.push(P());
      }}><span className="btn__label">Mulai</span></BusyButton>
    </main>
  );
}

/* ---- D07 Masuk -------------------------------------------------------- */
export function Login() {
  const router = useRouter();
  const { reloadMe } = useDonor();
  const [demo] = useState(() => donorService.demoAccount());
  const [ph, setPh] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [showPw, setShowPw] = useState(false);
  return (
    <main id="main" className="page" style={{ paddingTop: 'var(--s-8)' }}>
      <a className="brandline" href="/" style={{ textDecoration: 'none', width: 'fit-content' }}><span className="brandmark" aria-hidden="true" /><span className="brandname">SIAGADARAH</span></a>
      <div className="stack-2"><h1 className="ptitle">Masuk</h1><p className="lead">Untuk menerima dan menjawab tiket darurat di sekitarmu.</p></div>
      <form className="form" noValidate onSubmit={e => e.preventDefault()}>
        <div className="field"><label className="field__label" htmlFor="lg-phone">Nomor HP</label>
          <input className="input" id="lg-phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="08xx xxxx xxxx" value={ph} aria-invalid={!!err} onChange={e => setPh(e.target.value)} /></div>
        <div className="field"><label className="field__label" htmlFor="lg-pw">Kata sandi</label>
          <div className="pwwrap"><input className="input" id="lg-pw" type={showPw ? 'text' : 'password'} autoComplete="current-password" value={pw} aria-invalid={!!err} onChange={e => setPw(e.target.value)} />
            <button className="iconbtn" type="button" aria-label={showPw ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'} onClick={() => setShowPw(x => !x)}><Icon name="eye" className="icon--sm" /></button></div>
          {err && <p className="field__error" role="alert">{err}</p>}</div>
        <BusyButton type="submit" className="btn btn--primary btn--lg btn--block" busyLabel="Masuk" min={450} onClick={async () => {
          setErr('');
          if (!ph.trim() || !pw) { setErr('Isi nomor HP dan kata sandi.'); return false; }
          try { await donorService.login(ph, pw); }
          catch (x) { if (x.status === 0 || x.status >= 500) throw x; setErr(SD.errText(x)); return false; }
          await reloadMe();
          router.push(P());
        }}><span className="btn__label">Masuk</span></BusyButton>
      </form>
      <p className="small" style={{ textAlign: 'center' }}>Belum punya akun? <Link href={P('/onboarding')}>Daftar sebagai pendonor</Link></p>
      {demo && <div className="hintbox"><span>Akun demo: <b>{F.phone(demo.phone)}</b> · sandi <b>donor123</b></span>
        <button className="btn" type="button" style={{ width: 'fit-content', minHeight: 36 }} onClick={() => { setPh(F.phone(demo.phone)); setPw('donor123'); }}>Isi otomatis</button></div>}
      <p className="small" style={{ textAlign: 'center' }}><a href="/rs/masuk/">Masuk sebagai petugas RS / UTD</a></p>
    </main>
  );
}
