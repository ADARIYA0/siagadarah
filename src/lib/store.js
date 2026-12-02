/* ==========================================================================
   SIAGADARAH — service layer (docs/04)
   UI hanya bicara dengan SD.api. Implementasi saat ini: localStorage + seed.
   Mengganti backend = mengganti file ini, bukan merombak UI.
   ========================================================================== */
import { SD } from './core.js';
import './seed.js';

/* Dipanggil sekali di browser (localStorage tidak ada di server). */
export function initStore() {
  if (SD.api) return SD.api;
  (function (SD) {
    'use strict';

    const KEY = 'siagadarah.db';
    const SES = 'siagadarah.session.';
    const LEAD = 'siagadarah.leader';
    const D = SD.DEFAULTS;
    const MIN = 60000;
    const tabId = Math.random().toString(36).slice(2);

    let db = null;
    const subs = new Set();
    let I = null; // indeks

    SD.now = function () { return Date.now() + ((db && db.clockOffsetMs) || 0); };
    const nowIso = () => new Date(SD.now()).toISOString();
    const iso = t => new Date(t).toISOString();
    const ms = v => new Date(v).getTime();

    /* ---- Persistensi ------------------------------------------------------ */
    function read() {
      try { const raw = localStorage.getItem(KEY); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
    }
    function write() {
      try { localStorage.setItem(KEY, JSON.stringify(db)); }
      catch (e) { console.error(e); if (SD.toast) SD.toast(SD.errText(e), { type: 'error' }); }
    }
    function reindex() {
      I = { users: new Map(), donors: new Map(), hosp: new Map(), req: new Map(), wave: new Map(), ticket: new Map(), byReq: new Map(), byDonor: new Map(), staff: new Map() };
      db.users.forEach(u => I.users.set(u.id, u));
      db.donors.forEach(d => I.donors.set(d.userId, d));
      db.hospitals.forEach(h => I.hosp.set(h.id, h));
      db.requests.forEach(r => I.req.set(r.id, r));
      db.waves.forEach(w => I.wave.set(w.id, w));
      db.staff.forEach(s => I.staff.set(s.userId, s));
      db.tickets.forEach(t => idxTicket(t));
    }
    function idxTicket(t) {
      I.ticket.set(t.id, t);
      if (!I.byReq.has(t.requestId)) I.byReq.set(t.requestId, []);
      I.byReq.get(t.requestId).push(t);
      if (!I.byDonor.has(t.donorId)) I.byDonor.set(t.donorId, []);
      I.byDonor.get(t.donorId).push(t);
    }
    function seedFresh() {
      db = SD.seed.empty();
      reindex();
      SD.seed.populate(db, E);
      reindex();
      write();
    }
    function ensure() {
      if (!db) {
        const d = read();
        if (d && d.seedVersion === SD.CONFIG.SEED_VERSION) { db = d; reindex(); }
        else seedFresh();
      }
      return db;
    }
    function emit(src) { subs.forEach(fn => { try { fn(src); } catch (e) { console.error(e); } }); }
    function txn(fn) {
      const fresh = read();
      if (fresh && fresh.seedVersion === SD.CONFIG.SEED_VERSION) { db = fresh; reindex(); } else ensure();
      const out = fn(db);
      write();
      emit('local');
      return out;
    }
    window.addEventListener('storage', e => {
      if (e.key !== KEY) return;
      if (!e.newValue) { db = null; ensure(); }
      else { try { db = JSON.parse(e.newValue); reindex(); } catch (err) { return; } }
      emit('remote');
    });

    /* ---- Mesin (dipakai API & seed) ------------------------------------- */
    function hashPw(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return 'h' + h.toString(16); }
    function normPhone(p) { let d = String(p || '').replace(/\D/g, ''); if (d.startsWith('62')) d = '0' + d.slice(2); return d; }
    function toRad(x) { return x * Math.PI / 180; }
    function dist(a, b) {
      const R = 6371, dLat = toRad(b.lat - a.lat), dLng = toRad(b.lng - a.lng);
      const s = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
      return 2 * R * Math.asin(Math.sqrt(s));
    }
    const ACTIVE_STATES = ['sent', 'opened', 'screened_ok', 'locked'];
    const OFFER_STATES = ['sent', 'opened'];
    const NEXT = {
      sent: ['opened', 'expired', 'cancelled'],
      opened: ['screened_ok', 'screened_failed', 'expired', 'cancelled'],
      screened_ok: ['locked', 'cancelled'],
      locked: ['arrived', 'no_show', 'cancelled']
    };
    const RANK = { sent: 0, opened: 1, screened_ok: 2, locked: 3, arrived: 4 };

    const E = {
      dist,
      id(prefix) { db.seq = (db.seq || 100) + 1; return prefix + db.seq.toString(36); },
      code(comp) {
        let c;
        do { c = comp + '-' + Math.floor(Math.random() * 65536).toString(16).toUpperCase().padStart(4, '0'); } while (db.codes[c]);
        db.codes[c] = 1;
        return c;
      },
      addUser(o) {
        const u = { id: E.id('u'), role: o.role, name: o.name, phone: normPhone(o.phone), email: o.email ? o.email.toLowerCase() : undefined, passwordHash: hashPw(o.password || ''), createdAt: o.createdAt || nowIso(), active: o.active !== false, demo: !!o.demo };
        if (o.position) u.position = o.position;
        db.users.push(u); I.users.set(u.id, u); return u;
      },
      addDonor(o) { db.donors.push(o); I.donors.set(o.userId, o); return o; },
      addHospital(o) { const h = Object.assign({ id: E.id('h') }, o); db.hospitals.push(h); I.hosp.set(h.id, h); return h; },
      addStaff(o) { db.staff.push(o); I.staff.set(o.userId, o); return o; },
      addRequest(o) { const r = Object.assign({ id: E.id('r') }, o); db.requests.push(r); I.req.set(r.id, r); return r; },
      addWave(o) { const w = Object.assign({ id: E.id('w') }, o); db.waves.push(w); I.wave.set(w.id, w); return w; },
      addTicket(o, comp) { const t = Object.assign({ id: E.id('t'), code: E.code(comp) }, o); t.changedAt = t.changedAt || t.sentAt; db.tickets.push(t); idxTicket(t); return t; },
      addTrustEvent(o) { const ev = Object.assign({ id: E.id('e') }, o); db.trustEvents.push(ev); return ev; },
      addNotification(o) { const n = Object.assign({ id: E.id('n'), isRead: false, createdAt: nowIso() }, o); db.notifications.push(n); return n; },
      addActivity(o) { db.activity.push({ id: E.id('a'), text: o.text, kind: o.kind || '', actor: o.actor, at: o.at || nowIso() }); },

      waveEnd(w) { return ms(w.dispatchedAt) + D.responseWindowMin * MIN; },
      wavesOf(req) { return db.waves.filter(w => w.requestId === req.id).sort((a, b) => a.number - b.number); },
      ticketsOf(req) { return I.byReq.get(req.id) || []; },
      lockedCount(req) { return E.ticketsOf(req).filter(t => t.state === 'locked' || t.state === 'arrived').length; },
      arrivedCount(req) { return E.ticketsOf(req).filter(t => t.state === 'arrived').length; },

      candidates(req, radiusKm) {
        const h = I.hosp.get(req.hospitalId);
        const ticketed = new Set(E.ticketsOf(req).map(t => t.donorId));
        const busy = new Set(db.tickets.filter(t => t.state === 'locked').map(t => t.donorId));
        const out = [];
        for (const d of db.donors) {
          if (d.bloodType !== req.bloodType || d.rhesus !== req.rhesus) continue;
          if (!d.isAvailable || !d.bloodTypeConfirmed || d.trustScore < D.minTrustScore) continue;
          if (ticketed.has(d.userId) || busy.has(d.userId)) continue;
          const u = I.users.get(d.userId);
          if (!u || !u.active || d.lat == null) continue;
          const km = dist(d, h);
          if (km <= radiusKm) out.push({ d, km });
        }
        // Urutan: jarak, dengan sedikit bobot Trust Score (docs/03 §2.2).
        out.sort((a, b) => (a.km - (a.d.trustScore - 70) * 0.02) - (b.km - (b.d.trustScore - 70) * 0.02));
        return out;
      },

      dispatchWave(req, number, at, opts) {
        opts = opts || {};
        const h = I.hosp.get(req.hospitalId);
        const radius = Math.min(D.waveRadiusKmStart * Math.pow(D.waveRadiusMultiplier, number - 1), D.waveRadiusKmCap);
        const size = D.waveSize * Math.pow(2, Math.min(number, D.maxWaves) - 1);
        const cands = E.candidates(req, radius);
        let picked = cands.slice(0, size);
        if (opts.force) {
          opts.force.forEach(f => {
            const donorId = SD.seed && f.key ? db.users.find(u => u.role === 'donor' && u.name === seedName(f.key)).id : f.donorId;
            if (picked.some(c => c.d.userId === donorId)) return;
            const d = I.donors.get(donorId);
            const entry = { d, km: dist(d, h) };
            if (picked.length >= size) picked[picked.length - 1] = entry; else picked.push(entry);
          });
        }
        const atIso = iso(at);
        const wave = E.addWave({ requestId: req.id, number, radiusKm: radius, size, ticketCount: picked.length, dispatchedAt: atIso, manual: !!opts.manual });
        const comp = req.component, bt = SD.fmt.btText(req.bloodType, req.rhesus);
        const windowEnd = iso(at + D.responseWindowMin * MIN);
        picked.forEach(c => {
          const t = E.addTicket({ requestId: req.id, waveId: wave.id, donorId: c.d.userId, state: 'sent', sentAt: atIso, responseDeadline: windowEnd, distanceKm: Math.round(c.km * 10) / 10 }, comp);
          E.addNotification({
            userId: c.d.userId, type: 'ticket_new', title: `Tiket baru: ${comp} ${bt}`,
            body: `${h.name} · ${SD.fmt.km(t.distanceKm)} · ${SD.URGENCY[req.urgencyLevel].label}. Buka untuk melihat detail.`,
            payload: { ticketId: t.id }, createdAt: atIso, isRead: !!opts.seed && (at + D.responseWindowMin * MIN < Date.now())
          });
        });
        E.addActivity({ text: `<b>${SD.esc(h.name)}</b> mengirim Gelombang ${number} untuk ${comp} ${bt}`, kind: req.urgencyLevel === 'kritis' ? 'crit' : '', at: atIso });
        return wave;
      },

      notifyDonor(t, type, title, body, at) {
        E.addNotification({ userId: t.donorId, type, title, body, payload: { ticketId: t.id }, createdAt: at || nowIso() });
      },

      transition(t, to, meta) {
        meta = meta || {};
        const allowed = NEXT[t.state] || [];
        if (!allowed.includes(to)) throw SD.UserError(stateError(t.state));
        const at = meta.at || nowIso();
        const req = I.req.get(t.requestId), h = I.hosp.get(req.hospitalId);
        const donorUser = I.users.get(t.donorId);
        t.state = to; t.changedAt = at;
        switch (to) {
          case 'opened': t.openedAt = at; break;
          case 'screened_ok': t.screenedAt = at; break;
          case 'screened_failed': t.screenedAt = at; t.resolvedAt = at; t.note = meta.note; break;
          case 'locked':
            t.lockedAt = at;
            t.arrivalDeadline = iso(ms(at) + D.arrivalWindowMin * MIN);
            E.notifyDonor(t, 'ticket_status', 'Jadwal terkunci', `Datang ke ${h.name} sebelum ${SD.fmt.time(t.arrivalDeadline)}. Tunjukkan kode ${t.code} ke petugas.`, at);
            E.closeIfFull(req, at);
            break;
          case 'arrived':
            t.resolvedAt = at;
            E.notifyDonor(t, 'thanks', 'Terima kasih, donasimu tercatat', `Petugas ${h.name} sudah mengonfirmasi kedatanganmu pada tiket ${t.code}.`, at);
            E.addActivity({ text: `<b>${SD.esc(donorUser.name)}</b> tiba di ${SD.esc(h.name)} · tiket ${t.code}`, kind: 'ok', at });
            E.recompute(req, at);
            break;
          case 'no_show': {
            t.resolvedAt = at; t.note = meta.note;
            const d = I.donors.get(t.donorId);
            const before = d.trustScore;
            d.trustScore = Math.max(0, d.trustScore - D.noShowPenalty);
            E.addTrustEvent({ donorId: t.donorId, ticketId: t.id, delta: d.trustScore - before, reason: 'no_show', note: `Tidak hadir pada tiket ${t.code}`, createdAt: at });
            E.notifyDonor(t, 'score', `Skor berkurang ${before - d.trustScore} poin`, `Kamu tercatat tidak hadir pada tiket ${t.code}. Kalau berhalangan, batalkan saja dari tiket supaya kami bisa mencari pengganti.`, at);
            E.addActivity({ text: `Skor <b>${SD.esc(donorUser.name)}</b> turun ${before - d.trustScore} poin · tidak hadir pada tiket ${t.code}`, kind: 'crit', actor: meta.actor, at });
            break;
          }
          case 'cancelled':
            t.resolvedAt = at; t.cancelBy = meta.by || 'system'; t.note = meta.note;
            if (meta.by === 'rs') E.notifyDonor(t, 'ticket_status', 'Permintaan dibatalkan rumah sakit', `${h.name} membatalkan permintaan untuk tiket ${t.code}. Tidak perlu datang, dan skormu tidak berubah.`, at);
            if (meta.by === 'system') E.notifyDonor(t, 'ticket_status', 'Kebutuhan sudah terpenuhi', `Slot untuk tiket ${t.code} sudah terisi. Terima kasih sudah bersedia — skormu tidak berubah.`, at);
            if (meta.by === 'donor' && meta.wasLocked) E.addActivity({ text: `<b>${SD.esc(donorUser.name)}</b> membatalkan tiket ${t.code} yang sudah terkunci`, kind: '', at });
            break;
          case 'expired':
            t.resolvedAt = at;
            E.notifyDonor(t, 'ticket_status', `Tiket ${t.code} kedaluwarsa`, 'Window respons sudah lewat. Tidak apa-apa — skormu tidak berubah.', at);
            break;
        }
      },

      closeIfFull(req, at) {
        if (E.lockedCount(req) < req.donorsNeeded) return;
        E.ticketsOf(req).filter(t => ['sent', 'opened', 'screened_ok'].includes(t.state))
          .forEach(t => E.transition(t, 'cancelled', { by: 'system', note: 'Slot terpenuhi', at }));
      },
      recompute(req, at) {
        if (req.status !== 'matching') return;
        E.closeIfFull(req, at);
        if (E.arrivedCount(req) >= req.donorsNeeded) {
          req.status = 'fulfilled';
          const arrivals = E.ticketsOf(req).filter(t => t.state === 'arrived').map(t => ms(t.resolvedAt));
          req.fulfilledAt = iso(Math.max(...arrivals, 0) || ms(at));
          req.closedAt = req.fulfilledAt;
          const h = I.hosp.get(req.hospitalId);
          E.addActivity({ text: `Permintaan <b>${req.component} ${SD.fmt.btText(req.bloodType, req.rhesus)}</b> di ${SD.esc(h.name)} terpenuhi`, kind: 'ok', at: req.fulfilledAt });
        }
      },

      /* Seed: menempatkan tiket pada state tertentu dengan timestamp masuk akal. */
      seedState(t, target, at, T, agoMin) {
        const req = I.req.get(t.requestId), h = I.hosp.get(req.hospitalId);
        const user = I.users.get(t.donorId);
        const span = Math.max(0.4, Math.min(3, agoMin * 0.55));
        const openedAt = at + (0.3 + Math.random() * span) * MIN;
        const screenedAt = openedAt + 40000;
        const lockedAt = screenedAt + 25000;
        const set = o => Object.assign(t, o, { state: target === 'closed' ? 'cancelled' : target, changedAt: o.resolvedAt || o.lockedAt || o.screenedAt || o.openedAt || t.sentAt });
        switch (target) {
          case 'sent': set({}); break;
          case 'opened': set({ openedAt: iso(openedAt) }); break;
          case 'screened_ok': set({ openedAt: iso(openedAt), screenedAt: iso(screenedAt) }); break;
          case 'locked': set({ openedAt: iso(openedAt), screenedAt: iso(screenedAt), lockedAt: iso(lockedAt), arrivalDeadline: iso(lockedAt + D.arrivalWindowMin * MIN) }); break;
          case 'arrived': {
            const res = Math.min(lockedAt + (40 + Math.random() * 50) * MIN, T - 5 * MIN);
            set({ openedAt: iso(openedAt), screenedAt: iso(screenedAt), lockedAt: iso(lockedAt), arrivalDeadline: iso(lockedAt + D.arrivalWindowMin * MIN), resolvedAt: iso(res) });
            E.addNotification({ userId: t.donorId, type: 'thanks', title: 'Terima kasih, donasimu tercatat', body: `Petugas ${h.name} sudah mengonfirmasi kedatanganmu pada tiket ${t.code}.`, payload: { ticketId: t.id }, isRead: true, createdAt: iso(res) });
            E.addActivity({ text: `<b>${SD.esc(user.name)}</b> tiba di ${SD.esc(h.name)} · tiket ${t.code}`, kind: 'ok', at: iso(res) });
            break;
          }
          case 'no_show': {
            const deadline = lockedAt + D.arrivalWindowMin * MIN;
            const res = deadline + 12 * MIN;
            set({ openedAt: iso(openedAt), screenedAt: iso(screenedAt), lockedAt: iso(lockedAt), arrivalDeadline: iso(deadline), resolvedAt: iso(res), note: 'Tidak datang sampai batas waktu' });
            const d = I.donors.get(t.donorId);
            d.trustScore = Math.max(0, d.trustScore - D.noShowPenalty);
            E.addTrustEvent({ donorId: t.donorId, ticketId: t.id, delta: -D.noShowPenalty, reason: 'no_show', note: `Tidak hadir pada tiket ${t.code}`, createdAt: iso(res) });
            E.addNotification({ userId: t.donorId, type: 'score', title: `Skor berkurang ${D.noShowPenalty} poin`, body: `Kamu tercatat tidak hadir pada tiket ${t.code}. Kalau berhalangan, batalkan saja dari tiket supaya kami bisa mencari pengganti.`, payload: { ticketId: t.id }, createdAt: iso(res) });
            E.addActivity({ text: `Skor <b>${SD.esc(user.name)}</b> turun ${D.noShowPenalty} poin · tidak hadir pada tiket ${t.code}`, kind: 'crit', actor: 'Rina Kartika', at: iso(res) });
            break;
          }
          case 'screened_failed': set({ openedAt: iso(openedAt), screenedAt: iso(screenedAt), resolvedAt: iso(screenedAt) }); break;
          case 'cancelled': set({ resolvedAt: iso(at + 2 * MIN), cancelBy: 'donor', note: 'Tidak sekarang' }); break;
          case 'closed': set({ resolvedAt: iso(at + 9 * MIN), cancelBy: 'system', note: 'Slot terpenuhi' }); break;
          case 'expired': set({ resolvedAt: iso(at + D.responseWindowMin * MIN) }); break;
        }
      }
    };
    function seedName(key) {
      const map = { ayu: 'Ayu Lestari', bima: 'Bima Prasetyo', citra: 'Citra Maharani', fajar: 'Fajar Nugroho', dimas: 'Dimas Ardiansyah', putri: 'Putri Anggraini', rizky: 'Rizky Ramadhan', nurul: 'Nurul Hidayah', agus: 'Agus Setiawan', wulan: 'Wulan Sari', yoga: 'Yoga Pratama', intan: 'Intan Permatasari' };
      return map[key];
    }
    function stateError(state) {
      if (state === 'expired') return 'Tiket ini sudah kedaluwarsa.';
      if (state === 'cancelled') return 'Tiket ini sudah ditutup.';
      if (state === 'arrived') return 'Kedatangan untuk tiket ini sudah dikonfirmasi.';
      if (state === 'no_show') return 'Tiket ini sudah tercatat tidak hadir.';
      if (state === 'screened_failed') return 'Tiket ini sudah selesai.';
      return 'Status tiket sudah berubah. Muat ulang untuk melihat yang terbaru.';
    }
    SD.engine = E;

    /* ---- Pemimpin tab: hanya satu tab yang memproses simulator & kedaluwarsa */
    function isLeader() {
      const now = Date.now();
      let cur = null;
      try { cur = JSON.parse(localStorage.getItem(LEAD)); } catch (e) { cur = null; }
      if (!cur || cur.id === tabId || now - cur.ts > 3000) {
        try { localStorage.setItem(LEAD, JSON.stringify({ id: tabId, ts: now })); } catch (e) { /* abaikan */ }
        return true;
      }
      return false;
    }
    function hasDue() {
      const now = SD.now(), real = Date.now();
      if (db.sim.queue.some(e => e.at <= real)) return true;
      return db.tickets.some(t => (t.state === 'sent' || t.state === 'opened') && ms(t.responseDeadline) <= now);
    }
    function tick() {
      ensure();
      if (!isLeader() || !hasDue()) return;
      txn(() => {
        const real = Date.now();
        const due = db.sim.queue.filter(e => e.at <= real).sort((a, b) => a.at - b.at);
        db.sim.queue = db.sim.queue.filter(e => e.at > real);
        due.forEach(ev => {
          const t = I.ticket.get(ev.ticketId);
          if (!t || !(NEXT[t.state] || []).includes(ev.to)) return;
          const req = I.req.get(t.requestId);
          if (req.status !== 'matching') return;
          if (ev.to === 'locked' && E.lockedCount(req) >= req.donorsNeeded) return;
          if (SD.now() > ms(t.responseDeadline) && (t.state === 'sent' || t.state === 'opened')) return;
          E.transition(t, ev.to, { at: nowIso() });
        });
        const now = SD.now();
        db.tickets.forEach(t => {
          if ((t.state === 'sent' || t.state === 'opened') && ms(t.responseDeadline) <= now) {
            E.transition(t, 'expired', { at: iso(Math.min(now, ms(t.responseDeadline))) });
          }
        });
      });
    }
    setInterval(tick, 1000);

    /* ---- Sesi per wajah --------------------------------------------------- */
    const ROLE = { donor: 'donor', nakes: 'nakes', admin: 'admin' };
    SD.session = {
      get(face) { try { return localStorage.getItem(SES + face); } catch (e) { return null; } },
      set(face, id) { localStorage.setItem(SES + face, id); },
      clear(face) { localStorage.removeItem(SES + face); }
    };

    /* ---- Tampilan (view) ------------------------------------------------- */
    /* WHITELIST 7 FIELD (docs/03 §4). Satu-satunya jalan data permintaan
       sampai ke pendonor. Field lain dari BloodRequest tidak pernah disalin. */
    function donorView(t) {
      const r = I.req.get(t.requestId), h = I.hosp.get(r.hospitalId), w = I.wave.get(t.waveId);
      return {
        // 1–3: golongan, rhesus, komponen
        bloodType: r.bloodType, rhesus: r.rhesus, component: r.component,
        // 4–6: nama, kontak, lokasi RS
        hospitalName: h.name, hospitalPhone: r.contactPhone || h.phone,
        hospitalAddress: r.address || h.address, hospitalLat: h.lat, hospitalLng: h.lng,
        // 7: urgensi
        urgency: { level: r.urgencyLevel, stockRemaining: r.stockRemaining, donorsNeeded: r.donorsNeeded, donorsLocked: E.lockedCount(r) },
        // milik pendonor sendiri: tiketnya
        postedAt: r.createdAt, requestOpen: r.status === 'matching',
        ticket: {
          id: t.id, code: t.code, state: t.state, waveNumber: w ? w.number : 1, waveRadiusKm: w ? w.radiusKm : null,
          distanceKm: t.distanceKm, sentAt: t.sentAt, openedAt: t.openedAt, screenedAt: t.screenedAt,
          lockedAt: t.lockedAt, responseDeadline: t.responseDeadline, arrivalDeadline: t.arrivalDeadline,
          resolvedAt: t.resolvedAt, cancelBy: t.cancelBy, note: t.note
        }
      };
    }
    function rsTicketView(t) {
      const u = I.users.get(t.donorId), d = I.donors.get(t.donorId), w = I.wave.get(t.waveId);
      const times = [t.sentAt, t.openedAt, t.screenedAt, t.lockedAt, t.resolvedAt].filter(Boolean).map(ms);
      return {
        id: t.id, code: t.code, state: t.state, donorId: t.donorId, donorName: u.name, donorPhone: u.phone,
        distanceKm: t.distanceKm, trustScore: d.trustScore, waveNumber: w ? w.number : 1,
        lastAt: iso(Math.max(...times)), changedAt: t.changedAt, lockedAt: t.lockedAt,
        arrivalDeadline: t.arrivalDeadline, responseDeadline: t.responseDeadline, note: t.note, cancelBy: t.cancelBy
      };
    }
    function counts(tickets) {
      const c = { sent: 0, opened: 0, screened_ok: 0, screened_failed: 0, locked: 0, arrived: 0, no_show: 0, cancelled: 0, expired: 0 };
      tickets.forEach(t => { c[t.state]++; });
      return c;
    }
    function reqStats(r) {
      if (r.summary) {
        return { locked: r.summary.arrived, arrived: r.summary.arrived, needed: r.donorsNeeded, noShow: r.summary.noShow, tickets: r.summary.tickets, waves: r.summary.waves };
      }
      const ts = E.ticketsOf(r);
      const c = counts(ts);
      return { locked: c.locked + c.arrived, arrived: c.arrived, needed: r.donorsNeeded, noShow: c.no_show, tickets: ts.length, waves: E.wavesOf(r).length, counts: c };
    }
    function waveInfo(w) {
      const ts = db.tickets.filter(t => t.waveId === w.id);
      const end = E.waveEnd(w);
      const pending = ts.some(t => t.state === 'sent' || t.state === 'opened');
      return { wave: w, tickets: ts, counts: counts(ts), endsAt: iso(end), running: SD.now() < end && pending };
    }
    function reqView(r) {
      const h = I.hosp.get(r.hospitalId);
      const waves = r.summary ? [] : E.wavesOf(r);
      const last = waves[waves.length - 1];
      const lastInfo = last ? waveInfo(last) : null;
      const st = reqStats(r);
      let ui = r.status;
      if (r.status === 'matching') {
        const short = st.locked < r.donorsNeeded;
        const running = lastInfo && lastInfo.running;
        ui = (!running && short && waves.length >= D.maxWaves) ? 'attention' : (!running && short ? 'waiting' : 'running');
        if (!short) ui = 'locked_full';
      }
      return { req: r, hosp: h, stats: st, waves, lastWave: lastInfo, uiStatus: ui };
    }
    function requireUser(face) {
      ensure();
      const id = SD.session.get(face);
      const u = id && I.users.get(id);
      if (!u || u.role !== ROLE[face]) throw SD.UserError('Sesi berakhir. Silakan masuk lagi.');
      return u;
    }

    /* ---- API (docs/04 "Service interface") -------------------------------- */
    const api = {
      /* — auth — */
      login(face, identifier, password) {
        ensure();
        const idn = String(identifier || '').trim().toLowerCase();
        const ph = normPhone(idn);
        const u = db.users.find(x => x.role === ROLE[face] && (face === 'donor'
          ? x.email && x.email === idn
          : (ph && x.phone === ph) || (x.email && x.email === idn)));
        if (!u || u.passwordHash !== hashPw(password || '')) {
          throw SD.UserError(face === 'donor' ? 'Email atau kata sandi tidak cocok.' : 'Email/HP atau kata sandi tidak cocok.');
        }
        if (!u.active) throw SD.UserError('Akun ini sedang dinonaktifkan. Hubungi admin platform.');
        if (face === 'nakes') {
          const s = I.staff.get(u.id), h = s && I.hosp.get(s.hospitalId);
          if (!h || !h.isActive) throw SD.UserError('Akun rumah sakit ini belum aktif. Hubungi admin platform.');
        }
        SD.session.set(face, u.id);
        return u;
      },
      logout(face) { SD.session.clear(face); },
      me(face) {
        ensure();
        const id = SD.session.get(face);
        const u = id && I.users.get(id);
        if (!u || u.role !== ROLE[face] || !u.active) return null;
        const out = { user: u };
        if (face === 'donor') out.donor = I.donors.get(u.id);
        if (face === 'nakes') { out.staff = I.staff.get(u.id); out.hospital = out.staff && I.hosp.get(out.staff.hospitalId); }
        return out;
      },
      demoAccount(face) { ensure(); return db.users.find(u => u.role === ROLE[face] && u.demo) || null; },
      loginAsDemo(face) { const u = api.demoAccount(face); if (u) SD.session.set(face, u.id); return u; },
      phoneTaken(phone) { ensure(); const p = normPhone(phone); return db.users.some(u => u.phone === p); },
      registerDonor(input) {
        return txn(() => {
          const phone = normPhone(input.phone);
          if (db.users.some(u => u.phone === phone)) throw SD.UserError('Nomor HP ini sudah terdaftar. Silakan masuk.');
          const email = String(input.email || '').trim().toLowerCase();
          if (db.users.some(u => u.email === email)) throw SD.UserError('Email ini sudah terdaftar. Silakan masuk.');
          const u = E.addUser({ role: 'donor', name: input.name.trim(), email, phone, password: input.password });
          E.addDonor({
            userId: u.id, bloodType: null, rhesus: null, dob: null, gender: null, weightKg: null,
            city: SD.CONFIG.CITY, district: null, lat: null, lng: null, isAvailable: true,
            bloodTypeConfirmed: false, trustScore: D.trustScoreStart, notifPermission: null, onboarding: 'profile'
          });
          E.addTrustEvent({ donorId: u.id, delta: 0, reason: 'seed', note: 'Skor awal saat mendaftar', createdAt: u.createdAt });
          E.addActivity({ text: `Pendonor baru terdaftar: <b>${SD.esc(u.name)}</b>`, kind: 'ok' });
          SD.session.set('donor', u.id);
          return u;
        });
      },
      districts() { return SD.seed && SD.seed.DISTRICTS ? SD.seed.DISTRICTS : DISTRICTS_FALLBACK; },
      completeProfile(userId, p) {
        return txn(() => {
          const d = I.donors.get(userId);
          const dd = DISTRICTS_FALLBACK.find(x => x[0] === p.district);
          Object.assign(d, {
            bloodType: p.bloodType || null, rhesus: p.bloodType ? p.rhesus : null,
            bloodTypeConfirmed: !!(p.bloodType && p.rhesus), dob: p.dob, gender: p.gender,
            weightKg: p.weightKg || null, district: p.district,
            lat: dd ? +(dd[1] + (Math.random() - 0.5) * 0.008).toFixed(5) : null,
            lng: dd ? +(dd[2] + (Math.random() - 0.5) * 0.008).toFixed(5) : null,
            isAvailable: !!p.isAvailable, onboarding: 'notif'
          });
          return d;
        });
      },
      setOnboarding(userId, step, extra) {
        return txn(() => { const d = I.donors.get(userId); d.onboarding = step; if (extra) Object.assign(d, extra); return d; });
      },
      updateDonor(userId, patch) {
        return txn(() => {
          const u = I.users.get(userId), d = I.donors.get(userId);
          if (patch.name != null) u.name = String(patch.name).trim();
          ['dob', 'gender', 'weightKg', 'notifPermission'].forEach(k => { if (k in patch) d[k] = patch[k]; });
          if (patch.district && patch.district !== d.district) {
            const dd = DISTRICTS_FALLBACK.find(x => x[0] === patch.district);
            d.district = patch.district;
            if (dd) { d.lat = +(dd[1] + (Math.random() - 0.5) * 0.008).toFixed(5); d.lng = +(dd[2] + (Math.random() - 0.5) * 0.008).toFixed(5); }
          }
          if ('bloodType' in patch) {
            d.bloodType = patch.bloodType || null;
            d.rhesus = patch.bloodType ? patch.rhesus : null;
            d.bloodTypeConfirmed = !!(patch.bloodType && patch.rhesus);
          }
          return d;
        });
      },
      setAvailability(userId, on) { return txn(() => { I.donors.get(userId).isAvailable = !!on; }); },

      /* — pendonor — */
      getNearbyRequests(donorId) {
        ensure();
        return (I.byDonor.get(donorId) || [])
          .filter(t => OFFER_STATES.includes(t.state) && I.req.get(t.requestId).status === 'matching')
          .map(donorView)
          .sort((a, b) => SD.URGENCY[a.urgency.level].rank - SD.URGENCY[b.urgency.level].rank || ms(b.ticket.sentAt) - ms(a.ticket.sentAt));
      },
      getActiveTicket(donorId) {
        ensure();
        const t = (I.byDonor.get(donorId) || []).filter(x => x.state === 'locked' || x.state === 'screened_ok')
          .sort((a, b) => ms(b.changedAt) - ms(a.changedAt))[0];
        return t ? donorView(t) : null;
      },
      getTicketView(donorId, ticketId) {
        ensure();
        const t = I.ticket.get(ticketId);
        if (!t || t.donorId !== donorId) return null;
        return donorView(t);
      },
      getDonorTickets(donorId) {
        ensure();
        return (I.byDonor.get(donorId) || []).map(donorView).sort((a, b) => ms(b.ticket.sentAt) - ms(a.ticket.sentAt));
      },
      getTrustEvents(donorId) {
        ensure();
        return db.trustEvents.filter(e => e.donorId === donorId).sort((a, b) => ms(b.createdAt) - ms(a.createdAt));
      },
      openTicket(donorId, ticketId) {
        return txn(() => {
          const t = own(donorId, ticketId);
          if (I.req.get(t.requestId).status !== 'matching') throw SD.UserError('Permintaan ini sudah ditutup rumah sakit.');
          if (ms(t.responseDeadline) <= SD.now()) { E.transition(t, 'expired'); throw SD.UserError('Window respons tiket ini sudah lewat.'); }
          if (t.state === 'opened') return t.state;
          E.transition(t, 'opened');
          return t.state;
        });
      },
      submitScreening(donorId, ticketId, answers, opts) {
        return txn(() => {
          const t = own(donorId, ticketId);
          const at = nowIso();
          (answers || []).forEach(a => db.screening.push({ ticketId, questionId: a.id, answer: a.answer, answeredAt: a.at || at }));
          const ok = !(opts && opts.timedOut) && answers.length > 0 && answers.every(a => a.answer === a.pass);
          E.transition(t, ok ? 'screened_ok' : 'screened_failed', { note: opts && opts.timedOut ? 'Waktu praskrining habis' : undefined });
          return t.state;
        });
      },
      lockTicket(donorId, ticketId) {
        return txn(() => {
          const t = own(donorId, ticketId);
          const req = I.req.get(t.requestId);
          if (req.status !== 'matching') throw SD.UserError('Permintaan ini sudah ditutup rumah sakit.');
          if (E.lockedCount(req) >= req.donorsNeeded) {
            E.transition(t, 'cancelled', { by: 'system', note: 'Slot terpenuhi' });
            throw SD.UserError('Slot baru saja terisi pendonor lain. Terima kasih sudah bersedia.');
          }
          E.transition(t, 'locked');
          return t.state;
        });
      },
      cancelTicket(donorId, ticketId, reason) {
        return txn(() => {
          const t = own(donorId, ticketId);
          const wasLocked = t.state === 'locked';
          E.transition(t, 'cancelled', { by: 'donor', note: reason || 'Dibatalkan pendonor', wasLocked });
          return t.state;
        });
      },
      declineTicket(donorId, ticketId) {
        return txn(() => {
          const t = own(donorId, ticketId);
          E.transition(t, 'cancelled', { by: 'donor', note: 'Tidak sekarang' });
          return t.state;
        });
      },
      getNotifications(userId) {
        ensure();
        return db.notifications.filter(n => n.userId === userId).sort((a, b) => ms(b.createdAt) - ms(a.createdAt));
      },
      unreadCount(userId) { ensure(); return db.notifications.filter(n => n.userId === userId && !n.isRead).length; },
      markRead(userId, id) { return txn(() => { const n = db.notifications.find(x => x.id === id && x.userId === userId); if (n) n.isRead = true; }); },
      markAllRead(userId) { return txn(() => { db.notifications.forEach(n => { if (n.userId === userId) n.isRead = true; }); }); },

      /* — rumah sakit — */
      getHospital(id) { ensure(); return I.hosp.get(id) || null; },
      getStaff(hospitalId) {
        ensure();
        return db.staff.filter(s => s.hospitalId === hospitalId).map(s => ({ ...s, user: I.users.get(s.userId) }));
      },
      listRequests(hospitalId) {
        ensure();
        return db.requests.filter(r => !hospitalId || r.hospitalId === hospitalId).map(reqView)
          .sort((a, b) => ms(b.req.createdAt) - ms(a.req.createdAt));
      },
      activeRequests(hospitalId) {
        ensure();
        const today = new Date(SD.now());
        return api.listRequests(hospitalId).filter(v => v.req.status === 'matching' ||
          (v.req.status === 'fulfilled' && !v.req.summary && SD.fmt.sameDay(new Date(v.req.fulfilledAt), today)))
          .sort((a, b) => {
            const done = v => (v.req.status === 'matching' ? 0 : 1);
            return done(a) - done(b) || SD.URGENCY[a.req.urgencyLevel].rank - SD.URGENCY[b.req.urgencyLevel].rank || ms(b.req.createdAt) - ms(a.req.createdAt);
          });
      },
      dashboard(hospitalId) {
        ensure();
        const now = new Date(SD.now());
        const active = api.activeRequests(hospitalId);
        const open = active.filter(v => v.req.status === 'matching');
        const running = open.filter(v => v.lastWave && v.lastWave.running);
        const tickets = db.tickets.filter(t => I.req.get(t.requestId).hospitalId === hospitalId);
        const arrivedToday = tickets.filter(t => t.state === 'arrived' && SD.fmt.sameDay(new Date(t.resolvedAt), now)).length;
        const waitingArrival = tickets.filter(t => t.state === 'locked').length;
        const low = api.lowStock(hospitalId);
        const nearestEnd = running.map(v => v.lastWave.endsAt).sort()[0] || null;
        return { active, open, running, arrivedToday, waitingArrival, low, nearestEnd };
      },
      lowStock(hospitalId) {
        ensure();
        const s = db.stock[hospitalId] || {};
        const out = [];
        SD.COMPONENT_ORDER.forEach(c => SD.BT_KEYS.forEach(k => {
          const v = s[c + '|' + k];
          if (v < SD.THRESHOLDS[c]) out.push({ component: c, key: k, value: v, threshold: SD.THRESHOLDS[c], crit: SD.stockLevel(c, v) === 'crit' });
        }));
        return out.sort((a, b) => (a.value / a.threshold) - (b.value / b.threshold));
      },
      getStock(hospitalId) { ensure(); return Object.assign({}, db.stock[hospitalId] || {}); },
      setStock(hospitalId, component, key, value) {
        return txn(() => {
          const v = Math.max(0, Math.min(999, Math.round(value)));
          db.stock[hospitalId][component + '|' + key] = v;
          return v;
        });
      },
      updateStock(hospitalId, component, key, delta) {
        ensure();
        return api.setStock(hospitalId, component, key, (db.stock[hospitalId][component + '|' + key] || 0) + delta);
      },
      requestDetail(requestId) {
        ensure();
        const r = I.req.get(requestId);
        if (!r) return null;
        const v = reqView(r);
        v.waveInfos = v.waves.map(waveInfo);
        v.tickets = E.ticketsOf(r).map(rsTicketView);
        v.canNext = r.status === 'matching' && v.stats.locked < r.donorsNeeded && !(v.lastWave && v.lastWave.running);
        v.nextNumber = v.waves.length + 1;
        return v;
      },
      createRequest(staffUserId, input) {
        const out = txn(() => {
          const s = I.staff.get(staffUserId);
          const h = I.hosp.get(s.hospitalId);
          // Hanya field yang diizinkan. Tidak ada kolom data pasien di model ini.
          const ok = ['component', 'bloodType', 'rhesus', 'unitsNeeded', 'stockRemaining', 'donorsNeeded', 'urgencyLevel', 'deadline', 'contactPhone', 'address', 'openHours'];
          const clean = {};
          ok.forEach(k => { clean[k] = input[k]; });
          if (!SD.COMPONENTS[clean.component] || !SD.BLOOD_TYPES.includes(clean.bloodType) || !SD.RHESUS.includes(clean.rhesus)) throw SD.UserError('Data kebutuhan belum lengkap.');
          const at = SD.now();
          const req = E.addRequest(Object.assign(clean, {
            hospitalId: h.id, status: 'matching', createdAt: iso(at), createdBy: staffUserId,
            unitsNeeded: +clean.unitsNeeded, donorsNeeded: +clean.donorsNeeded, stockRemaining: +clean.stockRemaining
          }));
          E.addActivity({ text: `<b>${SD.esc(h.name)}</b> membuat permintaan ${req.component} ${SD.fmt.btText(req.bloodType, req.rhesus)}`, kind: req.urgencyLevel === 'kritis' ? 'crit' : '', actor: I.users.get(staffUserId).name, at: iso(at) });
          const wave = E.dispatchWave(req, 1, at, {});
          db.focusRequestId = req.id;
          return { request: req, wave };
        });
        if (SD.CONFIG.SIM_ENABLED && db.sim.auto) api.simulate(out.request.id, { auto: true });
        return out;
      },
      dispatchNextWave(requestId, staffUserId) {
        const out = txn(() => {
          const r = I.req.get(requestId);
          if (r.status !== 'matching') throw SD.UserError('Permintaan ini sudah ditutup.');
          const waves = E.wavesOf(r);
          const last = waves[waves.length - 1];
          if (last && waveInfo(last).running) throw SD.UserError('Window respons gelombang sebelumnya masih berjalan.');
          const w = E.dispatchWave(r, waves.length + 1, SD.now(), { manual: waves.length >= D.maxWaves });
          return { wave: w };
        });
        if (SD.CONFIG.SIM_ENABLED && db.sim.auto) api.simulate(requestId, { auto: true });
        return out;
      },
      markArrived(ticketId) {
        return txn(() => { const t = I.ticket.get(ticketId); E.transition(t, 'arrived'); return t.state; });
      },
      markNoShow(ticketId, reason, actorId) {
        return txn(() => {
          const t = I.ticket.get(ticketId);
          if (t.state === 'locked' && ms(t.arrivalDeadline) > SD.now()) throw SD.UserError('Batas waktu kedatangan belum lewat.');
          E.transition(t, 'no_show', { note: reason, actor: actorId && I.users.get(actorId).name });
          return t.state;
        });
      },
      cancelRequest(requestId, reason, actorId) {
        return txn(() => {
          const r = I.req.get(requestId);
          if (r.status !== 'matching') throw SD.UserError('Permintaan ini sudah ditutup.');
          E.ticketsOf(r).filter(t => ACTIVE_STATES.includes(t.state)).forEach(t => E.transition(t, 'cancelled', { by: 'rs', note: reason || 'Dibatalkan rumah sakit' }));
          r.status = 'cancelled'; r.cancelReason = reason || 'Dibatalkan rumah sakit'; r.closedAt = nowIso();
          const h = I.hosp.get(r.hospitalId);
          E.addActivity({ text: `<b>${SD.esc(h.name)}</b> membatalkan permintaan ${r.component} ${SD.fmt.btText(r.bloodType, r.rhesus)}`, kind: '', actor: actorId && I.users.get(actorId).name });
          return r;
        });
      },
      history(hospitalId, opt) {
        ensure();
        opt = opt || {};
        const now = SD.now();
        return api.listRequests(hospitalId).filter(v => v.req.status !== 'matching')
          .filter(v => !opt.days || now - ms(v.req.createdAt) <= opt.days * 86400000)
          .filter(v => !opt.component || v.req.component === opt.component);
      },
      updateHospital(hospitalId, patch) {
        return txn(() => {
          const h = I.hosp.get(hospitalId);
          ['name', 'kind', 'address', 'phone', 'openHours', 'unit'].forEach(k => { if (k in patch) h[k] = String(patch[k]).trim(); });
          if ('lat' in patch) h.lat = +patch.lat;
          if ('lng' in patch) h.lng = +patch.lng;
          E.addActivity({ text: `<b>${SD.esc(h.name)}</b> memperbarui profil rumah sakit`, kind: '' });
          return h;
        });
      },
      addStaff(hospitalId, input) {
        return txn(() => {
          const phone = normPhone(input.phone);
          if (db.users.some(u => u.phone === phone)) throw SD.UserError('Nomor HP ini sudah dipakai akun lain.');
          const u = E.addUser({ role: 'nakes', name: input.name, phone, email: input.email, password: 'nakes123' });
          E.addStaff({ userId: u.id, hospitalId, position: input.position || 'Petugas UTD' });
          return u;
        });
      },

      /* — admin — */
      platformStats() {
        ensure();
        const now = new Date(SD.now());
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
        const donors = db.users.filter(u => u.role === 'donor');
        const newDonors = donors.filter(u => ms(u.createdAt) >= monthStart).length;
        const activeH = db.hospitals.filter(h => h.isActive).length;
        const pendingH = db.hospitals.filter(h => !h.isActive && !h.deactivatedAt).length;
        const monthReq = db.requests.filter(r => ms(r.createdAt) >= monthStart);
        const days = api.chart30();
        const maxV = Math.max(...days.map(d => d.value));
        const peak = days.find(d => d.value === maxV && d.note) || days.find(d => d.value === maxV);
        const closed = db.requests.filter(r => r.status !== 'matching' && SD.now() - ms(r.createdAt) <= 30 * 86400000);
        const fulfilled = closed.filter(r => r.status === 'fulfilled').length;
        const rate = closed.length ? (fulfilled / closed.length) * 100 : 0;
        return { donors: donors.length, newDonors, activeH, pendingH, monthReq: monthReq.length, peak, rate, days };
      },
      chart30() {
        ensure();
        const out = [];
        const today = new Date(SD.now()); today.setHours(0, 0, 0, 0);
        for (let i = 29; i >= 0; i--) {
          const d = new Date(today.getTime() - i * 86400000);
          const next = d.getTime() + 86400000;
          const value = db.requests.filter(r => { const t = ms(r.createdAt); return t >= d.getTime() && t < next; }).length;
          const ann = db.annotations.find(a => SD.fmt.sameDay(new Date(a.date), d));
          out.push({ date: iso(d.getTime()), value, note: ann ? ann.text : null });
        }
        return out;
      },
      activity(limit) {
        ensure();
        const a = db.activity.slice().sort((x, y) => ms(y.at) - ms(x.at));
        return limit ? a.slice(0, limit) : a;
      },
      listHospitals() {
        ensure();
        return db.hospitals.map(h => ({ ...h, staffCount: db.staff.filter(s => s.hospitalId === h.id).length }))
          .sort((a, b) => ms(b.createdAt) - ms(a.createdAt));
      },
      setHospitalActive(id, on) {
        return txn(() => {
          const h = I.hosp.get(id);
          h.isActive = !!on;
          if (!on) h.deactivatedAt = nowIso(); else delete h.deactivatedAt;
          E.addActivity({ text: `Akun <b>${SD.esc(h.name)}</b> ${on ? 'diaktifkan' : 'dinonaktifkan'}`, kind: on ? 'ok' : 'crit', actor: 'Dewi Pramesti' });
          return h;
        });
      },
      createHospital(input) {
        return txn(() => {
          const h = E.addHospital({
            name: input.name.trim(), kind: input.kind, unit: input.kind === 'UTD' ? 'Unit Donor Darah' : 'Bank Darah RS',
            address: input.address.trim(), city: SD.CONFIG.CITY, lat: +input.lat, lng: +input.lng,
            phone: normPhone(input.phone), openHours: input.openHours || 'Setiap hari, 24 jam', isActive: true, createdAt: nowIso()
          });
          db.stock[h.id] = {};
          SD.COMPONENT_ORDER.forEach(c => SD.BT_KEYS.forEach(k => { db.stock[h.id][c + '|' + k] = 0; }));
          let staffUser = null;
          if (input.staffName && input.staffPhone) {
            const phone = normPhone(input.staffPhone);
            if (db.users.some(u => u.phone === phone)) throw SD.UserError('Nomor HP staf sudah dipakai akun lain.');
            staffUser = E.addUser({ role: 'nakes', name: input.staffName.trim(), phone, password: 'nakes123' });
            E.addStaff({ userId: staffUser.id, hospitalId: h.id, position: 'Petugas UTD' });
          }
          E.addActivity({ text: `Akun <b>${SD.esc(h.name)}</b> diterbitkan dan diaktifkan`, kind: 'ok', actor: 'Dewi Pramesti' });
          return { hospital: h, staffUser };
        });
      },
      listDonors(f) {
        ensure();
        f = f || {};
        const q = (f.q || '').trim().toLowerCase();
        let rows = db.donors.map(d => ({ d, u: I.users.get(d.userId) }));
        if (q) rows = rows.filter(x => x.u.name.toLowerCase().includes(q) || x.u.phone.includes(q.replace(/\D/g, '') || '#') || (x.d.district || '').toLowerCase().includes(q));
        if (f.bt) rows = rows.filter(x => x.d.bloodType && (x.d.bloodType + x.d.rhesus) === f.bt);
        if (f.label) rows = rows.filter(x => SD.trustLabel(x.d.trustScore) === f.label);
        if (f.status === 'active') rows = rows.filter(x => x.u.active);
        if (f.status === 'inactive') rows = rows.filter(x => !x.u.active);
        rows.sort((a, b) => (f.sort === 'score' ? a.d.trustScore - b.d.trustScore : 0) || ms(b.u.createdAt) - ms(a.u.createdAt));
        return rows;
      },
      donorDetail(userId) {
        ensure();
        const u = I.users.get(userId), d = I.donors.get(userId);
        const tickets = (I.byDonor.get(userId) || []).map(t => {
          const r = I.req.get(t.requestId), h = I.hosp.get(r.hospitalId);
          return { ...t, hospitalName: h.name, component: r.component };
        }).sort((a, b) => ms(b.sentAt) - ms(a.sentAt));
        return { user: u, donor: d, tickets, events: api.getTrustEvents(userId) };
      },
      adjustTrustScore(donorId, delta, note) {
        return txn(() => {
          const d = I.donors.get(donorId), u = I.users.get(donorId);
          const before = d.trustScore;
          d.trustScore = Math.max(0, Math.min(100, d.trustScore + Math.round(delta)));
          const real = d.trustScore - before;
          E.addTrustEvent({ donorId, delta: real, reason: 'manual_adjust', note, createdAt: nowIso() });
          E.addNotification({ userId: donorId, type: 'score', title: real >= 0 ? `Skor bertambah ${real} poin` : `Skor berkurang ${-real} poin`, body: `Penyesuaian oleh admin platform: ${note}` });
          E.addActivity({ text: `Skor <b>${SD.esc(u.name)}</b> disesuaikan ${real >= 0 ? '+' : '−'}${Math.abs(real)} · ${SD.esc(note)}`, kind: real < 0 ? 'crit' : 'ok', actor: 'Dewi Pramesti' });
          return d.trustScore;
        });
      },
      setUserActive(userId, on) {
        return txn(() => {
          const u = I.users.get(userId);
          u.active = !!on;
          E.addActivity({ text: `Akun <b>${SD.esc(u.name)}</b> ${on ? 'diaktifkan' : 'dinonaktifkan'}`, kind: on ? 'ok' : 'crit', actor: 'Dewi Pramesti' });
          return u;
        });
      },
      allRequests(f) {
        ensure();
        f = f || {};
        return api.listRequests(null)
          .filter(v => !f.component || v.req.component === f.component)
          .filter(v => !f.hospitalId || v.req.hospitalId === f.hospitalId)
          .filter(v => !f.status || (f.status === 'matching' ? v.req.status === 'matching' : v.req.status === f.status));
      },
      hospitalsSimple() { ensure(); return db.hospitals.slice().sort((a, b) => a.name.localeCompare(b.name)); },
      userName(id) { ensure(); const u = I.users.get(id); return u ? u.name : ''; },

      /* — demo (docs/11 §2) — */
      demoState() {
        ensure();
        return { offsetMin: Math.round((db.clockOffsetMs || 0) / MIN), auto: db.sim.auto, queued: db.sim.queue.length, focus: db.focusRequestId };
      },
      setSimAuto(on) { return txn(() => { db.sim.auto = !!on; }); },
      advanceTime(minutes) {
        txn(() => { db.clockOffsetMs = (db.clockOffsetMs || 0) + minutes * MIN; });
        tick();
      },
      resetDemo() {
        try { localStorage.removeItem(KEY); localStorage.removeItem(LEAD); } catch (e) { /* abaikan */ }
        ['donor', 'nakes', 'admin'].forEach(f => SD.session.clear(f));
        db = null;
        ensure();
        emit('reset');
      },
      simulate(requestId, opts) {
        if (!SD.CONFIG.SIM_ENABLED) return 0;
        return txn(() => {
          let r = requestId && I.req.get(requestId);
          if (!r) {
            // pilih permintaan dengan gelombang berjalan terbaru
            const cands = db.requests.filter(x => x.status === 'matching' && !x.summary)
              .map(x => ({ x, w: E.wavesOf(x).slice(-1)[0] })).filter(o => o.w && waveInfo(o.w).running)
              .sort((a, b) => (b.x.id === db.focusRequestId) - (a.x.id === db.focusRequestId) || ms(b.w.dispatchedAt) - ms(a.w.dispatchedAt));
            r = cands[0] && cands[0].x;
          }
          if (!r) return 0;
          const last = E.wavesOf(r).slice(-1)[0];
          if (!last) return 0;
          const demoDonor = SD.session.get('donor') || (api.demoAccount('donor') || {}).id;
          const mine = E.ticketsOf(r).some(t => t.donorId === demoDonor && ['sent', 'opened', 'screened_ok'].includes(t.state));
          const queued = new Set(db.sim.queue.map(e => e.ticketId));
          const pool = db.tickets.filter(t => t.waveId === last.id && t.donorId !== demoDonor && ['sent', 'opened', 'screened_ok'].includes(t.state) && !queued.has(t.id));
          // Kocok deterministik ringan
          pool.sort(() => Math.random() - 0.5);
          let slots = r.donorsNeeded - E.lockedCount(r) - (mine ? 1 : 0);
          let failed = false, n = 0;
          const base = Date.now() + (opts && opts.auto ? 2500 : 1200);
          for (const t of pool) {
            if (n >= 8) break;
            let plan;
            if (slots > 0) { plan = [['opened', 0], ['screened_ok', 2400], ['locked', 4600]]; slots--; }
            else if (!failed) { plan = [['opened', 0], ['screened_failed', 2600]]; failed = true; }
            else if (Math.random() < 0.6) plan = [['opened', 0]];
            else continue;
            const start = base + n * 2800;
            plan.forEach(([to, dt]) => { if ((RANK[to] == null ? 2 : RANK[to]) > RANK[t.state]) db.sim.queue.push({ at: start + dt, ticketId: t.id, to }); });
            n++;
          }
          db.focusRequestId = r.id;
          return n;
        });
      },
      subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
      tick
    };

    function own(donorId, ticketId) {
      const t = I.ticket.get(ticketId);
      if (!t || t.donorId !== donorId) throw SD.UserError('Tiket tidak ditemukan.');
      return t;
    }

    const DISTRICTS_FALLBACK = [
      ['Andir', -6.913, 107.575], ['Antapani', -6.912, 107.660], ['Arcamanik', -6.912, 107.676], ['Babakan Ciparay', -6.945, 107.578],
      ['Bandung Kidul', -6.958, 107.628], ['Bandung Kulon', -6.928, 107.565], ['Bandung Wetan', -6.903, 107.618], ['Batununggal', -6.939, 107.640],
      ['Bojongloa Kaler', -6.927, 107.585], ['Bojongloa Kidul', -6.945, 107.595], ['Buahbatu', -6.952, 107.645], ['Cibeunying Kaler', -6.890, 107.635],
      ['Cibeunying Kidul', -6.901, 107.643], ['Cibiru', -6.918, 107.722], ['Cicendo', -6.905, 107.585], ['Cidadap', -6.865, 107.605],
      ['Cinambo', -6.927, 107.697], ['Coblong', -6.888, 107.617], ['Gedebage', -6.950, 107.690], ['Kiaracondong', -6.925, 107.646],
      ['Lengkong', -6.932, 107.625], ['Mandalajati', -6.900, 107.670], ['Panyileukan', -6.935, 107.710], ['Rancasari', -6.950, 107.670],
      ['Regol', -6.938, 107.608], ['Sukajadi', -6.882, 107.592], ['Sukasari', -6.872, 107.588], ['Sumur Bandung', -6.915, 107.613],
      ['Ujungberung', -6.910, 107.705], ['Astanaanyar', -6.927, 107.600]
    ].sort((a, b) => a[0].localeCompare(b[0]));

    SD.api = api;
    SD.store = { ensure, subscribe: api.subscribe, raw: () => db };
    ensure();
  })(SD);
  return SD.api;
}
export { SD };