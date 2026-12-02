/* Service wajah pendonor: adaptasi API Laravel ke bentuk view yang dipakai UI.
   NEXT_PUBLIC_API_URL kosong tetap memakai store localStorage untuk demo. */
import { http, token, ApiError } from '../http.js';
import { SD, initStore } from '../store.js';

export const USE_BACKEND = !!process.env.NEXT_PUBLIC_API_URL;
const FACE = 'donor';
const local = () => SD.api || initStore();
const districtIds = new Map();

function dataOf(response) {
  return response && Object.prototype.hasOwnProperty.call(response, 'data') ? response.data : response;
}

function normalizeMe(response) {
  const user = dataOf(response);
  if (!user || user.role !== 'user') return null;

  const profile = user.donor_profile || {};
  const rawRhesus = profile.rhesus;
  const rhesus = rawRhesus === 'positive' || rawRhesus === '+' ? '+'
    : rawRhesus === 'negative' || rawRhesus === '-' ? '-'
      : null;
  const district = profile.district;
  const onboardingStep = profile.onboarding_step || profile.onboarding || 'profile';
  return {
    user: {
      id: user.id,
      role: 'donor',
      name: user.name,
      email: user.email,
      phone: user.phone || profile.phone,
      createdAt: user.created_at || user.createdAt
    },
    donor: {
      bloodType: profile.blood_type || profile.bloodType || null,
      rhesus,
      bloodTypeConfirmed: !!((profile.blood_type || profile.bloodType) && rhesus),
      dob: profile.birth_date || profile.dob || null,
      gender: profile.gender || null,
      weightKg: profile.weight_kg == null && profile.weightKg == null ? null : Number(profile.weight_kg ?? profile.weightKg),
      district: typeof district === 'string' ? district : district && district.name || profile.district_name || null,
      city: district && typeof district === 'object' && district.city || profile.city || 'Kota Bandung',
      lat: profile.latitude == null && profile.lat == null ? null : Number(profile.latitude ?? profile.lat),
      lng: profile.longitude == null && profile.lng == null ? null : Number(profile.longitude ?? profile.lng),
      isAvailable: profile.is_available == null ? profile.isAvailable !== false : profile.is_available !== false,
      trustScore: profile.trust_score == null && profile.trustScore == null ? 100 : Number(profile.trust_score ?? profile.trustScore),
      notifPermission: profile.notif_permission || profile.notifPermission || 'later',
      onboarding: onboardingStep === 'finish' ? 'done' : onboardingStep,
      cooldownUntil: profile.cooldown_until || profile.cooldownUntil || null
    }
  };
}

function normalizeState(record) {
  if (!record || typeof record.status !== 'string') {
    throw new ApiError(502, 'Respons tiket backend tidak memuat status.');
  }
  const screeningResult = record.screening_result || record.screeningResult;
  if (record.status === 'opened' && screeningResult === 'passed') return 'screened_ok';
  if (record.status === 'opened' && screeningResult === 'failed') return 'screened_failed';
  if (record.status === 'otw') return 'locked';
  if (record.status === 'declined') return 'cancelled';
  return record.status;
}

