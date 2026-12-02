# SIAGADARAH — Kontrak API untuk Backend (Laravel)

Dokumen serah terima dari front end (Next.js, ekspor statis) ke backend (Laravel).
Sumber kebenaran perilaku saat ini: `src/lib/store.js` (versi localStorage). Setiap endpoint
di bawah menyebut fungsi `api.*` yang digantikannya.

## 0. Kesepakatan umum

| Hal | Kesepakatan |
|---|---|
| Base URL | `NEXT_PUBLIC_API_URL`, mis. `https://api.siagadarah.id/api` |
| Format | JSON, `camelCase` di request & respons (pakai API Resource Laravel untuk mapping dari `snake_case` DB) |
| Waktu | ISO 8601 UTC, mis. `2026-12-01T03:15:00Z`. Front end yang memformat ke WIB |
| ID | string (ULID/UUID disarankan). Front end tidak menebak format ID |
| Auth | Laravel Sanctum, **token Bearer** (`Authorization: Bearer <token>`). Front end statis di domain lain, jadi token lebih sederhana daripada cookie SPA |
| Role | `donor`, `nakes` (petugas RS/UTD), `admin`. Prefix URL: `/donor`, `/rs`, `/admin` |
| Pagination | daftar panjang (pendonor admin, riwayat, notifikasi): `?page=&perPage=` → `{ data: [], meta: { page, perPage, total } }` |
| CORS | izinkan origin front end (localhost:3000 dan domain produksi) |

### Format error

```json
// 422 validasi (format bawaan Laravel, dipakai apa adanya)
{ "message": "Data belum lengkap.", "errors": { "phone": ["Nomor HP ini sudah terdaftar."] } }

// 400/409/403/404 — error bisnis
{ "message": "Slot baru saja terisi pendonor lain. Terima kasih sudah bersedia.", "code": "SLOT_FULL" }
```

Pesan `message` **langsung ditampilkan ke pengguna** (toast), jadi tulis dalam bahasa Indonesia
yang ramah. Teks yang dipakai sekarang ada di `store.js` (cari `SD.UserError(`).

| Status | Arti untuk front end |
|---|---|
| 401 | sesi habis → hapus token, arahkan ke halaman masuk wajah itu |
| 403 | akun nonaktif / RS belum aktif / bukan miliknya |
| 404 | data tidak ditemukan |
| 409 | status tiket/permintaan sudah berubah (race) → front end memuat ulang |
| 422 | validasi form |

---

## 1. Model data

### User
```json
{ "id": "u1", "role": "donor", "name": "Ayu Lestari", "phone": "081234567890",
  "email": null, "position": null, "active": true, "createdAt": "..." }
```
`phone` dinormalisasi ke format `08xxxxxxxxxx`. Password **tidak pernah** dikirim balik.

### Donor (1–1 dengan User role donor)
```json
{ "userId": "u1", "bloodType": "AB", "rhesus": "+", "bloodTypeConfirmed": true,
  "dob": "1998-04-12", "gender": "P", "weightKg": 55,
  "city": "Bandung", "district": "Coblong", "lat": -6.888, "lng": 107.617,
  "isAvailable": true, "trustScore": 100, "notifPermission": "granted",
  "onboarding": "done" }
```
- `bloodType`: `A|B|AB|O|null`, `rhesus`: `+|-|null`, `gender`: `L|P`
- `onboarding`: `profile` → `notif` → `done`
- `lat/lng` diturunkan server dari `district` (tabel kecamatan + jitter kecil)

### Hospital
```json
{ "id": "h1", "name": "RSUD Kota Bandung", "kind": "RS", "unit": "Bank Darah RS",
  "address": "...", "city": "Bandung", "lat": -6.9, "lng": 107.6, "phone": "022...",
  "openHours": "Setiap hari, 24 jam", "isActive": true, "deactivatedAt": null,
  "createdAt": "...", "staffCount": 3 }
```
`kind`: `RS|UTD`. `staffCount` hanya di daftar admin.

### Staff
```json
{ "userId": "u5", "hospitalId": "h1", "position": "Petugas UTD", "user": { /* User */ } }
```

