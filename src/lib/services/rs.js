/* Service wajah petugas RS / UTD (API.md §3.1, §3.4).
   NEXT_PUBLIC_API_URL diisi → panggil Laravel. Kosong → store localStorage (demo).
   hospitalId tidak pernah dikirim: server mengambilnya dari staf yang login. */
import { http, token, ApiError } from '../http.js';
import { SD, initStore } from '../store.js';

export const USE_BACKEND = !!process.env.NEXT_PUBLIC_API_URL;
const FACE = 'nakes';
const local = () => SD.api || initStore();
const unavailable = feature => { throw new ApiError(501, `API backend belum menyediakan ${feature}.`); };

function normalizeMe(response) {
  const profile = response && Object.prototype.hasOwnProperty.call(response, 'data') ? response.data : response;
  if (!profile) return null;

  const user = profile.user || profile;
  const staff = profile.staff || user.staff || null;
  const hospital = profile.hospital || user.hospital || null;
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
async function backendRequests() {
  const response = await http.get(FACE, '/nakes/requests');
  if (!response || !Array.isArray(response.data)) {
    throw new ApiError(502, 'Respons daftar permintaan nakes tidak sesuai format API.');
  }
  return response;
}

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
      const res = await http.post(null, '/auth/login', { email, password, device_name: 'SiagaDarah Nakes' });
      if (!res || !res.token) throw new ApiError(502, 'Respons login backend tidak memuat token.');
      token.set(FACE, res.token);
      return normalizeMe(res);
    }
    local().login(FACE, email, password);
    return local().me(FACE);
  },
  async register(formData) {
    if (!USE_BACKEND) return unavailable('pendaftaran nakes melalui API');
    return http.post(null, '/auth/register', formData);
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
  async districts() {
    if (!USE_BACKEND) return local().districts();
    const response = await http.get(null, '/districts');
    const districts = Array.isArray(response && response.data) ? response.data : [];
    return districts.map(district => [district.name, Number(district.latitude), Number(district.longitude)]);
  },
  async dashboard() {
    if (USE_BACKEND) return backendRequests();
    return local().dashboard(hid());
  },
  async requests() {
    if (USE_BACKEND) return backendRequests();
    return local().listRequests(hid());
  },
  async openCount() {
    if (USE_BACKEND) return unavailable('jumlah permintaan aktif');
    return local().listRequests(hid()).filter(v => v.req.status === 'matching').length;
  },
  /* Tiket terkunci di semua permintaan aktif: [{ t: RsTicketView, r: BloodRequest }] */
  async awaitingArrival() {
    if (USE_BACKEND) return unavailable('daftar tiket menunggu kedatangan');
    const out = [];
    local().listRequests(hid()).filter(v => v.req.status === 'matching').forEach(v =>
      local().requestDetail(v.req.id).tickets.filter(t => t.state === 'locked').forEach(t => out.push({ t, r: v.req })));
    return out;
  },
  /* null bila tidak ada / milik RS lain. Berisi creatorName. */
  async requestDetail(id) {
    if (!id) return null;
    if (USE_BACKEND) {
      try {
        const response = await http.get(FACE, `/nakes/requests/${id}`);
        const detail = response && Object.prototype.hasOwnProperty.call(response, 'data') ? response.data : response;
        if (!detail || typeof detail !== 'object' || Array.isArray(detail)) {
          throw new ApiError(502, 'Respons detail permintaan nakes tidak sesuai format API.');
        }
        return detail;
      }
      catch (e) { if (e.status === 404) return null; throw e; }
    }
    const v = local().requestDetail(id);
    if (!v || v.req.hospitalId !== hid()) return null;
    return { ...v, creatorName: v.req.createdBy ? local().userName(v.req.createdBy) : '' };
  },
  async history({ days, component } = {}) {
    if (USE_BACKEND) return unavailable('riwayat dan laporan nakes');
    return local().history(hid(), { days, component });
  },
  async createRequest(input) {
    if (USE_BACKEND) return http.post(FACE, '/nakes/requests', input);
    return local().createRequest(uid(), input);
  },
  async nextWave(requestId) {
    if (USE_BACKEND) return unavailable('pengiriman gelombang');
    return local().dispatchNextWave(requestId, uid());
  },
  async cancelRequest(requestId, reason) {
    if (USE_BACKEND) return http.post(FACE, `/nakes/requests/${requestId}/cancel`);
    return local().cancelRequest(requestId, reason, uid());
  },
  async completeRequest(requestId) {
    if (USE_BACKEND) return http.post(FACE, `/nakes/requests/${requestId}/complete`);
    return unavailable('penyelesaian permintaan eksplisit');
  },
  async confirmArrival(requestId, code) {
    if (USE_BACKEND) return http.post(FACE, `/nakes/requests/${requestId}/arrivals/confirm`, { code });
    return unavailable('konfirmasi kedatangan dengan kode QR');
  },

  /* ---- tiket ---- */
  async markArrived(ticketId) {
    if (USE_BACKEND) return unavailable('konfirmasi kedatangan tanpa kode QR');
    return local().markArrived(ticketId);
  },
  async markNoShow(ticketId, reason) {
    if (USE_BACKEND) return unavailable('penandaan pendonor tidak hadir');
    return local().markNoShow(ticketId, reason, uid());
  },

  /* ---- stok ---- */
  async stock() {
    if (USE_BACKEND) return unavailable('pengelolaan stok');
    return local().getStock(hid());
  },
  async lowStock() {
    if (USE_BACKEND) return unavailable('daftar stok rendah');
    return local().lowStock(hid());
  },
  /* Mengembalikan nilai baru. */
  async adjustStock(component, key, delta) {
    if (USE_BACKEND) return unavailable('perubahan stok');
    return local().updateStock(hid(), component, key, delta);
  },

  /* ---- pengaturan ---- */
  async updateHospital(patch) {
    if (USE_BACKEND) return unavailable('pengaturan profil RS/UTD');
    return local().updateHospital(hid(), patch);
  },
  async staff() {
    if (USE_BACKEND) return unavailable('daftar staf RS/UTD');
    return local().getStaff(hid());
  },
  async addStaff(input) {
    if (USE_BACKEND) return unavailable('penambahan staf RS/UTD');
    return local().addStaff(hid(), input);
  }
};
