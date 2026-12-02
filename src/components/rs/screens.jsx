'use client';
/* Layar RS / UTD H01–H09. Dashboard (H02) mengikuti shell-hospital.html apa adanya. */
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { SD, F, useNow, Icon, Bt, BtKey, Empty, Rel, Cd, BusyButton, UrgBadge, StateBadge, Units, Select, SkelList } from '../kit';
import { useModal, useToast } from '../providers';
import { R, Topbar, usePwa, useRs } from './shell';
import { useQuery } from '@/lib/useQuery';
import { rsService, USE_BACKEND } from '@/lib/services/rs';

/* Pola semua layar: data dari rsService lewat useQuery → <Loading /> saat memuat,
   <LoadError /> saat gagal, lalu isinya. */
const LIVE = 5000; // polling layar yang berubah cepat (ms)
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

const D = SD.DEFAULTS;
const SEG_ORDER = ['sent', 'opened', 'screened_ok', 'locked', 'arrived', 'screened_failed', 'no_show', 'expired', 'cancelled'];
const SEG_LABEL = { sent: 'Terkirim', opened: 'Dibuka', screened_ok: 'Lolos skrining', locked: 'Terkunci', arrived: 'Tiba', screened_failed: 'Tidak lolos', no_show: 'Tidak hadir', expired: 'Kedaluwarsa', cancelled: 'Ditutup' };
const label = r => `${r.component} ${F.btText(r.bloodType, r.rhesus)}`;

const Comp = ({ c }) => <span className="comp"><span className="comp__code">{c}</span><span className="comp__name">{SD.COMPONENTS[c].name}</span></span>;
const Rh = ({ t, rh }) => <span className="rh"><Bt t={t} rh={rh} /></span>;
function ReqStatus({ v }) {
  const r = v.req;
  const map = {
    running: ['normal', 'Berjalan'], waiting: ['normal', 'Menunggu gelombang'], attention: ['mendesak', 'Butuh perhatian'],
    locked_full: ['ok', 'Menunggu kedatangan'], fulfilled: ['ok', 'Terpenuhi'],
    cancelled: ['muted', r.cancelReason && r.cancelReason.startsWith('Ditutup') ? 'Tidak terpenuhi' : 'Dibatalkan']
  };
  const [cls, txt] = map[v.uiStatus] || ['muted', v.uiStatus];
  return <span className={`badge badge--${cls}`}><span className="badge__dot" />{txt}</span>;
}
function WaveCell({ v }) {
  if (v.req.summary) return <>Gel. {v.req.summary.waves} · selesai</>;
  const w = v.lastWave;
  if (!w) return <>—</>;
  return w.running ? <>Gel. {w.wave.number} · sisa <Cd deadline={w.endsAt} /></> : <>Gel. {w.wave.number} · selesai</>;
}
function rowClass(v) {
  if (v.req.status !== 'matching') return '';
  if (v.uiStatus === 'attention') return 'row-attn';
  if (v.req.urgencyLevel === 'kritis' && v.stats.locked < v.req.donorsNeeded) return 'row-crit';
  return '';
}
function ReqTable({ rows, created }) {
  return (
    <div className="table-scroll"><table className="data">
      <thead><tr>
        {created && <th scope="col">Dibuat</th>}
        <th scope="col">Komponen</th><th scope="col">Gol./Rh</th><th scope="col">Urgensi</th>
        <th scope="col">Terkunci</th><th scope="col">Gelombang</th><th scope="col">Status</th>
        <th scope="col"><span className="visually-hidden">Aksi</span></th>
      </tr></thead>
      <tbody>{rows.map(v => {
        const r = v.req;
        return (
          <tr className={rowClass(v)} key={r.id}>
            {created && <td className="cell-muted">{F.time(r.createdAt)}<span className="cell-sub">{F.dateShort(r.createdAt)}</span></td>}
            <td><Comp c={r.component} /></td>
            <td><Rh t={r.bloodType} rh={r.rhesus} /></td>
            <td><UrgBadge level={r.urgencyLevel} /></td>
            <td><Units id={r.id} locked={v.stats.locked} needed={r.donorsNeeded} /></td>
            <td className="cell-muted"><WaveCell v={v} /></td>
            <td><ReqStatus v={v} /></td>
            <td><Link className="btn btn-row" href={R('/permintaan/detail', 'id=' + r.id)}>{r.status !== 'matching' ? 'Lihat' : 'Buka'}</Link></td>
          </tr>
        );
      })}</tbody>
    </table></div>
  );
}
function Wavebar({ tickets }) {
  const sorted = tickets.slice().sort((a, b) => SEG_ORDER.indexOf(a.state) - SEG_ORDER.indexOf(b.state));
  const c = {};
  tickets.forEach(t => { c[t.state] = (c[t.state] || 0) + 1; });
  const aria = `Dari ${tickets.length} tiket: ` + SEG_ORDER.filter(s => c[s]).map(s => `${c[s]} ${SEG_LABEL[s].toLowerCase()}`).join(', ');
  return (
    <>
      <div className="wavebar" role="img" aria-label={aria}>
        {sorted.length ? sorted.map(t => <span key={t.id} className={`wavebar__seg wavebar__seg--${SD.STATE[t.state].seg}`} />) : <span className="wavebar__seg" />}
      </div>
      <div className="legend" style={{ marginTop: 12 }}>
        {SEG_ORDER.filter(s => c[s]).map(s => (
          <span className="legend__item" key={s}><span className="legend__swatch" style={{ background: `var(--state-${SD.STATE[s].seg})` }} />{SEG_LABEL[s]} <span className="legend__count">{c[s]}</span></span>
        ))}
      </div>
    </>
  );
}
function Funnel({ tickets }) {
  const opened = tickets.filter(t => t.openedAt).length;
  const screened = tickets.filter(t => t.screenedAt && t.state !== 'screened_failed').length;
  const locked = tickets.filter(t => t.lockedAt).length;
  return <><b>{tickets.length}</b> terkirim · <b>{opened}</b> dibuka · <b>{screened}</b> lolos skrining · <b>{locked}</b> terkunci</>;
}
const NewBtn = () => <Link className="btn btn--primary" href={R('/permintaan/baru', 'baru=1')}><Icon name="plus" className="icon--sm" />Buat permintaan</Link>;
/* Jam pengambilan data terakhir; berubah setiap kali data diperbarui. */
function Updated({ data }) {
  const [t, setT] = useState(() => SD.now());
  useEffect(() => { setT(SD.now()); }, [data]);
  return <span className="clock"><Icon name="clock" className="icon--sm" />Diperbarui {F.time(t)}</span>;
}

/* ---- Modal tindakan tiket (dipakai beberapa layar) ------------------- */
/* Menerima objek tiket (RsTicketView) dan callback setelah berhasil. */
function useTicketActions(onDone) {
  const modal = useModal();
  const toast = useToast();
  async function arrive(t) {
    const ok = await modal({
      title: 'Konfirmasi kedatangan',
      text: 'Cocokkan nama dan kode tiket dengan pendonor di depanmu sebelum menandai tiba.',
      body: ctx => (
        <>
          <dl className="kv" style={{ border: '1px solid var(--line)', borderRadius: 'var(--r-1)', padding: '0 var(--s-4)' }}>
            <div className="kv__row"><dt>Pendonor</dt><dd>{t.donorName}</dd></div>
            <div className="kv__row"><dt>Kode tiket</dt><dd style={{ fontSize: 'var(--fs-lg)', letterSpacing: '0.05em' }}>{t.code}</dd></div>
            <div className="kv__row"><dt>Telepon</dt><dd>{F.phone(t.donorPhone)}</dd></div>
            <div className="kv__row"><dt>Terkunci</dt><dd>{F.time(t.lockedAt)} · batas {F.time(t.arrivalDeadline)}</dd></div>
          </dl>
          <label className="check"><input type="checkbox" checked={!!ctx.values.ok} onChange={e => ctx.set('ok', e.target.checked)} /><span>Nama dan kode tiket sudah dicocokkan langsung dengan pendonor.</span></label>
          <p className="field__hint">Hasil pemeriksaan medis dicatat di sistem rumah sakit; di sini cukup sampai “tiba”.</p>
        </>
      ),
      validate: v => !!v.ok,
      confirmLabel: 'Tandai Tiba', busyLabel: 'Menyimpan',
      onConfirm: async () => { await rsService.markArrived(t.id); }
    });
    if (ok) { toast(`${t.donorName} ditandai tiba.`, { title: 'Kedatangan tercatat' }); if (onDone) onDone(); }
  }
  async function noShow(t) {
    const REASONS = ['Tidak datang sampai batas waktu', 'Tidak bisa dihubungi', 'Menyatakan tidak datang tanpa membatalkan'];
    const ok = await modal({
      title: 'Tandai tidak hadir?',
      text: `Trust Score ${t.donorName} turun ${D.noShowPenalty} poin dan ia menerima pemberitahuan. Slot dibuka lagi untuk gelombang berikutnya.`,
      initial: { reason: REASONS[0] },
      body: ctx => (
        <div className="field"><label className="field__label" htmlFor="ns-reason">Catatan</label>
          <Select id="ns-reason" value={ctx.values.reason} onChange={v => ctx.set('reason', v)}>{REASONS.map(r => <option key={r}>{r}</option>)}</Select></div>
      ),
      confirmLabel: 'Tandai Tidak Hadir', tone: 'danger', busyLabel: 'Menyimpan',
      onConfirm: async v => { await rsService.markNoShow(t.id, v.reason); }
    });
    if (ok) { toast(`${t.donorName} ditandai tidak hadir. Skor turun ${D.noShowPenalty} poin.`, { type: 'info' }); if (onDone) onDone(); }
  }
  return { arrive, noShow };
}

/* ---- H02 Dashboard ---------------------------------------------------- */
function BackendDashboard({ response }) {
  const rows = response.data;
  const total = response.meta && Number.isFinite(response.meta.total) ? response.meta.total : null;
  function count(key) {
    if (!rows.length) return 0;
    if (rows.some(row => !Number.isFinite(row.counts && row.counts[key]))) return null;
    return rows.reduce((sum, row) => sum + row.counts[key], 0);
  }
  const active = rows.filter(row => row.status === 'active').length;
  const enRoute = count('otw');
  const arrived = count('arrived');
  return (
    <>
      <Topbar title="Dashboard" actions={<><Updated data={response} /><NewBtn /></>} />
      <main className="content" id="main">
        <section className="stats" aria-label="Ringkasan permintaan dari API">
          <div className="stat"><p className="stat__label">Permintaan aktif di halaman</p><p className="stat__value num">{active}</p>
            <p className="stat__sub">{rows.length} permintaan dimuat{total === null ? '' : ` dari ${total} total`}</p></div>
          <div className="stat"><p className="stat__label">Pendonor dalam perjalanan</p><p className="stat__value num">{enRoute === null ? '—' : enRoute}</p>
            <p className="stat__sub">{enRoute === null ? 'Jumlah tidak tersedia dari API' : 'Di permintaan pada halaman ini'}</p></div>
          <div className="stat"><p className="stat__label">Pendonor tiba</p><p className="stat__value num">{arrived === null ? '—' : arrived}</p>
            <p className="stat__sub">{arrived === null ? 'Jumlah tidak tersedia dari API' : 'Di permintaan pada halaman ini'}</p></div>
        </section>
        <section className="panel" aria-labelledby="req-title">
          <div className="panel__head">
            <div><h2 className="panel__title" id="req-title">Permintaan darah</h2>
              <p className="panel__meta">Menampilkan data yang dikirim endpoint nakes; informasi stok dan gelombang tidak tersedia di respons ini.</p></div>
          </div>
          {rows.length ? (
            <div className="table-scroll"><table className="data">
              <thead><tr><th scope="col">Dibuat</th><th scope="col">Golongan darah</th><th scope="col">Unit</th><th scope="col">Status</th><th scope="col">OTW / tiba</th><th scope="col">Lokasi</th></tr></thead>
              <tbody>{rows.map(row => (
                <tr key={row.id}>
                  <td className="cell-muted">{row.created_at ? F.dateShort(row.created_at) : '—'}</td>
                  <td className="cell-strong">{[row.blood_type, row.rhesus].filter(Boolean).join(' · ') || '—'}</td>
                  <td className="num">{Number.isFinite(row.requested_units) ? row.requested_units : '—'}</td>
                  <td>{row.status === 'active' ? 'Aktif' : (row.status || '—')}</td>
                  <td className="num">{row.counts && Number.isFinite(row.counts.otw) && Number.isFinite(row.counts.arrived) ? `${row.counts.otw} / ${row.counts.arrived}` : '—'}</td>
                  <td>{row.hospital_location?.text || 'Lokasi tidak dikirim'}</td>
                </tr>
              ))}</tbody>
            </table></div>
          ) : <Empty art="table" title="Belum ada permintaan dari API" body="Belum ada data permintaan yang dikirim untuk akun ini." />}
        </section>
        <p className="footnote">Koleksi API belum mendokumentasikan field RS/UTD atau staf pada respons sesi; profil hanya ditampilkan jika server mengirimkannya.</p>
      </main>
    </>
  );
}