### Stock
Peta datar `"<komponen>|<golongan>" → unit`:
```json
{ "PRC|A+": 12, "PRC|A-": 1, "TC|AB+": 2, "FFP|O-": 0 }
```
Komponen `PRC|TC|FFP`, golongan `A+ A- B+ B- AB+ AB- O+ O-`, nilai 0–999.
Ambang aman: PRC 6, TC 4, FFP 3.

### BloodRequest
```json
{ "id": "r1", "hospitalId": "h1", "component": "TC", "bloodType": "AB", "rhesus": "+",
  "unitsNeeded": 4, "stockRemaining": 2, "donorsNeeded": 4,
  "urgencyLevel": "kritis", "deadline": "...", "contactPhone": "...",
  "address": "...", "openHours": "...",
  "status": "matching", "createdAt": "...", "createdBy": "u5",
  "fulfilledAt": null, "closedAt": null, "cancelReason": null }
```
- `urgencyLevel`: `kritis|mendesak|normal`
- `status`: `matching|fulfilled|cancelled`
- **Tidak ada kolom data pasien. Jangan ditambahkan.**

### Wave (gelombang)
```json
{ "id": "w1", "requestId": "r1", "number": 1, "radiusKm": 5, "size": 10,
  "ticketCount": 9, "dispatchedAt": "...", "manual": false }
```

### Ticket
```json
{ "id": "t1", "code": "TC-3F2A", "requestId": "r1", "waveId": "w1", "donorId": "u1",
  "state": "sent", "distanceKm": 2.4,
  "sentAt": "...", "openedAt": null, "screenedAt": null, "lockedAt": null, "resolvedAt": null,
  "responseDeadline": "...", "arrivalDeadline": null, "changedAt": "...",
  "cancelBy": null, "note": null }
```
`code` = `<komponen>-<4 hex>`, unik. `cancelBy`: `donor|rs|system`.

### TrustEvent
```json
{ "id": "e1", "donorId": "u1", "ticketId": "t1", "delta": -15,
  "reason": "no_show", "note": "Tidak hadir pada tiket TC-3F2A", "createdAt": "..." }
```
`reason`: `seed|no_show|manual_adjust`.

### Notification
```json
{ "id": "n1", "userId": "u1", "type": "ticket_new", "title": "...", "body": "...",
  "payload": { "ticketId": "t1", "ticketState": "opened" }, "isRead": false, "createdAt": "..." }
```
`type`: `ticket_new|ticket_status|thanks|score`.
`payload.ticketState` = state tiket **saat ini** (bukan saat notifikasi dibuat), diisi di
NotificationResource. Front end memakainya untuk menentukan tujuan tautan tanpa memanggil detail
tiket satu per satu.

### Activity (log admin)
```json
{ "id": "a1", "text": "<b>RSUD Kota Bandung</b> mengirim Gelombang 1 ...", "kind": "crit", "actor": "Rina Kartika", "at": "..." }
```
`kind`: `''|ok|crit`. `text` berisi HTML terbatas (`<b>`); **server wajib meng-escape nama** sebelum dibungkus `<b>`.

---

## 2. Logika bisnis yang WAJIB di server

Semua ini sekarang ada di `store.js` dan harus dipindah ke Laravel (Service + Job/Scheduler).
Front end hanya menampilkan hasilnya.

### 2.1 Konstanta (`SD.DEFAULTS` di `src/lib/core.js`)
| Kunci | Nilai |
|---|---|
| responseWindowMin | 15 |
| arrivalWindowMin | 120 |
| waveSize | 10 |
| maxWaves | 3 |
| waveRadiusKmStart | 5 |
| waveRadiusMultiplier | 2 |
| waveRadiusKmCap | 40 |
| minTrustScore | 70 |
| trustScoreStart | 100 |
| noShowPenalty | 15 |

Sebaiknya disajikan juga lewat `GET /config` (lihat §3.6) agar front end tidak menyimpan salinan.

