/* ==========================================================================
   SIAGADARAH — seed data demo (docs/11)
   Kota contoh: Bandung (sesuai desain). Untuk mengganti kota, ubah daftar
   HOSPITALS, DISTRICTS, dan NAMED_DONORS di file ini, lalu naikkan
   SD.CONFIG.SEED_VERSION di core.js supaya data lama ditimpa.
   Waktu permintaan live dibuat RELATIF terhadap saat seed ditulis, jadi demo
   selalu segar setelah "Reset data demo".
   ========================================================================== */
import { SD } from './core.js';

(function (SD) {
  'use strict';

  const CITY = 'Kota Bandung';

  /* RS/UTD di Bandung. Alamat & telepon adalah data contoh untuk demo —
     cocokkan ulang dengan data resmi sebelum dipresentasikan. */
  const HOSPITALS = [
    { key: 'rsud', name: 'RSUD Kota Bandung', kind: 'RS', unit: 'Unit Transfusi Darah', address: 'Jl. Rumah Sakit No. 22, Pakemitan, Kec. Cinambo', lat: -6.9157, lng: 107.7002, phone: '0227811794', openHours: 'Setiap hari, 24 jam', created: '2026-08-12', staff: 6 },
    { key: 'pmi', name: 'UTD PMI Kota Bandung', kind: 'UTD', unit: 'Unit Donor Darah', address: 'Jl. Aceh No. 79, Merdeka, Kec. Sumur Bandung', lat: -6.9105, lng: 107.6150, phone: '0224207051', openHours: 'Setiap hari, 07.00–21.00', created: '2026-07-03', staff: 11 },
    { key: 'borromeus', name: 'RS Santo Borromeus', kind: 'RS', unit: 'Bank Darah RS', address: 'Jl. Ir. H. Juanda No. 100, Lebakgede, Kec. Coblong', lat: -6.8936, lng: 107.6133, phone: '0222552000', openHours: 'Senin–Sabtu, 07.00–20.00', created: '2026-09-21', staff: 4 },
    { key: 'bhayangkara', name: 'RS Bhayangkara Bandung', kind: 'RS', unit: 'Bank Darah RS', address: 'Jl. Moch. Toha No. 369, Kec. Regol', lat: -6.9469, lng: 107.6086, phone: '0225229544', openHours: 'Setiap hari, 08.00–20.00', created: 'today', staff: 3, inactive: true },
    { key: 'hasan', name: 'RSUP Dr. Hasan Sadikin', kind: 'RS', unit: 'Unit Transfusi Darah', address: 'Jl. Pasteur No. 38, Pasteur, Kec. Sukajadi', lat: -6.8977, lng: 107.5986, phone: '0222034953', openHours: 'Setiap hari, 24 jam', created: '2026-03-10', staff: 9 },
    { key: 'immanuel', name: 'RS Immanuel Bandung', kind: 'RS', unit: 'Bank Darah RS', address: 'Jl. Kopo No. 161, Situsaeur, Kec. Bojongloa Kidul', lat: -6.9418, lng: 107.5933, phone: '0225201656', openHours: 'Setiap hari, 24 jam', created: '2026-04-02', staff: 5 },
    { key: 'advent', name: 'RS Advent Bandung', kind: 'RS', unit: 'Bank Darah RS', address: 'Jl. Cihampelas No. 161, Cipaganti, Kec. Coblong', lat: -6.8916, lng: 107.6046, phone: '0222034386', openHours: 'Setiap hari, 07.00–21.00', created: '2026-04-18', staff: 4 },
    { key: 'alislam', name: 'RS Al Islam Bandung', kind: 'RS', unit: 'Bank Darah RS', address: 'Jl. Soekarno-Hatta No. 644, Manjahlega, Kec. Rancasari', lat: -6.9420, lng: 107.6677, phone: '0227565588', openHours: 'Setiap hari, 24 jam', created: '2026-05-06', staff: 5 },
    { key: 'muhammadiyah', name: 'RS Muhammadiyah Bandung', kind: 'RS', unit: 'Bank Darah RS', address: 'Jl. K.H. Ahmad Dahlan No. 53, Turangga, Kec. Lengkong', lat: -6.9310, lng: 107.6263, phone: '0227301062', openHours: 'Senin–Sabtu, 07.00–19.00', created: '2026-05-20', staff: 3 },
    { key: 'santosa', name: 'Santosa Hospital Bandung Central', kind: 'RS', unit: 'Bank Darah RS', address: 'Jl. Kebonjati No. 38, Kebon Jeruk, Kec. Andir', lat: -6.9147, lng: 107.5995, phone: '0224248555', openHours: 'Setiap hari, 24 jam', created: '2026-06-01', staff: 6 },
    { key: 'halmahera', name: 'RS Halmahera Siaga', kind: 'RS', unit: 'Bank Darah RS', address: 'Jl. L.L.R.E. Martadinata No. 28, Citarum, Kec. Bandung Wetan', lat: -6.9057, lng: 107.6178, phone: '0224206061', openHours: 'Senin–Sabtu, 08.00–20.00', created: '2026-06-09', staff: 3 },
    { key: 'hermina', name: 'RS Hermina Arcamanik', kind: 'RS', unit: 'Bank Darah RS', address: 'Jl. A.H. Nasution No. 50, Kec. Arcamanik', lat: -6.9130, lng: 107.6720, phone: '02287242525', openHours: 'Setiap hari, 24 jam', created: '2026-06-15', staff: 4 },
    { key: 'kebonjati', name: 'RS Kebonjati', kind: 'RS', unit: 'Bank Darah RS', address: 'Jl. Kebonjati No. 152, Kec. Andir', lat: -6.9156, lng: 107.5965, phone: '0226014058', openHours: 'Senin–Sabtu, 08.00–18.00', created: '2026-06-24', staff: 2 }
  ];

  /* Kecamatan Kota Bandung: titik tengah kira-kira + bobot sebaran pendonor. */
  const DISTRICTS = [
    ['Coblong', -6.888, 107.617, 6], ['Sukajadi', -6.882, 107.592, 5], ['Cicendo', -6.905, 107.585, 4],
    ['Andir', -6.913, 107.575, 4], ['Bandung Wetan', -6.903, 107.618, 3], ['Sumur Bandung', -6.915, 107.613, 3],
    ['Lengkong', -6.932, 107.625, 5], ['Batununggal', -6.939, 107.640, 5], ['Kiaracondong', -6.925, 107.646, 6],
    ['Antapani', -6.912, 107.660, 5], ['Arcamanik', -6.912, 107.676, 5], ['Mandalajati', -6.900, 107.670, 4],
    ['Ujungberung', -6.910, 107.705, 5], ['Cibiru', -6.918, 107.722, 4], ['Cinambo', -6.927, 107.697, 3],
    ['Panyileukan', -6.935, 107.710, 3], ['Gedebage', -6.950, 107.690, 3], ['Rancasari', -6.950, 107.670, 4],
    ['Buahbatu', -6.952, 107.645, 6], ['Bandung Kidul', -6.958, 107.628, 4], ['Regol', -6.938, 107.608, 4],
    ['Bojongloa Kaler', -6.927, 107.585, 5], ['Babakan Ciparay', -6.945, 107.578, 5], ['Cibeunying Kidul', -6.901, 107.643, 5],
    ['Sukasari', -6.872, 107.588, 3], ['Cidadap', -6.865, 107.605, 2]
  ];

  const NAMED_DONORS = [
    { key: 'ayu', name: 'Ayu Lestari', phone: '081234567890', bt: 'AB', rh: '+', g: 'P', dob: '1999-04-12', w: 54, d: 'Cinambo', lat: -6.9228, lng: 107.6935, trust: 100, created: '2026-05-02' },
    { key: 'bima', name: 'Bima Prasetyo', phone: '081322114455', bt: 'AB', rh: '+', g: 'L', dob: '1996-09-03', w: 68, d: 'Mandalajati', lat: -6.9012, lng: 107.6688, created: '2026-03-14' },
    { key: 'citra', name: 'Citra Maharani', phone: '085721338890', bt: 'AB', rh: '+', g: 'P', dob: '2001-01-22', w: 51, d: 'Cinambo', lat: -6.9265, lng: 107.6990, created: '2026-06-30' },
    { key: 'fajar', name: 'Fajar Nugroho', phone: '081394450012', bt: 'O', rh: '+', g: 'L', dob: '1993-11-17', w: 72, d: 'Ujungberung', lat: -6.9080, lng: 107.7065, created: '2025-12-08' },
    { key: 'dimas', name: 'Dimas Ardiansyah', phone: '082116673301', bt: 'O', rh: '+', g: 'L', dob: '1998-06-28', w: 65, d: 'Cibiru', lat: -6.9195, lng: 107.7210, created: '2026-02-11' },
    { key: 'putri', name: 'Putri Anggraini', phone: '087822904417', bt: 'A', rh: '-', g: 'P', dob: '1997-02-09', w: 53, d: 'Antapani', lat: -6.9133, lng: 107.6620, created: '2026-01-19' },
    { key: 'rizky', name: 'Rizky Ramadhan', phone: '081220098876', bt: 'B', rh: '+', g: 'L', dob: '2000-12-01', w: 63, d: 'Gedebage', lat: -6.9498, lng: 107.6905, created: '2026-07-21' },
    { key: 'nurul', name: 'Nurul Hidayah', phone: '085624417789', bt: 'O', rh: '-', g: 'P', dob: '1995-05-15', w: 56, d: 'Coblong', lat: -6.8890, lng: 107.6170, created: '2025-10-02' },
    { key: 'agus', name: 'Agus Setiawan', phone: '081312557760', bt: 'AB', rh: '+', g: 'L', dob: '1990-08-30', w: 77, d: 'Rancasari', lat: -6.9470, lng: 107.6760, created: '2025-08-25', noShows: 2 },
    { key: 'wulan', name: 'Wulan Sari', phone: '089677120034', bt: 'A', rh: '+', g: 'P', dob: '2002-03-07', w: 50, d: 'Sukajadi', lat: -6.8840, lng: 107.5930, created: '2026-08-05' },
    { key: 'yoga', name: 'Yoga Pratama', phone: '081809921145', bt: 'AB', rh: '+', g: 'L', dob: '1994-10-19', w: 70, d: 'Coblong', lat: -6.8870, lng: 107.6110, created: '2026-04-27' },
    { key: 'intan', name: 'Intan Permatasari', phone: '082240078812', bt: 'B', rh: '-', g: 'P', dob: '1999-07-24', w: 52, d: 'Lengkong', lat: -6.9300, lng: 107.6260, created: '2026-09-12' }
  ];

  const FIRST_M = ['Asep', 'Dede', 'Ujang', 'Cecep', 'Yayan', 'Deden', 'Rudi', 'Hendra', 'Agung', 'Arif', 'Bayu', 'Dani', 'Eko', 'Fikri', 'Gilang', 'Hadi', 'Ilham', 'Irfan', 'Joko', 'Lutfi', 'Maulana', 'Nanda', 'Pandu', 'Raka', 'Rendi', 'Sandi', 'Taufik', 'Wahyu', 'Yudi', 'Zaki', 'Ade', 'Iwan', 'Budi', 'Galih', 'Reza', 'Fauzan', 'Rangga', 'Aditya', 'Firman', 'Kurnia', 'Haris', 'Ridwan'];
  const FIRST_F = ['Euis', 'Neng', 'Iis', 'Siti', 'Dewi', 'Ratna', 'Lilis', 'Nining', 'Tuti', 'Ani', 'Fitri', 'Indah', 'Kartika', 'Lia', 'Mega', 'Nadia', 'Rani', 'Sari', 'Tika', 'Vina', 'Winda', 'Yuni', 'Annisa', 'Aulia', 'Dinda', 'Fira', 'Gita', 'Hana', 'Imas', 'Kiki', 'Laras', 'Mira', 'Nisa', 'Puspa', 'Rosa', 'Salma', 'Tia', 'Resti', 'Yanti', 'Elis'];
  const LAST_N = ['Hidayat', 'Permana', 'Kusuma', 'Nugraha', 'Gunawan', 'Suryana', 'Mulyana', 'Supriatna', 'Wijaya', 'Santoso', 'Hakim', 'Iskandar', 'Darmawan', 'Komara', 'Sudrajat', 'Herdiana', 'Rosyid', 'Ramdani', 'Fadilah', 'Sopian'];
  const LAST_M = ['Saputra', 'Pratama', 'Ramadhan', 'Hermawan', 'Firmansyah', 'Setiawan', 'Mahendra', 'Prasetyo', 'Kurniawan', 'Wibowo'];
  const LAST_F = ['Rahmawati', 'Lestari', 'Wulandari', 'Maharani', 'Anggraini', 'Puspitasari', 'Handayani', 'Nurhayati', 'Fauziah', 'Kurniasih', 'Sukmawati', 'Permatasari'];
  const PREFIX = ['0812', '0813', '0821', '0822', '0852', '0853', '0857', '0858', '0877', '0878', '0881', '0882', '0895', '0896'];

  const STAFF_RSUD = [
    { name: 'Rina Kartika', position: 'Petugas UTD', phone: '081321000001', email: 'rina.kartika@rsud.demo', demo: true },
    { name: 'dr. Hendra Wijaya', position: 'Kepala UTD', phone: '081321000002' },
    { name: 'Siti Rahmawati', position: 'Perawat', phone: '081321000003' },
    { name: 'Yusuf Maulana', position: 'Analis Laboratorium', phone: '081321000004' },
    { name: 'Lina Marlina', position: 'Petugas UTD', phone: '081321000005' },
    { name: 'Agus Hermawan', position: 'Administrasi', phone: '081321000006' }
  ];
  const POSITIONS = ['Petugas UTD', 'Perawat', 'Analis Laboratorium', 'Administrasi', 'Kepala UTD'];

  /* Permintaan per hari, 29 hari ke belakang (index terakhir = kemarin).
     Puncak 7 permintaan = lonjakan kasus DBD. */
  const HISTORY = [2, 1, 3, 2, 4, 3, 1, 2, 6, 3, 2, 4, 3, 2, 1, 3, 7, 4, 3, 2, 3, 6, 4, 2, 1, 3, 4, 2, 3];

  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  SD.seed = {
    CITY,
    empty() {
      return {
        seedVersion: SD.CONFIG.SEED_VERSION, seededAt: new Date().toISOString(), clockOffsetMs: 0, seq: 100,
        users: [], donors: [], hospitals: [], staff: [], requests: [], waves: [], tickets: [],
        screening: [], trustEvents: [], notifications: [], stock: {}, activity: [], annotations: [],
        codes: {}, sim: { auto: true, queue: [] }, otp: {}
      };
    },

    /* E = mesin dari store.js, bekerja pada db yang sedang diisi. */
    populate(db, E) {
      const rnd = mulberry32(20261126);
      const pick = arr => arr[Math.floor(rnd() * arr.length)];
      const T = Date.now();
      const MIN = 60000, HOUR = 3600000, DAY = 86400000;
      const iso = t => new Date(t).toISOString();
      const dateIso = s => s === 'today' ? iso(T - 5 * HOUR) : new Date(s + 'T09:00:00+07:00').toISOString();

      /* --- Admin ---------------------------------------------------------- */
      E.addUser({ role: 'admin', name: 'Dewi Pramesti', phone: '081100000001', email: 'dewi@siagadarah.demo', password: 'admin123', position: 'Operator platform', createdAt: dateIso('2026-01-05'), demo: true });

      /* --- RS & staf ------------------------------------------------------ */
      const H = {};
      HOSPITALS.forEach(h => {
        const rec = E.addHospital({
          name: h.name, kind: h.kind, unit: h.unit, address: h.address, city: CITY,
          lat: h.lat, lng: h.lng, phone: h.phone, openHours: h.openHours,
          isActive: !h.inactive, createdAt: dateIso(h.created)
        });
        H[h.key] = rec;
        const list = h.key === 'rsud' ? STAFF_RSUD : Array.from({ length: h.staff }, (_, i) => {
          const f = rnd() < 0.55;
          const nm = (f ? pick(FIRST_F) : pick(FIRST_M)) + ' ' + (f ? pick(LAST_F.concat(LAST_N)) : pick(LAST_M.concat(LAST_N)));
          return { name: i === 0 && rnd() < 0.5 ? 'dr. ' + nm : nm, position: i === 0 ? 'Kepala UTD' : pick(POSITIONS.slice(0, 4)), phone: pick(PREFIX) + String(Math.floor(rnd() * 1e8)).padStart(8, '0') };
        });
        list.forEach(s => {
          const u = E.addUser({ role: 'nakes', name: s.name, phone: s.phone, email: s.email, password: 'nakes123', createdAt: rec.createdAt, demo: !!s.demo });
          E.addStaff({ userId: u.id, hospitalId: rec.id, position: s.position });
        });
      });
      const rina = db.users.find(u => u.email === 'rina.kartika@rsud.demo');

      /* --- Stok ----------------------------------------------------------- */
      const RSUD_STOCK = {
        PRC: { 'A+': 14, 'A-': 7, 'B+': 6, 'B-': 6, 'AB+': 9, 'AB-': 6, 'O+': 21, 'O-': 3 },
        TC: { 'A+': 6, 'A-': 4, 'B+': 8, 'B-': 4, 'AB+': 2, 'AB-': 4, 'O+': 9, 'O-': 5 },
        FFP: { 'A+': 10, 'A-': 1, 'B+': 12, 'B-': 3, 'AB+': 6, 'AB-': 3, 'O+': 15, 'O-': 4 }
      };
      db.hospitals.forEach(h => {
        db.stock[h.id] = {};
        SD.COMPONENT_ORDER.forEach(c => SD.BT_KEYS.forEach(k => {
          const v = h.id === H.rsud.id ? RSUD_STOCK[c][k]
            : Math.max(0, Math.round(SD.THRESHOLDS[c] * (0.4 + rnd() * 2.4) * (k.endsWith('-') ? 0.6 : 1)));
          db.stock[h.id][c + '|' + k] = v;
        }));
      });

      /* --- Pendonor bernama ---------------------------------------------- */
      const P = {};
      NAMED_DONORS.forEach(n => {
        const u = E.addUser({ role: 'donor', name: n.name, email: `${n.key}@donor.demo`, phone: n.phone, password: 'donor123', createdAt: dateIso(n.created), demo: n.key === 'ayu' });
        const noShows = n.key === 'fajar' ? 0 : (n.noShows || 0);
        E.addDonor({
          userId: u.id, bloodType: n.bt, rhesus: n.rh, dob: n.dob, gender: n.g, weightKg: n.w,
          city: CITY, district: n.d, lat: n.lat, lng: n.lng, isAvailable: true, bloodTypeConfirmed: true,
          trustScore: 100 - noShows * SD.DEFAULTS.noShowPenalty, notifPermission: 'granted', onboarding: 'done'
        });
        E.addTrustEvent({ donorId: u.id, delta: 0, reason: 'seed', note: 'Skor awal saat mendaftar', createdAt: u.createdAt });
        for (let i = 0; i < noShows; i++) {
          E.addTrustEvent({ donorId: u.id, delta: -SD.DEFAULTS.noShowPenalty, reason: 'no_show', note: `Tidak hadir pada tiket ${E.code('PRC')}`, createdAt: iso(T - (120 - i * 40) * DAY) });
        }
        E.addNotification({ userId: u.id, type: 'info', title: 'Selamat datang di SIAGADARAH', body: 'Profilmu sudah lengkap. Kami akan mengabari begitu ada panggilan yang cocok.', isRead: true, createdAt: u.createdAt });
        P[n.key] = u;
      });

      /* --- Pendonor lain (sebaran realistis, deterministik) ---------------
         Total platform 1.284 pendonor; 38 di antaranya mendaftar bulan ini. */
      const TOTAL = 1284, thisMonth = new Date(T);
      const monthStart = new Date(thisMonth.getFullYear(), thisMonth.getMonth(), 1).getTime();
      const wSum = DISTRICTS.reduce((s, d) => s + d[3], 0);
      const usedPhones = new Set(db.users.map(u => u.phone));
      const genCount = TOTAL - NAMED_DONORS.length;
      for (let i = 0; i < genCount; i++) {
        const female = rnd() < 0.48;
        const name = (female ? pick(FIRST_F) : pick(FIRST_M)) + ' ' + (female ? pick(LAST_F.concat(LAST_N)) : pick(LAST_M.concat(LAST_N)));
        let phone;
        do { phone = pick(PREFIX) + String(Math.floor(rnd() * 1e8)).padStart(8, '0'); } while (usedPhones.has(phone));
        usedPhones.add(phone);
        let r = rnd() * wSum, dist = DISTRICTS[0];
        for (const d of DISTRICTS) { r -= d[3]; if (r <= 0) { dist = d; break; } }
        const b = rnd();
        const bt = b < 0.37 ? 'O' : b < 0.66 ? 'B' : b < 0.92 ? 'A' : 'AB';
        const rh = rnd() < 0.03 ? '-' : '+';
        const s = rnd();
        const noShows = s < 0.88 ? 0 : s < 0.97 ? 1 : s < 0.99 ? 2 : 3;
        const created = i >= genCount - 38
          ? monthStart + rnd() * Math.max(DAY, T - monthStart - HOUR)
          : new Date('2025-01-10T00:00:00+07:00').getTime() + rnd() * (monthStart - new Date('2025-01-10T00:00:00+07:00').getTime() - DAY);
        const age = 18 + Math.floor(rnd() * 40);
        const u = E.addUser({ role: 'donor', name, email: `donor${i + 1}@siagadarah.demo`, phone, password: 'donor123', createdAt: iso(created) });
        E.addDonor({
          userId: u.id, bloodType: bt, rhesus: rh,
          dob: `${new Date(T).getFullYear() - age}-${String(1 + Math.floor(rnd() * 12)).padStart(2, '0')}-${String(1 + Math.floor(rnd() * 28)).padStart(2, '0')}`,
          gender: female ? 'P' : 'L', weightKg: female ? 46 + Math.floor(rnd() * 22) : 55 + Math.floor(rnd() * 30),
          city: CITY, district: dist[0],
          lat: +(dist[1] + (rnd() - 0.5) * 0.014).toFixed(5), lng: +(dist[2] + (rnd() - 0.5) * 0.014).toFixed(5),
          isAvailable: rnd() < 0.86, bloodTypeConfirmed: rnd() < 0.96,
          trustScore: 100 - noShows * SD.DEFAULTS.noShowPenalty, notifPermission: rnd() < 0.8 ? 'granted' : 'later', onboarding: 'done'
        });
        for (let k = 0; k < noShows; k++) {
          E.addTrustEvent({ donorId: u.id, delta: -SD.DEFAULTS.noShowPenalty, reason: 'no_show', note: `Tidak hadir pada tiket ${E.code(pick(['PRC', 'TC', 'FFP']))}`, createdAt: iso(created + (k + 1) * 20 * DAY) });
        }
      }

      /* --- Riwayat 29 hari (ringkasan, tanpa tiket per orang) ------------- */
      const activeH = db.hospitals.filter(h => h.isActive);
      const weightH = h => h.id === H.rsud.id ? 22 : h.id === H.pmi.id ? 25 : h.id === H.hasan.id ? 15 : h.id === H.borromeus.id ? 10 : 4;
      const wHosp = activeH.reduce((s, h) => s + weightH(h), 0);
      const pickHosp = () => { let r = rnd() * wHosp; for (const h of activeH) { r -= weightH(h); if (r <= 0) return h; } return activeH[0]; };
      const peakK = HISTORY.length - HISTORY.indexOf(Math.max(...HISTORY));
      HISTORY.forEach((count, idx) => {
        const k = HISTORY.length - idx; // hari ke belakang
        const dayStart = new Date(T - k * DAY); dayStart.setHours(0, 0, 0, 0);
        for (let j = 0; j < count; j++) {
          const h = pickHosp();
          const dbd = Math.abs(k - peakK) <= 2;
          const c = rnd();
          const comp = dbd ? (c < 0.7 ? 'TC' : c < 0.9 ? 'PRC' : 'FFP') : (c < 0.3 ? 'TC' : c < 0.8 ? 'PRC' : 'FFP');
          const b = rnd();
          const bt = b < 0.37 ? 'O' : b < 0.66 ? 'B' : b < 0.92 ? 'A' : 'AB';
          const rh = rnd() < 0.05 ? '-' : '+';
          const u = rnd();
          const urg = u < 0.22 ? 'kritis' : u < 0.66 ? 'mendesak' : 'normal';
          const units = comp === 'TC' ? 2 + Math.floor(rnd() * 5) : 1 + Math.floor(rnd() * 4);
          const createdAt = dayStart.getTime() + (6 + rnd() * 16) * HOUR;
          const o = rnd();
          const outcome = o < 0.9 ? 'fulfilled' : o < 0.95 ? 'cancelled' : 'unfulfilled';
          const waves = outcome === 'fulfilled' ? (rnd() < 0.6 ? 1 : rnd() < 0.75 ? 2 : 3) : 3;
          const tickets = [10, 30, 70][waves - 1] - Math.floor(rnd() * 4);
          const ns = rnd();
          const noShow = ns < 0.8 ? 0 : ns < 0.97 ? 1 : 2;
          const arrived = outcome === 'fulfilled' ? units : Math.floor(rnd() * units);
          const closedAt = createdAt + (35 + rnd() * 260) * MIN;
          E.addRequest({
            hospitalId: h.id, component: comp, bloodType: bt, rhesus: rh,
            unitsNeeded: units, donorsNeeded: units, stockRemaining: Math.floor(rnd() * SD.THRESHOLDS[comp]),
            urgencyLevel: urg, deadline: iso(createdAt + 8 * HOUR),
            status: outcome === 'fulfilled' ? 'fulfilled' : 'cancelled',
            cancelReason: outcome === 'cancelled' ? 'Kebutuhan berubah' : outcome === 'unfulfilled' ? 'Ditutup: tidak terpenuhi sebelum tenggat' : undefined,
            createdAt: iso(createdAt), fulfilledAt: outcome === 'fulfilled' ? iso(closedAt) : undefined, closedAt: iso(closedAt),
            contactPhone: h.phone, address: h.address, openHours: h.openHours,
            summary: { waves, tickets, arrived, noShow }
          });
        }
      });
      const peakDay = new Date(T - peakK * DAY); peakDay.setHours(0, 0, 0, 0);
      db.annotations.push({ date: iso(peakDay.getTime()), text: 'dipicu lonjakan kasus DBD di Bandung Timur' });

      /* --- Riwayat tiket Ayu (D15) -------------------------------------- */
      const hist = [
        { h: H.pmi, comp: 'TC', state: 'arrived', ago: 74 },
        { h: H.borromeus, comp: 'FFP', state: 'arrived', ago: 168 },
        { h: H.rsud, comp: 'PRC', state: 'screened_failed', ago: 21 },
        { h: H.rsud, comp: 'TC', state: 'expired', ago: 9 }
      ];
      hist.forEach(x => {
        const at = T - x.ago * DAY + 2 * HOUR;
        const req = E.addRequest({
          hospitalId: x.h.id, component: x.comp, bloodType: 'AB', rhesus: '+', unitsNeeded: 3, donorsNeeded: 3,
          stockRemaining: 1, urgencyLevel: 'mendesak', deadline: iso(at + 8 * HOUR), status: 'fulfilled',
          createdAt: iso(at - 10 * MIN), fulfilledAt: iso(at + 3 * HOUR), closedAt: iso(at + 3 * HOUR),
          contactPhone: x.h.phone, address: x.h.address, openHours: x.h.openHours,
          summary: { waves: 1, tickets: 10, arrived: 3, noShow: 0 }
        });
        const wave = E.addWave({ requestId: req.id, number: 1, radiusKm: 5, size: 10, ticketCount: 10, dispatchedAt: iso(at) });
        const t = E.addTicket({ requestId: req.id, waveId: wave.id, donorId: P.ayu.id, state: x.state, sentAt: iso(at), responseDeadline: iso(at + 15 * MIN), distanceKm: +(E.dist(db.donors.find(d => d.userId === P.ayu.id), x.h)).toFixed(1) }, req.component);
        if (x.state === 'arrived') {
          Object.assign(t, { openedAt: iso(at + 3 * MIN), screenedAt: iso(at + 4 * MIN), lockedAt: iso(at + 5 * MIN), arrivalDeadline: iso(at + 125 * MIN), resolvedAt: iso(at + 70 * MIN) });
          E.addNotification({ userId: P.ayu.id, type: 'thanks', title: 'Terima kasih, donasimu tercatat', body: `Petugas ${x.h.name} sudah mengonfirmasi kedatanganmu pada tiket ${t.code}.`, isRead: true, createdAt: t.resolvedAt, payload: { ticketId: t.id } });
        } else if (x.state === 'screened_failed') {
          Object.assign(t, { openedAt: iso(at + 2 * MIN), screenedAt: iso(at + 3 * MIN), resolvedAt: iso(at + 3 * MIN) });
        } else {
          Object.assign(t, { resolvedAt: iso(at + 15 * MIN) });
          E.addNotification({ userId: P.ayu.id, type: 'ticket_status', title: `Tiket ${t.code} kedaluwarsa`, body: 'Window respons sudah lewat. Tidak apa-apa — skormu tidak berubah.', isRead: true, createdAt: t.resolvedAt, payload: { ticketId: t.id } });
        }
      });

      /* --- Permintaan live hari ini -------------------------------------
         plan = urutan state yang dibagikan ke tiket menurut peringkat kandidat.
         force = pendonor bernama yang dijamin ada di gelombang dengan state tertentu. */
      const live = (o) => {
        const h = o.h;
        const createdAt = T - o.ago * MIN;
        const req = E.addRequest({
          hospitalId: h.id, component: o.comp, bloodType: o.bt, rhesus: o.rh,
          unitsNeeded: o.units, donorsNeeded: o.units, stockRemaining: o.stock,
          urgencyLevel: o.urg, deadline: iso(createdAt + (o.deadlineH || 6) * HOUR), status: 'matching',
          createdAt: iso(createdAt), createdBy: o.by ? o.by.id : undefined,
          contactPhone: h.phone, address: h.address, openHours: h.openHours
        });
        E.addActivity({ text: `<b>${SD.esc(h.name)}</b> membuat permintaan ${o.comp} ${SD.fmt.btText(o.bt, o.rh)}`, kind: '', at: iso(createdAt) });
        o.waves.forEach((w, wi) => {
          const at = T - w.ago * MIN;
          const wave = E.dispatchWave(req, wi + 1, at, { force: w.force, seed: true });
          const tickets = db.tickets.filter(t => t.waveId === wave.id);
          const forced = new Map((w.force || []).map(f => [P[f.key].id, f.state]));
          const plan = w.plan.slice();
          tickets.forEach(t => {
            const target = forced.has(t.donorId) ? forced.get(t.donorId) : (plan.shift() || w.rest || 'sent');
            E.seedState(t, target, at, T, w.ago);
          });
        });
        E.recompute(req, iso(T - 1000));
        return req;
      };

      const R1 = live({
        h: H.rsud, comp: 'TC', bt: 'AB', rh: '+', units: 4, stock: 2, urg: 'kritis', ago: 5, by: rina,
        waves: [{ ago: 4, force: [{ key: 'ayu', state: 'sent' }, { key: 'bima', state: 'locked' }, { key: 'citra', state: 'locked' }], plan: ['screened_ok', 'opened', 'opened', 'opened', 'sent', 'sent', 'sent'] }]
      });
      live({
        h: H.rsud, comp: 'PRC', bt: 'O', rh: '+', units: 3, stock: 2, urg: 'mendesak', ago: 362, by: rina,
        waves: [
          { ago: 360, force: [{ key: 'fajar', state: 'no_show' }], plan: ['arrived', 'arrived', 'screened_failed'], rest: 'expired' },
          { ago: 215, plan: ['arrived', 'screened_failed', 'cancelled'], rest: 'closed' }
        ]
      });
      live({
        h: H.rsud, comp: 'FFP', bt: 'A', rh: '-', units: 2, stock: 1, urg: 'normal', ago: 6, by: rina,
        waves: [{ ago: 5.3, force: [{ key: 'putri', state: 'locked' }], plan: ['opened', 'sent'] }]
      });
      live({
        h: H.rsud, comp: 'PRC', bt: 'B', rh: '+', units: 2, stock: 6, urg: 'mendesak', ago: 56, by: rina,
        waves: [
          { ago: 55, plan: ['screened_failed', 'cancelled'], rest: 'expired' },
          { ago: 39, plan: ['screened_failed', 'cancelled'], rest: 'expired' },
          { ago: 23, plan: ['cancelled'], rest: 'expired' }
        ]
      });
      live({
        h: H.pmi, comp: 'TC', bt: 'AB', rh: '+', units: 4, stock: 2, urg: 'mendesak', ago: 26,
        waves: [
          { ago: 25, plan: ['locked', 'screened_failed'], rest: 'expired' },
          { ago: 8, force: [{ key: 'ayu', state: 'sent' }], plan: ['opened', 'opened', 'screened_ok'] }
        ]
      });
      live({
        h: H.borromeus, comp: 'PRC', bt: 'A', rh: '+', units: 2, stock: 8, urg: 'normal', ago: 72,
        waves: [{ ago: 70, plan: ['arrived', 'locked', 'screened_failed'], rest: 'expired' }]
      });
      live({
        h: H.hasan, comp: 'TC', bt: 'O', rh: '+', units: 6, stock: 1, urg: 'kritis', ago: 13,
        waves: [{ ago: 12, plan: ['locked', 'locked', 'locked', 'screened_ok', 'opened', 'opened'] }]
      });

      /* --- Aktivitas platform lain -------------------------------------- */
      E.addActivity({ text: 'Akun <b>RS Bhayangkara Bandung</b> dibuat, menunggu verifikasi', kind: 'ok', actor: 'Dewi Pramesti', at: iso(T - 5 * HOUR) });
      const yest = new Date(T - DAY); yest.setHours(16, 20, 0, 0);
      E.addActivity({ text: '<b>RS Santo Borromeus</b> memperbarui jam layanan UTD', kind: '', at: iso(yest.getTime()) });

      db.focusRequestId = R1.id;
      return db;
    }
  };
})(SD);
export default SD.seed;