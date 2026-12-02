# SIAGADARAH — versi Next.js (React)

Panggilan darurat darah, sampai ke pendonor yang tepat dalam hitungan menit.
Satu aplikasi, tiga wajah: **pendonor** (ponsel), **petugas RS / UTD** (desktop, bisa dipasang sebagai aplikasi), dan **admin**.

Dibangun dengan **Next.js 16 (App Router) + React 19, JavaScript**. Tampilan sama persis
dengan desain: `src/styles/tokens.css` dan `src/styles/ui.css` tidak diubah, dan CSS dari
ketiga shell desain dipakai apa adanya.

## Menjalankan

Butuh **Node.js 20.9 atau lebih baru**.

```bash
npm install      # sekali saja
npm run dev      # buka http://localhost:3000
```

### Membuat versi siap upload

```bash
npm run build    # hasilnya ada di folder out/
```

Folder `out/` berisi situs statis biasa. Seret folder itu ke **app.netlify.com/drop**
(atau Vercel) untuk mendapat link yang bisa dibuka di HP. Situs harus dipasang di akar domain
(mis. `nama-situs.netlify.app`), bukan di subfolder.

Data disimpan di `localStorage` browser masing-masing. Buka wajah RS dan wajah pendonor di dua
tab browser yang sama: perubahan di satu tab langsung terlihat di tab lain.

## Akun demo

| Wajah | Alamat | Masuk dengan | Kata sandi |
|---|---|---|---|
| Pendonor (Ayu Lestari, AB+) | `/pendonor/masuk` | 0812 3456 7890 | donor123 |
| Petugas RSUD Kota Bandung | `/rs/masuk` | rina.kartika@rsud.demo | nakes123 |
| Admin platform | `/admin/masuk` | dewi@siagadarah.demo | admin123 |

Setiap halaman masuk punya tombol **Isi otomatis** selama mode demo aktif.

## PWA khusus petugas

Hanya wajah petugas (`/rs`) yang punya manifest, jadi hanya dashboard RS yang bisa dipasang
sebagai aplikasi ("SIAGADARAH Petugas", terbuka langsung di dashboard). Tombol **Pasang aplikasi**
muncul di sidebar saat browser mengizinkan, dan panel **Aplikasi petugas** selalu ada di
Pengaturan. Pemasangan butuh alamat https (mis. link Netlify). Wajah pendonor tetap web biasa.

## Panel demo (kanan bawah)

- **Pindah wajah:** Pendonor / RS / Admin (otomatis masuk ke akun demo).
- **Simulasikan gelombang:** pendonor lain merespons berurutan dalam beberapa detik.
- **+15 menit:** melewati window respons → tiket yang belum dijawab jadi kedaluwarsa.
- **+2 jam:** melewati batas kedatangan → tombol *Tidak Hadir* aktif di RS.
- **Pendonor lain merespons otomatis:** saat RS mengirim gelombang, simulator langsung jalan.
- **Reset data demo:** tulis ulang semua data contoh. Lakukan sebelum presentasi.

Matikan semua kontrol demo dengan `DEMO_MODE: false` di `src/lib/core.js`.

## Skrip demo juri

1. **Landing** (`/`) — masalahnya: stok kritis mendadak, pencarian manual.
2. **Panel demo → RS / UTD** → *Buat permintaan*: TC · AB · Positif · 4 unit → stok 2 terisi otomatis, urgensi *Kritis* disarankan → kontak → centang "tidak berisi data pasien" → *Kirim permintaan*.
3. **Panel demo → Pendonor** → tiket baru di beranda → buka → 7 field tanpa data pasien → *Terima & Skrining* → Ya, lalu Tidak ×5 → *Kunci Jadwal Saya*.
4. **Kembali ke RS** → progres 4/4 → *Tandai Tiba* tiap pendonor → *Terpenuhi*. Pendonor melihat ucapan terima kasih.
5. **Akuntabilitas:** *+2 jam* → Permintaan → *Tidak Hadir* → skor pendonor turun 15 poin.
6. **Penutup:** pendonor di ponsel, RS di desktop (bisa dipasang sebagai aplikasi), admin sekilas.

