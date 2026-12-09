// deno-lint-ignore-file no-explicit-any
// PUSH-LOSS: ядро send-push-notification. Залежності (база, web-push, налаштування) передаються ззовні, тому ядро тестується на моках.
// Раніше push_delivery_log писався лише в самому кінці, а помилку вставки (supabase-js повертає {error}, а не кидає) ніхто не читав:
// збій лишав push_sent_log без жодного сліду. Тепер запис робиться на КОЖНОМУ виході, де відомий user_id, з причиною (statuses[0].reason)
// і push_id (з data.push_id, яким push_send позначає кожне сповіщення), а помилка вставки потрапляє у відповідь (log_error).
// Свідомий виняток: невірний секрет (authorized !== true) НЕ пишеться, щоб сторонній не міг засмічувати журнал; збій самої перевірки (RPC error) пишеться.
// Якщо колонки push_id ще нема (серверну міграцію робить чат), вставка повторюється без неї: журнал не губиться.
// v18 (PUSH-RETRY): у statuses кожної підписки є sub_id (push_subscriptions.id, не endpoint) і transient (чи варто повторити); тіло приймає необов'язкові
// push_id (той самий для повтору), attempt (1..3, типово 1) і only_subs (масив sub_id: шлемо лише їм; відсутні — reason "sub_gone", без відправки);
// журнал пише attempt (якщо колонки ще нема — рядок пишеться без неї, як із push_id; розпізнаємо лише помилку «колонки не існує»).

export interface PushDeps {
  verifySecret(secret: string): PromiseLike<{ data: any; error: any }>;
  getSubs(userId: string): PromiseLike<{ data: any[] | null; error: any }>;
  deleteSub(id: string): PromiseLike<unknown>;
  send(sub: { endpoint: string; p256dh: string; auth: string }, message: string, opts: { TTL: number; urgency: string }): Promise<any>;
  insertLog(row: Record<string, unknown>): PromiseLike<{ error: any }>;
  declarativeUsers: Set<string>;
  declarativeActorUsers?: Set<string>; // v21 (MT-01): пілот декларативного other-actor-summary (DECLARATIVE_ACTOR_USERS)
  appUrl: string;
  appUrlInvalid?: boolean; // v21 (MT-01): секрет APP_URL задано неправильно — декларативний формат вимкнено, позначка в statuses
  // v17 (PUSH-GUARD): назви обов'язкових секретів, яких немає або які порожні (значення сюди не потрапляють). Є хоча б одна — не шлемо.
  missingConfig?: string[];
}

const JSON_HEADERS = { "Content-Type": "application/json" };

export type Urgency = "very-low" | "low" | "normal" | "high";
export const DELIVERY: Record<string, { ttl: number; urgency: Urgency }> = {
  "daily-expense-reminder": { ttl: 6 * 3600, urgency: "high" },
  "installment-deadline": { ttl: 12 * 3600, urgency: "high" },
  "monthly-debt-reminder": { ttl: 12 * 3600, urgency: "high" },
  "card-deadline": { ttl: 12 * 3600, urgency: "high" }, // v19 (CARD-DUE): нагадування про платіж за карткою
  "backup-reminder": { ttl: 24 * 3600, urgency: "normal" },
  "mono-inbox": { ttl: 12 * 3600, urgency: "high" },
  "other-actor-summary": { ttl: 6 * 3600, urgency: "normal" },
  "other-actor-deleted": { ttl: 6 * 3600, urgency: "normal" },
  "weekly-summary": { ttl: 12 * 3600, urgency: "normal" },
  "month-end": { ttl: 12 * 3600, urgency: "normal" },
  "test": { ttl: 600, urgency: "high" },
};
export const DEFAULT_DELIVERY = { ttl: 3600, urgency: "normal" as Urgency };

export type Format = "declarative" | "legacy";