### 2.2 State machine tiket
```
sent         → opened | expired | cancelled
opened       → screened_ok | screened_failed | expired | cancelled
screened_ok  → locked | cancelled
locked       → arrived | no_show | cancelled
(arrived, no_show, screened_failed, expired, cancelled = final)
```
Transisi tak sah → **409** dengan pesan:
- expired: "Tiket ini sudah kedaluwarsa."
- cancelled: "Tiket ini sudah ditutup."
- arrived: "Kedatangan untuk tiket ini sudah dikonfirmasi."
- no_show: "Tiket ini sudah tercatat tidak hadir."
- screened_failed: "Tiket ini sudah selesai."
- lainnya: "Status tiket sudah berubah. Muat ulang untuk melihat yang terbaru."

Efek samping per transisi (notifikasi, activity, skor) — lihat `E.transition` di `store.js`:
- `locked`: set `arrivalDeadline = lockedAt + 120 menit`, notifikasi "Jadwal terkunci", lalu **tutup slot jika penuh** (tiket lain `sent/opened/screened_ok` → `cancelled` by `system`).
- `arrived`: notifikasi "Terima kasih", jika `arrived ≥ donorsNeeded` → request `fulfilled`.
- `no_show`: skor −15 (min 0), TrustEvent, notifikasi skor.
- `cancelled` by `rs`/`system`: notifikasi ke pendonor, skor tidak berubah.
- `expired`: notifikasi, skor tidak berubah.

**Gunakan transaksi DB + `lockForUpdate()`** pada request saat `lock`, supaya dua pendonor tidak mengambil slot terakhir bersamaan.

### 2.3 Gelombang & pemilihan kandidat
- Radius gelombang ke-n: `min(5 × 2^(n−1), 40)` km. Ukuran: `10 × 2^(min(n,3)−1)`.
- Kandidat: golongan **dan** rhesus sama, `isAvailable`, `bloodTypeConfirmed`, `trustScore ≥ 70`, user aktif, punya lat/lng, belum punya tiket di request ini, tidak sedang punya tiket `locked` di mana pun, jarak ≤ radius (haversine).
- Urutan: `jarak − (trustScore − 70) × 0.02`, ambil sebanyak ukuran gelombang.
- Gelombang 1 otomatis saat request dibuat. Gelombang berikutnya **dikirim petugas** setelah window 15 menit gelombang sebelumnya lewat. Gelombang > 3 ditandai `manual: true`.

### 2.4 Pekerjaan terjadwal (Scheduler, tiap menit)
- Tiket `sent/opened` yang `responseDeadline` lewat → `expired`.
- (Opsional) pengingat ke pendonor `locked` mendekati `arrivalDeadline`.
- `no_show` **tidak otomatis**: petugas yang menandai setelah `arrivalDeadline` lewat.

### 2.5 Whitelist 7 field untuk pendonor
Pendonor **hanya** boleh menerima bentuk `DonorTicketView` (§3.2). Jangan pernah kirim objek BloodRequest mentah ke role donor. Buat API Resource khusus.

### 2.6 Praskrining
Saat ini kunci jawaban (`pass`) ada di front end (`QUESTIONS` di `src/components/donor/screens.jsx`) dan front end mengirim `pass` bersama jawaban — **tidak aman**. Usulan:
- Server menyimpan daftar pertanyaan + kunci, disajikan lewat `GET /donor/screening-questions` **tanpa** kunci.
- Front end mengirim jawaban saja; server yang menentukan `screened_ok`/`screened_failed`.
- Pertanyaan masih draf, finalisasi bersama nakes.

### 2.7 Notifikasi push
Setiap `Notification` untuk pendonor tipe `ticket_new` sebaiknya juga dikirim lewat Web Push
(paket `laravel-notification-channels/webpush`) atau WhatsApp/SMS. Endpoint langganan di §3.2.

---

## 3. Endpoint

Kolom "fungsi" = pemanggilan di front end yang akan diganti.

### 3.1 Auth (semua role)

