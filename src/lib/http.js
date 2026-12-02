/* ==========================================================================
   SIAGADARAH — klien HTTP ke backend Laravel (lihat API.md)
   Dipakai service layer untuk API backend.
   ========================================================================== */

const BASE = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/$/, '');
const TOKEN_KEY = 'siagadarah.token.';
const LOGIN_PATH = { donor: '/pendonor/masuk', nakes: '/rs/masuk', admin: '/admin/masuk' };

export class ApiError extends Error {
  constructor(status, message, data) {
    super(message);
    this.status = status;
    this.code = data && data.code;
    this.errors = (data && data.errors) || null; // error validasi 422 per field
  }
}

export const token = {
  get(face) { try { return localStorage.getItem(TOKEN_KEY + face); } catch (e) { return null; } },
  set(face, v) { try { localStorage.setItem(TOKEN_KEY + face, v); } catch (e) { /* abaikan */ } },
  clear(face) { try { localStorage.removeItem(TOKEN_KEY + face); } catch (e) { /* abaikan */ } }
};

/**
 * request('donor', 'POST', '/donor/tickets/t1/lock')
 * request('nakes', 'GET', '/nakes/requests')
 * request(null, 'POST', '/auth/register', formData)
 */
export async function request(face, method, path, { body, query, signal } = {}) {
  let url = BASE + path;
  if (query) {
    const qs = new URLSearchParams();
    Object.entries(query).forEach(([k, v]) => { if (v != null && v !== '') qs.set(k, v); });
    const s = qs.toString();
    if (s) url += '?' + s;
  }

  const headers = { Accept: 'application/json' };
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  if (body !== undefined && !isFormData) headers['Content-Type'] = 'application/json';
  const t = face && token.get(face);
  if (t) headers.Authorization = 'Bearer ' + t;

  let res;
  try {
    const requestBody = body === undefined ? undefined : isFormData ? body : JSON.stringify(body);
    res = await fetch(url, { method, headers, body: requestBody, signal });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new ApiError(0, 'Tidak bisa terhubung ke server. Periksa koneksi internet.');
  }

  if (res.status === 204) return null;
  let data = null;
  try { data = await res.json(); } catch (e) { /* respons bukan JSON */ }

  if (res.ok) return data;

  if (res.status === 401 && face) {
    token.clear(face);
    if (typeof window !== 'undefined' && LOGIN_PATH[face] && !window.location.pathname.startsWith(LOGIN_PATH[face])) {
      window.location.href = LOGIN_PATH[face];
    }
  }
  const msg = (data && data.message) ||
    (res.status >= 500 ? 'Server sedang bermasalah. Coba lagi sebentar.' : 'Permintaan gagal.');
  throw new ApiError(res.status, msg, data);
}

export const http = {
  get: (face, path, opt) => request(face, 'GET', path, opt),
  post: (face, path, body, opt) => request(face, 'POST', path, { ...opt, ...(body === undefined ? {} : { body }) }),
  put: (face, path, body, opt) => request(face, 'PUT', path, { ...opt, body }),
  patch: (face, path, body, opt) => request(face, 'PATCH', path, { ...opt, body }),
  del: (face, path, opt) => request(face, 'DELETE', path, opt)
};
