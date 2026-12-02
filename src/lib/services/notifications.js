/* Service notifikasi (API.md §3.3).
   Jika NEXT_PUBLIC_API_URL diisi → panggil Laravel.
   Jika kosong → pakai store localStorage (mode demo), dibungkus Promise
   supaya komponen sudah memakai pola async yang sama. */
import { http } from '../http.js';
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

export const notificationsService = {
  async list() {
    if (USE_BACKEND) {
      const res = await http.get(FACE, '/notifications', { query: { perPage: 100 } });
      return res.data ?? res;
    }
    const me = local().me(FACE);
    if (!me) throw Object.assign(new Error('Sesi berakhir. Silakan masuk lagi.'), { status: 401 });
    return withTicketState(me.user.id, local().getNotifications(me.user.id));
  },

  async markRead(id) {
    if (USE_BACKEND) return http.post(FACE, `/notifications/${id}/read`);
    const me = local().me(FACE);
    local().markRead(me.user.id, id);
    return null;
  },

  async markAllRead() {
    if (USE_BACKEND) return http.post(FACE, '/notifications/read-all');
    const me = local().me(FACE);
    local().markAllRead(me.user.id);
    return null;
  }
};
