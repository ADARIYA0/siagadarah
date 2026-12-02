/* Service notifikasi (API.md §3.3).
   Jika NEXT_PUBLIC_API_URL diisi → panggil Laravel.
   Jika kosong → pakai store localStorage (mode demo), dibungkus Promise
   supaya komponen sudah memakai pola async yang sama. */
import { http, ApiError } from '../http.js';
import { SD, initStore } from '../store.js';

export const USE_BACKEND = !!process.env.NEXT_PUBLIC_API_URL;
const local = () => SD.api || initStore();
const FACE = 'donor';

/* Notifikasi dikembalikan dengan payload.ticketState (state tiket saat ini),
   supaya layar tidak perlu memanggil detail tiket satu per satu.
   Backend: isi field ini di NotificationResource. */
function withTicketState(userId, list) {
  return list.map(n => {
    const tid = n.payload && n.payload.ticketId;
    if (!tid) return n;
    const v = local().getTicketView(userId, tid);
    return { ...n, payload: { ...n.payload, ticketState: v ? v.ticket.state : null } };
  });
}

function normalizeNotification(notification) {
  if (!notification || typeof notification !== 'object') {
    throw new ApiError(502, 'Respons notifikasi backend tidak valid.');
  }

  const isRead = notification.is_read == null ? notification.isRead : notification.is_read;
  const createdAt = notification.created_at || notification.createdAt;
  if (notification.id == null || typeof notification.type !== 'string' ||
    typeof notification.title !== 'string' || typeof notification.body !== 'string' ||
    typeof isRead !== 'boolean' || !createdAt) {
    throw new ApiError(502, 'Respons notifikasi backend tidak memuat field yang diperlukan.');
  }

  const payload = notification.payload || {};
  return {
    ...notification,
    isRead,
    createdAt,
    payload: {
      ...payload,
      ticketId: payload.ticket_id == null ? payload.ticketId : payload.ticket_id,
      ticketState: payload.ticket_state == null ? payload.ticketState : payload.ticket_state
    }
  };
}

export const notificationsService = {
  async list() {
    if (USE_BACKEND) {
      const res = await http.get(FACE, '/donor/notifications', { query: { per_page: 100 } });
      if (!res || !Array.isArray(res.data)) {
        throw new ApiError(502, 'Respons daftar notifikasi backend tidak valid.');
      }
      return res.data.map(normalizeNotification);
    }
    const me = local().me(FACE);
    if (!me) throw Object.assign(new Error('Sesi berakhir. Silakan masuk lagi.'), { status: 401 });
    return withTicketState(me.user.id, local().getNotifications(me.user.id));
  },

  async markRead(id) {
    if (USE_BACKEND) return http.post(FACE, `/donor/notifications/${id}/read`);
    const me = local().me(FACE);
    local().markRead(me.user.id, id);
    return null;
  },

  async markAllRead() {
    if (USE_BACKEND) return http.post(FACE, '/donor/notifications/read-all');
    const me = local().me(FACE);
    local().markAllRead(me.user.id);
    return null;
  }
};