| Method & URL | Fungsi | Body / Query | Respons |
|---|---|---|---|
| `POST /auth/login` | `login(face, id, pw)` | donor: `{ role: "donor", identifier: phone, password }`; nakes: `{ role: "nakes", email, password }`; admin: `{ email, password, device_name }` | `{ token, me: Me }` (admin response mengikuti kontrak backend di §3.5) |
| `POST /auth/logout` | `logout(face)` | — | 204 |
| `GET /me` | `me(face)` | Bearer token | Backend resource `{ data: User }`; RS dashboard additionally requires `staff` and `hospital` |
| `GET /auth/phone-available?phone=` | `phoneTaken(phone)` | — | `{ available: true }` |
| `POST /auth/otp/request` | `requestOtp(phone)` | `{ phone }` | 204 (rate limit, mis. 3×/10 menit) |
| `POST /auth/otp/verify` | `verifyOtp(phone, code)` | `{ phone, code }` | `{ verified: true, otpToken }` |
| `POST /auth/register-donor` | `registerDonor(input)` | `{ name, phone, password, otpToken }` | `{ token, me: Me }` |

`Me`:
```json
{ "user": User, "donor": Donor | null, "staff": Staff | null, "hospital": Hospital | null }
```
Referensi backend saat ini untuk `GET /me` hanya mengembalikan `{ data: User }`; contoh respons nakes tidak menyertakan `staff` atau `hospital`. Shell RS memerlukan keduanya untuk menampilkan dashboard. Sesuai §3.5, backend saat ini belum menyediakan endpoint pengelolaan RS/UTD, sehingga profil tersebut perlu disediakan oleh endpoint backend sebelum dashboard RS dapat dimuat sepenuhnya.
Aturan login: akun nonaktif → 403 "Akun ini sedang dinonaktifkan. Hubungi admin platform."; nakes dengan RS nonaktif → 403 "Akun rumah sakit ini belum aktif. Hubungi admin platform."; nakes login memakai email; salah → 422 "Nomor HP atau kata sandi tidak cocok." (donor) / "Email atau kata sandi tidak cocok." (nakes).

### 3.2 Pendonor (`role:donor`, donorId = user yang login)

| Method & URL | Fungsi | Body | Respons |
|---|---|---|---|
| `GET /districts` | `districts()` | — | `[["Andir", -6.913, 107.575], ...]` (nama, lat, lng) |
| `PUT /donor/profile/initial` | `completeProfile(userId, p)` | `{ bloodType, rhesus, dob, gender, weightKg, district, isAvailable }` | `Donor` (onboarding → `notif`) |
| `PUT /donor/onboarding` | `setOnboarding(userId, step, extra)` | `{ step, notifPermission? }` | `Donor` |
| `PATCH /donor/profile` | `updateDonor(userId, patch)` | sebagian dari `{ name, dob, gender, weightKg, notifPermission, district, bloodType, rhesus }` | `Donor` |
| `PUT /donor/availability` | `setAvailability(userId, on)` | `{ isAvailable }` | 204 |
| `GET /donor/offers` | `getNearbyRequests()` | — | `DonorTicketView[]` (state `sent/opened`, request masih `matching`; urut urgensi lalu terbaru) |
| `GET /donor/active-ticket` | `getActiveTicket()` | — | `DonorTicketView \| null` (state `locked/screened_ok` terbaru) |
| `GET /donor/tickets` | `getDonorTickets()` | — | `DonorTicketView[]` (riwayat, terbaru dulu) |
| `GET /donor/tickets/{id}` | `getTicketView()` | — | `DonorTicketView` (404 jika bukan miliknya) |
| `POST /donor/tickets/{id}/open` | `openTicket()` | — | `{ state }` — 409 jika request ditutup; jika lewat deadline → jadikan `expired` lalu 409 |
| `GET /donor/screening-questions` | *(baru)* | — | `[{ id, text, only?: "P"\|"L" }]` |
| `POST /donor/tickets/{id}/screening` | `submitScreening()` | `{ answers: [{ questionId, answer, answeredAt }], timedOut: false }` | `{ state }` |
| `POST /donor/tickets/{id}/lock` | `lockTicket()` | — | `{ state, ticket: DonorTicketView }` — slot penuh → tiket `cancelled` + 409 `SLOT_FULL` |
| `POST /donor/tickets/{id}/cancel` | `cancelTicket()` | `{ reason }` | `{ state }` |
| `POST /donor/tickets/{id}/decline` | `declineTicket()` | — | `{ state }` (note "Tidak sekarang") |
| `GET /donor/trust-events` | `getTrustEvents()` | — | `TrustEvent[]` |
| `POST /donor/push-subscriptions` | *(baru)* | objek `PushSubscription` dari browser | 204 |