export function Dashboard() {
  const { me: s } = useRs();
  const { data: d, error, reload } = useQuery(() => rsService.dashboard(), [], { poll: LIVE });
  if (!s) return null;
  if (!d) return error ? <LoadError title="Dashboard" error={error} onRetry={reload} /> : <Loading title="Dashboard" />;
  if (USE_BACKEND) return <BackendDashboard response={d} />;
  const crit = d.open.filter(v => v.req.urgencyLevel === 'kritis' && v.stats.locked < v.req.donorsNeeded)[0];
  const nCrit = d.open.filter(v => v.req.urgencyLevel === 'kritis').length;
  const lowComps = [...new Set(d.low.map(l => l.component))];
  const focus = d.running.slice().sort((a, b) => SD.URGENCY[a.req.urgencyLevel].rank - SD.URGENCY[b.req.urgencyLevel].rank)[0] || d.open.find(v => v.lastWave) || null;
  let alertText = null;
  if (crit) {
    const w = crit.lastWave;
    alertText = w && w.running
      ? <>Gelombang {w.wave.number} berjalan, sisa window respons <Cd deadline={w.endsAt} />. Bila belum terpenuhi, gelombang {w.wave.number + 1} dapat dikirim dengan radius lebih luas.</>
      : crit.uiStatus === 'attention' ? <>{crit.waves.length} gelombang sudah dikirim. Kirim gelombang manual atau tinjau urgensi.</>
        : <>Window gelombang {w ? w.wave.number : 1} sudah berakhir. Kirim gelombang berikutnya untuk memperluas radius.</>;
  }
  const fw = focus && focus.lastWave;
  const short = focus ? Math.max(0, focus.req.donorsNeeded - focus.stats.locked) : 0;
  return (
    <>
      <Topbar title="Dashboard" actions={<><Updated data={d} /><NewBtn /></>} />
      <main className="content" id="main">
        {crit && (
          <div className="alert" role="status">
            <Icon name="alert" className="alert__icon" />
            <div className="alert__body"><p className="alert__title">{label(crit.req)} masih kurang {crit.req.donorsNeeded - crit.stats.locked} unit</p><p className="alert__text">{alertText}</p></div>
            <Link className="btn btn--danger alert__action" href={R('/permintaan/detail', 'id=' + crit.req.id)}>Buka permintaan<Icon name="chev" className="icon--sm" /></Link>
          </div>
        )}
        <section className="stats" aria-label="Ringkasan hari ini">
          <div className="stat"><p className="stat__label">Permintaan aktif</p><p className="stat__value num">{d.open.length}</p>
            <p className={'stat__sub' + (nCrit ? ' stat__sub--crit' : '')}>{nCrit ? `${nCrit} berstatus kritis` : 'Tidak ada yang kritis'}</p></div>
          <div className="stat"><p className="stat__label">Gelombang berjalan</p><p className="stat__value num">{d.running.length}</p>
            <p className="stat__sub">{d.nearestEnd ? <>Window terdekat sisa <Cd deadline={d.nearestEnd} /></> : 'Tidak ada window berjalan'}</p></div>
          <div className="stat"><p className="stat__label">Pendonor tiba hari ini</p><p className="stat__value num">{d.arrivedToday}</p>
            <p className="stat__sub">{d.waitingArrival} menunggu konfirmasi</p></div>
          <div className="stat"><p className="stat__label">Stok di bawah ambang</p><p className="stat__value num">{d.low.length}</p>
            <p className={'stat__sub' + (d.low.length ? ' stat__sub--warn' : '')}>{d.low.length ? lowComps.join(', ') : 'Semua di atas ambang'}</p></div>
        </section>
        <section className="panel" aria-labelledby="req-title">
          <div className="panel__head">
            <div><h2 className="panel__title" id="req-title">Permintaan aktif</h2><p className="panel__meta">Diurutkan dari urgensi tertinggi · {d.active.length} permintaan</p></div>
            <Link className="panel__link" href={R('/permintaan')}>Semua permintaan</Link>
          </div>
          {d.active.length ? <ReqTable rows={d.active} /> : <Empty art="table" title="Tidak ada permintaan aktif" body="Buat permintaan baru bila ada kebutuhan." action={<NewBtn />} />}
        </section>
        <div className="split">
          <section className="panel" aria-labelledby="wave-title">
            <div className="panel__head"><h2 className="panel__title" id="wave-title">Gelombang terakhir</h2>
              {focus && <Link className="panel__link" href={R('/permintaan/detail', 'id=' + focus.req.id)}>Detail permintaan</Link>}</div>
            {fw ? (
              <div className="panel__body wave">
                <div className="wave__head">
                  <div><p className="wave__title">Gelombang {fw.wave.number} — {label(focus.req)}</p>
                    <p className="wave__meta">Dikirim {F.time(fw.wave.dispatchedAt)} · radius {fw.wave.radiusKm} km · {fw.wave.ticketCount} tiket</p></div>
                  {fw.running ? <span className="badge badge--normal"><span className="badge__dot" />Berjalan</span> : <span className="badge badge--muted"><span className="badge__dot" />Window selesai</span>}
                </div>
                <div><Wavebar tickets={fw.tickets} /></div>
                <div className="wave__foot">
                  <span>Window respons berakhir <strong>{F.time(fw.endsAt)}</strong></span>
                  <span>{short ? <>Kurang <strong>{short} unit</strong> untuk memenuhi</> : <strong>Slot terpenuhi</strong>}</span>
                </div>
              </div>
            ) : <Empty art="table" title="Tidak ada gelombang berjalan" body="Gelombang baru muncul di sini begitu permintaan dikirim." />}
          </section>
          <section className="panel" aria-labelledby="stock-title">
            <div className="panel__head"><h2 className="panel__title" id="stock-title">Stok di bawah ambang</h2><Link className="panel__link" href={R('/stok')}>Atur stok</Link></div>
            <div>
              {d.low.length ? <>
                {d.low.slice(0, 4).map(l => (
                  <div className={`stockrow stockrow--${l.crit ? 'crit' : 'warn'}`} key={l.component + l.key}>
                    <div><p className="stockrow__name">{l.component} · {F.btKeyText(l.key)}</p><p className="stockrow__meta">Ambang aman {l.threshold} unit</p></div>
                    <p className="stockrow__val">{l.value}<small>unit</small></p>
                  </div>
                ))}
                {d.low.length > 4 && <div className="stockrow"><p className="stockrow__meta">+{d.low.length - 4} lainnya di halaman Stok Darah</p></div>}
              </> : <Empty art="table" title="Semua stok di atas ambang aman" body="Angka di bawah ambang akan muncul di sini." />}
            </div>
          </section>
        </div>
        <p className="footnote"><Icon name="waves" className="icon--sm" />Status tiket diperbarui langsung tanpa memuat ulang. Data pasien tidak pernah diminta di SIAGADARAH.</p>
      </main>
    </>
  );
}

/* ---- Permintaan (daftar + konfirmasi kedatangan H06) ------------------ */
const listState = { tab: 'aktif', q: '' };
function BackendRequestList() {
  const { data: response, error, reload } = useQuery(() => rsService.requests(), [], { poll: LIVE });
  if (!response) return error ? <LoadError title="Permintaan" error={error} onRetry={reload} /> : <Loading title="Permintaan" />;
  const rows = response.data;
  const total = Number.isFinite(response.meta?.total) ? response.meta.total : null;
  return (
    <>
      <Topbar title="Permintaan" actions={<NewBtn />} />
      <main className="content" id="main">
        <section className="panel" aria-labelledby="nakes-req-title">
          <div className="panel__head"><div><h2 className="panel__title" id="nakes-req-title">Permintaan darah</h2>
            <p className="panel__meta">{rows.length} dimuat{total === null ? '' : ` dari ${total} permintaan`}. Data dan aksi mengikuti endpoint nakes yang tersedia.</p></div></div>
          {rows.length ? (
            <div className="table-scroll"><table className="data">
              <thead><tr><th scope="col">Dibuat</th><th scope="col">Golongan / Rh</th><th scope="col">Unit</th><th scope="col">Status</th><th scope="col">Terkirim</th><th scope="col">OTW / tiba</th><th scope="col">Lokasi</th><th scope="col"><span className="visually-hidden">Aksi</span></th></tr></thead>
              <tbody>{rows.map(row => (
                <tr key={row.id}>
                  <td className="cell-muted">{row.created_at ? F.dateShort(row.created_at) : '—'}</td>
                  <td className="cell-strong">{[row.blood_type, row.rhesus].filter(Boolean).join(' · ') || '—'}</td>
                  <td className="num">{Number.isFinite(row.requested_units) ? row.requested_units : '—'}</td>
                  <td>{row.status === 'active' ? 'Aktif' : (row.status || '—')}</td>
                  <td className="num">{row.counts && Number.isFinite(row.counts.sent) ? row.counts.sent : '—'}</td>
                  <td className="num">{row.counts && Number.isFinite(row.counts.otw) && Number.isFinite(row.counts.arrived) ? `${row.counts.otw} / ${row.counts.arrived}` : '—'}</td>
                  <td>{row.hospital_location?.text || 'Lokasi tidak dikirim'}</td>
                  <td><Link className="btn btn-row" href={R('/permintaan/detail', 'id=' + row.id)}>Detail</Link></td>
                </tr>
              ))}</tbody>
            </table></div>
          ) : <Empty art="table" title="Belum ada permintaan" body="Belum ada permintaan darah yang dikirim untuk akun ini." action={<NewBtn />} />}
        </section>
        <p className="footnote">Komponen darah, stok, dan gelombang tidak tersedia pada kontrak API saat ini.</p>
      </main>
    </>
  );
}

function DemoRequestList() {
  const { data, error, reload } = useQuery(async () => {
    const [all, locked] = await Promise.all([rsService.requests(), rsService.awaitingArrival()]);
    return { all, locked };
  }, [], { poll: LIVE });
  const acts = useTicketActions(reload);
  const [tab, setTab] = useState(listState.tab);
  const [q, setQ] = useState(listState.q);
  useNow(1000);
  const { me: s } = useRs();
  if (!s) return null;
  if (!data) return error ? <LoadError title="Permintaan" error={error} onRetry={reload} /> : <Loading title="Permintaan" />;
  const { all, locked } = data;
  const today = new Date(SD.now());
  const sets = {
    aktif: all.filter(v => v.req.status === 'matching').sort((a, b) => SD.URGENCY[a.req.urgencyLevel].rank - SD.URGENCY[b.req.urgencyLevel].rank),
    hari: all.filter(v => F.sameDay(new Date(v.req.createdAt), today)),
    semua: all.slice(0, 60)
  };
  const qq = q.trim().toLowerCase();
  const lrows = locked.filter(x => !qq || x.t.donorName.toLowerCase().includes(qq) || x.t.code.toLowerCase().includes(qq)).sort((a, b) => new Date(a.t.arrivalDeadline) - new Date(b.t.arrivalDeadline));
  const now = SD.now();
  return (
    <>
      <Topbar title="Permintaan" actions={<><Updated data={data} /><NewBtn /></>} />
      <main className="content" id="main">
        <section className="panel" aria-labelledby="arr-title">
          <div className="panel__head">
            <div><h2 className="panel__title" id="arr-title">Menunggu kedatangan</h2><p className="panel__meta">Cocokkan nama dan kode tiket yang ditunjukkan pendonor, lalu tandai tiba.</p></div>
            <label className="searchbox" style={{ padding: 0 }}><Icon name="search" className="icon--sm" /><span className="visually-hidden">Cari nama atau kode tiket</span>
              <input className="input" type="search" placeholder="Cari nama atau kode tiket" value={q} autoComplete="off" onChange={e => { setQ(e.target.value); listState.q = e.target.value; }} /></label>
          </div>
          <div className="table-scroll"><table className="data">
            <thead><tr><th scope="col">Pendonor</th><th scope="col">Permintaan</th><th scope="col">Terkunci</th><th scope="col">Batas tiba</th><th scope="col">Jarak</th><th scope="col"><span className="visually-hidden">Aksi</span></th></tr></thead>
            <tbody>
              {!lrows.length ? <tr className="empty-row"><td colSpan={6}><Empty art="search" title={q ? 'Tidak ada yang cocok' : 'Belum ada pendonor yang menunggu kedatangan'} body={q ? 'Periksa ejaan nama atau kode tiket.' : 'Pendonor yang mengunci jadwal akan muncul di sini.'} /></td></tr>
                : lrows.map(({ t, r }) => {
                  const passed = new Date(t.arrivalDeadline).getTime() <= now;
                  return (
                    <tr key={t.id}>
                      <td><span className="who"><span className="who__name">{t.donorName}</span><span className="who__code">{t.code}</span></span></td>
                      <td>{label(r)}<span className="cell-sub">{SD.URGENCY[r.urgencyLevel].label}</span></td>
                      <td className="cell-muted">{F.time(t.lockedAt)}</td>
                      <td>{passed ? <><span className="cd is-soon">Lewat</span><span className="cell-sub">batas {F.time(t.arrivalDeadline)}</span></> : <><Cd deadline={t.arrivalDeadline} /><span className="cell-sub">sebelum {F.time(t.arrivalDeadline)}</span></>}</td>
                      <td className="num">{F.km(t.distanceKm)}</td>
                      <td><span className="cell-actions">
                        <a className="btn btn-row btn-icon" href={F.tel(t.donorPhone)} aria-label={`Hubungi ${t.donorName}`} title="Hubungi"><Icon name="phone" className="icon--sm" /></a>
                        {passed && <button className="btn btn-row btn--danger" type="button" onClick={() => acts.noShow(t)}>Tidak Hadir</button>}
                        <button className="btn btn-row btn--primary" type="button" onClick={() => acts.arrive(t)}>Tandai Tiba</button>
                      </span></td>
                    </tr>
                  );
                })}
            </tbody>
          </table></div>
        </section>
        <section className="panel" aria-labelledby="list-title">
          <div className="panel__head"><div><h2 className="panel__title" id="list-title">Permintaan</h2><p className="panel__meta">{sets.aktif.length} aktif · {all.length} total tercatat</p></div></div>
          <div className="toolbar">
            <div className="tabs" role="tablist" aria-label="Saring permintaan">
              {[['aktif', 'Aktif'], ['hari', 'Dibuat hari ini'], ['semua', 'Semua']].map(([k, l]) => (
                <button key={k} className="tabs__btn" type="button" role="tab" aria-selected={tab === k} onClick={() => { setTab(k); listState.tab = k; }}>{l}<span className="tabs__count">{sets[k].length}</span></button>
              ))}
            </div>
          </div>
          {sets[tab].length ? <ReqTable rows={sets[tab]} created /> : <Empty art="table" title={tab === 'aktif' ? 'Tidak ada permintaan aktif' : 'Belum ada permintaan'} body="Buat permintaan baru bila ada kebutuhan." action={<NewBtn />} />}
        </section>
      </main>
    </>
  );
}