// Формат для підписки: декларативний лише для mono-inbox, користувача з пілоту й пристрою, де застосунок на екрані.
export function pickFormat(
  type: string,
  userId: string,
  appVisible: boolean | null | undefined,
  users: Set<string>,
  actorUsers?: Set<string>,
): Format {
  // v21 (MT-01): other-actor-summary — декларативний для користувачів ОКРЕМОГО пілоту actorUsers (секрет DECLARATIVE_ACTOR_USERS; порожній — вимкнено,
  // тож робочий проєкт не зміниться, доки чат не заповнить секрет після оновлення клієнта до 2.32.532), коли застосунок НЕ на екрані (згорнутий/закритий/невідомо):
  // на iPhone notificationclick для згорнутого PWA не викликався. Застосунок на екрані — legacy: працює тост «Переглянути» (PUSH-TOAST). Без push_id — legacy (handlePush).
  if (type === "other-actor-summary") return actorUsers && actorUsers.has(userId) && appVisible !== true ? "declarative" : "legacy";
  return type === "mono-inbox" && users.has(userId) && appVisible === true ? "declarative" : "legacy";
}

// v21 (MT-01): адреса notification.navigate за типом. mono-inbox — #mono/<inbox_id> (як було); other-actor-summary — #actor/<target>/<push_id>
// (target journal|accounting|debts, інакше journal; без валідного push_id — null, і підписка отримує звичайний формат). Інші типи — null.
const ACTOR_TARGETS = ["journal", "accounting", "debts"];
export function declarativeNavigate(type: string, notifData: unknown, appUrl: string): string | null {
  if (type === "mono-inbox") return `${appUrl}#mono/${inboxTarget(notifData)}`;
  if (type === "other-actor-summary") {
    const pid = pushIdOf(notifData);
    if (!pid) return null;
    const t = notifData && typeof notifData === "object" ? (notifData as Record<string, unknown>).target : null;
    const target = typeof t === "string" && ACTOR_TARGETS.includes(t) ? t : "journal";
    // v22 (MT-01, крок 3): адреса з query, а не з хешем. Звіт MT-1209-7789: для відкритого (згорнутого) застосунку iOS лише виводить його
    // наперед і НЕ переходить за адресою, що відрізняється від поточної лише хешем (ні hashchange, ні перезавантаження). Інша адреса (query) —
    // справжній перехід; сторінка на старті вже читає ці параметри (pushAction/target/pushId/at, той самий шлях, що й openWindow воркера).
    return `${appUrl}?pushAction=other-actor-summary&target=${target}&pushId=${pid}&at=p%3A${pid}`;
  }
  return null;
}

// id витрати для адреси переходу: лише безпечні символи (клієнт приймає [A-Za-z0-9_-]{1,64}), інакше "latest".
export function inboxTarget(notifData: unknown): string {
  const id = notifData && typeof notifData === "object" ? (notifData as Record<string, unknown>).inbox_id : null;
  return typeof id === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(id) ? id : "latest";
}

// v21 (MT-01): нормалізація секрету APP_URL (див. send-push-notification/index.ts): https-корінь або …/index.html → адреса index.html; інакше null.
export function normalizeAppUrl(v: string): string | null {
  const s = (v ?? "").trim();
  if (!/^https:\/\/[a-z0-9.-]+(\/[A-Za-z0-9._-]+)*(\/|\/index\.html)?$/.test(s)) return null;
  if (s.endsWith("/index.html")) return s;
  return (s.endsWith("/") ? s : s + "/") + "index.html";
}
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function pushIdOf(notifData: unknown): string | null {
  const id = notifData && typeof notifData === "object" ? (notifData as Record<string, unknown>).push_id : null;
  return typeof id === "string" && UUID_RE.test(id) ? id.toLowerCase() : null;
}

function reply(obj: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(obj), { status, headers: JSON_HEADERS });
}

// v18 (PUSH-RETRY): чи тимчасовий збій відправки: 429, ≥ 500, 408 і мережевий (статусу нема). 400, 401, 403, 404, 410, 413 та інші 4xx — ні.
export function isTransientStatus(status: number | null | undefined): boolean {
  if (status === null || status === undefined) return true;
  return status === 429 || status === 408 || status >= 500;
}