## Peta halaman

| Kode | Layar | Alamat |
|---|---|---|
| D01 | Landing | `/` |
| D02–D07 | Onboarding, daftar, profil awal, izin notifikasi, selesai, masuk | `/pendonor/onboarding`, `/pendonor/daftar`, `/pendonor/profil-awal`, `/pendonor/izin-notifikasi`, `/pendonor/selesai`, `/pendonor/masuk` |
| D08 | Beranda | `/pendonor` |
| D09 | Notifikasi | `/pendonor/notifikasi` |
| D10–D14 | Tawaran, praskrining, komitmen, belum lolos, tiket | `/pendonor/tawaran?id=…`, `/pendonor/skrining?id=…`, `/pendonor/komitmen?id=…`, `/pendonor/skrining-selesai?id=…`, `/pendonor/tiket?id=…` |
| D15–D16 | Riwayat, profil + Trust Score | `/pendonor/riwayat`, `/pendonor/profil` |
| H01–H02 | Masuk petugas, dashboard | `/rs/masuk`, `/rs` |
| H03 | Wizard permintaan | `/rs/permintaan/baru` |
| H04–H06 | Detail permintaan, gelombang, tiket live, konfirmasi tiba | `/rs/permintaan/detail?id=…`, `/rs/permintaan` |
| H07–H09 | Stok, riwayat, pengaturan (+ PWA) | `/rs/stok`, `/rs/riwayat`, `/rs/pengaturan` |
| A01–A05 | Masuk, ringkasan, RS & UTD, pendonor, permintaan | `/admin/masuk`, `/admin`, `/admin/rs`, `/admin/pendonor`, `/admin/permintaan` |

## Struktur

```
src/app/                 routing (App Router): /, /pendonor/*, /rs/*, /admin/*
src/components/kit.jsx   ikon, golongan darah, countdown, tombol loading, hook data live
src/components/providers.jsx   toast & modal konfirmasi
src/components/face.jsx  pembungkus tiap wajah + panel demo
src/components/donor/    layar pendonor
src/components/rs/       layar petugas RS / UTD
src/components/admin/    layar admin
src/components/landing/  landing publik
src/lib/core.js          konfigurasi (docs/03 §7), format Indonesia, ikon
src/lib/seed.js          data contoh Bandung (13 RS/UTD, 1.284 pendonor, riwayat 30 hari)
src/lib/store.js         service layer berbentuk API + state machine tiket + simulator
src/styles/              CSS desain asli + tambahan
public/                  manifest PWA petugas, service worker, ikon
```

Komponen hanya memanggil `api` dari `src/lib/store.js` (lewat hook `useLive()`).
Whitelist 7 field untuk pendonor dikunci di fungsi `donorView()` di service layer, dan
`createRequest()` membuang field apa pun di luar daftar yang diizinkan. Mengganti ke backend
sungguhan (mis. Supabase atau API Next.js) cukup dengan mengganti `store.js`.

## Keputusan yang perlu diketahui tim

- **Kota contoh: Bandung**, mengikuti desain. Ganti di `src/lib/seed.js` dan daftar kecamatan
  di akhir `src/lib/store.js`, lalu naikkan `SEED_VERSION` di `src/lib/core.js`.
- **Alamat & telepon RS di seed adalah data contoh.** Cocokkan sebelum presentasi.
- **Gelombang berikutnya dikirim petugas** setelah window 15 menit berakhir (alur F3).
- **Batal setelah terkunci tanpa penalti.** Skor hanya turun bila tidak hadir.
- **Pertanyaan praskrining masih draf** (docs/03 §6). Finalisasi bersama nakes.