export function RequestList() {
  return USE_BACKEND ? <BackendRequestList /> : <DemoRequestList />;
}

/* ---- H04 + H05 Detail permintaan -------------------------------------- */
const prevTicketState = new Map();
const TABS = [
  ['all', 'Semua', () => true],
  ['proses', 'Dalam proses', t => ['sent', 'opened', 'screened_ok'].includes(t.state)],
  ['locked', 'Terkunci', t => t.state === 'locked'],
  ['arrived', 'Tiba', t => t.state === 'arrived'],
  ['no_show', 'Tidak hadir', t => t.state === 'no_show'],
  ['closed', 'Selesai lain', t => ['screened_failed', 'expired', 'cancelled'].includes(t.state)]
];
function BackendRequestDetail() {
  const modal = useModal();
  const toast = useToast();
  const id = useSearchParams().get('id');
  const { data: request, error, reload } = useQuery(() => rsService.requestDetail(id), [id], { poll: LIVE });
  const [code, setCode] = useState('');
  const [saving, setSaving] = useState(false);
  if (!id) return <><Topbar title="Detail permintaan" /><main className="content" id="main"><Empty art="search" title="ID permintaan tidak ditemukan" body="Buka detail dari daftar permintaan." action={<Link className="btn" href={R('/permintaan')}>Ke daftar permintaan</Link>} /></main></>;
  if (request === undefined) return error ? <LoadError title="Detail permintaan" error={error} onRetry={reload} /> : <Loading title="Detail permintaan" />;
  if (!request) return <><Topbar title="Detail permintaan" /><main className="content" id="main"><section className="panel"><Empty art="search" title="Permintaan tidak ditemukan" body="Permintaan tidak tersedia atau aksesnya ditolak." action={<Link className="btn" href={R('/permintaan')}>Ke daftar permintaan</Link>} /></section></main></>;

  const row = request.request || request;
  const counts = row.counts && !Array.isArray(row.counts) ? row.counts : {};
  const arrived = Number.isFinite(row.arrived_units) ? row.arrived_units : Number.isFinite(counts.arrived) ? counts.arrived : null;
  const units = Number.isFinite(row.requested_units) ? row.requested_units : null;
  const canComplete = row.status === 'active' && arrived !== null && units !== null && arrived >= units;
  async function confirmArrival(event) {
    event.preventDefault();
    if (!code.trim() || saving) return;
    setSaving(true);
    try {
      await rsService.confirmArrival(id, code.trim());
      setCode('');
      await reload();
      toast('Kode kedatangan berhasil dikonfirmasi.');
    } catch (e) {
      toast(SD.errText(e), { type: 'error' });
    } finally { setSaving(false); }
  }
  async function closeRequest(action) {
    const completing = action === 'complete';
    const ok = await modal({
      title: completing ? 'Selesaikan permintaan?' : 'Batalkan permintaan?',
      text: completing ? 'Permintaan akan ditandai selesai.' : 'Permintaan aktif akan dibatalkan.',
      confirmLabel: completing ? 'Selesaikan' : 'Batalkan',
      tone: completing ? undefined : 'danger',
      busyLabel: completing ? 'Menyelesaikan' : 'Membatalkan',
      onConfirm: () => completing ? rsService.completeRequest(id) : rsService.cancelRequest(id)
    });
    if (ok) {
      await reload();
      toast(completing ? 'Permintaan selesai.' : 'Permintaan dibatalkan.', { type: 'info' });
    }
  }
  return (
    <>
      <Topbar title={`Permintaan ${row.blood_type || ''} ${row.rhesus || ''}`.trim()} meta={<Link href={R('/permintaan')} className="panel__link">Kembali ke daftar</Link>} />
      <main className="content" id="main">
        <section className="panel" aria-labelledby="nakes-detail-title">
          <div className="panel__head"><div><h2 className="panel__title" id="nakes-detail-title">Ringkasan permintaan</h2><p className="panel__meta">ID {row.id || id} · dibuat {row.created_at ? F.dt(row.created_at) : 'waktu tidak tersedia'}</p></div>
            <span className="badge badge--normal">{row.status || 'Status tidak tersedia'}</span></div>
          <div className="panel__body">
            <dl className="kv">
              <div className="kv__row"><dt>Golongan darah</dt><dd>{row.blood_type || '—'} · {row.rhesus || '—'}</dd></div>
              <div className="kv__row"><dt>Unit diminta</dt><dd>{units === null ? '—' : units}</dd></div>
              <div className="kv__row"><dt>Undangan pendonor</dt><dd>{Number.isFinite(counts.sent) ? `${counts.sent} terkirim · ${counts.opened ?? 0} dibuka · ${counts.otw ?? 0} OTW` : 'Tidak dikirim API'}</dd></div>
              <div className="kv__row"><dt>Unit pendonor tiba</dt><dd>{arrived === null ? 'Tidak dikirim API' : arrived}</dd></div>
              <div className="kv__row"><dt>Urgensi</dt><dd>{row.urgency || '—'}</dd></div>
              <div className="kv__row"><dt>Lokasi</dt><dd>{row.hospital_location?.text || 'Tidak dikirim API'}</dd></div>
            </dl>
          </div>
        </section>
        {row.status === 'active' && (
          <>
            <section className="panel" aria-labelledby="confirm-arrival-title">
              <div className="panel__head"><div><h2 className="panel__title" id="confirm-arrival-title">Konfirmasi kedatangan pendonor</h2>
                <p className="panel__meta">Masukkan kode dari QR pendonor. API menerima satu kode per konfirmasi.</p></div></div>
              <form className="panel__body form-panel" onSubmit={confirmArrival}>
                <div className="field"><label className="field__label" htmlFor="arrival-code">Kode QR</label><input className="input" id="arrival-code" autoComplete="off" value={code} onChange={event => setCode(event.target.value)} required /></div>
                <button className="btn btn--primary" type="submit" disabled={saving}>{saving ? 'Memproses…' : 'Konfirmasi tiba'}</button>
              </form>
            </section>
            <section className="panel">
              <div className="panel__body stack-3">
                <p className="panel__meta">{arrived === null || units === null ? 'Jumlah kedatangan tidak tersedia; penyelesaian hanya dapat dilakukan setelah backend mengirim jumlah tiba dan unit diminta.' : `${arrived} dari ${units} unit tiba.`}</p>
                <div className="cell-actions">
                  <button className="btn btn--danger" type="button" onClick={() => closeRequest('cancel')}>Batalkan permintaan</button>
                  <button className="btn btn--primary" type="button" disabled={!canComplete} title={canComplete ? undefined : 'Selesaikan setelah semua unit yang diminta tiba.'} onClick={() => closeRequest('complete')}>Selesaikan permintaan</button>
                </div>
              </div>
            </section>
          </>
        )}
      </main>
    </>
  );
}