const ATTEMPT_MAX = 3;
export function attemptOf(v: unknown): number {
  const n = typeof v === "number" ? v : typeof v === "string" && /^\d+$/.test(v) ? Number(v) : NaN;
  // Не число або < 1 — 1; більше межі — обрізаємо до ATTEMPT_MAX (лічильник ніколи не скидається назад на 1: повтори не підуть по колу).
  return Number.isInteger(n) && n >= 1 ? Math.min(n, ATTEMPT_MAX) : 1;
}
const ONLY_SUBS_MAX = 20;
export function onlySubsOf(v: unknown): string[] | null {
  if (!Array.isArray(v)) return null;
  const ids = v.filter((x) => typeof x === "string" && x.length > 0 && x.length <= 64).slice(0, ONLY_SUBS_MAX) as string[];
  return Array.from(new Set(ids));
}

function short(e: unknown): string {
  const x = e as { body?: string; message?: string } | null;
  return String(x?.body ?? x?.message ?? e ?? "").slice(0, 120);
}

interface LogInput {
  userId: string;
  type: string;
  title: string;
  pushId: string | null;
  urgency: string | null;
  ttl: number | null;
  subscriptions: number;
  sent: number;
  failed: number;
  statuses: unknown[];
  attempt?: number;
}

const OPTIONAL_COLUMNS = ["push_id", "attempt"];
// Назва необов'язкової колонки, якої «не існує» (Postgres 42703 «column "x" does not exist»; PostgREST PGRST204 «Could not find the 'x' column»); інакше null.
function missingColumnOf(err: any): string | null {
  const msg = String(err?.message ?? err ?? "");
  const code = String(err?.code ?? "");
  const looks = /does not exist/i.test(msg) || /Could not find the '[^']+' column/i.test(msg) || code === "42703" || code === "PGRST204";
  if (!looks) return null;
  for (const c of OPTIONAL_COLUMNS) if (new RegExp("\\b" + c + "\\b", "i").test(msg)) return c;
  return null;
}

// Запис журналу. Ніколи не кидає; повертає текст помилки або null.
async function writeLog(deps: PushDeps, l: LogInput): Promise<string | null> {
  const row: Record<string, unknown> = {
    user_id: l.userId,
    type: l.type || null,
    title: String(l.title || "").slice(0, 80),
    urgency: l.urgency,
    ttl_s: l.ttl,
    subscriptions: l.subscriptions,
    sent: l.sent,
    failed: l.failed,
    statuses: l.statuses,
    push_id: l.pushId,
    attempt: l.attempt ?? 1,
  };
  try {
    let r = await deps.insertLog(row);
    // Необов'язкові колонки (їх додає чат міграціями): якщо сервер каже, що колонки не існує, пишемо без неї. Інші помилки вставки не чіпаємо (log_error).
    for (let i = 0; i < OPTIONAL_COLUMNS.length && r && r.error; i++) {
      const col = missingColumnOf(r.error);
      if (!col || !(col in row)) break;
      delete row[col];
      r = await deps.insertLog(row);
    }
    return r && r.error ? short(r.error) : null;
  } catch (e) {
    return short(e);
  }
}

