/* Service wajah petugas RS / UTD (API.md §3.1, §3.4).
   NEXT_PUBLIC_API_URL diisi → panggil Laravel. Kosong → store localStorage (demo).
   hospitalId tidak pernah dikirim: server mengambilnya dari staf yang login. */
import { http, token, ApiError } from '../http.js';
import { SD, initStore } from '../store.js';

export const USE_BACKEND = !!process.env.NEXT_PUBLIC_API_URL;
const FACE = 'nakes';
const local = () => SD.api || initStore();

function normalizeMe(response) {
  const profile = response && Object.prototype.hasOwnProperty.call(response, 'data') ? response.data : response;
  if (!profile) return null;

  const user = profile.user || profile;
  const staff = profile.staff || user.staff || user.nakes_profile?.staff || null;
  const hospital = profile.hospital || user.hospital || user.nakes_profile?.hospital || null;
  return {
    ...profile,
    user: { ...user, active: user.active ?? user.is_active },
    staff,
    hospital: hospital ? { ...hospital, isActive: hospital.isActive ?? hospital.is_active } : null
  };
}

function localMe() {
  const me = local().me(FACE);
  if (!me) throw new ApiError(401, 'Sesi berakhir. Silakan masuk lagi.');
  return me;
}
const hid = () => localMe().hospital.id;
const uid = () => localMe().user.id;

export const rsService = {
  /* ---- sesi ---- */
  async me() {
    if (USE_BACKEND) {
      if (!token.get(FACE)) return null;
      try { return normalizeMe(await http.get(FACE, '/me')); }
      catch (e) { if (e.status === 401) return null; throw e; }
    }
    return local().me(FACE);
  },
  async login(email, password) {
    if (USE_BACKEND) {
      const res = await http.post(null, '/auth/login', { role: 'nakes', email, password });
      token.set(FACE, res.token);
      return res.me;
    }
    local().login(FACE, email, password);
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
  demoAccount() {
    if (USE_BACKEND || !SD.CONFIG.DEMO_MODE) return null;
    return local().demoAccount(FACE);
  },

  /* ---- dashboard & permintaan ---- */
  async dashboard() {
    if (USE_BACKEND) {
      const response = await http.get(FACE, '/nakes/requests');
      if (!response || !Array.isArray(response.data)) {
        throw new ApiError(502, 'Respons daftar permintaan nakes tidak sesuai format API.');
      }
      return response;
    }
    return local().dashboard(hid());
  },
  async requests() {
    if (USE_BACKEND) return http.get(FACE, '/rs/requests');
    return local().listRequests(hid());
  },
  async openCount() {
    if (USE_BACKEND) return (await http.get(FACE, '/rs/requests/open-count')).count;
    return local().listRequests(hid()).filter(v => v.req.status === 'matching').length;
  },
  /* Tiket terkunci di semua permintaan aktif: [{ t: RsTicketView, r: BloodRequest }] */
  async awaitingArrival() {
    if (USE_BACKEND) return http.get(FACE, '/rs/tickets/awaiting-arrival');
    const out = [];
    local().listRequests(hid()).filter(v => v.req.status === 'matching').forEach(v =>
      local().requestDetail(v.req.id).tickets.filter(t => t.state === 'locked').forEach(t => out.push({ t, r: v.req })));
    return out;
  },
  /* null bila tidak ada / milik RS lain. Berisi creatorName. */
  async requestDetail(id) {
    if (!id) return null;
    if (USE_BACKEND) {
      try { return await http.get(FACE, `/rs/requests/${id}`); }
      catch (e) { if (e.status === 404 || e.status === 403) return null; throw e; }
    }
    const v = local().requestDetail(id);
    if (!v || v.req.hospitalId !== hid()) return null;
    return { ...v, creatorName: v.req.createdBy ? local().userName(v.req.createdBy) : '' };
  },
  async history({ days, component } = {}) {
    if (USE_BACKEND) return http.get(FACE, '/rs/requests/history', { query: { days, component } });
    return local().history(hid(), { days, component });
  },
  async createRequest(input) {
    if (USE_BACKEND) return http.post(FACE, '/rs/requests', input);
    return local().createRequest(uid(), input);
  },
  async nextWave(requestId) {
    if (USE_BACKEND) return http.post(FACE, `/rs/requests/${requestId}/waves`);
    return local().dispatchNextWave(requestId, uid());
  },
  async cancelRequest(requestId, reason) {
    if (USE_BACKEND) return http.post(FACE, `/rs/requests/${requestId}/cancel`, { reason });
    return local().cancelRequest(requestId, reason, uid());
  },

  /* ---- tiket ---- */
  async markArrived(ticketId) {
    if (USE_BACKEND) return (await http.post(FACE, `/rs/tickets/${ticketId}/arrived`)).state;
    return local().markArrived(ticketId);
  },
  async markNoShow(ticketId, reason) {
    if (USE_BACKEND) return http.post(FACE, `/rs/tickets/${ticketId}/no-show`, { reason });
    return local().markNoShow(ticketId, reason, uid());
  },

  /* ---- stok ---- */
  async stock() {
    if (USE_BACKEND) return http.get(FACE, '/rs/stock');
    return local().getStock(hid());
  },
  async lowStock() {
    if (USE_BACKEND) return http.get(FACE, '/rs/stock/low');
    return local().lowStock(hid());
  },
  /* Mengembalikan nilai baru. */
  async adjustStock(component, key, delta) {
    if (USE_BACKEND) return (await http.post(FACE, '/rs/stock/adjust', { component, key, delta })).value;
    return local().updateStock(hid(), component, key, delta);
  },

  /* ---- pengaturan ---- */
  async updateHospital(patch) {
    if (USE_BACKEND) return http.patch(FACE, '/rs/hospital', patch);
    return local().updateHospital(hid(), patch);
  },
  async staff() {
    if (USE_BACKEND) return http.get(FACE, '/rs/staff');
    return local().getStaff(hid());
  },
  async addStaff(input) {
    if (USE_BACKEND) return http.post(FACE, '/rs/staff', input);
    return local().addStaff(hid(), input);
  }
};