`DonorTicketView` (whitelist 7 field + tiket milik sendiri):
```json
{
  "bloodType": "AB", "rhesus": "+", "component": "TC",
  "hospitalName": "RSUD Kota Bandung", "hospitalPhone": "022...",
  "hospitalAddress": "...", "hospitalLat": -6.9, "hospitalLng": 107.6,
  "urgency": { "level": "kritis", "stockRemaining": 2, "donorsNeeded": 4, "donorsLocked": 1 },
  "postedAt": "...", "requestOpen": true,
  "ticket": { "id", "code", "state", "waveNumber", "waveRadiusKm", "distanceKm",
              "sentAt", "openedAt", "screenedAt", "lockedAt",
              "responseDeadline", "arrivalDeadline", "resolvedAt", "cancelBy", "note" }
}
```

### 3.3 Notifikasi (donor; bisa dipakai role lain)

| Method & URL | Fungsi | Respons |
|---|---|---|
| `GET /notifications` | `getNotifications()` | `Notification[]` terbaru dulu (paginate) |
| `GET /notifications/unread-count` | `unreadCount()` | `{ count }` |
| `POST /notifications/{id}/read` | `markRead()` | 204 |
| `POST /notifications/read-all` | `markAllRead()` | 204 |

### 3.4 Petugas RS / UTD (`role:nakes`, hospitalId = RS milik staf; jangan terima dari URL)

Di fixture backend yang tersedia, daftar permintaan nakes memakai `GET /nakes/requests` dan respons paginator Laravel `{ data, links, meta }`, bukan bentuk ringkasan `GET /rs/dashboard` di bawah. Item yang dicontohkan memuat `blood_type`, `rhesus`, `requested_units`, `status`, `created_at`, `counts`, dan `hospital_location`; dashboard mode backend hanya menampilkan data ini dan tidak menampilkan metrik stok/gelombang yang tidak dikirim.

| Method & URL | Fungsi | Body / Query | Respons |
|---|---|---|---|
| `GET /rs/dashboard` | `dashboard()` | — | `{ active: RequestView[], open: RequestView[], running: RequestView[], arrivedToday, waitingArrival, low: LowStock[], nearestEnd }` |
| `GET /rs/requests` | `listRequests()` | — | `RequestView[]` |
| `GET /rs/requests/active` | `activeRequests()` | — | `RequestView[]` (matching + terpenuhi hari ini) |
| `GET /rs/requests/history` | `history(opt)` | `?days=&component=` | `RequestView[]` (status ≠ matching) |
| `GET /rs/requests/open-count` | *(baru)* badge sidebar | — | `{ count }` jumlah permintaan `matching` |
| `GET /rs/tickets/awaiting-arrival` | *(baru)* panel "Menunggu kedatangan" | — | `[{ t: RsTicketView, r: BloodRequest }]` — semua tiket `locked` di permintaan `matching` RS ini |
| `POST /rs/requests` | `createRequest()` | `{ component, bloodType, rhesus, unitsNeeded, stockRemaining, donorsNeeded, urgencyLevel, deadline, contactPhone, address, openHours }` — **tolak field lain** | `{ request, wave }` (gelombang 1 langsung dikirim) |
| `GET /rs/requests/{id}` | `requestDetail()` | — | `RequestDetail` |
| `POST /rs/requests/{id}/waves` | `dispatchNextWave()` | — | `{ wave }` — 409 jika window sebelumnya masih jalan / request ditutup |
| `POST /rs/requests/{id}/cancel` | `cancelRequest()` | `{ reason }` | `BloodRequest` |
| `POST /rs/tickets/{id}/arrived` | `markArrived()` | — | `{ state }` |
| `POST /rs/tickets/{id}/no-show` | `markNoShow()` | `{ reason }` | `{ state }` — 409 "Batas waktu kedatangan belum lewat." |
| `GET /rs/stock` | `getStock()` | — | `Stock` |
| `PUT /rs/stock` | `setStock()` | `{ component, key, value }` | `{ value }` |
| `POST /rs/stock/adjust` | `updateStock()` | `{ component, key, delta }` | `{ value }` |
| `GET /rs/stock/low` | `lowStock()` | — | `LowStock[]` |
| `GET /rs/hospital` | `getHospital()` | — | `Hospital` |
| `PATCH /rs/hospital` | `updateHospital()` | sebagian dari `{ name, kind, address, phone, openHours, unit, lat, lng }` | `Hospital` |
| `GET /rs/staff` | `getStaff()` | — | `Staff[]` |
| `POST /rs/staff` | `addStaff()` | `{ name, phone, email, position }` | `User` — **jangan pakai password default**, kirim undangan/atur password lewat link |