function normalizeRequestDonor(record) {
  if (!record || typeof record !== 'object') {
    throw new ApiError(502, 'Respons tiket backend tidak valid.');
  }
  const request = record.request;
  if (!request || typeof request !== 'object') {
    throw new ApiError(502, 'Respons tiket backend tidak memuat data permintaan.');
  }
  const location = request.hospital_location || {};
  const ticketId = record.request_id != null ? record.request_id
    : record.requestId != null ? record.requestId
      : request.id;
  if (ticketId == null) throw new ApiError(502, 'Respons tiket backend tidak memuat ID permintaan.');
  const cancelBy = record.cancelled_by === 'nakes' ? 'rs' : record.cancelled_by;
  const state = normalizeState(record);
  const ticketCode = record.code || record.arrival_code || record.ticket_code || request.ticket_code || null;
  const urgency = request.urgency === 'critical' ? 'kritis'
    : request.urgency === 'urgent' ? 'mendesak'
      : 'normal';
  const rawRhesus = request.rhesus;

  return {
    bloodType: request.blood_type || request.bloodType || null,
    rhesus: rawRhesus === 'positive' || rawRhesus === '+' ? '+' : rawRhesus === 'negative' || rawRhesus === '-' ? '-' : null,
    component: request.component || 'PRC',
    hospitalName: request.hospital_name || location.text || 'Fasilitas kesehatan',
    hospitalPhone: request.hospital_phone || null,
    hospitalAddress: location.text || '',
    hospitalLat: location.latitude == null ? null : Number(location.latitude),
    hospitalLng: location.longitude == null ? null : Number(location.longitude),
    urgency: {
      level: urgency,
      stockRemaining: request.stock_remaining == null ? null : Number(request.stock_remaining),
      donorsNeeded: Number(request.requested_units || 0),
      donorsLocked: Number(request.reserved_units || 0) + Number(request.arrived_units || 0)
    },
    postedAt: request.created_at,
    requestOpen: request.status === 'active',
    ticket: {
      id: ticketId,
      code: ticketCode,
      state,
      waveNumber: Number(record.wave_number || 1),
      distanceKm: record.distance_km == null ? 0 : Number(record.distance_km),
      sentAt: record.sent_at,
      openedAt: record.opened_at,
      screenedAt: record.screened_at,
      lockedAt: record.otw_at,
      responseDeadline: record.response_deadline,
      arrivalDeadline: record.expires_at,
      resolvedAt: record.arrived_at || (['cancelled', 'declined', 'expired', 'no_show'].includes(record.status) ? record.updated_at : null),
      cancelBy,
      note: record.cancellation_reason || null
    }
  };
}

async function profilePayload(profile) {
  const fields = {
    name: 'name',
    bloodType: 'blood_type',
    dob: 'birth_date',
    gender: 'gender',
    weightKg: 'weight_kg',
    isAvailable: 'is_available',
    notifPermission: 'notif_permission',
    phone: 'phone',
    lat: 'latitude',
    lng: 'longitude',
    locationText: 'location_text'
  };
  const payload = {};

  for (const [source, target] of Object.entries(fields)) {
    if (Object.prototype.hasOwnProperty.call(profile, source)) payload[target] = profile[source];
  }
  if (Object.prototype.hasOwnProperty.call(profile, 'rhesus')) {
    payload.rhesus = profile.rhesus === '+' ? 'positive' : profile.rhesus === '-' ? 'negative' : null;
  }
  if (Object.prototype.hasOwnProperty.call(profile, 'district')) {
    if (!districtIds.size) await donorService.districts();
    const id = districtIds.get(profile.district);
    if (!id) throw new ApiError(422, 'Kecamatan belum tersedia di server. Muat ulang pilihan lokasi.');
    payload.district_id = id;
  }

  return payload;
}

async function donorRows(path, options) {
  const response = await http.get(FACE, path, options);
  if (!response || !Array.isArray(response.data)) {
    throw new ApiError(502, 'Respons daftar dari backend tidak valid.');
  }
  return response.data;
}