export async function handlePush(req: Request, deps: PushDeps): Promise<Response> {
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  const providedSecret = req.headers.get("x-push-secret") ?? "";
  let authorized: any = null;
  let authError: any = null;
  try {
    const r = await deps.verifySecret(providedSecret);
    authorized = r.data;
    authError = r.error;
  } catch (e) {
    authError = e ?? new Error("verify failed");
  }

  let payload: { user_id?: string; title?: string; body?: string; data?: unknown; push_id?: unknown; attempt?: unknown; only_subs?: unknown } | null = null;
  let parseFailed = false;
  try {
    payload = await req.json();
  } catch {
    parseFailed = true;
  }
  const userId = payload && typeof payload.user_id === "string" ? payload.user_id : "";
  const attempt = attemptOf(payload?.attempt); // v18 (PUSH-RETRY)
  const topPushId = pushIdOf({ push_id: payload?.push_id });
  const type0 = payload && payload.data && typeof payload.data === "object" && (payload.data as Record<string, unknown>).type
    ? String((payload.data as Record<string, unknown>).type)
    : "";

  if (authError || authorized !== true) {
    // Збій самої перевірки (не «невірний секрет») лишає слід; невірний секрет не пишемо (захист журналу від сторонніх).
    let logError: string | null = null;
    if (authError && userId) {
      logError = await writeLog(deps, {
        userId, type: type0, title: String(payload?.title ?? ""), pushId: topPushId ?? pushIdOf(payload?.data),
        urgency: null, ttl: null, subscriptions: 0, sent: 0, failed: 1, attempt,
        statuses: [{ ok: false, status: null, reason: "auth_check_error", msg: short(authError), transient: true }],
      });
    }
    return reply(logError ? { error: "unauthorized", log_error: logError } : { error: "unauthorized" }, 401);
  }

  // v17 (PUSH-GUARD): запасних значень для секретів немає. Нема VAPID_* — не шлемо, а пишемо причину в журнал (лише назви секретів).
  const missing = (deps.missingConfig ?? []).filter((n) => typeof n === "string" && n);
  if (missing.length) {
    let logError: string | null = null;
    if (userId) {
      logError = await writeLog(deps, {
        userId, type: type0, title: String(payload?.title ?? ""), pushId: topPushId ?? pushIdOf(payload?.data),
        urgency: null, ttl: null, subscriptions: 0, sent: 0, failed: 1, attempt,
        statuses: [{ ok: false, status: null, reason: "config_missing", missing, transient: false }],
      });
    }
    return reply(logError ? { error: "config_missing", log_error: logError } : { error: "config_missing" }, 503);
  }

  if (parseFailed || !payload) {
    return reply({ error: "invalid JSON" }, 400);
  }

  const { user_id, title, body, data: notifData } = payload;
  if (!user_id || !title) {
    return reply({ error: "user_id і title обов'язкові" }, 400);
  }

  const type = type0;
  const pushId = topPushId ?? pushIdOf(notifData); // v18: повтор передає той самий push_id (верхній рівень тіла має пріоритет)
  // v18: only_subs не заданий — усі підписки користувача; заданий, але не масив — помилка запиту (щоб збій у SQL не розіслав усім підпискам).
  if (payload.only_subs !== undefined && payload.only_subs !== null && !Array.isArray(payload.only_subs)) {
    return reply({ error: "only_subs має бути масивом" }, 400);
  }
  const onlySubs = onlySubsOf(payload.only_subs);
  const delivery = DELIVERY[type] ?? DEFAULT_DELIVERY;
  const base = { userId: String(user_id), type, title: String(title), pushId, urgency: delivery.urgency as string, ttl: delivery.ttl, attempt };

  // Статуси підписок, що вже відправлялись (ok або збій): потрібні, якщо далі станеться виняток, щоб повтор не дублював уже відправлені.
  const entries: Array<Record<string, unknown> | undefined> = [];
  const sendPromises: Array<Promise<unknown>> = [];
  let attempted: any[] = []; // підписки поточної відправки (для рядків unsent, якщо виняток перервав цикл)
  try {
    const { data: subsAll, error } = await deps.getSubs(String(user_id));

    if (error) {
      const le = await writeLog(deps, {
        ...base, subscriptions: 0, sent: 0, failed: 1,
        statuses: [{ ok: false, status: null, reason: "subs_read_error", msg: short(error), transient: true }],
      });
      return reply(le ? { error: String(error.message ?? error), log_error: le } : { error: String(error.message ?? error) }, 500);
    }

    let subs = subsAll;
    const goneStatuses: unknown[] = [];
    if (onlySubs) {
      // Повтор: лише вказані підписки цього користувача (чужі id ігноруються за побудовою: getSubs читає за user_id); відсутні — sub_gone.
      const have = new Set((subsAll ?? []).map((x) => String(x.id)));
      for (const id of onlySubs) if (!have.has(id)) goneStatuses.push({ ok: false, status: null, reason: "sub_gone", sub_id: id, transient: false });
      subs = (subsAll ?? []).filter((x) => onlySubs.includes(String(x.id)));
      if (subs.length === 0) {
        const le = await writeLog(deps, { ...base, subscriptions: onlySubs.length, sent: 0, failed: 0, statuses: goneStatuses });
        const out: Record<string, unknown> = { sent: 0, failed: 0, note: "підписок для повтору немає" };
        if (le) out.log_error = le;
        return reply(out, 200);
      }
    } else if (!subs || subs.length === 0) {
      const le = await writeLog(deps, {
        ...base, subscriptions: 0, sent: 0, failed: 0,
        statuses: [{ ok: false, status: null, reason: "no_subscriptions", transient: false }],
      });
      const out: Record<string, unknown> = { sent: 0, note: "немає підписок для цього user_id" };
      if (le) out.log_error = le;
      return reply(out, 200);
    }
    const list = subs as any[];
    attempted = list;

    const legacyMessage = JSON.stringify({ title, body: body || "", data: notifData || {} });
    // v21 (MT-01): адреса й tag за типом (declarativeNavigate); для mono-inbox — те саме, що було (#mono/<id>, tag mono-inbox).
    const navigate = declarativeNavigate(type, notifData, deps.appUrl);
    const declarativeMessage = JSON.stringify({
      web_push: 8030,
      notification: {
        title,
        body: body || "",
        lang: "uk",
        tag: type || "mono-inbox",
        navigate,
      },
      title,
      body: body || "",
      data: notifData || {},
    });
    const formats: Format[] = list.map((s) => navigate ? pickFormat(type, String(user_id), s.app_visible, deps.declarativeUsers, deps.declarativeActorUsers) : "legacy");

    list.forEach((s, i) => {
      // Збій окремої підписки не кидає далі: її статус одразу лягає в entries (потрібно й для шляху «виняток»).
      // Синхронний виняток самого виклику send (до проміса) свідомо йде у зовнішній catch (шлях «exception»): раніше відправлені підписки вже в entries.
      const p = deps.send(
        { endpoint: s.endpoint, p256dh: s.p256dh, auth: s.auth },
        formats[i] === "declarative" ? declarativeMessage : legacyMessage,
        { TTL: delivery.ttl, urgency: delivery.urgency },
      )
        .then((r) => {
          entries[i] = { ok: true, status: (r as { statusCode?: number })?.statusCode ?? null, format: formats[i], sub_id: s.id, ...(deps.appUrlInvalid ? { app_url_invalid: true } : {}) };
        })
        .catch(async (err) => {
          // 410/404 — підписка більше не дійсна — видаляємо.
          if (err && (err.statusCode === 410 || err.statusCode === 404)) {
            try {
              await deps.deleteSub(s.id);
            } catch (_) { /* видалення не має ховати причину збою */ }
          }
          const st = (err as { statusCode?: number })?.statusCode ?? null;
          entries[i] = { ok: false, status: st, msg: short(err), reason: "send_failed", format: formats[i], sub_id: s.id, transient: isTransientStatus(st), ...(deps.appUrlInvalid ? { app_url_invalid: true } : {}) };
        });
      sendPromises.push(p);
    });
    await Promise.all(sendPromises);

    const statuses = [...(entries as Array<Record<string, unknown>>), ...goneStatuses];
    const sent = (entries as Array<Record<string, unknown>>).filter((e) => e.ok === true).length;
    const failed = list.length - sent;
    const le = await writeLog(deps, { ...base, subscriptions: onlySubs ? onlySubs.length : list.length, sent, failed, statuses });
    const out: Record<string, unknown> = { sent, failed };
    if (le) out.log_error = le;
    return reply(out, 200);
  } catch (e) {
    // Непередбачений виняток: слід у журналі й у відповіді (pg_net збереже її кілька годин).
    // v18: якщо відправка вже почалась, у statuses лежать sub_id уже оброблених підписок (ok:true) — повтор їх не дублює; без відправок повтор іде всім підпискам.
    await Promise.allSettled(sendPromises);
    // Підписки, до яких цикл не дійшов (синхронний виняток send посеред списку): unsent з sub_id і transient true — повтор їх підхопить.
    const unsent = attempted.map((x, i) => entries[i] === undefined ? { ok: false, status: null, reason: "unsent", sub_id: x.id, transient: true } : null).filter(Boolean) as Array<Record<string, unknown>>;
    const done = ([...entries.filter((x) => x !== undefined), ...unsent]) as Array<Record<string, unknown>>;
    const sentDone = done.filter((x) => x.ok === true).length;
    const le = await writeLog(deps, {
      ...base, subscriptions: done.length, sent: sentDone, failed: done.length - sentDone + 1,
      statuses: [...done, { ok: false, status: null, reason: "exception", msg: short(e), transient: true }],
    });
    const out: Record<string, unknown> = { error: "internal", msg: short(e) };
    if (le) out.log_error = le;
    return reply(out, 500);
  }
}