```json
// RequestView
{ "req": BloodRequest, "hosp": Hospital,
  "stats": { "locked": 2, "arrived": 1, "needed": 4, "noShow": 0, "tickets": 9, "waves": 1,
             "counts": { "sent": 3, "opened": 2, "screened_ok": 0, "screened_failed": 1,
                         "locked": 1, "arrived": 1, "no_show": 0, "cancelled": 1, "expired": 0 } },
  "waves": Wave[],
  "lastWave": WaveInfo | null,
  "uiStatus": "running" }   // running | waiting | attention | locked_full | fulfilled | cancelled

// WaveInfo
{ "wave": Wave, "counts": {...}, "endsAt": "...", "running": true }
// running = sekarang < endsAt DAN masih ada tiket sent/opened

// RequestDetail = RequestView + :
{ "waveInfos": WaveInfo[], "tickets": RsTicketView[], "canNext": true, "nextNumber": 2,
  "creatorName": "Rina Kartika" }   // nama staf pembuat permintaan
// 404 bila permintaan milik RS lain.

// RsTicketView (petugas boleh melihat nama & HP pendonor)
{ "id", "code", "state", "donorId", "donorName", "donorPhone", "distanceKm", "trustScore",
  "waveNumber", "lastAt", "changedAt", "lockedAt", "arrivalDeadline", "responseDeadline",
  "note", "cancelBy" }

// LowStock
{ "component": "TC", "key": "AB+", "value": 2, "threshold": 4, "crit": true }
```

Aturan `uiStatus` untuk `matching`: slot penuh → `locked_full`; gelombang terakhir masih jalan → `running`; tidak jalan & sudah 3 gelombang → `attention`; selain itu `waiting`.

### 3.5 Admin (`role:admin`)

Kontrak implementasi backend yang tersedia saat ini mengikuti koleksi `SiagaDarah API.postman_collection.json`. Respons resource dibungkus sebagai `{ data: ... }`; daftar memakai paginator Laravel `{ data: [...], links, meta: { current_page, per_page, total, ... } }`.

| Method & URL | Fungsi admin | Body / Query | Respons yang dicontohkan |
|---|---|---|---|
| `POST /auth/login` | Masuk admin | `{ email, password, device_name }` | `{ data: User, token }` |
| `GET /me` | Memuat sesi | Bearer token | `{ data: User }` |
| `POST /auth/logout` | Keluar | Bearer token | Status 200 |
| `GET /admin/statistics` | Ringkasan | Bearer token | `{ data: { requests_by_status, donors, nakes_by_verification_status, active_donors_in_cooldown } }` |
| `GET /admin/nakes` | Antrian verifikasi | `?status=pending&page=1` | Paginator; item berisi `verification_status`, `str_available`, dan `user` |
| `GET /admin/nakes/{id}/str` | Mengunduh dokumen STR | Bearer token | File dokumen |
| `POST /admin/nakes/{id}/approve` | Menyetujui STR | Bearer token | `{ data: { verification_status, str_available, reviewed_at, rejection_reason } }` |
| `POST /admin/nakes/{id}/reject` | Menolak STR | `{ rejection_reason }` | Status 200 |
| `GET /admin/users` | Daftar akun | `?role=user&is_active=1&page=1` | Paginator berisi akun dan `donor_profile` |
| `GET /admin/users/{id}` | Detail akun | Bearer token | `{ data: User }` |
| `POST /admin/users/{id}/deactivate` | Menonaktifkan akun | Bearer token | `{ data: User }` dengan `is_active: false` |
| `GET /admin/requests` | Memantau permintaan | `?page=1` | Paginator; item berisi golongan darah, unit, lokasi RS, nakes, dan counts |

