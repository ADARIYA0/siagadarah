'use client';
/* D01 Landing publik. Satu fokus: daftar / masuk. Tanpa carousel, tanpa autoplay. */
import { FaceGate } from '../face';
import { Icon } from '../kit';

export default function Landing() {
  return (
    <FaceGate face="landing" bodyClass="face-landing" always>
      <header className="lp-top">
        <div className="lp-wrap lp-top__in">
          <a className="lp-brand" href="/"><span className="lp-mark" aria-hidden="true" />SIAGADARAH</a>
          <nav className="lp-nav" aria-label="Navigasi halaman">
            <a href="#cara-kerja">Cara kerja</a>
            <a href="#privasi">Privasi</a>
            <a href="#skor">Trust Score</a>
            <a href="/rs/masuk/">Untuk RS &amp; UTD</a>
          </nav>
          <a className="btn" href="/pendonor/masuk/">Masuk</a>
        </div>
      </header>

      <main id="main">
        <section className="lp-hero lp-wrap" aria-labelledby="hero-title">
          <div>
            <p className="lp-kicker">Sistem panggilan darurat darah · Kota Bandung</p>
            <h1 className="lp-title" id="hero-title">Panggilan darurat darah, sampai ke pendonor yang tepat dalam hitungan menit.</h1>
            <p className="lp-lead">Saat stok trombosit atau sel darah merah tiba-tiba kritis, petugas tidak perlu lagi menelepon satu per satu. SIAGADARAH mengirim tiket yang sudah dianonimkan ke pendonor yang cocok di sekitar rumah sakit — bergelombang, terlacak, dan tanpa data pasien.</p>
            <div className="lp-cta">
              <a className="btn btn--primary btn--lg" href="/pendonor/onboarding/">Daftar jadi pendonor</a>
              <a className="btn btn--lg" href="/pendonor/masuk/">Masuk</a>
            </div>
            <p className="lp-note"><Icon name="shield" className="icon--sm" />Data pasien tidak pernah dibagikan.</p>
          </div>
          <figure className="lp-hero__art">
            <div className="lp-stack">
              <article className="docket" aria-label="Contoh tiket: trombosit AB positif, RSUD Kota Bandung, kritis">
                <div className="docket__stub" aria-hidden="true"><span className="docket__type">AB<sup>+</sup></span><span className="docket__comp">TC</span></div>
                <div className="docket__body">
                  <div>
                    <p className="docket__kicker">Tiket TC-4F2A · Gelombang 1</p>
                    <p className="docket__title">RSUD Kota Bandung</p>
                    <p className="docket__sub" style={{ fontSize: 'var(--fs-sm)', color: 'var(--ink-2)', marginTop: 2 }}>Trombosit (TC) · 1,1 km · stok 2 unit · butuh 4 pendonor</p>
                  </div>
                  <div className="lp-fake" aria-hidden="true"><Icon name="clock" className="icon--sm" />Tawaran berlaku<b>14:52</b></div>
                  <div className="docket__foot">
                    <span className="badge badge--kritis"><span className="badge__dot" />Kritis</span>
                    <span className="lp-fakebtn" aria-hidden="true">Terima &amp; Skrining</span>
                  </div>
                </div>
              </article>
            </div>
            <figcaption><Icon name="shield" className="icon--sm" />Yang dilihat pendonor: 7 informasi, tanpa data pasien.</figcaption>
          </figure>
        </section>

        <section className="lp-sec lp-wrap" id="cara-kerja" aria-labelledby="how-title">
          <p className="lp-kicker">Cara kerja</p>
          <h2 className="lp-h2" id="how-title">Dari permintaan sampai pendonor tiba, dalam satu alur.</h2>
          <ol className="lp-steps">
            <li><h3>Rumah sakit membuat permintaan</h3><p>Komponen, golongan, jumlah, dan urgensi. Formulirnya sengaja tidak punya kolom data pasien.</p></li>
            <li><h3>Tiket dikirim bergelombang</h3><p>Gelombang pertama ke 10 pendonor cocok terdekat dalam 5 km. Masih kurang? Radius dan jumlahnya berlipat.</p></li>
            <li><h3>Praskrining 30 detik</h3><p>Pendonor menjawab beberapa pertanyaan ya/tidak, lalu mengunci jadwal. Keputusan medis tetap di tangan petugas.</p></li>
            <li><h3>Petugas mengonfirmasi</h3><p>Rumah sakit melihat siapa terkunci, tiba, atau tidak hadir secara langsung — tanpa telepon berantai.</p></li>
          </ol>
        </section>

        <section className="lp-sec lp-wrap lp-split" id="privasi" aria-labelledby="priv-title">
          <div>
            <p className="lp-kicker">Privasi satu arah</p>
            <h2 className="lp-h2" id="priv-title">Pendonor hanya melihat tujuh informasi.</h2>
            <p className="lp-lead">Daftar ini dikunci di lapisan layanan, bukan sekadar disembunyikan di layar. Petugas melihat identitas pendonor supaya bisa menghubungi dan mencocokkan kedatangan — tidak sebaliknya.</p>
            <p className="lp-never"><b>Tidak pernah dibagikan ke pendonor</b>Nama pasien, diagnosis, nomor rekam medis, usia atau jenis kelamin pasien, dokter dan ruangan, maupun hasil laboratorium.</p>
          </div>
          <ul className="lp-fields" aria-label="Tujuh informasi yang dilihat pendonor">
            <li>Golongan darah <span>A · B · AB · O</span></li>
            <li>Rhesus <span>+ / −</span></li>
            <li>Komponen darah <span>PRC · TC · FFP</span></li>
            <li>Nama rumah sakit <span>&nbsp;</span></li>
            <li>Kontak rumah sakit <span>telepon</span></li>
            <li>Lokasi rumah sakit <span>alamat + peta</span></li>
            <li>Urgensi <span>sisa stok · pendonor dibutuhkan</span></li>
          </ul>
        </section>

        <section className="lp-sec lp-wrap lp-split" id="skor" aria-labelledby="trust-title">
          <div>
            <p className="lp-kicker">Trust Score</p>
            <h2 className="lp-h2" id="trust-title">Akuntabel, tanpa menghukum niat baik.</h2>
            <p className="lp-lead">Tidak ada papan peringkat, lencana, atau streak. Hanya satu angka yang menjaga janji datang tetap bermakna bagi rumah sakit.</p>
          </div>
          <dl className="lp-trust">
            <div><dt>Mulai dari</dt><dd><b>100</b></dd></div>
            <div><dt>Turun hanya jika</dt><dd>Tidak hadir setelah mengunci jadwal — berkurang 15 poin, dengan alasan yang tercatat.</dd></div>
            <div><dt>Tidak mengurangi</dt><dd>Melewati tawaran, membatalkan tiket, atau belum lolos praskrining.</dd></div>
          </dl>
        </section>

        <section className="lp-band" aria-labelledby="rs-title">
          <div className="lp-wrap lp-band__in">
            <div>
              <h2 className="lp-h2" id="rs-title" style={{ marginTop: 0 }}>Untuk rumah sakit &amp; UTD</h2>
              <p>Akun rumah sakit diterbitkan admin platform. Buat permintaan dalam empat langkah, pantau gelombang dan tiket secara langsung, dan pasang dashboard sebagai aplikasi di komputer UTD.</p>
            </div>
            <a className="btn btn--lg" href="/rs/masuk/">Masuk petugas</a>
          </div>
        </section>
      </main>

      <footer className="lp-foot lp-wrap">
        <span>Mitra uji coba (data demo): UTD PMI Kota Bandung · RSUD Kota Bandung · RS Santo Borromeus</span>
        <span>Prototipe SIAGADARAH · bukan pengganti sistem informasi rumah sakit · <a href="/admin/masuk/">Admin</a></span>
      </footer>
    </FaceGate>
  );
}