function DemoRequestDetail() {
  const modal = useModal();
  const toast = useToast();
  const id = useSearchParams().get('id');
  const { data: v, error, reload } = useQuery(() => rsService.requestDetail(id), [id], { poll: LIVE });
  const acts = useTicketActions(reload);
  const [tab, setTab] = useState('all');
  const [q, setQ] = useState('');
  const now = useNow(1000);
  useEffect(() => { SD.demoContext = { requestId: id }; return () => { SD.demoContext = null; }; }, [id]);
  const flashes = useRef(new Set());
  const { me: s } = useRs();
  if (!s) return null;
  const h = s.hospital;
  if (v === undefined) return error ? <LoadError title="Permintaan" error={error} onRetry={reload} /> : <Loading title="Permintaan" />;
  if (!v) {
    return <><Topbar title="Permintaan" /><main className="content" id="main"><section className="panel"><Empty art="search" title="Permintaan tidak ditemukan" body="Mungkin milik rumah sakit lain atau terhapus saat reset demo." action={<Link className="btn" href={R('/permintaan')}>Ke daftar permintaan</Link>} /></section></main></>;
  }
  const r = v.req;
  const shortN = Math.max(0, r.donorsNeeded - v.stats.locked);
  const c = v.stats.counts || {};
  const creator = v.creatorName || '';
  const w = v.lastWave;
  const isManual = v.nextNumber > D.maxWaves;
  const radiusOf = n => Math.min(D.waveRadiusKmStart * Math.pow(D.waveRadiusMultiplier, n - 1), D.waveRadiusKmCap);
  const sizeOf = n => D.waveSize * Math.pow(2, Math.min(n, D.maxWaves) - 1);

  // sorot baris yang statusnya berubah sejak render terakhir
  v.tickets.forEach(t => {
    const p = prevTicketState.get(t.id);
    if (p && p !== t.state) flashes.current.add(t.id + ':' + t.state);
    prevTicketState.set(t.id, t.state);
  });

  async function nextWave() {
    let cur;
    try { cur = await rsService.requestDetail(id); } catch (e) { toast(SD.errText(e), { type: 'error' }); return; }
    if (!cur || !cur.canNext) { toast('Window respons gelombang sebelumnya masih berjalan.', { type: 'info' }); return; }
    const n = cur.nextNumber;
    const out = await modal({
      title: `Kirim gelombang ${n}?`,
      text: `Tiket dikirim ke hingga ${sizeOf(n)} pendonor baru dalam radius ${radiusOf(n)} km. Pendonor yang sudah menerima tiket untuk permintaan ini tidak dikirimi lagi.`,
      confirmLabel: 'Kirim gelombang', busyLabel: 'Mengirim gelombang',
      onConfirm: () => rsService.nextWave(id)
    });
    if (!out) return;
    reload();
    const cnt = out.wave ? out.wave.ticketCount : 0;
    if (cnt) toast(`Gelombang ${n} terkirim ke ${cnt} pendonor.`, { title: 'Gelombang dikirim' });
    else toast(`Tidak ada kandidat baru dalam radius ${radiusOf(n)} km.`, { type: 'info' });
  }
  async function cancelReq() {
    const active = v.tickets.filter(t => ['sent', 'opened', 'screened_ok', 'locked'].includes(t.state)).length;
    const REASONS = ['Kebutuhan terpenuhi dari stok atau rujukan', 'Permintaan dibuat ganda', 'Kebutuhan berubah', 'Lainnya'];
    const ok = await modal({
      title: 'Batalkan permintaan ini?',
      text: `${active} tiket aktif dibatalkan dan pendonornya menerima pemberitahuan. Tindakan ini tidak bisa diurungkan.`,
      initial: { reason: REASONS[0] },
      body: ctx => (
        <div className="field"><label className="field__label" htmlFor="cr-reason">Alasan</label>
          <Select id="cr-reason" value={ctx.values.reason} onChange={x => ctx.set('reason', x)}>{REASONS.map(x => <option key={x}>{x}</option>)}</Select>
          <p className="field__hint">Pilih alasan umum saja. Jangan menuliskan data pasien.</p></div>
      ),
      confirmLabel: 'Batalkan permintaan', cancelLabel: 'Kembali', tone: 'danger', busyLabel: 'Membatalkan',
      onConfirm: async vals => { await rsService.cancelRequest(id, vals.reason); }
    });
    if (ok) reload();
    if (ok) toast('Permintaan dibatalkan. Pendonor sudah diberi tahu.', { type: 'info' });
  }

  let banner = null;
  if (r.status === 'fulfilled') banner = <div className="alert alert--ok"><Icon name="check" className="alert__icon" /><div className="alert__body"><p className="alert__title">Permintaan terpenuhi</p><p className="alert__text">Semua {r.donorsNeeded} pendonor tiba. Selesai {F.dt(r.fulfilledAt)}.</p></div></div>;
  else if (r.status === 'cancelled') banner = <div className="alert alert--muted"><Icon name="info" className="alert__icon" /><div className="alert__body"><p className="alert__title">Permintaan ditutup</p><p className="alert__text">{r.cancelReason || 'Dibatalkan rumah sakit'}{r.closedAt ? ` · ${F.dt(r.closedAt)}` : ''}</p></div></div>;
  else if (v.uiStatus === 'attention') banner = <div className="alert alert--warn"><Icon name="alert" className="alert__icon" /><div className="alert__body"><p className="alert__title">Butuh perhatian: {v.waves.length} gelombang terkirim, masih kurang {shortN} unit</p><p className="alert__text">Kirim gelombang manual dengan radius {radiusOf(v.nextNumber)} km, atau tinjau urgensi bersama dokter penanggung jawab.</p></div><button className="btn alert__action" type="button" onClick={nextWave}><Icon name="send" className="icon--sm" />Kirim gelombang manual</button></div>;
  else if (v.uiStatus === 'waiting') banner = <div className="alert alert--info"><Icon name="info" className="alert__icon" /><div className="alert__body"><p className="alert__title">Window gelombang {w ? w.wave.number : 1} selesai, masih kurang {shortN} unit</p><p className="alert__text">Kirim gelombang {v.nextNumber} untuk menjangkau pendonor baru dalam radius {radiusOf(v.nextNumber)} km.</p></div><button className="btn alert__action" type="button" onClick={nextWave}><Icon name="send" className="icon--sm" />Kirim gelombang {v.nextNumber}</button></div>;
  else if (v.uiStatus === 'locked_full') banner = <div className="alert alert--ok"><Icon name="lock" className="alert__icon" /><div className="alert__body"><p className="alert__title">Slot penuh — menunggu kedatangan</p><p className="alert__text">{c.locked || 0} pendonor terkunci. Tandai tiba saat mereka datang; bila ada yang tidak hadir, slot dibuka lagi.</p></div></div>;

  const actions = r.status === 'matching' ? (
    <>
      {w && w.running && <span className="clock"><Icon name="clock" className="icon--sm" />Window berakhir <Cd deadline={w.endsAt} /></span>}
      <button className="btn btn--danger" type="button" onClick={cancelReq}>Batalkan permintaan</button>
      <button className="btn btn--primary" type="button" onClick={nextWave} disabled={!v.canNext} title={v.canNext ? undefined : shortN ? 'Tersedia setelah window respons berakhir' : 'Slot sudah penuh'}>
        <Icon name="send" className="icon--sm" />{isManual ? 'Kirim gelombang manual' : `Kirim Gelombang ${v.nextNumber}`}
      </button>
    </>
  ) : null;

  const flt = TABS.find(x => x[0] === tab)[2];
  const qq = q.trim().toLowerCase();
  const list = v.tickets.filter(flt).filter(t => !qq || t.donorName.toLowerCase().includes(qq) || t.code.toLowerCase().includes(qq))
    .sort((a, b) => SD.STATE_ORDER.indexOf(a.state) - SD.STATE_ORDER.indexOf(b.state) || a.distanceKm - b.distanceKm);
  const Kv = ({ k, children }) => <div className="kv__row"><dt>{k}</dt><dd>{children}</dd></div>;

  return (
    <>
      <Topbar title={`Permintaan ${label(r)}`} meta={<><Link href={R('/permintaan')} className="panel__link">Permintaan</Link> · {SD.URGENCY[r.urgencyLevel].label} · {SD.COMPONENTS[r.component].name}</>} actions={actions} />
      <main className="content" id="main">
        {banner}
        <section className="panel" aria-labelledby="sum-title">
          <div className="panel__head">
            <div><h2 className="panel__title" id="sum-title">Ringkasan</h2>
              <p className="panel__meta">Dibuat {F.dt(r.createdAt)}{creator ? ` oleh ${creator}` : ''} · tenggat {F.dt(r.deadline)}</p></div>
            <ReqStatus v={v} />
          </div>
          <div className="sumgrid">
            <div className="stack-3">
              <p className="panel__meta">Terkunci</p>
              <div className="bigunits"><span className="bigunits__num">{v.stats.locked}<small> / {r.donorsNeeded} unit</small></span><Units id={r.id} locked={v.stats.locked} needed={r.donorsNeeded} text={false} /></div>
              <p className="panel__meta">{c.arrived || 0} tiba · {c.locked || 0} menunggu kedatangan · {c.no_show || 0} tidak hadir{shortN && r.status === 'matching' ? ` · kurang ${shortN}` : ''}</p>
            </div>
            <div>
              <p className="panel__meta" style={{ marginBottom: 2 }}>Yang dilihat pendonor (7 field, tanpa data pasien)</p>
              <dl className="kv kv2">
                <Kv k="Golongan">{r.bloodType}</Kv><Kv k="Rhesus">{r.rhesus === '+' ? 'Positif' : 'Negatif'}</Kv>
                <Kv k="Komponen">{r.component} · {SD.COMPONENTS[r.component].name}</Kv><Kv k="Rumah sakit">{h.name}</Kv>
                <Kv k="Kontak">{F.phone(r.contactPhone || h.phone)}</Kv><Kv k="Lokasi">{r.address || h.address}</Kv>
                <Kv k="Urgensi"><UrgBadge level={r.urgencyLevel} /> <span className="cell-sub" style={{ display: 'inline', marginLeft: 4 }}>stok {r.stockRemaining} · butuh {r.donorsNeeded}</span></Kv>
              </dl>
            </div>
          </div>
        </section>

        <section className="panel" aria-labelledby="wv-title">
          <div className="panel__head"><div><h2 className="panel__title" id="wv-title">Gelombang</h2>
            <p className="panel__meta">{v.waves.length} dari {D.maxWaves} gelombang otomatis · radius bertambah ×{D.waveRadiusMultiplier} tiap gelombang</p></div></div>
          <div className="waves">
            {v.waveInfos.length ? v.waveInfos.slice().reverse().map((wi, idx) => (
              <div className={'wv' + (idx ? ' wv--old' : '')} key={wi.wave.id}>
                <div className="wv__head">
                  <div><p className="wv__title">Gelombang {wi.wave.number}{wi.wave.manual ? ' (manual)' : ''}</p>
                    <p className="wv__meta">Dikirim {F.time(wi.wave.dispatchedAt)} · radius {wi.wave.radiusKm} km · {wi.wave.ticketCount} tiket{wi.wave.ticketCount < wi.wave.size ? ` dari kapasitas ${wi.wave.size}` : ''}</p></div>
                  {wi.running ? <span className="badge badge--normal"><span className="badge__dot" />Berjalan · <Cd deadline={wi.endsAt} /></span>
                    : <span className="badge badge--muted"><span className="badge__dot" />Selesai {F.time(Math.min(new Date(wi.endsAt).getTime(), now))}</span>}
                </div>
                {wi.tickets.length ? <><div><Wavebar tickets={wi.tickets} /></div><p className="wv__funnel"><Funnel tickets={wi.tickets} /></p></>
                  : <p className="wv__funnel">Tidak ada kandidat baru yang cocok dalam radius {wi.wave.radiusKm} km.</p>}
              </div>
            )) : <Empty art="table" title="Belum ada gelombang" body="Gelombang pertama dikirim saat permintaan dibuat." />}
          </div>
        </section>

        <section className="panel" aria-labelledby="tk-title">
          <div className="panel__head"><div><h2 className="panel__title" id="tk-title">Tiket pendonor</h2>
            <p className="panel__meta">Identitas pendonor hanya terlihat oleh petugas. “Tidak Hadir” aktif setelah batas tiba lewat.</p></div></div>
          <div className="toolbar">
            <div className="tabs" role="tablist" aria-label="Saring tiket">
              {TABS.map(([k, l, fn]) => <button key={k} className="tabs__btn" type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}<span className="tabs__count">{v.tickets.filter(fn).length}</span></button>)}
            </div>
            <label className="searchbox"><Icon name="search" className="icon--sm" /><span className="visually-hidden">Cari nama atau kode tiket</span>
              <input className="input" type="search" placeholder="Cari nama atau kode" value={q} autoComplete="off" onChange={e => setQ(e.target.value)} /></label>
          </div>
          <div className="table-scroll"><table className="data">
            <thead><tr><th scope="col">Pendonor</th><th scope="col">Jarak</th><th scope="col">Skor</th><th scope="col">Gel.</th><th scope="col">Status</th><th scope="col">Terakhir</th><th scope="col"><span className="visually-hidden">Aksi</span></th></tr></thead>
            <tbody>
              {!list.length ? <tr className="empty-row"><td colSpan={7}><Empty art="search" title="Tidak ada tiket di sini" body={q ? 'Periksa ejaan nama atau kode tiket.' : 'Tiket dengan status ini akan muncul otomatis.'} /></td></tr>
                : list.map(t => {
                  const passed = t.arrivalDeadline && new Date(t.arrivalDeadline).getTime() <= now;
                  const scoreCls = t.trustScore >= 85 ? '' : t.trustScore >= 70 ? ' score-cell--warn' : ' score-cell--crit';
                  const terminal = ['no_show', 'screened_failed', 'expired', 'cancelled'].includes(t.state);
                  const flash = flashes.current.has(t.id + ':' + t.state);
                  return (
                    <tr key={t.id + ':' + t.state} className={(flash ? 'flash' : '') + (terminal ? ' is-done' : '')}>
                      <td><span className="who"><span className="who__name">{t.donorName}</span><span className="who__code">{t.code}</span></span></td>
                      <td className="num">{F.km(t.distanceKm)}</td>
                      <td className={'num score-cell' + scoreCls}>{t.trustScore}</td>
                      <td className="cell-muted">Gel. {t.waveNumber}</td>
                      <td><StateBadge state={t.state} />
                        {t.state === 'locked' && <span className="cell-sub">{passed ? `Batas tiba lewat ${F.time(t.arrivalDeadline)}` : <>tiba sebelum {F.time(t.arrivalDeadline)} · <Cd deadline={t.arrivalDeadline} /></>}</span>}
                        {(t.state === 'sent' || t.state === 'opened') && <span className="cell-sub">window <Cd deadline={t.responseDeadline} /></span>}
                        {t.state === 'cancelled' && t.cancelBy && <span className="cell-sub">{t.cancelBy === 'donor' ? 'oleh pendonor' : t.cancelBy === 'rs' ? 'oleh RS' : 'slot terpenuhi'}</span>}
                      </td>
                      <td className="cell-muted"><Rel at={t.lastAt} /></td>
                      <td><span className="cell-actions">
                        <a className="btn btn-row btn-icon" href={F.tel(t.donorPhone)} aria-label={`Hubungi ${t.donorName}`} title={`Hubungi ${F.phone(t.donorPhone)}`}><Icon name="phone" className="icon--sm" /></a>
                        {t.state === 'locked' && <>
                          <button className="btn btn-row btn--danger" type="button" disabled={!passed} title={passed ? undefined : `Tersedia setelah ${F.time(t.arrivalDeadline)}`} onClick={() => acts.noShow(t)}>Tidak Hadir</button>
                          <button className="btn btn-row btn--primary" type="button" onClick={() => acts.arrive(t)}>Tandai Tiba</button>
                        </>}
                      </span></td>
                    </tr>
                  );
                })}
            </tbody>
          </table></div>
        </section>
      </main>
    </>
  );
}

export function RequestDetail() {
  return USE_BACKEND ? <BackendRequestDetail /> : <DemoRequestDetail />;
}

