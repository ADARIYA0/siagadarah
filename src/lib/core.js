/* SIAGADARAH — inti murni (konstanta, format Indonesia, ikon). Dipakai semua wajah. */
export const SD = {};
(function (SD) {
  'use strict';
  /* ---- Konfigurasi pusat (docs/03 §7, docs/11) -------------------------- */
  SD.CONFIG = {
    DEMO_MODE: true,        // false = sembunyikan panel demo & hint akun
    SIM_ENABLED: true,      // simulator respons pendonor (layer service)
    SEED_VERSION: 4,
    CITY: 'Kota Bandung'
  };

  SD.DEFAULTS = Object.freeze({
    responseWindowMin: 15,
    arrivalWindowMin: 120,
    waveSize: 10,
    maxWaves: 3,
    waveRadiusKmStart: 5,
    waveRadiusMultiplier: 2,
    waveRadiusKmCap: 40,
    minTrustScore: 70,
    trustScoreStart: 100,
    noShowPenalty: 15
  });

  /* Ambang aman stok per komponen (unit). Di bawah ambang = ditandai. */
  SD.THRESHOLDS = Object.freeze({ PRC: 6, TC: 4, FFP: 3 });

  SD.COMPONENTS = Object.freeze({
    PRC: { code: 'PRC', name: 'Packed Red Cells', donor: 'Sel darah merah', hint: 'Anemia berat, perdarahan akut' },
    TC: { code: 'TC', name: 'Trombosit', full: 'Thrombocyte Concentrate', donor: 'Trombosit', hint: 'DBD / trombositopenia' },
    FFP: { code: 'FFP', name: 'Fresh Frozen Plasma', donor: 'Plasma', hint: 'Gangguan koagulasi' }
  });
  SD.COMPONENT_ORDER = ['PRC', 'TC', 'FFP'];
  SD.BLOOD_TYPES = ['A', 'B', 'AB', 'O'];
  SD.RHESUS = ['+', '-'];
  SD.BT_KEYS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

  SD.URGENCY = Object.freeze({
    kritis: { label: 'Kritis', desc: 'Stok habis atau hampir habis, dibutuhkan dalam hitungan jam.', rank: 0 },
    mendesak: { label: 'Mendesak', desc: 'Stok di bawah ambang aman, dibutuhkan hari ini.', rank: 1 },
    normal: { label: 'Normal', desc: 'Untuk menjaga stok atau tindakan terjadwal.', rank: 2 }
  });

  SD.STATE = Object.freeze({
    sent: { label: 'Terkirim', badge: 'muted', seg: 'sent' },
    opened: { label: 'Dibuka', badge: 'normal', seg: 'opened' },
    screened_ok: { label: 'Lolos praskrining', badge: 'normal', seg: 'screened' },
    screened_failed: { label: 'Belum lolos praskrining', badge: 'muted', seg: 'failed' },
    locked: { label: 'Terkunci', badge: 'ok', seg: 'locked' },
    arrived: { label: 'Tiba', badge: 'ok', seg: 'arrived' },
    no_show: { label: 'Tidak hadir', badge: 'kritis', seg: 'failed' },
    cancelled: { label: 'Dibatalkan', badge: 'muted', seg: 'dead' },
    expired: { label: 'Kedaluwarsa', badge: 'muted', seg: 'dead' }
  });
  SD.STATE_ORDER = ['arrived', 'locked', 'screened_ok', 'opened', 'sent', 'screened_failed', 'no_show', 'cancelled', 'expired'];

  /* Level stok: kritis bila sisa ≤ 2 unit dan ≤ setengah ambang; waspada bila di bawah ambang. */
  SD.stockLevel = function (comp, v) {
    const th = SD.THRESHOLDS[comp];
    if (v <= Math.min(2, th / 2)) return 'crit';
    if (v < th) return 'warn';
    return '';
  };

  SD.trustLabel = function (s) {
    if (s >= 85) return 'Andal';
    if (s >= 70) return 'Cukup';
    return 'Perlu pemantauan';
  };

  /* Jam aplikasi. store.js menggantinya dengan jam demo (bisa dipercepat). */
  SD.now = function () { return Date.now(); };

  /* ---- Escape & format --------------------------------------------------- */
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  SD.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ESC[c]); };

  const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const pad = n => String(n).padStart(2, '0');
  const D = v => (v instanceof Date ? v : new Date(v));

  SD.fmt = {
    BLN, BULAN, HARI,
    time: v => { const d = D(v); return `${pad(d.getHours())}.${pad(d.getMinutes())}`; },
    date: v => { const d = D(v); return `${d.getDate()} ${BLN[d.getMonth()]} ${d.getFullYear()}`; },
    dateShort: v => { const d = D(v); return `${d.getDate()} ${BLN[d.getMonth()]}`; },
    dt: v => `${SD.fmt.time(v)} · ${SD.fmt.date(v)}`,
    dayLong: v => { const d = D(v); return `${HARI[d.getDay()]}, ${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`; },
    dateLong: v => { const d = D(v); return `${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`; },
    num: n => Number(n).toLocaleString('id-ID'),
    km: n => (n < 10 ? n.toFixed(1).replace('.', ',') : String(Math.round(n))) + ' km',
    pct: n => `${Math.round(n)}%`,
    rel: function (v) {
      const diff = SD.now() - D(v).getTime();
      const m = Math.floor(diff / 60000);
      if (m < 1) return 'baru saja';
      if (m < 60) return `${m} mnt lalu`;
      const h = Math.floor(m / 60);
      if (h < 24 && sameDay(D(v), new Date(SD.now()))) return `${h} jam lalu`;
      const days = dayDiff(D(v), new Date(SD.now()));
      if (days === 1) return `Kemarin · ${SD.fmt.time(v)}`;
      if (days < 7) return `${days} hari lalu`;
      return SD.fmt.date(v);
    },
    countdown: function (sec) {
      sec = Math.max(0, Math.floor(sec));
      const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
      return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
    },
    duration: function (ms) {
      const m = Math.round(ms / 60000);
      if (m < 60) return `${m} mnt`;
      const h = Math.floor(m / 60), r = m % 60;
      return r ? `${h} j ${r} mnt` : `${h} jam`;
    },
    /* Golongan + rhesus. Minus memakai tanda minus tipografis. */
    bt: (t, rh) => `${SD.esc(t)}<sup>${rh === '-' ? '−' : '+'}</sup>`,
    btText: (t, rh) => `${t}${rh === '-' ? '−' : '+'}`,
    btKey: key => { const rh = key.slice(-1); return SD.fmt.bt(key.slice(0, -1), rh); },
    btKeyText: key => SD.fmt.btText(key.slice(0, -1), key.slice(-1)),
    phone: p => {
      const d = String(p).replace(/\D/g, '');
      if (d.startsWith('022')) return `(022) ${d.slice(3, 7)} ${d.slice(7)}`.trim();
      return d.replace(/^(\d{4})(\d{4})(\d+)$/, '$1 $2 $3');
    },
    tel: p => 'tel:' + String(p).replace(/[^\d+]/g, ''),
    mapUrl: (lat, lng) => `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`,
    greet: function () {
      const h = new Date(SD.now()).getHours();
      if (h < 11) return 'Selamat pagi';
      if (h < 15) return 'Selamat siang';
      if (h < 18) return 'Selamat sore';
      return 'Selamat malam';
    },
    initials: name => String(name).replace(/^(dr|drg|Ns)\.?\s+/i, '').split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase()
  };
  function sameDay(a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }
  function dayDiff(a, b) {
    const x = new Date(a.getFullYear(), a.getMonth(), a.getDate());
    const y = new Date(b.getFullYear(), b.getMonth(), b.getDate());
    return Math.round((y - x) / 86400000);
  }
  SD.fmt.sameDay = sameDay;
  SD.fmt.dayDiff = dayDiff;

  /* ---- Ikon: satu set garis 24px, inline SVG ---------------------------- */
  const ICONS = {
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
    user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
    arrow: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
    back: '<path d="M19 12H5"/><path d="m11 18-6-6 6-6"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 3v6h-6"/>',
    dash: '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
    list: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M8 11h8M8 15h5"/>',
    box: '<path d="M21 8v8a2 2 0 0 1-1 1.73l-7 4a2 2 0 0 1-2 0l-7-4A2 2 0 0 1 3 16V8a2 2 0 0 1 1-1.73l7-4a2 2 0 0 1 2 0l7 4A2 2 0 0 1 21 8z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
    sliders: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h10M18 18h2"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="16" cy="18" r="2"/>',
    alert: '<path d="m21.7 18-8-14a2 2 0 0 0-3.4 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3z"/><path d="M12 9v4M12 17h.01"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    chev: '<path d="m9 18 6-6-6-6"/>',
    chevDown: '<path d="m6 9 6 6 6-6"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
    waves: '<path d="M2 6c.8.6 1.5 1 2.5 1 2.5 0 2.5-2 5-2s2.5 2 5 2c1 0 1.7-.4 2.5-1"/><path d="M2 12c.8.6 1.5 1 2.5 1 2.5 0 2.5-2 5-2s2.5 2 5 2c1 0 1.7-.4 2.5-1"/><path d="M2 18c.8.6 1.5 1 2.5 1 2.5 0 2.5-2 5-2s2.5 2 5 2c1 0 1.7-.4 2.5-1"/>',
    building: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4"/><path d="M8 6h.01M12 6h.01M16 6h.01M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
    pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
    map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    drop: '<path d="M12 2.7s6.5 7 6.5 11.8a6.5 6.5 0 0 1-13 0C5.5 9.7 12 2.7 12 2.7z"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
    external: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><path d="M15 3h6v6"/><path d="M10 14 21 3"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><path d="M12 1v3M12 20v3M1 12h3M20 12h3"/>',
    play: '<path d="m6 4 14 8-14 8z"/>',
    forward: '<path d="m13 19 9-7-9-7z"/><path d="m2 19 9-7-9-7z"/>',
    rotate: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
    tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
    clipboard: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>',
    userx: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="m17 8 5 5M22 8l-5 5"/>',
    usercheck: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="m16 11 2 2 4-4"/>',
    filter: '<path d="M22 3H2l8 9.5V19l4 2v-8.5z"/>',
    layers: '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/>',
    send: '<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    bellOff: '<path d="M8.7 3A6 6 0 0 1 18 8a21 21 0 0 0 .6 5"/><path d="M17 17H3s3-2 3-9a5.8 5.8 0 0 1 .3-1.7"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/><path d="m2 2 20 20"/>',
    smartphone: '<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18h2"/>',
    hourglass: '<path d="M6 2h12M6 22h12"/><path d="M7 2v4a5 5 0 0 0 10 0V2M7 22v-4a5 5 0 0 1 10 0v4"/>'
  };
  SD.ICONS = ICONS;
  /* Ilustrasi garis kecil untuk empty state (satu gaya: garis 1.5px, tinta-4). */
  SD.art = {
    docket: '<svg width="72" height="48" viewBox="0 0 72 48" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="4" y="8" width="64" height="32" rx="2"/><path d="M22 8v32" stroke-dasharray="3 3"/><circle cx="22" cy="8" r="3" fill="var(--paper)"/><circle cx="22" cy="40" r="3" fill="var(--paper)"/><path d="M30 18h24M30 24h16M30 30h20" stroke-linecap="round"/></svg>',
    bell: '<svg width="72" height="48" viewBox="0 0 72 48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M26 22a10 10 0 0 1 20 0c0 10 5 13 5 13H21s5-3 5-13"/><path d="M32 40a4 4 0 0 0 8 0"/><path d="M8 24h8M56 24h8M12 12l5 4M60 12l-5 4"/></svg>',
    tag: '<svg width="72" height="48" viewBox="0 0 72 48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M14 10h30l14 14-14 14H14z"/><circle cx="22" cy="24" r="3"/><path d="M32 20h12M32 28h8"/></svg>',
    table: '<svg width="72" height="48" viewBox="0 0 72 48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><rect x="8" y="8" width="56" height="32" rx="2"/><path d="M8 18h56M8 29h56M26 18v22"/></svg>',
    search: '<svg width="72" height="48" viewBox="0 0 72 48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="32" cy="22" r="12"/><path d="m41 31 9 9M26 22h12"/></svg>'
  };

  /* Pesan error yang jujur, tanpa teks teknis mentah (docs/09 §10). */
  SD.UserError = function (msg) { const e = new Error(msg); e.userFacing = true; return e; };
  SD.errText = function (e) {
    if (e && e.userFacing) return e.message;
    if (e && e.name === 'QuotaExceededError') return 'Penyimpanan perangkat penuh. Coba reset data demo.';
    return 'Ada yang tidak berjalan semestinya. Coba lagi sebentar lagi.';
  };


  SD.wait = ms => new Promise(r => setTimeout(r, ms));
  SD.vibrate = function (p) { try { if (navigator.vibrate) navigator.vibrate(p || 40); } catch (e) { /* aman */ } };
  SD.reducedMotion = () => typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* PWA: prompt instal ditangkap global, ditawarkan hanya di wajah petugas. */
  SD.pwa = {
    deferred: null,
    canPrompt() { return !!this.deferred; },
    async prompt() {
      if (!this.deferred) return false;
      this.deferred.prompt();
      const r = await this.deferred.userChoice.catch(() => null);
      this.deferred = null;
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('sd:pwa'));
      return r && r.outcome === 'accepted';
    },
    isStandalone() { return typeof window !== 'undefined' && (window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true); }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); SD.pwa.deferred = e; window.dispatchEvent(new Event('sd:pwa')); });
    window.addEventListener('appinstalled', () => { SD.pwa.deferred = null; window.dispatchEvent(new Event('sd:pwa')); });
  }
})(SD);
