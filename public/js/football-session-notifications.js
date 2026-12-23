// RunFlow Fútbol · avisos en el móvil para valorar los entrenos de fútbol, la fuerza y el partido.
// Entrenos y fuerza: a media tarde (o 30 min después de acabar si terminan más tarde). Partido: 1 h después de terminar.
// Además, cada día con sesión de fuerza o de técnica (bloque del programa) avisa por la mañana: "Hoy toca …" (10:30, o 1 h antes si tiene hora más temprano).
// El "¿Cómo te encuentras hoy?" de antes de entrenar lo programa athlete-native-readiness-notifications.js (10:00).
// Igual que el aviso de readiness (athlete-native-readiness-notifications.js): notificaciones locales de la app nativa.
// Se reprograman cada vez que la app carga la semana (evento runflow:football-week) y quitan las sesiones ya valoradas.
(() => {
  'use strict';

  if (window.__runflowFootballSessionNotificationsInstalled) return;
  window.__runflowFootballSessionNotificationsInstalled = true;

  const ACTION = 'football_feedback';
  const TODAY_ACTION = 'football_today';
  const MORNING = '10:30';
  const KINDS = ['football_training', 'strength', 'match'];
  const MID_AFTERNOON = '18:30';   // aviso de media tarde para valorar los entrenos del día
  const AFTER_MIN = { football_training: 30, strength: 30, match: 60 }; // minutos después de terminar
  const DEFAULT_MIN = { football_training: 75, strength: 45, match: 70 };
  const COPY = {
    football_training: { title: 'RunFlow · ¿Qué tal el entreno de fútbol?', body: 'Valora el entreno: esfuerzo, cómo tienes el cuerpo y cómo te sientes. Tu entrenador lo verá.' },
    strength: { title: 'RunFlow · ¿Qué tal la sesión?', body: 'Valórala: esfuerzo, cuerpo y ánimo. Son unos segundos.' },
    match: { title: 'RunFlow · ¿Qué tal el partido?', body: 'Rellena “Mi partido por dentro”: minutos, esfuerzo y cómo lo has vivido. Tu entrenador lo verá.' },
  };

  const plugin = () => window.Capacitor?.Plugins?.LocalNotifications || null;
  function isNative() {
    try { return Boolean(window.Capacitor?.isNativePlatform?.() || window.Capacitor?.getPlatform?.() !== 'web'); }
    catch { return false; }
  }

  // Id estable por sesión (date|clave) dentro del rango de enteros de Android, lejos de los ids de readiness (AAAAMMDD).
  function notificationId(key) {
    let h = 0;
    for (const c of String(key)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return 1000000000 + (h % 1000000000);
  }

  function timeOn(date, hhmm) {
    const [h, m] = hhmm.split(':').map(Number);
    const at = new Date(`${date}T00:00:00`);
    at.setHours(h, m, 0, 0);
    return at;
  }
  // Partido: 1 h después de terminar. Entrenos y fuerza: a media tarde, pero nunca antes de que acabe la sesión.
  function reminderAt(item) {
    const afternoon = timeOn(item.date, MID_AFTERNOON);
    if (!item.time) return afternoon;
    const end = timeOn(item.date, item.time);
    end.setMinutes(end.getMinutes() + (Number(item.duration_min) || DEFAULT_MIN[item.kind]) + AFTER_MIN[item.kind]);
    if (item.kind === 'match') return end;
    return end > afternoon ? end : afternoon;
  }

  // "Hoy toca": 10:30, o 1 h antes de la sesión si tiene hora antes de las 11:30 (nunca antes de las 08:00).
  function morningAt(item) {
    const at = timeOn(item.date, MORNING);
    if (!item.time) return at;
    const before = timeOn(item.date, item.time); before.setMinutes(before.getMinutes() - 60);
    const earliest = timeOn(item.date, '08:00');
    return before < at ? (before > earliest ? before : earliest) : at;
  }
  function todayIso() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  function addDays(iso, n) { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  // Próximos huecos para recordar algo pendiente: hoy 19:00 y mañana 13:00 y 19:00 (solo los que aún no han pasado, máx. 3).
  function catchUpSlots(now) {
    const today = todayIso(), tomorrow = addDays(today, 1);
    return [timeOn(today, '19:00'), timeOn(tomorrow, '13:00'), timeOn(tomorrow, '19:00')].filter(at => at > new Date(now.getTime() + 5 * 60000)).slice(0, 3);
  }
  function lateTitle(item) {
    const when = new Intl.DateTimeFormat('es-ES', { weekday: 'long' }).format(new Date(`${item.date}T12:00:00`));
    if (item.kind === 'match') return `Partido del ${when}${item.rival ? ` vs ${item.rival}` : ''}: aún sin valorar`;
    return `${item.kind === 'strength' ? 'Fuerza' : 'Entreno'} del ${when}: aún sin valorar`;
  }

  async function ensurePermission(LocalNotifications) {
    try {
      const current = await LocalNotifications.checkPermissions();
      if (current?.display === 'granted') return true;
      const requested = await LocalNotifications.requestPermissions();
      return requested?.display === 'granted';
    } catch (error) {
      console.warn('[RunFlow Fútbol] permiso de notificaciones', error);
      return false;
    }
  }

  async function reschedule(week) {
    const LocalNotifications = plugin();
    if (!LocalNotifications || !isNative() || !week?.days) return;
    // Si los avisos del móvil eran de otro deportista se borran antes (runflow-notification-owner.js).
    if (window.RunFlowNotificationOwner && !(await window.RunFlowNotificationOwner.ensure())) return;
    if (!(await ensurePermission(LocalNotifications))) return;
    const now = new Date();
    const items = week.days.flatMap(day => day.items || []).filter(item => KINDS.includes(item.kind) && !item.rating && item.key && item.date);
    const notification = (item, at, n = '') => ({
      id: notificationId(item.key + n),
      title: COPY[item.kind].title,
      body: item.title && (item.kind !== 'football_training' || item.late) ? `${item.title}. ${COPY[item.kind].body}` : COPY[item.kind].body,
      schedule: { at, allowWhileIdle: true },
      extra: { runflow_action: ACTION, key: item.key, kind: item.kind, day: item.date },
    });
    const notifications = items.map(item => ({ item, at: reminderAt(item) })).filter(({ at }) => at > now).map(({ item, at }) => notification(item, at));
    // Por la mañana, cada sesión de fuerza o técnica que toca ese día (hasta 14 días vista).
    items.filter(item => item.kind === 'strength' && item.date >= todayIso()).forEach(item => {
      const at = morningAt(item);
      if (at <= now) return;
      notifications.push({
        id: notificationId(`${item.key}|today`),
        title: `RunFlow · Hoy toca: ${item.title || 'sesión'}`,
        body: `${Number(item.duration_min) ? `${item.duration_min} min. ` : ''}Ábrela y sigue los pasos. Hazla si estás recuperado, sin dolor y con ganas.`,
        schedule: { at, allowWhileIdle: true },
        extra: { runflow_action: TODAY_ACTION, key: item.key, kind: item.kind, day: item.date },
      });
    });
    // Lo que ya pasó y sigue sin valorar (hasta 7 días): se recuerda en los próximos huecos (hoy 19:00, mañana 13:00 y 19:00).
    const late = items.filter(item => item.pending && reminderAt(item) <= now && item.date >= addDays(todayIso(), -7));
    const slots = catchUpSlots(now);
    late.slice(0, 2).forEach((item, i) => slots.forEach((at, j) => notifications.push(notification({ ...item, title: lateTitle(item), late: true }, new Date(at.getTime() + i * 60000), `|late${j}`))));
    try {
      // Se cancelan los avisos anteriores de valoración (sesiones movidas, canceladas o ya valoradas) y se vuelven a crear.
      const pending = await LocalNotifications.getPending();
      const old = (pending?.notifications || []).filter(n => [ACTION, TODAY_ACTION].includes(n?.extra?.runflow_action)).map(n => ({ id: n.id }));
      if (old.length) await LocalNotifications.cancel({ notifications: old });
      if (notifications.length) await LocalNotifications.schedule({ notifications });
    } catch (error) {
      console.warn('[RunFlow Fútbol] avisos de valoración', error);
    }
  }

  async function installActionListener() {
    const LocalNotifications = plugin();
    if (!LocalNotifications || !isNative()) return;
    const open = event => {
      const extra = event?.notification?.extra;
      if (extra?.runflow_action === 'questionnaire_reminder') {
        // Aviso de cuestionario pendiente (runflow-questionnaire-athlete.js).
        try { sessionStorage.setItem('rf_open_questionnaire', String(extra.questionnaire_id || '')); } catch {}
        setTimeout(() => document.dispatchEvent(new CustomEvent('runflow:open-questionnaire', { detail: { id: extra.questionnaire_id } })), 250);
        return;
      }
      if (extra?.runflow_action === TODAY_ACTION) {
        // "Hoy toca": abre la sesión paso a paso.
        setTimeout(() => document.dispatchEvent(new CustomEvent('runflow:open-football-session', { detail: { key: extra.key } })), 250);
        return;
      }
      if (extra?.runflow_action !== ACTION) return;
      setTimeout(() => document.dispatchEvent(new CustomEvent('runflow:open-football-rate', { detail: { key: extra.key, kind: extra.kind } })), 250);
    };
    // Oyente compartido (runflow-notification-owner.js) para no perder el toque si la app se abre desde el aviso.
    if (window.RunFlowNotificationOwner?.onAction) {
      window.RunFlowNotificationOwner.onAction(ACTION, open);
      window.RunFlowNotificationOwner.onAction(TODAY_ACTION, open);
      window.RunFlowNotificationOwner.onAction('questionnaire_reminder', open);
      return;
    }
    try {
      await LocalNotifications.addListener('localNotificationActionPerformed', open);
    } catch (error) {
      console.warn('[RunFlow Fútbol] listener de avisos', error);
    }
  }

  document.addEventListener('runflow:football-week', event => { reschedule(event?.detail?.week); });
  installActionListener();
})();