function BackendNewRequest() {
  const router = useRouter();
  const toast = useToast();
  const { me: s } = useRs();
  const h = s?.hospital;
  const districtsQ = useQuery(() => rsService.districts(), []);
  const districts = districtsQ.data || [];
  const [districtName, setDistrictName] = useState('');
  const [values, setValues] = useState(() => ({
    blood_type: 'O',
    rhesus: 'negative',
    requested_units: 1,
    urgency: 'urgent',
    hospital_location_text: h?.name || h?.address || '',
    latitude: h?.latitude != null ? String(h.latitude) : '',
    longitude: h?.longitude != null ? String(h.longitude) : ''
  }));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (key, value) => setValues(current => ({ ...current, [key]: value }));
  function pickDistrict(name) {
    setDistrictName(name);
    const match = districts.find(d => d[0] === name);
    if (!match) return;
    setValues(current => ({
      ...current,
      hospital_location_text: current.hospital_location_text.trim() ? current.hospital_location_text : `RS/UTD ${match[0]}`,
      latitude: String(match[1]),
      longitude: String(match[2])
    }));
  }
  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    setError('');
    if (!values.hospital_location_text.trim() || values.latitude === '' || values.longitude === '') {
      setError('Isi lokasi dan koordinat rumah sakit/UTD.');
      return;
    }
    const latitude = Number(values.latitude);
    const longitude = Number(values.longitude);
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      setError('Koordinat tidak valid.');
      return;
    }
    setSaving(true);
    try {
      const response = await rsService.createRequest({
        blood_type: values.blood_type,
        rhesus: values.rhesus,
        requested_units: Number(values.requested_units),
        urgency: values.urgency,
        hospital_location_text: values.hospital_location_text.trim(),
        ...(h?.name ? { hospital_name: h.name } : {}),
        ...(h?.phone ? { hospital_phone: h.phone } : {}),
        latitude,
        longitude
      });
      const id = response?.data?.id;
      if (id == null) {
        toast('Permintaan diterima, tetapi API tidak mengembalikan ID untuk membuka detail.', { type: 'info' });
        router.push(R('/permintaan'));
      } else {
        toast('Permintaan berhasil dibuat.', { title: 'Permintaan dibuat' });
        router.push(R('/permintaan/detail', 'id=' + id));
      }
    } catch (e) {
      setError(e.errors ? Object.values(e.errors).flat()[0] : e.message || SD.errText(e));
      setSaving(false);
    }
  }
  return (
    <>
      <Topbar title="Buat permintaan darah" meta={<Link href={R('/permintaan')} className="panel__link">Permintaan</Link>} />
      <main className="content" id="main">
        <div className="alert alert--info"><Icon name="info" className="alert__icon" /><div className="alert__body">
          <p className="alert__title">Form mengikuti kontrak API nakes</p>
          <p className="alert__text">Pencocokan pendonor memakai radius hingga 30 km dari koordinat permintaan. Pilih kecamatan atau isi koordinat yang sesuai dengan wilayah pendonor (Kota Bandung).</p>
        </div></div>
        <section className="panel">
          <div className="panel__head"><div><h2 className="panel__title">Rincian kebutuhan darah</h2><p className="panel__meta">Field dikirim sesuai kontrak `POST /nakes/requests`.</p></div></div>
          <form className="panel__body form-panel stack-4" onSubmit={submit}>
            <div className="fgrid">
              <div className="field"><label className="field__label" htmlFor="api-blood-type">Golongan darah</label>
                <Select id="api-blood-type" value={values.blood_type} onChange={value => set('blood_type', value)}>{SD.BLOOD_TYPES.map(type => <option key={type} value={type}>{type}</option>)}</Select></div>
              <div className="field"><label className="field__label" htmlFor="api-rhesus">Rhesus</label>
                <Select id="api-rhesus" value={values.rhesus} onChange={value => set('rhesus', value)}><option value="positive">Positif</option><option value="negative">Negatif</option></Select></div>
              <div className="field"><label className="field__label" htmlFor="api-units">Jumlah unit</label>
                <input className="input" id="api-units" type="number" min="1" step="1" required value={values.requested_units} onChange={event => set('requested_units', event.target.value)} /></div>
              <div className="field"><label className="field__label" htmlFor="api-urgency">Urgensi</label>
                <Select id="api-urgency" value={values.urgency} onChange={value => set('urgency', value)}>
                  <option value="critical">Kritis (critical)</option>
                  <option value="urgent">Mendesak (urgent)</option>
                  <option value="normal">Normal (normal)</option>
                </Select></div>
              {districts.length > 0 && (
                <div className="field full"><label className="field__label" htmlFor="api-district">Isi koordinat dari kecamatan (opsional)</label>
                  <Select id="api-district" value={districtName} onChange={pickDistrict}>
                    <option value="">Pilih kecamatan untuk mengisi koordinat otomatis</option>
                    {districts.map(d => <option key={d[0]} value={d[0]}>{d[0]} ({d[1]}, {d[2]})</option>)}
                  </Select></div>
              )}
              <div className="field full"><label className="field__label" htmlFor="api-location">Lokasi RS/UTD</label>
                <input className="input" id="api-location" required value={values.hospital_location_text} onChange={event => set('hospital_location_text', event.target.value)} /></div>
              <div className="field"><label className="field__label" htmlFor="api-latitude">Latitude</label>
                <input className="input num" id="api-latitude" type="number" step="any" min="-90" max="90" required value={values.latitude} onChange={event => set('latitude', event.target.value)} /></div>
              <div className="field"><label className="field__label" htmlFor="api-longitude">Longitude</label>
                <input className="input num" id="api-longitude" type="number" step="any" min="-180" max="180" required value={values.longitude} onChange={event => set('longitude', event.target.value)} /></div>
            </div>
            {error && <p className="field__error" role="alert">{error}</p>}
            <div className="form-actions"><Link href={R('/permintaan')} className="btn btn--quiet">Batal</Link>
              <button className="btn btn--primary" type="submit" disabled={saving}>{saving ? 'Mengirim…' : 'Kirim permintaan'}</button></div>
          </form>
        </section>
      </main>
    </>
  );
}

export function NewRequest() {
  return USE_BACKEND ? <BackendNewRequest /> : <DemoNewRequest />;
}