export const donorService = {
  async me() {
    if (USE_BACKEND) {
      if (!token.get(FACE)) return null;
      try {
        const me = normalizeMe(await http.get(FACE, '/me'));
        if (!me) token.clear(FACE);
        return me;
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
        email: email.trim(),
        password,
        role: 'user',
        device_name: 'SiagaDarah Donor'
      });
      if (!response || !response.token || !response.data) {
        throw new ApiError(502, 'Respons login backend tidak memuat data akun dan token.');
      }
      const me = normalizeMe(response.data);
      if (!me) throw new ApiError(403, 'Akun ini bukan akun pendonor.');
      token.set(FACE, response.token);
      return me;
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

  async phoneAvailable(phone) {
    if (USE_BACKEND) return (await http.get(null, '/auth/phone-available', { query: { phone } })).available;
    return !local().phoneTaken(phone);
  },

  async register({ name, email, phone, password }) {
    if (USE_BACKEND) {
      const response = await http.post(null, '/auth/register', {
        name,
        email: email.trim(),
        phone,
        password,
        password_confirmation: password,
        role: 'user',
        device_name: 'SiagaDarah Donor'
      });
      if (!response || !response.token || !response.data) {
        throw new ApiError(502, 'Respons registrasi backend tidak memuat data akun dan token.');
      }
      const me = normalizeMe(response.data);
      if (!me) throw new ApiError(502, 'Backend tidak mengembalikan akun pendonor.');
      token.set(FACE, response.token);
      return me;
    }
    local().registerDonor({ name, email, phone, password });
    return local().me(FACE);
  },

  async districts() {
    if (!USE_BACKEND) return local().districts();
    const response = await http.get(null, '/districts');
    const districts = Array.isArray(response && response.data) ? response.data : [];
    districtIds.clear();
    districts.forEach(district => districtIds.set(district.name, district.id));
    return districts.map(district => [district.name, Number(district.latitude), Number(district.longitude)]);
  },

  async completeProfile(profile) {
    if (USE_BACKEND) {
      const result = await http.put(FACE, '/donor/profile', await profilePayload(profile));
      await this.setOnboarding('notif');
      return result;
    }
    return local().completeProfile(local().me(FACE).user.id, profile);
  },

  async setOnboarding(step, extra) {
    if (USE_BACKEND) {
      return http.put(FACE, '/donor/onboarding', {
        step: step === 'done' ? 'finish' : step,
        ...(extra && extra.notifPermission ? { notif_permission: extra.notifPermission } : {})
      });
    }
    return local().setOnboarding(local().me(FACE).user.id, step, extra);
  },

  async updateProfile(patch) {
    if (USE_BACKEND) return http.put(FACE, '/donor/profile', await profilePayload(patch));
    return local().updateDonor(local().me(FACE).user.id, patch);
  },

  async setAvailability(isAvailable) {
    if (USE_BACKEND) return this.updateProfile({ isAvailable });
    return local().setAvailability(local().me(FACE).user.id, isAvailable);
  },

  async trustEvents() {
    if (!USE_BACKEND) return local().getTrustEvents(local().me(FACE).user.id);
    return (await donorRows('/donor/trust-events')).map(event => ({
      id: event.id,
      ticketId: event.ticket_id,
      delta: Number(event.delta),
      reason: event.reason,
      note: event.note,
      createdAt: event.created_at
    }));
  },

  async homeFeed() {
    if (!USE_BACKEND) {
      const uid = local().me(FACE).user.id;
      return { active: local().getActiveTicket(uid), offers: local().getNearbyRequests(uid) };
    }
    const views = (await donorRows('/donor/requests', { query: { per_page: 100 } })).map(normalizeRequestDonor);
    return {
      active: views.find(view => view.ticket.state === 'locked' || view.ticket.state === 'screened_ok') || null,
      offers: views.filter(view => view.ticket.state === 'sent' || view.ticket.state === 'opened')
    };
  },

  async offers() {
    if (!USE_BACKEND) return local().getNearbyRequests(local().me(FACE).user.id);
    return (await donorRows('/donor/requests', { query: { per_page: 100 } }))
      .map(normalizeRequestDonor)
      .filter(view => view.ticket.state === 'sent' || view.ticket.state === 'opened');
  },

  async activeTicket() {
    if (!USE_BACKEND) return local().getActiveTicket(local().me(FACE).user.id);
    const views = (await donorRows('/donor/requests', { query: { per_page: 100 } })).map(normalizeRequestDonor);
    return views.find(view => view.ticket.state === 'locked' || view.ticket.state === 'screened_ok') || null;
  },

  async tickets() {
    if (!USE_BACKEND) return local().getDonorTickets(local().me(FACE).user.id);
    return (await donorRows('/donor/history', { query: { per_page: 100 } })).map(normalizeRequestDonor);
  },

  async ticket(id) {
    if (!id) return null;
    if (!USE_BACKEND) return local().getTicketView(local().me(FACE).user.id, id);
    try {
      return normalizeRequestDonor(dataOf(await http.get(FACE, `/donor/requests/${id}`)));
    } catch (e) {
      if (e.status === 404) return null;
      throw e;
    }
  },

  async open(id) {
    if (!USE_BACKEND) return local().openTicket(local().me(FACE).user.id, id);
    return normalizeState(dataOf(await http.post(FACE, `/donor/requests/${id}/open`)));
  },

  async screeningQuestions() {
    if (!USE_BACKEND) return LOCAL_QUESTIONS.map(({ id, text, only }) => ({ id, text, only }));
    const response = await http.get(FACE, '/donor/screening-questions');
    if (!response || !response.version || !Array.isArray(response.data)) {
      throw new ApiError(502, 'Respons pertanyaan skrining backend tidak valid.');
    }
    return response.data;
  },

  async submitScreening(id, answers, timedOut) {
    if (!USE_BACKEND) {
      const key = Object.fromEntries(LOCAL_QUESTIONS.map(question => [question.id, question.pass]));
      const mapped = answers.map(answer => ({
        id: answer.questionId,
        answer: answer.answer,
        pass: key[answer.questionId],
        at: answer.answeredAt
      }));
      return local().submitScreening(local().me(FACE).user.id, id, mapped, { timedOut });
    }
    const response = dataOf(await http.post(FACE, `/donor/requests/${id}/screening`, {
      answers: answers.map(answer => ({ question_id: answer.questionId, answer: answer.answer })),
      timed_out: !!timedOut
    }));
    if (response.screening_result !== 'passed' && response.screening_result !== 'failed') {
      throw new ApiError(502, 'Respons skrining backend tidak memuat hasil yang valid.');
    }
    return response.screening_result === 'passed' ? 'screened_ok' : 'screened_failed';
  },

  async lock(id) {
    if (!USE_BACKEND) return local().lockTicket(local().me(FACE).user.id, id);
    return normalizeState(dataOf(await http.post(FACE, `/donor/requests/${id}/otw`)));
  },

  async cancel(id, reason) {
    if (!USE_BACKEND) return local().cancelTicket(local().me(FACE).user.id, id, reason);
    return normalizeState(dataOf(await http.post(FACE, `/donor/requests/${id}/cancel`, { reason })));
  },

  async decline(id) {
    if (!USE_BACKEND) return local().declineTicket(local().me(FACE).user.id, id);
    return normalizeState(dataOf(await http.post(FACE, `/donor/requests/${id}/decline`)));
  },

  async unreadCount() {
    if (USE_BACKEND) return (await http.get(FACE, '/donor/notifications/unread-count')).count;
    return local().unreadCount(local().me(FACE).user.id);
  }
};

const LOCAL_QUESTIONS = [
  { id: 'sehat', text: 'Apakah kamu merasa sehat hari ini?', pass: true },
  { id: 'demam', text: 'Apakah kamu demam dalam 7 hari terakhir?', pass: false },
  { id: 'obat', text: 'Apakah kamu sedang minum antibiotik atau obat tertentu?', pass: false },
  { id: 'tidur', text: 'Apakah tadi malam kamu tidur kurang dari 5 jam?', pass: false },
  { id: 'hamil', text: 'Apakah kamu sedang hamil atau menyusui?', pass: false, only: 'P' },
  { id: 'donor', text: 'Apakah kamu mendonorkan darah dalam 8 minggu terakhir?', pass: false }
];