Paginasi UI membaca `meta.current_page`, `meta.per_page`, dan `meta.total`. Endpoint yang tersedia belum mendukung daftar/log aktivitas, pengelolaan RS/UTD, pencarian/filter pendonor selain role/status akun, aktivasi ulang akun, trust score, atau filter permintaan yang dipakai oleh mode demo. Tampilan backend hanya menampilkan data yang benar-benar dikembalikan API; minta endpoint/field tersebut ditambahkan jika fitur itu diperlukan.

### 3.6 Lain-lain

| Method & URL | Respons |
|---|---|
| `GET /config` | `{ defaults: SD.DEFAULTS, thresholds: { PRC: 6, TC: 4, FFP: 3 }, city: "Bandung", serverTime }` |

`serverTime` dipakai front end untuk mengoreksi selisih jam HP pada countdown.

---

## 4. Pembaruan langsung (real-time)

Saat ini layar disegarkan lewat `api.subscribe` (event antar-tab). Pengganti:
- **Tahap 1 (paling mudah):** front end polling tiap 5–10 detik di layar yang hidup (detail permintaan RS, tawaran & tiket pendonor, dashboard).
- **Tahap 2:** Laravel Reverb / Pusher, channel privat:
  - `private-hospital.{hospitalId}` → event `ticket.updated`, `request.updated`, `wave.dispatched`
  - `private-donor.{userId}` → event `ticket.updated`, `notification.created`

---

## 5. Status integrasi front end

Ketiga wajah (**pendonor**, **RS**, **admin**) sudah memakai service async dan siap disambungkan:
- `src/lib/services/donor.js`, `notifications.js`, `rs.js`, dan `admin.js` memetakan setiap fungsi ke endpoint di dokumen ini.
- Isi `NEXT_PUBLIC_API_URL` di `.env.local` → semua panggilan pindah ke Laravel. Kosong → tetap demo localStorage.
- Polling pendonor: tiket aktif 5 dtk, beranda & notifikasi 15 dtk, badge 30 dtk, sesi 60 dtk.
- Polling RS: dashboard, daftar & detail permintaan 5 dtk, badge sidebar 15 dtk, stok 30 dtk, sesi 60 dtk.
- Polling admin: ringkasan, RS, permintaan, log 15 dtk; pendonor 30 dtk; sesi 60 dtk.
- Token disimpan per wajah (`siagadarah.token.donor`, `.nakes`, `.admin`), jadi ketiganya bisa masuk bersamaan di satu browser.

Satu-satunya yang masih memakai `store.js` langsung adalah **panel demo** (`src/components/face.jsx`), yang memang tidak dipakai di produksi.

## 6. Yang TIDAK perlu dibuat (khusus demo)

`demoAccount`, `loginAsDemo`, `demoState`, `setSimAuto`, `advanceTime`, `resetDemo`, `simulate`,
`tick`, panel demo, tombol "Isi otomatis". Dimatikan dengan `DEMO_MODE: false` di `src/lib/core.js`.
Data contoh di `src/lib/seed.js` bisa dijadikan acuan `DatabaseSeeder`.

## 7. Checklist backend

- [ ] Migrasi tabel: users, donors, hospitals, staff, stocks, blood_requests, waves, tickets, screening_answers, trust_events, notifications, activities, push_subscriptions
- [ ] Sanctum + middleware role
- [ ] Policy: donor hanya tiketnya sendiri, nakes hanya RS-nya sendiri
- [ ] Service state machine tiket (§2.2) + transaksi & lock
- [ ] Dispatcher gelombang (§2.3)
- [ ] Scheduler kedaluwarsa (§2.4)
- [ ] API Resource `DonorTicketView` (whitelist) & `RsTicketView`
- [ ] Praskrining dinilai di server (§2.6)
- [ ] OTP + rate limit
- [ ] Web Push / WhatsApp
- [ ] CORS
