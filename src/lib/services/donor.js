/* Service wajah pendonor (API.md §3.1–3.2).
   NEXT_PUBLIC_API_URL diisi → panggil Laravel. Kosong → store localStorage (demo).
   Semua fungsi async, jadi komponen tidak perlu tahu sumber datanya. */
import { http, token, ApiError } from '../http.js';
import { SD, initStore } from '../store.js';

export const USE_BACKEND = !!process.env.NEXT_PUBLIC_API_URL;
const FACE = 'donor';
const local = () => SD.api || initStore();

function localMe() {
  const me = local().me(FACE);
  if (!me) throw new ApiError(401, 'Sesi berakhir. Silakan masuk lagi.');
  return me;
}
const uid = () => localMe().user.id;

/* Pertanyaan praskrining — DRAF (docs/03 §6), finalisasi bersama nakes.
   Mode backend: pertanyaan & penilaian ada di server (API.md §2.6).
   Kunci `pass` hanya dipakai di mode demo dan tidak pernah dikirim ke komponen. */
const LOCAL_QUESTIONS = [
  { id: 'sehat', text: 'Apakah kamu merasa sehat hari ini?', pass: true },
  { id: 'demam', text: 'Apakah kamu demam dalam 7 hari terakhir?', pass: false },
  { id: 'obat', text: 'Apakah kamu sedang minum antibiotik atau obat tertentu?', pass: false },
  { id: 'tidur', text: 'Apakah tadi malam kamu tidur kurang dari 5 jam?', pass: false },
  { id: 'hamil', text: 'Apakah kamu sedang hamil atau menyusui?', pass: false, only: 'P' },
  { id: 'donor', text: 'Apakah kamu mendonorkan darah dalam 8 minggu terakhir?', pass: false }
];

