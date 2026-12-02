/* Service wajah admin. Mode backend mengikuti respons Laravel di koleksi Postman;
   tanpa NEXT_PUBLIC_API_URL, data tetap memakai store lokal untuk demo. */
import { http, token, ApiError } from '../http.js';
import { SD, initStore } from '../store.js';

export const USE_BACKEND = !!process.env.NEXT_PUBLIC_API_URL;
const FACE = 'admin';
const local = () => SD.api || initStore();
export const PER_PAGE = 25;

function ensureLocal() {
  if (!local().me(FACE)) throw new ApiError(401, 'Sesi berakhir. Silakan masuk lagi.');
}
function unwrap(response) {
  return response && Object.prototype.hasOwnProperty.call(response, 'data') ? response.data : response;
}
function normalizePage(response, fallbackPage = 1) {
  const rows = response && Array.isArray(response.data) ? response.data : [];
  const meta = response && response.meta || {};
  return {
    data: rows,
    meta: {
      page: meta.current_page || meta.page || fallbackPage,
      perPage: meta.per_page || meta.perPage || PER_PAGE,
      total: meta.total == null ? rows.length : meta.total
    }
  };
}
function paginate(rows, page) {
  const p = Math.max(1, page || 1);
  return { data: rows.slice((p - 1) * PER_PAGE, p * PER_PAGE), meta: { page: p, perPage: PER_PAGE, total: rows.length } };
}
function unsupported(feature) {
  throw new ApiError(501, `API backend belum menyediakan fitur ${feature}.`);
}

export const adminService = {
  /* ---- sesi ---- */
  async me() {
    if (USE_BACKEND) {
      if (!token.get(FACE)) return null;
      try {
        const user = unwrap(await http.get(FACE, '/me'));
        return user ? { user } : null;
      } catch (e) {
        if (e.status === 401) return null;
        throw e;
      }
    }
    return local().me(FACE);
  },
  async login(email, password) {
    if (USE_BACKEND) {
      const response = await http.post(null, '/auth/login', {
        email,
        password,
        device_name: 'SiagaDarah Admin'
      });
      if (!response || !response.token || !response.data) {
        throw new ApiError(502, 'Respons login backend tidak memuat data akun dan token.');
      }
      token.set(FACE, response.token);
      return { user: response.data };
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

  /* ---- statistik ---- */
  async stats() {
    if (USE_BACKEND) {
      const value = unwrap(await http.get(FACE, '/admin/statistics'));
      return {
        donors: value.donors,
        requestsByStatus: value.requests_by_status || {},
        nakesByVerificationStatus: value.nakes_by_verification_status || {},
        activeDonorsInCooldown: value.active_donors_in_cooldown || 0
      };
    }
    ensureLocal();
    return local().platformStats();
  },
  async recentActivity(limit) {
    if (USE_BACKEND) return unsupported('log aktivitas');
    ensureLocal();
    return local().activity(limit);
  },
  async activityPage(page) {
    if (USE_BACKEND) return unsupported('log aktivitas');
    ensureLocal();
    return paginate(local().activity(), page);
  },

  /* ---- verifikasi nakes ---- */
  async nakes({ status = 'pending', page = 1 } = {}) {
    if (USE_BACKEND) {
      const response = await http.get(FACE, '/admin/nakes', { query: { status, page } });
      return normalizePage(response, page);
    }
    ensureLocal();
    return paginate([], page);
  },
  async nakesStr(id) {
    if (!USE_BACKEND) return unsupported('dokumen STR nakes');
    const url = `${(process.env.NEXT_PUBLIC_API_URL || '').replace(/\/$/, '')}/admin/nakes/${encodeURIComponent(id)}/str`;
    let response;
    try {
      response = await fetch(url, {
        headers: { Accept: 'application/pdf, application/octet-stream', Authorization: `Bearer ${token.get(FACE)}` }
      });
    } catch (e) {
      if (e.name === 'AbortError') throw e;
      throw new ApiError(0, 'Tidak bisa terhubung ke server. Periksa koneksi internet.');
    }
    if (!response.ok) {
      let payload = null;
      try { payload = await response.json(); } catch (e) { /* error tidak selalu JSON */ }
      throw new ApiError(response.status, payload && payload.message || 'Dokumen STR tidak bisa diunduh.', payload);
    }
    return response.blob();
  },
  async approveNakes(id) {
    if (USE_BACKEND) return unwrap(await http.post(FACE, `/admin/nakes/${id}/approve`));
    return unsupported('verifikasi nakes');
  },
  async rejectNakes(id, rejectionReason) {
    if (USE_BACKEND) return unwrap(await http.post(FACE, `/admin/nakes/${id}/reject`, { rejection_reason: rejectionReason }));
    return unsupported('verifikasi nakes');
  },

  /* ---- RS & UTD ---- */
  async hospitals() {
    if (USE_BACKEND) return unsupported('daftar dan pengelolaan RS/UTD');
    ensureLocal();
    return local().listHospitals();
  },
  async hospitalsSimple() {
    if (USE_BACKEND) return unsupported('daftar RS/UTD');
    ensureLocal();
    return local().hospitalsSimple();
  },
  async hospitalDetail(id) {
    if (USE_BACKEND) return unsupported('detail RS/UTD');
    ensureLocal();
    const hospital = local().listHospitals().find(x => x.id === id);
    if (!hospital) throw new ApiError(404, 'Rumah sakit tidak ditemukan.');
    const reqs = local().listRequests(id);
    return { hospital, staff: local().getStaff(id), openRequests: reqs.filter(v => v.req.status === 'matching').length, totalRequests: reqs.length };
  },
  async createHospital(input) {
    if (USE_BACKEND) return unsupported('pembuatan akun RS/UTD');
    return local().createHospital(input);
  },
  async setHospitalActive(id, active) {
    if (USE_BACKEND) return unsupported('pengaktifan akun RS/UTD');
    return local().setHospitalActive(id, active);
  },

  /* ---- akun pendonor ---- */
  async users({ status = '', page = 1 } = {}) {
    if (USE_BACKEND) {
      const response = await http.get(FACE, '/admin/users', {
        query: { role: 'user', is_active: status === 'active' ? 1 : status === 'inactive' ? 0 : undefined, page }
      });
      return normalizePage(response, page);
    }
    ensureLocal();
    return paginate(local().listDonors({ status }), page);
  },
  async userDetail(id) {
    if (USE_BACKEND) return unwrap(await http.get(FACE, `/admin/users/${id}`));
    ensureLocal();
    const { user, donor } = local().donorDetail(id);
    if (!user) throw new ApiError(404, 'Pendonor tidak ditemukan.');
    return { id: user.id, name: user.name, email: user.email, role: 'user', is_active: user.active, donor_profile: donor };
  },
  async setUserActive(id, active) {
    if (USE_BACKEND) {
      if (active) return unsupported('pengaktifan kembali akun');
      return unwrap(await http.post(FACE, `/admin/users/${id}/deactivate`));
    }
    return local().setUserActive(id, active);
  },

  /* ---- permintaan lintas RS ---- */
  async requests(filters = {}) {
    const page = filters.page || 1;
    if (USE_BACKEND) return normalizePage(await http.get(FACE, '/admin/requests', { query: { page } }), page);
    ensureLocal();
    return paginate(local().allRequests(filters), page);
  }
};