/* ---- H03 Wizard buat permintaan --------------------------------------- */
let wizStore = null;
const STEPS = ['Kebutuhan', 'Urgensi', 'Kontak & lokasi', 'Review & kirim'];
const toLocalInput = d => { const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
function wizInit(h) {
  const dl = new Date(SD.now() + 6 * 3600000); dl.setMinutes(0, 0, 0);
  return { step: 0, comp: null, bt: null, rh: '+', units: 2, stock: null, stockTouched: false, donors: 2, donorsTouched: false, urg: null, deadline: toLocalInput(dl), phone: F.phone(h.phone), address: h.address, hours: h.openHours, agree: false, errors: {} };
}
function validateStep(w, i) {
  const e = {};
  if (i === 0) { if (!w.comp) e.comp = 'Pilih komponen darah.'; if (!w.bt) e.bt = 'Pilih golongan darah.'; }
  if (i === 1) {
    if (w.stock === null || w.stock === '' || isNaN(+w.stock) || +w.stock < 0) e.stock = 'Isi sisa stok saat ini (0 bila habis).';
    if (!(+w.donors >= 1)) e.donors = 'Minimal 1 pendonor.';
    if (!w.urg) e.urg = 'Pilih tingkat urgensi.';
    const dl = new Date(w.deadline).getTime();
    if (!w.deadline || isNaN(dl)) e.deadline = 'Isi tenggat kebutuhan.';
    else if (dl < SD.now() + 30 * 60000) e.deadline = 'Tenggat minimal 30 menit dari sekarang.';
  }
  if (i === 2) {
    if (String(w.phone).replace(/\D/g, '').length < 8) e.phone = 'Isi nomor telepon yang bisa dihubungi pendonor.';
    if (String(w.address).trim().length < 8) e.address = 'Isi alamat lokasi donor.';
  }
  return e;
}
function DemoNewRequest() {
  const toast = useToast();
  const router = useRouter();
  const params = useSearchParams();
  const { me: s } = useRs();
  // Stok dipakai untuk isian awal & saran urgensi; bila gagal dimuat, petugas isi manual.
  const { data: stockMap } = useQuery(() => rsService.stock(), []);
  const [w, setW] = useState(() => (params.get('baru') || !wizStore) && s ? wizInit(s.hospital) : wizStore);
  const sending = useRef(false);
  useEffect(() => { wizStore = w; }, [w]);
  useEffect(() => { if (params.get('baru')) router.replace(R('/permintaan/baru')); }, [params, router]);
  if (!s || !w) return null;
  const h = s.hospital;
  const set = patch => setW(x => ({ ...x, ...patch }));
  const st = w.comp && w.bt && stockMap ? stockMap[`${w.comp}|${w.bt}${w.rh}`] : null;
  const stock = w.stockTouched ? w.stock : (st == null ? null : st);
  const lv = stock === null || stock === '' || !w.comp ? null : SD.stockLevel(w.comp, +stock);
  const sug = lv === null ? null : lv === 'crit' ? 'kritis' : lv === 'warn' ? 'mendesak' : 'normal';
  const i = w.step;
  const Err = ({ k }) => w.errors[k] ? <p className="field__error" role="alert">{w.errors[k]}</p> : null;
  const resetPick = patch => set({ ...patch, stockTouched: false, urg: null, errors: {} });
  const step = (k, d, lim) => {
    const val = Math.max(1, Math.min(lim, w[k] + d));
    set(k === 'units' ? { units: val, donors: w.donorsTouched ? w.donors : val } : { donors: val, donorsTouched: true });
  };
  function next() {
    const cur = { ...w, stock };
    const e = validateStep(cur, i);
    if (Object.keys(e).length) { set({ errors: e }); setTimeout(() => { const f = document.querySelector('.field__error'); if (f) f.scrollIntoView({ block: 'center' }); }, 30); return; }
    set({ step: i + 1, errors: {}, stock }); window.scrollTo(0, 0);
  }
  async function send() {
    if (sending.current || !w.agree) return false;
    const cur = { ...w, stock };
    for (let k = 0; k < 3; k++) { const e = validateStep(cur, k); if (Object.keys(e).length) { set({ step: k, errors: e }); return false; } }
    sending.current = true;
    let out;
    try {
      out = await rsService.createRequest({
        component: w.comp, bloodType: w.bt, rhesus: w.rh, unitsNeeded: w.units, stockRemaining: +stock, donorsNeeded: w.donors, urgencyLevel: w.urg,
        deadline: new Date(w.deadline).toISOString(), contactPhone: String(w.phone).replace(/[^\d+]/g, ''), address: String(w.address).trim(), openHours: String(w.hours).trim()
      });
    } catch (e) {
      sending.current = false;
      // Error validasi Laravel (422): kembali ke langkah pertama yang bermasalah.
      if (e.errors) {
        const STEP_OF = { component: 0, bloodType: 0, rhesus: 0, unitsNeeded: 0, stockRemaining: 1, donorsNeeded: 1, urgencyLevel: 1, deadline: 1, contactPhone: 2, address: 2, openHours: 2 };
        const FIELD = { component: 'comp', bloodType: 'bt', stockRemaining: 'stock', donorsNeeded: 'donors', urgencyLevel: 'urg', deadline: 'deadline', contactPhone: 'phone', address: 'address' };
        const keys = Object.keys(e.errors);
        const errs = {};
        keys.forEach(k => { if (FIELD[k]) errs[FIELD[k]] = e.errors[k][0]; });
        set({ step: Math.min(...keys.map(k => STEP_OF[k] ?? 3)), errors: errs });
      }
      throw e;
    }
    const n = out.wave.ticketCount;
    if (n) toast(`Gelombang 1 terkirim ke ${n} pendonor dalam radius ${out.wave.radiusKm} km.`, { title: 'Permintaan dibuat' });
    else toast(`Belum ada kandidat dalam radius ${out.wave.radiusKm} km. Kirim gelombang 2 untuk memperluas radius.`, { type: 'info', title: 'Permintaan dibuat' });
    wizStore = null;
    setTimeout(() => router.push(R('/permintaan/detail', 'id=' + out.request.id)), 900);
  }
  const Kv = ({ k, children }) => <div className="kv__row"><dt>{k}</dt><dd>{children}</dd></div>;
  const Stepper = ({ k, lim, labelId }) => (
    <span className="stepper-num" role="group" aria-labelledby={labelId}>
      <button type="button" aria-label="Kurangi" disabled={w[k] <= 1} onClick={() => step(k, -1, lim)}><Icon name="minus" className="icon--sm" /></button>
      <output aria-live="polite">{w[k]}</output>
      <button type="button" aria-label="Tambah" disabled={w[k] >= lim} onClick={() => step(k, 1, lim)}><Icon name="plus" className="icon--sm" /></button>
    </span>
  );

  let body;
  if (i === 0) body = <>
    <div className="field"><span className="field__label" id="w-comp">Komponen darah</span>
      <div className="opts" role="radiogroup" aria-labelledby="w-comp">
        {SD.COMPONENT_ORDER.map(c => (
          <button key={c} className="opt" type="button" role="radio" aria-checked={w.comp === c} onClick={() => resetPick({ comp: c })}>
            <span className="opt__mark" aria-hidden="true" />
            <span className="opt__title">{c} <span style={{ fontWeight: 500, color: 'var(--ink-3)' }}>{SD.COMPONENTS[c].full || SD.COMPONENTS[c].name}</span></span>
            <span className="opt__desc">Indikasi umum: {SD.COMPONENTS[c].hint}</span>
          </button>
        ))}
      </div><Err k="comp" /></div>
    <div className="fgrid">
      <div className="field"><span className="field__label" id="w-bt">Golongan darah</span>
        <div className="bt-grid" role="radiogroup" aria-labelledby="w-bt">{SD.BLOOD_TYPES.map(t => <button key={t} className="bt bt--sm" type="button" role="radio" aria-checked={w.bt === t} onClick={() => resetPick({ bt: t })}>{t}</button>)}</div><Err k="bt" /></div>
      <div className="field"><span className="field__label" id="w-rh">Rhesus</span>
        <div className="seg seg--block" role="radiogroup" aria-labelledby="w-rh" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <button className="seg__btn" type="button" role="radio" aria-checked={w.rh === '+'} style={{ minHeight: 46 }} onClick={() => resetPick({ rh: '+' })}>Positif (+)</button>
          <button className="seg__btn" type="button" role="radio" aria-checked={w.rh === '-'} style={{ minHeight: 46 }} onClick={() => resetPick({ rh: '-' })}>Negatif (−)</button>
        </div></div>
    </div>
    <div className="field"><span className="field__label" id="w-units">Jumlah unit dibutuhkan</span><Stepper k="units" lim={20} labelId="w-units" /></div>
  </>;
  else if (i === 1) body = <>
    <div className="fgrid">
      <div className="field"><label className="field__label" htmlFor="w-stock">Sisa stok saat ini ({w.comp} {F.btText(w.bt, w.rh)})</label>
        <div className="suffix"><input className="input" id="w-stock" type="number" inputMode="numeric" min="0" value={stock == null ? '' : stock} onChange={e => set({ stock: e.target.value, stockTouched: true })} /><span>unit</span></div>
        <p className="field__hint">{st == null ? 'Belum ada data stok.' : `Dari halaman Stok Darah: ${st} unit · ambang aman ${SD.THRESHOLDS[w.comp]} unit.`}</p><Err k="stock" /></div>
      <div className="field"><span className="field__label" id="w-donors">Pendonor dibutuhkan</span><Stepper k="donors" lim={30} labelId="w-donors" />
        <p className="field__hint">Biasanya sama dengan jumlah unit ({w.units}).</p><Err k="donors" /></div>
    </div>
    <div className="field"><span className="field__label" id="w-urg">Tingkat urgensi</span>
      <div className="opts" role="radiogroup" aria-labelledby="w-urg">
        {['kritis', 'mendesak', 'normal'].map(l => (
          <button key={l} className="opt" type="button" role="radio" aria-checked={w.urg === l} onClick={() => set({ urg: l, errors: { ...w.errors, urg: undefined } })}>
            <span className="opt__mark" aria-hidden="true" />
            <span className="opt__title">{SD.URGENCY[l].label}{sug === l && <span className="suggest">Disarankan dari stok</span>}</span>
            <span className="opt__desc">{SD.URGENCY[l].desc}</span>
          </button>
        ))}
      </div><Err k="urg" /></div>
    <div className="field" style={{ maxWidth: 320 }}><label className="field__label" htmlFor="w-deadline">Tenggat kebutuhan</label>
      <input className="input" id="w-deadline" type="datetime-local" value={w.deadline} onChange={e => set({ deadline: e.target.value })} /><Err k="deadline" /></div>
  </>;
  else if (i === 2) body = <>
    <p className="field__hint" style={{ marginTop: -8 }}>Diisi dari Pengaturan RS. Perubahan di sini hanya berlaku untuk permintaan ini.</p>
    <div className="fgrid">
      <div className="field"><label className="field__label" htmlFor="w-phone">Telepon yang bisa dihubungi pendonor</label>
        <input className="input" id="w-phone" type="tel" value={w.phone} onChange={e => set({ phone: e.target.value })} /><Err k="phone" /></div>
      <div className="field"><label className="field__label" htmlFor="w-hours">Jam layanan donor</label>
        <input className="input" id="w-hours" value={w.hours} onChange={e => set({ hours: e.target.value })} /></div>
      <div className="field full"><label className="field__label" htmlFor="w-address">Alamat lokasi donor</label>
        <textarea className="input" id="w-address" rows={2} value={w.address} onChange={e => set({ address: e.target.value })} />
        <p className="field__hint">Titik peta memakai koordinat RS ({h.lat.toFixed(4)}, {h.lng.toFixed(4)}).</p><Err k="address" /></div>
    </div>
  </>;
  else body = <>
    <dl className="kv">
      <Kv k="Kebutuhan">{w.comp} · {SD.COMPONENTS[w.comp].name} · {F.btText(w.bt, w.rh)} · {w.units} unit</Kv>
      <Kv k="Urgensi"><UrgBadge level={w.urg} /> <span className="cell-sub" style={{ display: 'inline', marginLeft: 4 }}>stok {stock} unit · butuh {w.donors} pendonor</span></Kv>
      <Kv k="Tenggat">{F.dt(new Date(w.deadline))}</Kv>
      <Kv k="Kontak">{w.phone}</Kv><Kv k="Lokasi">{w.address}</Kv><Kv k="Jam layanan">{w.hours}</Kv>
      <Kv k="Gelombang 1">Hingga {D.waveSize} pendonor terdekat dalam radius {D.waveRadiusKmStart} km · window {D.responseWindowMin} menit</Kv>
    </dl>
    <div className="preview">
      <p className="field__label">Yang akan dilihat pendonor</p>
      <article className="docket">
        <div className="docket__stub" aria-hidden="true"><span className="docket__type"><Bt t={w.bt} rh={w.rh} /></span><span className="docket__comp">{w.comp}</span></div>
        <div className="docket__body"><div>
          <p className="docket__kicker">Tiket baru · Gelombang 1</p><p className="docket__title">{h.name}</p>
          <p className="docket__sub" style={{ fontSize: 'var(--fs-sm)', color: 'var(--ink-2)' }}>{SD.COMPONENTS[w.comp].donor} ({w.comp}) · {F.btText(w.bt, w.rh)} · stok {stock} unit · butuh {w.donors} · {SD.URGENCY[w.urg].label}</p>
          <p className="docket__sub" style={{ fontSize: 'var(--fs-xs)', color: 'var(--ink-3)' }}>{w.address} · {w.phone}</p>
        </div></div>
      </article>
      <p className="preview__note"><Icon name="shield" className="icon--sm" /><span>Hanya 7 field ini yang dikirim. Formulir ini tidak punya kolom data pasien.</span></p>
    </div>
    <label className="check" style={{ border: '1px solid var(--line-strong)', borderRadius: 'var(--r-1)', padding: 'var(--s-3) var(--s-4)' }}>
      <input type="checkbox" checked={w.agree} onChange={e => set({ agree: e.target.checked })} />
      <span><b>Saya pastikan permintaan ini tidak berisi data pasien.</b> Tanpa nama, diagnosis, nomor RM, usia, atau ruang rawat.</span>
    </label>
  </>;

  return (
    <>
      <Topbar title="Buat permintaan darah" meta={<><Link href={R('/permintaan')} className="panel__link">Permintaan</Link> · {h.name}</>} />
      <main className="content" id="main">
        <nav className="wiz" aria-label="Langkah pembuatan permintaan"><ol>
          {STEPS.map((n, k) => <li key={n} className={k < i ? 'is-done' : ''} aria-current={k === i ? 'step' : undefined}><span className="wiz__n">{k < i ? <Icon name="check" className="icon--sm" /> : k + 1}</span>{n}</li>)}
        </ol></nav>
        <div className="wiz-grid">
          <section className="panel" aria-labelledby="wz-title">
            <div className="panel__head"><div><h2 className="panel__title" id="wz-title">Langkah {i + 1} — {STEPS[i]}</h2>
              <p className="panel__meta">{['Apa yang dibutuhkan', 'Seberapa mendesak, sampai kapan', 'Ke mana pendonor datang', 'Periksa sebelum gelombang 1 dikirim'][i]}</p></div></div>
            <form className="panel__body wiz-body" noValidate onSubmit={e => e.preventDefault()}>{body}</form>
            <div className="wiz-foot">
              {i > 0 ? <button className="btn" type="button" onClick={() => { set({ step: i - 1, errors: {} }); window.scrollTo(0, 0); }}><Icon name="back" className="icon--sm" />Kembali</button>
                : <Link className="btn btn--quiet" href={R()}>Batal</Link>}
              <span className="wiz-foot__hint">Langkah {i + 1} dari 4</span>
              {i < 3 ? <button className="btn btn--primary" type="button" onClick={next}>Lanjut<Icon name="arrow" className="icon--sm" /></button>
                : <BusyButton className="btn btn--primary" disabled={!w.agree} busyLabel="Mengirim gelombang" success="Terkirim" keep min={700} onClick={send}><Icon name="send" className="icon--sm" /><span className="btn__label">Kirim permintaan</span></BusyButton>}
            </div>
          </section>
          <aside className="stack-4">
            <div className="guard"><Icon name="shield" className="icon--sm" /><span><b>Tanpa data pasien</b>Formulir ini sengaja tidak punya kolom data pasien. Jangan menuliskan nama, diagnosis, nomor RM, atau ruang rawat di kolom mana pun.</span></div>
            <section className="panel aside-sum" aria-labelledby="as-title">
              <div className="panel__head"><h2 className="panel__title" id="as-title">Ringkasan</h2></div>
              <div className="panel__body" style={{ paddingBlock: 'var(--s-2)' }}><dl className="kv">
                <Kv k="Komponen">{w.comp ? `${w.comp} · ${SD.COMPONENTS[w.comp].name}` : '—'}</Kv>
                <Kv k="Gol./Rh">{w.bt ? F.btText(w.bt, w.rh) : '—'}</Kv>
                <Kv k="Unit"><span className="num">{w.units}</span></Kv>
                <Kv k="Urgensi">{w.urg ? <UrgBadge level={w.urg} /> : '—'}</Kv>
                <Kv k="Stok kini"><span className="num">{st == null ? '—' : st + ' unit'}</span></Kv>
              </dl></div>
            </section>
          </aside>
        </div>
      </main>
    </>
  );
}

/* ---- H07 Stok darah --------------------------------------------------- */
export function Stock() {
  const toast = useToast();
  const timers = useRef({});
  const { me: s } = useRs();
  const { data: server, error, reload } = useQuery(() => rsService.stock(), [], { poll: 30000 });
  // Perubahan optimistis: angka langsung berubah, dikembalikan bila server menolak.
  const [pending, setPending] = useState({});
  if (!s) return null;
  if (!server) return error ? <LoadError title="Stok Darah" error={error} onRetry={reload} /> : <Loading title="Stok Darah" />;
  const stock = { ...server, ...pending };
  const low = [];
  SD.COMPONENT_ORDER.forEach(c => SD.BT_KEYS.forEach(k => { if ((stock[c + '|' + k] || 0) < SD.THRESHOLDS[c]) low.push(c + k); }));
  async function change(comp, key, d) {
    const k = comp + '|' + key;
    const before = stock[k] || 0;
    setPending(p => ({ ...p, [k]: Math.max(0, before + d) }));
    try {
      const v = await rsService.adjustStock(comp, key, d);
      await reload();
      setPending(p => { const n = { ...p }; delete n[k]; return n; });
      clearTimeout(timers.current[k]);
      timers.current[k] = setTimeout(() => toast(`Stok ${comp} ${F.btKeyText(key)} disimpan: ${v} unit.`), 700);
    } catch (e) {
      setPending(p => { const n = { ...p }; delete n[k]; return n; });
      toast(SD.errText(e), { type: 'error' });
    }
  }
  return (
    <>
      <Topbar title="Stok Darah" actions={<NewBtn />} />
      <main className="content" id="main">
        <section className="panel" aria-labelledby="st-title">
          <div className="panel__head"><div><h2 className="panel__title" id="st-title">Stok per komponen × golongan</h2>
            <p className="panel__meta">Tersimpan otomatis. Angka di bawah ambang aman ditandai dan menjadi saran urgensi saat membuat permintaan.</p></div>
            <span className="panel__meta">{low.length} sel di bawah ambang</span></div>
          <div className="table-scroll"><table className="data stock">
            <thead><tr><th scope="col" className="comp-col">Komponen</th>{SD.BT_KEYS.map(k => <th scope="col" key={k}><BtKey k={k} /></th>)}</tr></thead>
            <tbody>{SD.COMPONENT_ORDER.map(c => (
              <tr key={c}>
                <th scope="row" className="comp-col"><Comp c={c} /><span className="cell-sub">Ambang aman {SD.THRESHOLDS[c]} unit</span></th>
                {SD.BT_KEYS.map(k => {
                  const v = stock[c + '|' + k] || 0;
                  const cls = SD.stockLevel(c, v);
                  return (
                    <td key={k}>
                      <div className={'sc' + (cls ? ' sc--' + cls : '')}>
                        <button type="button" aria-label={`Kurangi ${c} ${F.btKeyText(k)}`} disabled={v <= 0} onClick={() => change(c, k, -1)}><Icon name="minus" className="icon--sm" /></button>
                        <output aria-live="polite" aria-label={`${c} ${F.btKeyText(k)}: ${v} unit`}>{v}</output>
                        <button type="button" aria-label={`Tambah ${c} ${F.btKeyText(k)}`} onClick={() => change(c, k, 1)}><Icon name="plus" className="icon--sm" /></button>
                      </div>
                      <span className={'sc__flag' + (cls ? ' sc__flag--' + cls : '')}>{cls === 'crit' ? 'Kritis' : cls === 'warn' ? 'Di bawah ambang' : ' '}</span>
                    </td>
                  );
                })}
              </tr>
            ))}</tbody>
          </table></div>
        </section>
        <p className="footnote"><Icon name="info" className="icon--sm" />Stok di sini adalah catatan ringkas untuk SIAGADARAH. Sistem inventaris bank darah rumah sakit tetap menjadi acuan resmi.</p>
      </main>
    </>
  );
}

/* ---- H08 Riwayat & laporan ------------------------------------------- */
export function HistoryRs() {
  const [days, setDays] = useState(30);
  const [comp, setComp] = useState('');
  const { me: s } = useRs();
  const { data: rows, error, reload, loading } = useQuery(() => rsService.history({ days, component: comp }), [days, comp]);
  if (!s) return null;
  if (!rows) return error ? <LoadError title="Riwayat & laporan" error={error} onRetry={reload} /> : <Loading title="Riwayat & laporan" />;
  const ful = rows.filter(v => v.req.status === 'fulfilled');
  const rate = rows.length ? Math.round(ful.length / rows.length * 100) : 0;
  const durs = ful.map(v => new Date(v.req.fulfilledAt) - new Date(v.req.createdAt)).filter(x => x > 0);
  const avg = durs.length ? durs.reduce((a, b) => a + b, 0) / durs.length : 0;
  const noShow = rows.reduce((a, v) => a + (v.stats.noShow || 0), 0);
  return (
    <>
      <Topbar title="Riwayat & laporan" actions={<NewBtn />} />
      <main className="content" id="main">
        <section className="stats" aria-label="Ringkasan periode">
          <div className="stat"><p className="stat__label">Permintaan selesai</p><p className="stat__value num">{rows.length}</p><p className="stat__sub">{days ? `${days} hari terakhir` : 'Sepanjang waktu'}</p></div>
          <div className="stat"><p className="stat__label">Tingkat pemenuhan</p><p className="stat__value num">{rows.length ? rate + '%' : '—'}</p><p className="stat__sub">{ful.length} terpenuhi</p></div>
          <div className="stat"><p className="stat__label">Rata-rata waktu pemenuhan</p><p className="stat__value num">{avg ? F.duration(avg) : '—'}</p><p className="stat__sub">Dari permintaan dibuat sampai pendonor terakhir tiba</p></div>
          <div className="stat"><p className="stat__label">Tidak hadir</p><p className="stat__value num">{noShow}</p><p className="stat__sub">Skor pendonor terkait sudah disesuaikan</p></div>
        </section>
        <section className="panel" aria-labelledby="hi-title" aria-busy={loading} style={{ opacity: loading ? 0.6 : 1, transition: 'opacity .15s' }}>
          <div className="panel__head"><div><h2 className="panel__title" id="hi-title">Permintaan lampau</h2><p className="panel__meta">Permintaan yang sudah terpenuhi atau ditutup</p></div></div>
          <div className="toolbar" style={{ paddingBlock: 'var(--s-2)' }}>
            <div className="seg" role="group" aria-label="Periode">{[[7, '7 hari'], [30, '30 hari'], [0, 'Semua']].map(([d, l]) => <button key={d} className="seg__btn" type="button" aria-pressed={days === d} style={{ minHeight: 32 }} onClick={() => setDays(d)}>{l}</button>)}</div>
            <div className="seg" role="group" aria-label="Komponen">{[['', 'Semua komponen'], ['PRC', 'PRC'], ['TC', 'TC'], ['FFP', 'FFP']].map(([c, l]) => <button key={c} className="seg__btn" type="button" aria-pressed={comp === c} style={{ minHeight: 32 }} onClick={() => setComp(c)}>{l}</button>)}</div>
          </div>
          {rows.length ? (
            <div className="table-scroll"><table className="data">
              <thead><tr><th scope="col">Tanggal</th><th scope="col">Komponen</th><th scope="col">Gol./Rh</th><th scope="col">Urgensi</th><th scope="col">Terpenuhi</th><th scope="col">Durasi</th><th scope="col">Tidak hadir</th><th scope="col">Status</th><th scope="col"><span className="visually-hidden">Aksi</span></th></tr></thead>
              <tbody>{rows.map(v => {
                const r = v.req;
                const dur = r.closedAt ? new Date(r.closedAt) - new Date(r.createdAt) : 0;
                return (
                  <tr key={r.id}>
                    <td className="cell-strong" style={{ whiteSpace: 'nowrap' }}>{F.date(r.createdAt)}<span className="cell-sub">{F.time(r.createdAt)}</span></td>
                    <td><Comp c={r.component} /></td><td><Rh t={r.bloodType} rh={r.rhesus} /></td><td><UrgBadge level={r.urgencyLevel} /></td>
                    <td><Units id={r.id} locked={v.stats.arrived} needed={r.donorsNeeded} /></td>
                    <td className="num" style={{ whiteSpace: 'nowrap' }}>{dur ? F.duration(dur) : '—'}</td>
                    <td className="num">{v.stats.noShow || 0}</td>
                    <td><ReqStatus v={v} /></td>
                    <td>{!r.summary && <Link className="btn btn-row" href={R('/permintaan/detail', 'id=' + r.id)}>Lihat</Link>}</td>
                  </tr>
                );
              })}</tbody>
            </table></div>
          ) : <Empty art="table" title="Belum ada permintaan pada periode ini" body="Ubah periode atau komponen untuk melihat data lain." />}
        </section>
      </main>
    </>
  );
}

/* ---- H09 Pengaturan RS (termasuk PWA petugas) ------------------------- */
export function Settings() {
  const toast = useToast();
  const modal = useModal();
  const router = useRouter();
  const pwa = usePwa();
  const { me: s, reloadMe } = useRs();
  const staffQ = useQuery(() => rsService.staff(), []);
  const h0 = s && s.hospital;
  const [f, setF] = useState(() => h0 ? { name: h0.name, kind: h0.kind, unit: h0.unit || '', address: h0.address, lat: String(h0.lat), lng: String(h0.lng), phone: F.phone(h0.phone), hours: h0.openHours } : {});
  const [nameErr, setNameErr] = useState('');
  if (!s) return null;
  const h = s.hospital;
  const staff = staffQ.data || [];
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  async function save() {
    if (f.name.trim().length < 3) { setNameErr('Nama minimal 3 huruf.'); return false; }
    setNameErr('');
    const lat = +f.lat, lng = +f.lng;
    if (isNaN(lat) || isNaN(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) { toast('Koordinat tidak valid.', { type: 'error' }); return false; }
    try {
      await rsService.updateHospital({ name: f.name, kind: f.kind, unit: f.unit, address: f.address, lat, lng, phone: f.phone.replace(/[^\d]/g, ''), openHours: f.hours });
    } catch (e) {
      if (e.errors && e.errors.name) { setNameErr(e.errors.name[0]); return false; }
      throw e;
    }
    await reloadMe();
    toast('Profil rumah sakit disimpan.');
  }
  async function addStaff() {
    const ok = await modal({
      title: 'Tambah akun staf', initial: { name: '', phone: '', pos: 'Petugas UTD' },
      body: ctx => (
        <>
          <div className="field"><label className="field__label" htmlFor="ns-name">Nama</label><input className="input" id="ns-name" autoComplete="off" value={ctx.values.name} onChange={e => ctx.set('name', e.target.value)} /></div>
          <div className="field"><label className="field__label" htmlFor="ns-phone">Nomor HP</label><input className="input" id="ns-phone" type="tel" placeholder="08xx xxxx xxxx" value={ctx.values.phone} onChange={e => ctx.set('phone', e.target.value)} /></div>
          <div className="field"><label className="field__label" htmlFor="ns-pos">Jabatan</label>
            <Select id="ns-pos" value={ctx.values.pos} onChange={v => ctx.set('pos', v)}>{['Petugas UTD', 'Perawat', 'Analis Laboratorium', 'Administrasi', 'Kepala UTD'].map(p => <option key={p}>{p}</option>)}</Select></div>
          <p className="field__hint">Kata sandi awal: nakes123. Minta staf menggantinya setelah masuk pertama kali.</p>
        </>
      ),
      confirmLabel: 'Buat akun', busyLabel: 'Membuat',
      onConfirm: async (v, ctx) => {
        if (v.name.trim().length < 3) { ctx.setError('Nama minimal 3 huruf.'); return false; }
        if (!/^08\d{8,11}$/.test(v.phone.replace(/\D/g, '').replace(/^62/, '0'))) { ctx.setError('Gunakan nomor HP Indonesia, mis. 0812 3456 7890.'); return false; }
        try { await rsService.addStaff({ name: v.name.trim(), phone: v.phone, position: v.pos }); }
        catch (e) { if (e.errors) { ctx.setError(Object.values(e.errors)[0][0]); return false; } throw e; }
      }
    });
    if (ok) { staffQ.reload(); toast('Akun staf dibuat.'); }
  }
  async function logout() {
    const ok = await modal({ title: 'Keluar dari dashboard?', text: 'Permintaan yang berjalan tetap berjalan. Staf lain tetap bisa memantaunya.', confirmLabel: 'Keluar', tone: 'danger', busyLabel: 'Keluar',
      onConfirm: async () => { await rsService.logout(); } });
    if (ok) { await reloadMe(); router.push(R('/masuk')); }
  }
  return (
    <>
      <Topbar title="Pengaturan" />
      <main className="content" id="main">
        <div className="split" style={{ alignItems: 'start' }}>
          <section className="panel" aria-labelledby="pr-title">
            <div className="panel__head"><div><h2 className="panel__title" id="pr-title">Profil rumah sakit</h2><p className="panel__meta">Dipakai sebagai isian awal setiap permintaan</p></div></div>
            <form className="panel__body form-panel" noValidate onSubmit={e => e.preventDefault()}>
              <div className="fgrid">
                <div className="field full"><label className="field__label" htmlFor="hs-name">Nama</label><input className="input" id="hs-name" value={f.name} aria-invalid={!!nameErr} onChange={e => set('name', e.target.value)} />{nameErr && <p className="field__error">{nameErr}</p>}</div>
                <div className="field"><span className="field__label" id="hs-kind">Jenis</span>
                  <div className="seg seg--block" role="radiogroup" aria-labelledby="hs-kind" style={{ gridTemplateColumns: '1fr 1fr' }}>
                    <button className="seg__btn" type="button" role="radio" aria-checked={f.kind === 'RS'} onClick={() => set('kind', 'RS')}>Rumah sakit</button>
                    <button className="seg__btn" type="button" role="radio" aria-checked={f.kind === 'UTD'} onClick={() => set('kind', 'UTD')}>UTD</button>
                  </div></div>
                <div className="field"><label className="field__label" htmlFor="hs-unit">Nama unit</label><input className="input" id="hs-unit" value={f.unit} onChange={e => set('unit', e.target.value)} /></div>
                <div className="field full"><label className="field__label" htmlFor="hs-addr">Alamat</label><textarea className="input" id="hs-addr" rows={2} value={f.address} onChange={e => set('address', e.target.value)} /></div>
                <div className="field"><label className="field__label" htmlFor="hs-lat">Lintang</label><input className="input num" id="hs-lat" inputMode="decimal" value={f.lat} onChange={e => set('lat', e.target.value)} /></div>
                <div className="field"><label className="field__label" htmlFor="hs-lng">Bujur</label><input className="input num" id="hs-lng" inputMode="decimal" value={f.lng} onChange={e => set('lng', e.target.value)} /></div>
                <div className="field"><label className="field__label" htmlFor="hs-phone">Telepon</label><input className="input" id="hs-phone" type="tel" value={f.phone} onChange={e => set('phone', e.target.value)} /></div>
                <div className="field"><label className="field__label" htmlFor="hs-hours">Jam layanan</label><input className="input" id="hs-hours" value={f.hours} onChange={e => set('hours', e.target.value)} /></div>
              </div>
              <div className="form-actions">
                <a className="btn btn--quiet" href={F.mapUrl(h.lat, h.lng)} target="_blank" rel="noopener noreferrer"><Icon name="map" className="icon--sm" />Cek di peta</a>
                <BusyButton type="submit" className="btn btn--primary" busyLabel="Menyimpan" success="Tersimpan" onClick={save}><span className="btn__label">Simpan profil</span></BusyButton>
              </div>
            </form>
          </section>
          <div className="stack-4" style={{ gap: 'var(--s-5)' }}>
            <section className="panel" aria-labelledby="sf-title">
              <div className="panel__head"><div><h2 className="panel__title" id="sf-title">Akun staf</h2><p className="panel__meta">{staffQ.data ? `${staff.length} akun` : staffQ.error ? SD.errText(staffQ.error) : 'Memuat…'} · semua bisa membuat permintaan dan menandai kedatangan</p></div>
                <button className="btn btn-row" type="button" onClick={addStaff}><Icon name="plus" className="icon--sm" />Tambah staf</button></div>
              <div className="table-scroll"><table className="data">
                <thead><tr><th scope="col">Nama</th><th scope="col">Jabatan</th><th scope="col">HP</th></tr></thead>
                <tbody>{staff.map(x => <tr key={x.userId}><td className="cell-strong">{x.user.name}{x.userId === s.user.id && <> <span className="badge badge--muted">Kamu</span></>}</td><td>{x.position}</td><td className="num">{F.phone(x.user.phone)}</td></tr>)}</tbody>
              </table></div>
            </section>
            <section className="panel" aria-labelledby="app-title">
              <div className="panel__head"><div><h2 className="panel__title" id="app-title">Aplikasi petugas</h2>
                <p className="panel__meta">Pasang dashboard di komputer atau tablet UTD supaya terbuka dalam jendela sendiri, satu klik dari desktop.</p></div></div>
              <div className="panel__body stack-3">
                {pwa.standalone ? <p className="panel__meta"><Icon name="check" className="icon--sm" /> Sudah terpasang di perangkat ini.</p>
                  : pwa.can ? <BusyButton className="btn btn--primary" style={{ width: 'fit-content' }} busyLabel="Memasang" onClick={async () => { const ok = await SD.pwa.prompt(); if (ok) toast('SIAGADARAH terpasang di perangkat ini.'); }}><Icon name="download" className="icon--sm" />Pasang aplikasi</BusyButton>
                    : <p className="panel__meta">Di Chrome atau Edge: klik ikon instal di ujung kanan kolom alamat, atau menu ⋮ → <b>Instal SIAGADARAH Petugas</b>. Di tablet: menu browser → <b>Tambahkan ke layar utama</b>. Perlu dibuka lewat alamat web (https).</p>}
              </div>
            </section>
            <section className="panel" aria-labelledby="lo-title">
              <div className="panel__head"><h2 className="panel__title" id="lo-title">Sesi</h2></div>
              <div className="panel__body stack-3"><p className="panel__meta">Masuk sebagai {s.user.name} · {s.staff.position}</p>
                <button className="btn btn--danger" type="button" style={{ width: 'fit-content' }} onClick={logout}><Icon name="logout" className="icon--sm" />Keluar</button></div>
            </section>
          </div>
        </div>
      </main>
    </>
  );
}

/* ---- H01 Masuk petugas ------------------------------------------------ */
export function LoginRs() {
  const router = useRouter();
  const { reloadMe } = useRs();
  const [demo] = useState(() => rsService.demoAccount());
  const [id, setId] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [emailErr, setEmailErr] = useState('');
  return (
    <main className="auth" id="main">
      <div className="auth__card">
        <div className="auth__brand"><span className="mark" aria-hidden="true" /><span className="brand__name">SIAGADARAH</span></div>
        <div><h1 className="auth__title">Masuk petugas</h1><p className="auth__sub">Untuk staf RS dan UTD. Pendaftaran baru harus melalui verifikasi admin platform.</p></div>
        <form noValidate onSubmit={e => e.preventDefault()}>
          <div className="field"><label className="field__label" htmlFor="lf-id">Email</label><input className="input" id="lf-id" type="email" autoComplete="username" value={id} aria-invalid={!!emailErr} onChange={e => { setId(e.target.value); setEmailErr(''); setErr(''); }} />
            {emailErr && <p className="field__error" role="alert">{emailErr}</p>}</div>
          <div className="field"><label className="field__label" htmlFor="lf-pw">Kata sandi</label><input className="input" id="lf-pw" type="password" autoComplete="current-password" value={pw} aria-invalid={!!err} onChange={e => setPw(e.target.value)} />
            {err && <p className="field__error" role="alert">{err}</p>}</div>
          <BusyButton type="submit" className="btn btn--primary btn--lg" busyLabel="Masuk" min={450} onClick={async () => {
            setErr('');
            setEmailErr('');
            const email = id.trim();
            if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setEmailErr('Masukkan alamat email yang valid.'); return false; }
            if (!pw) { setErr('Isi kata sandi.'); return false; }
            try { await rsService.login(email, pw); }
            catch (x) {
              if (x.status === 0 || x.status >= 500) throw x;
              if (x.errors?.email?.[0]) setEmailErr(x.errors.email[0]);
              else setErr(SD.errText(x));
              return false;
            }
            await reloadMe();
            router.push(R());
          }}><span className="btn__label">Masuk</span></BusyButton>
        </form>
        {demo && <div className="auth__hint"><span>Akun demo: <b>{demo.email}</b> · <b>nakes123</b></span><button className="btn btn-row" type="button" onClick={() => { setId(demo.email); setPw('nakes123'); }}>Isi otomatis</button></div>}
        {USE_BACKEND && <p className="small" style={{ textAlign: 'center' }}>Belum punya akun? <Link href={R('/daftar')}>Daftar sebagai petugas RS/UTD</Link></p>}
        <p className="auth__foot"><a href="/pendonor/masuk/">Masuk sebagai pendonor</a> · <a href="/">Beranda SIAGADARAH</a></p>
      </div>
    </main>
  );
}

export function RegisterRs() {
  const [values, setValues] = useState({
    name: '', email: '', password: '', password_confirmation: '',
    hospitalName: '', kind: 'UTD', unit: '', address: '', city: '', phone: '',
    latitude: '', longitude: '', openHours: ''
  });
  const [strFile, setStrFile] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const set = (key, value) => setValues(current => ({ ...current, [key]: value }));

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    setError('');
    const requiredValues = [
      values.name, values.email, values.password, values.password_confirmation,
      values.hospitalName, values.unit, values.address, values.city, values.phone,
      values.latitude, values.longitude, values.openHours
    ];
    if (requiredValues.some(value => !value.trim())) {
      setError('Lengkapi semua field pendaftaran.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) {
      setError('Masukkan alamat email yang valid.');
      return;
    }
    if (values.password !== values.password_confirmation) {
      setError('Konfirmasi kata sandi tidak sama.');
      return;
    }
    const latitude = Number(values.latitude);
    const longitude = Number(values.longitude);
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      setError('Koordinat latitude dan longitude tidak valid.');
      return;
    }
    const extension = strFile?.name.split('.').pop().toLowerCase();
    if (!strFile || !['pdf', 'jpg', 'jpeg', 'png'].includes(extension)) {
      setError('Unggah dokumen STR dalam format PDF, JPG, atau PNG.');
      return;
    }

    const formData = new FormData();
    formData.append('name', values.name.trim());
    formData.append('email', values.email.trim());
    formData.append('password', values.password);
    formData.append('password_confirmation', values.password_confirmation);
    formData.append('role', 'nakes');
    formData.append('device_name', 'SiagaDarah Nakes');
    formData.append('hospital[name]', values.hospitalName.trim());
    formData.append('hospital[kind]', values.kind);
    formData.append('hospital[unit]', values.unit.trim());
    formData.append('hospital[address]', values.address.trim());
    formData.append('hospital[city]', values.city.trim());
    formData.append('hospital[phone]', values.phone.trim());
    formData.append('hospital[latitude]', String(latitude));
    formData.append('hospital[longitude]', String(longitude));
    formData.append('hospital[open_hours]', values.openHours.trim());
    formData.append('str', strFile);

    setSaving(true);
    try {
      await rsService.register(formData);
      setSubmitted(true);
    } catch (e) {
      const validationMessage = e.errors && Object.values(e.errors).flat()
        .find(message => typeof message === 'string' && message.trim());
      setError(validationMessage || SD.errText(e));
      setSaving(false);
    }
  }

  if (!USE_BACKEND) {
    return (
      <main className="auth" id="main">
        <div className="auth__card">
          <div className="auth__brand"><span className="mark" aria-hidden="true" /><span className="brand__name">SIAGADARAH</span></div>
          <h1 className="auth__title">Pendaftaran petugas tidak tersedia</h1>
          <p className="auth__sub">Pendaftaran nakes memerlukan koneksi ke API.</p>
          <Link className="btn btn--primary" href={R('/masuk')}>Kembali ke masuk</Link>
        </div>
      </main>
    );
  }

  return (
    <main className="auth" id="main">
      <div className="auth__card auth__card--wide">
        <div className="auth__brand"><span className="mark" aria-hidden="true" /><span className="brand__name">SIAGADARAH</span></div>
        <div><h1 className="auth__title">Daftar petugas RS/UTD</h1><p className="auth__sub">Lengkapi profil fasilitas dan unggah dokumen STR. Pendaftaran menunggu verifikasi admin.</p></div>
        {submitted ? (
          <div className="stack-3">
            <div className="alert alert--ok" role="status"><Icon name="check" className="alert__icon" /><div className="alert__body">
              <p className="alert__title">Pendaftaran diterima</p><p className="alert__text">Verifikasi fasilitas dan STR oleh admin diperlukan sebelum akun dapat digunakan.</p>
            </div></div>
            <Link className="btn btn--primary" href={R('/masuk')}>Ke masuk petugas</Link>
          </div>
        ) : (
          <form className="form-panel stack-4" noValidate onSubmit={submit}>
            <div className="fgrid">
              <div className="field"><label className="field__label" htmlFor="nakes-name">Nama lengkap</label>
                <input className="input" id="nakes-name" autoComplete="name" required value={values.name} onChange={event => set('name', event.target.value)} /></div>
              <div className="field"><label className="field__label" htmlFor="nakes-email">Email</label>
                <input className="input" id="nakes-email" type="email" autoComplete="email" required value={values.email} onChange={event => set('email', event.target.value)} /></div>
              <div className="field"><label className="field__label" htmlFor="nakes-password">Kata sandi</label>
                <input className="input" id="nakes-password" type="password" autoComplete="new-password" required value={values.password} onChange={event => set('password', event.target.value)} /></div>
              <div className="field"><label className="field__label" htmlFor="nakes-password-confirmation">Konfirmasi kata sandi</label>
                <input className="input" id="nakes-password-confirmation" type="password" autoComplete="new-password" required value={values.password_confirmation} onChange={event => set('password_confirmation', event.target.value)} /></div>
              <div className="field full"><label className="field__label" htmlFor="nakes-hospital-name">Nama RS/UTD</label>
                <input className="input" id="nakes-hospital-name" required value={values.hospitalName} onChange={event => set('hospitalName', event.target.value)} /></div>
              <div className="field"><label className="field__label" htmlFor="nakes-kind">Jenis fasilitas</label>
                <Select id="nakes-kind" value={values.kind} onChange={value => set('kind', value)}><option value="RS">Rumah sakit</option><option value="UTD">UTD</option></Select></div>
              <div className="field"><label className="field__label" htmlFor="nakes-unit">Unit</label>
                <input className="input" id="nakes-unit" required value={values.unit} onChange={event => set('unit', event.target.value)} /></div>
              <div className="field full"><label className="field__label" htmlFor="nakes-address">Alamat</label>
                <input className="input" id="nakes-address" autoComplete="street-address" required value={values.address} onChange={event => set('address', event.target.value)} /></div>
              <div className="field"><label className="field__label" htmlFor="nakes-city">Kota</label>
                <input className="input" id="nakes-city" autoComplete="address-level2" required value={values.city} onChange={event => set('city', event.target.value)} /></div>
              <div className="field"><label className="field__label" htmlFor="nakes-phone">Telepon RS/UTD</label>
                <input className="input" id="nakes-phone" type="tel" autoComplete="tel" required value={values.phone} onChange={event => set('phone', event.target.value)} /></div>
              <div className="field"><label className="field__label" htmlFor="nakes-latitude">Latitude</label>
                <input className="input num" id="nakes-latitude" type="number" step="any" min="-90" max="90" required value={values.latitude} onChange={event => set('latitude', event.target.value)} /></div>
              <div className="field"><label className="field__label" htmlFor="nakes-longitude">Longitude</label>
                <input className="input num" id="nakes-longitude" type="number" step="any" min="-180" max="180" required value={values.longitude} onChange={event => set('longitude', event.target.value)} /></div>
              <div className="field full"><label className="field__label" htmlFor="nakes-open-hours">Jam operasional</label>
                <input className="input" id="nakes-open-hours" required value={values.openHours} onChange={event => set('openHours', event.target.value)} /></div>
              <div className="field full"><label className="field__label" htmlFor="nakes-str">Dokumen STR (PDF/JPG/PNG)</label>
                <input className="input" id="nakes-str" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" required onChange={event => setStrFile(event.target.files?.[0] || null)} />
                <p className="field__hint">Dokumen STR dikirim ke API untuk diverifikasi admin.</p></div>
            </div>
            {error && <p className="field__error" role="alert">{error}</p>}
            <button className="btn btn--primary" type="submit" disabled={saving}>{saving ? 'Mengirim pendaftaran…' : 'Daftar'}</button>
            <p className="small" style={{ textAlign: 'center' }}>Sudah punya akun? <Link href={R('/masuk')}>Masuk petugas</Link></p>
          </form>
        )}
      </div>
    </main>
  );
}