export const donorService = {
  /* ---- sesi ---- */
  async me() {
    if (USE_BACKEND) {
      if (!token.get(FACE)) return null;
      try { return await http.get(FACE, '/auth/me'); }
      catch (e) { if (e.status === 401) return null; throw e; }
    }
    return local().me(FACE);
  },
  async login(identifier, password) {
    if (USE_BACKEND) {
      const res = await http.post(null, '/auth/login', { role: 'donor', identifier, password });
      token.set(FACE, res.token);
      return res.me;
    }
    local().login(FACE, identifier, password);
    return local().me(FACE);
  },
  async logout() {
    if (USE_BACKEND) {
      try { await http.post(FACE, '/auth/logout'); } catch (e) { /* tetap keluar */ }
      token.clear(FACE);
      return;
    }
    local().logout(FACE);
  },
  /* Hanya mode demo: akun contoh untuk tombol "Isi otomatis". */
  demoAccount() {
    if (USE_BACKEND || !SD.CONFIG.DEMO_MODE) return null;
    return local().demoAccount(FACE);
  },

  /* ---- registrasi ---- */
  async phoneAvailable(phone) {
    if (USE_BACKEND) return (await http.get(null, '/auth/phone-available', { query: { phone } })).available;
    return !local().phoneTaken(phone);
  },
  /* Mengembalikan kode hanya di mode demo (supaya bisa ditampilkan). */
  async requestOtp(phone) {
    if (USE_BACKEND) { await http.post(null, '/auth/otp/request', { phone }); return null; }
    return local().requestOtp(phone);
  },
  /* Mengembalikan otpToken, atau null bila kode salah. */
  async verifyOtp(phone, code) {
    if (USE_BACKEND) {
      try { return (await http.post(null, '/auth/otp/verify', { phone, code })).otpToken; }
      catch (e) { if (e.status === 422) return null; throw e; }
    }
    return local().verifyOtp(phone, code) ? 'local' : null;
  },
  async register({ name, phone, password, otpToken }) {
    if (USE_BACKEND) {
      const res = await http.post(null, '/auth/register-donor', { name, phone, password, otpToken });
      token.set(FACE, res.token);
      return res.me;
    }
    local().registerDonor({ name, phone, password });
    return local().me(FACE);
  },

  /* ---- profil ---- */
  async districts() {
    if (USE_BACKEND) return http.get(null, '/districts');
    return local().districts();
  },
  async completeProfile(p) {
    if (USE_BACKEND) return http.put(FACE, '/donor/profile/initial', p);
    return local().completeProfile(uid(), p);
  },
  async setOnboarding(step, extra) {
    if (USE_BACKEND) return http.put(FACE, '/donor/onboarding', { step, ...(extra || {}) });
    return local().setOnboarding(uid(), step, extra);
  },
  async updateProfile(patch) {
    if (USE_BACKEND) return http.patch(FACE, '/donor/profile', patch);
    return local().updateDonor(uid(), patch);
  },
  async setAvailability(isAvailable) {
    if (USE_BACKEND) return http.put(FACE, '/donor/availability', { isAvailable });
    return local().setAvailability(uid(), isAvailable);
  },
  async trustEvents() {
    if (USE_BACKEND) return http.get(FACE, '/donor/trust-events');
    return local().getTrustEvents(uid());
  },

  /* ---- tiket ---- */
  async offers() {
    if (USE_BACKEND) return http.get(FACE, '/donor/offers');
    return local().getNearbyRequests(uid());
  },
  async activeTicket() {
    if (USE_BACKEND) return http.get(FACE, '/donor/active-ticket');
    return local().getActiveTicket(uid());
  },
  async tickets() {
    if (USE_BACKEND) return http.get(FACE, '/donor/tickets');
    return local().getDonorTickets(uid());
  },
  /* null bila tidak ditemukan / bukan milik pendonor ini. */
  async ticket(id) {
    if (!id) return null;
    if (USE_BACKEND) {
      try { return await http.get(FACE, `/donor/tickets/${id}`); }
      catch (e) { if (e.status === 404) return null; throw e; }
    }
    return local().getTicketView(uid(), id);
  },
  async open(id) {
    if (USE_BACKEND) return (await http.post(FACE, `/donor/tickets/${id}/open`)).state;
    return local().openTicket(uid(), id);
  },
  async screeningQuestions(gender) {
    const list = USE_BACKEND ? await http.get(FACE, '/donor/screening-questions') : LOCAL_QUESTIONS;
    return list.filter(q => !q.only || q.only === gender).map(({ id, text, only }) => ({ id, text, only }));
  },
  /* answers: [{ questionId, answer, answeredAt }] → state baru */
  async submitScreening(id, answers, timedOut) {
    if (USE_BACKEND) return (await http.post(FACE, `/donor/tickets/${id}/screening`, { answers, timedOut: !!timedOut })).state;
    const key = Object.fromEntries(LOCAL_QUESTIONS.map(q => [q.id, q.pass]));
    const mapped = answers.map(a => ({ id: a.questionId, answer: a.answer, pass: key[a.questionId], at: a.answeredAt }));
    return local().submitScreening(uid(), id, mapped, { timedOut });
  },
  async lock(id) {
    if (USE_BACKEND) return (await http.post(FACE, `/donor/tickets/${id}/lock`)).state;
    return local().lockTicket(uid(), id);
  },
  async cancel(id, reason) {
    if (USE_BACKEND) return (await http.post(FACE, `/donor/tickets/${id}/cancel`, { reason })).state;
    return local().cancelTicket(uid(), id, reason);
  },
  async decline(id) {
    if (USE_BACKEND) return (await http.post(FACE, `/donor/tickets/${id}/decline`)).state;
    return local().declineTicket(uid(), id);
  },

  /* ---- notifikasi (badge) ---- */
  async unreadCount() {
    if (USE_BACKEND) return (await http.get(FACE, '/notifications/unread-count')).count;
    return local().unreadCount(uid());
  }
};
