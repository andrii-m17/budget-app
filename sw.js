// Rev 2.3.3 — Service Worker для "Бюджет-локально".
// Мета: (1) дозволити "Додати на головний екран" з коректною поведінкою
// (без цього браузери не пропонують PWA-встановлення), (2) застосунок
// відкривається і працює навіть без інтернету — критично, якщо це основний
// щоденний інструмент внесення витрат, а не мережа завжди стабільна.
//
// Версію кешу треба піднімати руками при кожному релізі HTML-файлу —
// інакше стара закешована версія може пережити оновлення на сервері.
const CACHE_NAME = 'budget-app-v2.32.845';
// Rev 2.32.453 (OFF-1): бібліотека SheetJS (0,9 МБ) — в окремому кеші, ім'я містить версію: звичайний реліз застосунку його НЕ чіпає (activate нижче лишає лише CACHE_NAME і VENDOR_CACHE), зміна версії бібліотеки дає нове ім'я, а старі budget-vendor-* видаляються.
const VENDOR_CACHE = 'budget-vendor-xlsx-0.18.5';
const VENDOR_XLSX_URL = './vendor/xlsx-0.18.5.full.min.js';
// Rev 2.6.1 — назви файлів іконок отримали суфікс "-v2" (cache-busting):
// та сама назва файлу під заміненим вмістом не гарантовано пробивала кеш
// CDN GitHub Pages / Cache Storage / кеш фавіконок Safari одночасно.
const APP_SHELL = [
  './',
  './index.html',
  './css/tokens.css', // Rev 2.32.334 (DS-1): токени окремим файлом
  './css/app.css', // Rev 2.32.333 (STRUCT-1): стилі окремим файлом; без нього офлайн-запуск був би без оформлення
  './js/util-format.js', // Rev 2.32.345 (STRUCT-2): допоміжні функції окремими файлами (глобальні, без модулів)
  './js/util-date.js',
  './js/util-safe.js',
  './js/util-misc.js',
  './js/diag.js', // Rev 2.32.351 (STRUCT-3)
  './js/shell.js', // Rev 2.32.349 (STRUCT-3)
  './js/structure.js', // Rev 2.32.346 (STRUCT-3)
  './js/analytics.js', // Rev 2.32.348 (STRUCT-3)
  './js/payments.js', // Rev 2.32.350 (STRUCT-3)
  './js/income.js', // Rev 2.32.457 (OBLIK-INC): чисті функції «Доходів»
  './js/sheets.js', // Rev 2.32.370 (DS-4a0)
  './css/fonts.css', // Rev 2.32.453 (OFF-1): шрифти власні, офлайн-старт без Google Fonts
  './vendor/fonts/inter-cyrillic.woff2',
  './vendor/fonts/inter-cyrillic-ext.woff2',
  './vendor/fonts/inter-latin.woff2',
  './vendor/fonts/jetbrains-mono-cyrillic.woff2',
  './vendor/fonts/jetbrains-mono-cyrillic-ext.woff2',
  './vendor/fonts/jetbrains-mono-latin.woff2',
  './vendor/idb-8.0.4.umd.js', // Rev 2.32.453 (OFF-1): без idb застосунок не читає дані з IndexedDB — власна копія в кеші оболонки
  './vendor/supabase-js-2.119.0.umd.min.js',
  './manifest.json',
  './icons/icon-192-v2.png',
  './icons/icon-512-v2.png'
];

// Rev 2.32.627 (SW-SAFE, клас C): обов'язкові файли — без них нова версія неробоча (HTML, стилі, скрипти, маніфест, idb для читання даних, supabase-js для входу й синхронізації). Збій будь-якого → install невдалий: стара версія лишається активною, браузер повторить спробу при наступній перевірці sw.js. Шрифти й іконки — необов'язкові (раніше збій ЦІЛОГО списку мовчки ігнорувався, і неповна версія активувалась, видаляючи стару робочу копію). Ризик: тривала недоступність одного обов'язкового файла блокує оновлення (стара версія працює, банера оновлення не буде); альтернатива «активувати неповну» гірша.
function isRequiredShell(url){ return url === './index.html' || url === './manifest.json' || /^\.\/(css|js)\//.test(url) || /^\.\/vendor\/(idb|supabase-js)-/.test(url); }
self.addEventListener('install', function(event){
  // Rev 2.11.0 BugFix (P1, PWA-аудит) — раніше тут стояв self.skipWaiting(),
  // тому новий SW активувався одразу після встановлення, ще до того, як
  // користувач взагалі побачив банер "Доступне оновлення". Комбінація зі
  // self.clients.claim() у activate нижче означала, що новий SW брав
  // контроль над уже відкритою вкладкою МОВЧКИ — хоча UI обіцяв "оновлення
  // станеться лише після підтвердження". Тепер install НЕ форсує активацію:
  // новий SW встановлюється і чекає у стані "waiting", доки сторінка сама не
  // надішле команду SKIP_WAITING (див. обробник message нижче) — це
  // відбувається лише у відповідь на клік "Оновити зараз" в openUpdateModal().
  //
  // Rev 2.11.1 BugFix (P1, PWA-аудит) — cache.addAll(APP_SHELL) атомарний:
  // якщо ХОЧ ОДИН ресурс (напр. тимчасово недоступна іконка) не завантажився,
  // ціла операція відхилялась, і catch() нижче це мовчки ковтав — офлайн-
  // фолбек (caches.match('./index.html') у fetch-обробнику нижче) міг тоді
  // лишитись БЕЗ жодного закешованого index.html, хоча install формально
  // "успішно" завершився. Замість одного addAll кешуємо кожен ресурс
  // НЕЗАЛЕЖНО (Promise.allSettled) — і найкритичніший з них (index.html,
  // без якого офлайн-фолбек узагалі не спрацює) кешуємо окремим явним
  // запитом ПЕРШИМ, а не як частину загального списку.
  event.waitUntil(
    caches.keys().then(function(ks){ return ks.indexOf(CACHE_NAME) !== -1; }).then(function(existed){ return caches.open(CACHE_NAME).then(function(cache){
      const missing = [];
      return cache.add('./index.html')
        .catch(function(err){ console.error('[SW] Критично: не вдалося закешувати index.html —', err); missing.push('./index.html'); })
        .then(function(){
          return Promise.allSettled(
            APP_SHELL.filter(function(url){ return url !== './index.html'; })
              .map(function(url){ return cache.add(url).catch(function(err){ console.warn('[SW] Не вдалося закешувати', url, err); if(isRequiredShell(url)) missing.push(url); }); })
          );
        })
        .then(function(){
          if(missing.length){ const fail = function(){ throw new Error('[SW] Неповна версія, install скасовано: ' + missing.join(', ')); }; return existed ? fail() : caches.delete(CACHE_NAME).then(fail); } // Rev 2.32.627 (SW-SAFE); рев'ю: кеш, що вже існував (його використовує активна версія), не видаляємо
        })
        .then(function(){
          // Rev 2.32.453 (OFF-1): SheetJS у власному кеші, лише якщо його там ще нема; збій не ламає встановлення
          return caches.open(VENDOR_CACHE).then(function(vc){
            return vc.match(VENDOR_XLSX_URL).then(function(hit){ return hit || vc.add(VENDOR_XLSX_URL); });
          }).catch(function(err){ console.warn('[SW] Не вдалося закешувати SheetJS', err); });
        });
    }); })
  );
});

// Rev 2.11.0 — явна команда активації від сторінки (замість автоматичного
// skipWaiting вище). Сторінка надсилає це повідомлення лише після того, як
// користувач сам натиснув "Оновити зараз" у модалці оновлення.
self.addEventListener('message', function(event){
  if(event.data === 'SKIP_WAITING'){
    self.skipWaiting();
  }
});

// Rev 2.22.25 (6D.93) — Крок 2 push-інфраструктури: показ системного
// сповіщення при вхідному push-повідомленні (сервер шле {title, body} як
// JSON — Edge Function send-push-notification, 6D.92). Якщо event.data
// відсутній чи не JSON — тихий фолбек на дефолтний заголовок, не критично.
// Rev 2.22.27 (6D.99) — data.data (напр. {type:'daily-expense-reminder'},
// сервер) прокидається в options.data — notificationclick нижче читає
// його, щоб знати, куди саме вести клік.
// Rev 2.23.30 (6D.199) — ЖУРНАЛ ОТРИМАННЯ + "завжди показувати" (з Rev 2.32.101 запис робиться ПІСЛЯ показу, без title, див. нижче):
// у IndexedDB 'budget-app-push-log' пишеться {ts, type, shown, error}; будь-яка
// помилка (парсингу, самого показу) ловиться й лягає в поле error. iOS вимагає показувати сповіщення
// для КОЖНОГО push (інакше може відкликати дозвіл), тому НЕМАЄ жодної умови, за якої showNotification не викликається
// (зокрема коли вікно застосунку видиме — внутрішні картки на Realtime живуть окремо). Журнал — до 30 записів.
const PUSH_LOG_DB_NAME = 'budget-app-push-log';
const PUSH_LOG_STORE = 'log';
const PUSH_LOG_LIMIT = 30;
function openPushLogDb(){
  return new Promise(function(resolve, reject){
    const req = indexedDB.open(PUSH_LOG_DB_NAME, 1);
    req.onupgradeneeded = function(){
      if(!req.result.objectStoreNames.contains(PUSH_LOG_STORE)) req.result.createObjectStore(PUSH_LOG_STORE, { keyPath: 'id', autoIncrement: true });
    };
    req.onsuccess = function(){ resolve(req.result); };
    req.onerror = function(){ reject(req.error); };
  });
}
function writePushLog(entry){
  return openPushLogDb().then(function(db){
    return new Promise(function(resolve, reject){
      const tx = db.transaction(PUSH_LOG_STORE, 'readwrite');
      const store = tx.objectStore(PUSH_LOG_STORE);
      const addReq = store.add(entry);
      addReq.onsuccess = function(){
        const id = addReq.result;
        const keysReq = store.getAllKeys();
        keysReq.onsuccess = function(){
          const keys = keysReq.result || [];
          for(let i = 0; i < keys.length - PUSH_LOG_LIMIT; i++) store.delete(keys[i]); // найстаріші відкидаємо
          resolve(id);
        };
      };
      tx.onerror = function(){ reject(tx.error); };
      tx.oncomplete = function(){ db.close(); };
    });
  });
}
// Rev 2.32.103 (NOTIF-3 Rev 2): розширена діагностика сповіщень (режим розробника). Прапорець 'enabled' і кільцевий журнал подій (≤ DIAG_LIMIT) лежать в IndexedDB 'budget-app-push-diag' (сторінка пише прапорець і читає події; воркер читає прапорець і пише події). За замовчуванням ВИМКНЕНО: тоді воркер лише ОДИН раз читає прапорець ПІСЛЯ showNotification (без запитів до мережі) і нічого не пише. Усе best-effort з тайм-аутом, винятки ковтаються: діагностика ніколи не блокує показ. У подіях НЕМАЄ тексту сповіщення, сум і назв: лише час, тип, tag, batch_ts/seq/series_id/push_id, тривалість, кількість видимих вікон, версія воркера, коротка помилка.
const DIAG_DB_NAME = 'budget-app-push-diag';
const DIAG_LIMIT = 200;
function diagOpen(){
  return new Promise(function(resolve, reject){
    const req = indexedDB.open(DIAG_DB_NAME, 1);
    req.onupgradeneeded = function(){
      if(!req.result.objectStoreNames.contains('flag')) req.result.createObjectStore('flag');
      if(!req.result.objectStoreNames.contains('events')) req.result.createObjectStore('events', { keyPath: 'id', autoIncrement: true });
    };
    req.onsuccess = function(){ resolve(req.result); };
    req.onerror = function(){ reject(req.error); };
  });
}
function diagIsOn(){
  return diagOpen().then(function(db){
    return new Promise(function(resolve){
      const g = db.transaction('flag', 'readonly').objectStore('flag').get('enabled');
      g.onsuccess = function(){ db.close(); resolve(g.result === true); };
      g.onerror = function(){ db.close(); resolve(false); };
    });
  });
}
function diagWrite(entries){
  return diagOpen().then(function(db){
    return new Promise(function(resolve){
      const tx = db.transaction('events', 'readwrite');
      const store = tx.objectStore('events');
      entries.forEach(function(e){ store.add(e); });
      const keys = store.getAllKeys();
      keys.onsuccess = function(){ const ks = keys.result || []; for(let i = 0; i < ks.length - DIAG_LIMIT; i++) store.delete(ks[i]); };
      tx.oncomplete = function(){ db.close(); resolve(); };
      tx.onerror = function(){ db.close(); resolve(); };
    });
  });
}
function diagStr(v){ return (v === null || v === undefined) ? null : String(v).slice(0, 64); }
function diagMeta(inner, tag){
  return { type: diagStr(inner.type), tag: diagStr(tag), batch_ts: diagStr(inner.batch_ts), seq: diagStr(inner.seq), series_id: diagStr(inner.series_id), push_id: diagStr(inner.push_id) };
}
function diagVisible(){
  try{ return self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function(arr){ return arr.filter(function(c){ return c.visibilityState === 'visible'; }).length; }, function(){ return null; }); }catch(e){ return Promise.resolve(null); }
}
// Запис подій лише коли режим увімкнено. Повертає проміс, що ніколи не відхиляється.
function diagRecord(entries, withWindows){
  return withTimeout(diagIsOn().then(function(on){
    if(!on) return null;
    return (withWindows ? diagVisible() : Promise.resolve(undefined)).then(function(vis){
      const list = typeof entries === 'function' ? entries(vis) : entries;
      return diagWrite(list.map(function(e){ return Object.assign({ sw: CACHE_NAME }, e); }));
    });
  }), PUSH_LOG_TIMEOUT_MS * 2).catch(function(){ return null; });
}
// Rev 2.32.101 (NOTIF-3 Rev 1): showNotification ПЕРШИМ і синхронно (до жодного await), журнал — ПІСЛЯ показу й із тайм-аутом
// PUSH_LOG_TIMEOUT_MS. Раніше показ ішов у logged.then(...) після відкриття IndexedDB без тайм-ауту: якщо indexedDB.open у воркері
// iOS після сну не відповідав, сповіщення не показувалось (гіпотеза H1: push 11:52 і 20:00 мали 201 від Apple, але не показані й без
// запису). Один запис на push {ts, type, shown, error} вже з результатом (без попереднього shown:false і без patch); title у журнал
// більше не пишеться (приватність). Увесь обробник в try/catch: на виняток показується мінімальне «Money Tree» (iOS вимагає показ
// кожного push), помилка лягає в error. Умови «не показувати» як і раніше немає. Ризик: якщо воркер вбито під час показу, запису
// не буде (раніше був би «Не показано»); альтернатива «писати до показу» і є причиною H1.
const PUSH_LOG_TIMEOUT_MS = 1000;
function withTimeout(promise, ms){
  return new Promise(function(resolve){
    const timer = setTimeout(function(){ resolve(null); }, ms);
    promise.then(function(v){ clearTimeout(timer); resolve(v); }, function(){ clearTimeout(timer); resolve(null); });
  });
}
function errText(prefix, err){ return prefix + (err && err.message ? err.message : String(err)); }
// Rev 2.32.298 (PUSH-RCPT): запис отримання кожного показаного push у чергу IndexedDB 'budget-app-push-receipts' (ключ push_id: повтор не дублює).
// Сторінка відправляє чергу викликом report_push_receipts (токен сесії лише в сторінці) при старті/вході; воркер мережі не торкається.
// Поля: received_at = початок обробки події push; shown_at = завершення showNotification; cold_start = перший push цього екземпляра воркера;
// idle_s = секунд від попередньої події push (або від старту воркера); app_state = visible | hidden | closed. Запис після показу й із тайм-аутом
// (правило NOTIF-3: showNotification першим). Черга ≤ 50, старші за 7 днів відкидаються. Новий (декларативний) формат цього обробника не викликає: див. сторінку (тап).
const RCPT_DB_NAME = 'budget-app-push-receipts';
const RCPT_STORE = 'queue';
const RCPT_LIMIT = 50;
const RCPT_MAX_AGE_MS = 7 * 24 * 3600 * 1000;
const RCPT_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SW_BOOT_AT = Date.now();
let swLastPushAt = 0;
let swPushSeen = 0;
function rcptOpen(){
  return new Promise(function(resolve, reject){
    const req = indexedDB.open(RCPT_DB_NAME, 1);
    req.onupgradeneeded = function(){ if(!req.result.objectStoreNames.contains(RCPT_STORE)) req.result.createObjectStore(RCPT_STORE, { keyPath: 'push_id' }); };
    req.onsuccess = function(){ resolve(req.result); };
    req.onerror = function(){ reject(req.error); };
  });
}
function rcptKeep(list, nowMs){
  const ok = [];
  (list || []).forEach(function(x){
    const t = x && Date.parse(x.received_at);
    if(!x || !isFinite(t) || nowMs - t > RCPT_MAX_AGE_MS) return;
    ok.push({ id: x.push_id, t: t });
  });
  ok.sort(function(a, b){ return b.t - a.t; });
  return ok.slice(0, RCPT_LIMIT).map(function(e){ return e.id; });
}
function rcptWrite(item){
  return rcptOpen().then(function(db){
    return new Promise(function(resolve){
      const tx = db.transaction(RCPT_STORE, 'readwrite');
      const store = tx.objectStore(RCPT_STORE);
      const add = store.add(item);
      add.onerror = function(e){ if(e && e.preventDefault) e.preventDefault(); }; // той самий push_id уже в черзі: не дублюємо
      const all = store.getAll();
      all.onsuccess = function(){
        const keep = rcptKeep(all.result, Date.now());
        (all.result || []).forEach(function(x){ if(keep.indexOf(x.push_id) === -1) store.delete(x.push_id); });
      };
      tx.oncomplete = function(){ db.close(); resolve(); };
      tx.onerror = function(){ db.close(); resolve(); };
      tx.onabort = function(){ db.close(); resolve(); };
    });
  });
}
function rcptAppState(){
  try{
    return self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function(arr){
      if(arr.some(function(c){ return c.visibilityState === 'visible'; })) return 'visible';
      return arr.length ? 'hidden' : 'closed';
    }, function(){ return null; });
  }catch(e){ return Promise.resolve(null); }
}
function rcptRecord(pid, t0, cold, idle, shown){
  if(typeof pid !== 'string' || !RCPT_UUID_RE.test(pid)) return Promise.resolve(null);
  const shownAt = shown ? new Date().toISOString() : null;
  return rcptAppState().then(function(state){
    return rcptWrite({ push_id: pid.toLowerCase(), received_at: new Date(t0).toISOString(), shown_at: shownAt, cold_start: cold, idle_s: idle, app_state: state });
  }).catch(function(){ return null; });
}
// Rev 2.32.406 (PUSH-TOAST): WebKit 268797 — при відкритому застосунку дотик до банера не доходить до сторінки; тому видимим вікнам одразу після отримання шлемо текст банера (title/body/data), а сторінка показує тост «Переглянути». Лише postMessage: показ сповіщення й журнал від нього не залежать (усі помилки гасяться); сама перевірка видимості тут тільки для адресатів повідомлення, не для показу.
function swNotifyVisibleClients(msg){
  try{
    if(!msg || !self.clients || typeof self.clients.matchAll !== 'function') return Promise.resolve();
    return self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function(cs){
      cs.filter(function(c){ return c.visibilityState === 'visible'; }).forEach(function(c){ try{ c.postMessage(msg); }catch(e){} });
    }).catch(function(){});
  }catch(e){ return Promise.resolve(); }
}
self.addEventListener('push', function(event){
  let type = null;
  let rcptPid = null;
  let problem = null;
  let toastMsg = null; // Rev 2.32.406 (PUSH-TOAST): що показав банер — для тоста у відкритому застосунку
  let shownPromise;
  let shownRecPromise = Promise.resolve(); // Rev 2.32.546 (RESUME-TAP)
  const t0 = Date.now();
  const rcptCold = swPushSeen === 0; const rcptIdle = Math.max(0, Math.round((t0 - (swLastPushAt || SW_BOOT_AT)) / 1000)); swPushSeen++; swLastPushAt = t0; // Rev 2.32.298 (PUSH-RCPT)
  let meta = diagMeta({}, null);
  try{
    let data = {};
    try{ data = event.data ? event.data.json() : {}; }catch(err){ problem = errText('parse: ', err); data = {}; }
    if(!data || typeof data !== 'object') data = {};
    const title = (typeof data.title === 'string' && data.title) ? data.title : 'Money Tree';
    const inner = (data.data && typeof data.data === 'object') ? data.data : {};
    type = inner.type || null;
    rcptPid = inner.push_id || null;
    const options = {
      body: typeof data.body === 'string' ? data.body : '',
      icon: './icons/icon-192-v2.png',
      badge: './icons/icon-192-v2.png',
      data: inner
    };
    // Rev 2.23.29 (6D.198) — tag (data.data.tag або data.tag) замінює попереднє сповіщення того ж виду; renotify:false — без
    // повторного звуку/вібрації при заміні.
    const notifTag = inner.tag || data.tag;
    if(notifTag){ options.tag = String(notifTag); options.renotify = false; }
    // Rev 2.32.29 — сповіщення Monobank: той самий tag замінює попереднє, але renotify:true — кожне нове привертає увагу (звук/вібрація), а не губиться в центрі сповіщень.
    if(inner.type === 'mono-inbox' || (inner.type === 'test' && notifTag === 'mono-inbox')){ options.tag = 'mono-inbox'; options.renotify = true; } // Rev 2.32.104 (NOTIF-3 Rev 3): тестовий push з tag 'mono-inbox' будується так само, як реальний (tag й renotify), щоб відтворити реальні умови
    meta = diagMeta(inner, options.tag);
    if(inner.type && inner.type !== 'test') toastMsg = { type: 'push-received', title: title.slice(0, 120), body: options.body.slice(0, 200), data: inner };
    shownPromise = self.registration.showNotification(title, options);
    // Rev 2.32.546 (RESUME-TAP): запис показаного (лише маршрутні дані inner і tag); збій запису не впливає на показ
    if(inner.type && inner.type !== 'test') shownRecPromise = withTimeout(writeShownPush({ at: Date.now(), tag: options.tag || null, data: inner }), PUSH_LOG_TIMEOUT_MS).catch(function(){}); // паралельно з журналом, не подовжує waitUntil
  }catch(err){
    problem = errText('handler: ', err);
    try{ shownPromise = self.registration.showNotification('Money Tree'); }catch(err2){ shownPromise = Promise.reject(err2); }
  }
  const notifyVisible = swNotifyVisibleClients(toastMsg); // Rev 2.32.406 (PUSH-TOAST): не впливає на показ сповіщення
  event.waitUntil(
    Promise.all([notifyVisible, shownRecPromise, shownPromise.then(function(){
      return Promise.all([
        withTimeout(writePushLog({ ts: Date.now(), type: type, shown: true, error: problem }), PUSH_LOG_TIMEOUT_MS),
        withTimeout(rcptRecord(rcptPid, t0, rcptCold, rcptIdle, true), PUSH_LOG_TIMEOUT_MS), // Rev 2.32.298 (PUSH-RCPT)
        diagRecord(function(vis){ const now = Date.now(); return [Object.assign({ ts: t0, ev: 'push-received', vis: vis }, meta)].concat(problem && /^handler:/.test(problem) ? [Object.assign({ ts: now, ev: 'handler-error', err: diagStr(problem) }, meta)] : []).concat([Object.assign({ ts: now, ev: 'show-ok', dur: now - t0 }, meta)]); }, true)
      ]);
    }, function(err){
      // Перший показ відхилено (напр. невалідні options): одна спроба мінімального сповіщення, інакше iOS отримає push без показу.
      let retry;
      try{ retry = self.registration.showNotification('Money Tree'); }catch(err2){ retry = Promise.reject(err2); }
      return retry.then(function(){ return true; }, function(){ return false; }).then(function(ok){
        return Promise.all([
          withTimeout(writePushLog({ ts: Date.now(), type: type, shown: ok, error: errText('show: ', err) }), PUSH_LOG_TIMEOUT_MS),
          withTimeout(rcptRecord(rcptPid, t0, rcptCold, rcptIdle, ok), PUSH_LOG_TIMEOUT_MS), // Rev 2.32.298 (PUSH-RCPT)
          diagRecord(function(vis){ const now = Date.now(); return [Object.assign({ ts: t0, ev: 'push-received', vis: vis }, meta), Object.assign({ ts: now, ev: ok ? 'show-retry-ok' : 'show-error', dur: now - t0, err: diagStr(errText('show: ', err)) }, meta)]; }, true)
        ]).then(function(){ if(!ok) throw err; });
      });
    })])
  );
});

// Rev 2.22.25 (6D.93) — клік по сповіщенню: фокус уже відкритої вкладки,
// якщо є, інакше відкрити нову — стандартний PWA-паттерн.
// Rev 2.22.27 (6D.99), узагальнено в Rev 2.22.28 (6D.100) — маршрутизує
// за всім notification.data як є (не лише за одним полем "tab"), щоб той
// самий механізм обслуговував і "вкладка" (daily-expense-reminder), і
// "вкладка + конкретний запис" (installment-deadline, 6D.96, опційний
// installmentId). Відкритій вкладці шлемо postMessage (сама сторінка не
// може прочитати query-параметр нової навігації, вона вже завантажена);
// щойно відкритій/новій — ті самі поля як query-параметри (?pushAction=
// type&installmentId=...), які index.html читає при старті через
// handlePushAction(). Невідомий/відсутній type — лише фокус/відкриття.
// Rev 2.22.73 (6D.144) — коли iOS вивантажує PWA з памʼяті, релонч по
// кліку на сповіщення ІГНОРУЄ URL з clients.openWindow() нижче й завжди
// відкриває голий start_url з manifest.json — підтверджено живим тестом
// користувача (Журнал не відкрився по кліку на "нові записи другого користувача") і
// задокументовано як відома поведінка WebKit (Apple Developer Forums,
// GitHub firebase-js-sdk#7698). Тому дію ЗАВЖДИ дублюємо в окрему легку
// IndexedDB-базу (сирий IndexedDB API — доступний і в SW, і на сторінці,
// на відміну від localStorage) ПЕРЕД спробою focus()/openWindow() —
// index.html перевіряє цей запис на кожному старті незалежно від того,
// яку саме URL iOS реально відкрила. Один ключ 'pending' (не чергу) —
// найновіший клік перемагає.
const PUSH_ACTION_DB_NAME = 'budget-app-push-actions';
const PUSH_ACTION_STORE = 'pending';
// Rev 2.32.546 (MT-01 RESUME-TAP): показане сповіщення (лише останнє) — сторінка після повернення на екран звіряє його з центром сповіщень
// (якщо там його вже немає — на нього натиснули; iOS для згорнутого застосунку notificationclick не викликає). Лише дані маршруту, без тексту.
function writeShownPush(rec){
  return new Promise(function(resolve, reject){
    const openReq = indexedDB.open(PUSH_ACTION_DB_NAME, 1);
    openReq.onupgradeneeded = function(){
      if(!openReq.result.objectStoreNames.contains(PUSH_ACTION_STORE)) openReq.result.createObjectStore(PUSH_ACTION_STORE);
    };
    openReq.onsuccess = function(){
      const db = openReq.result;
      const tx = db.transaction(PUSH_ACTION_STORE, 'readwrite');
      tx.objectStore(PUSH_ACTION_STORE).put(rec, 'shown');
      tx.oncomplete = function(){ db.close(); resolve(); };
      tx.onerror = function(){ db.close(); reject(tx.error); };
    };
    openReq.onerror = function(){ reject(openReq.error); };
  });
}
function writePendingPushAction(action){
  return new Promise(function(resolve, reject){
    const openReq = indexedDB.open(PUSH_ACTION_DB_NAME, 1);
    openReq.onupgradeneeded = function(){
      if(!openReq.result.objectStoreNames.contains(PUSH_ACTION_STORE)) openReq.result.createObjectStore(PUSH_ACTION_STORE);
    };
    openReq.onsuccess = function(){
      const db = openReq.result;
      const tx = db.transaction(PUSH_ACTION_STORE, 'readwrite');
      tx.objectStore(PUSH_ACTION_STORE).put(action, 'pending');
      tx.objectStore(PUSH_ACTION_STORE).delete('shown'); // Rev 2.32.546 (RESUME-TAP): справжній дотик дійшов — здогад сторінки не потрібен
      tx.oncomplete = function(){ resolve(); };
      tx.onerror = function(){ reject(tx.error); };
    };
    openReq.onerror = function(){ reject(openReq.error); };
  });
}

self.addEventListener('notificationclick', function(event){
  event.notification.close();
  try{ const nd = event.notification.data || {}; event.waitUntil(diagRecord([{ ts: Date.now(), ev: 'click', type: diagStr(nd.type), tag: diagStr(event.notification.tag), push_id: diagStr(nd.push_id) }], false)); }catch(e){} // Rev 2.32.103: лише режим розробника; best-effort
  // Rev 2.32.30 (P): кожен клік отримує мітку часу _at — сторінка за нею відсікає дублі (message + IndexedDB + query) і відкидає застарілі дії; діагностика кліку (скільки вікон, результат focus) шлеться сторінці push-click-info.
  const notifData = Object.assign({}, event.notification.data || {});
  if(notifData.type) notifData._at = Date.now();
  // best-effort (приватний режим/квота IndexedDB — не критично, решта
  // (focus/openWindow) все одно має відпрацювати як і раніше).
  // Rev 2.32.532 (MT-01): збій запису команди більше не тихий — у журнал воркера (режим розробника) подія click-persist-fail з push_id і текстом помилки
  const persist = notifData.type ? writePendingPushAction(notifData).catch(function(err){ return diagRecord([{ ts: Date.now(), ev: 'click-persist-fail', type: diagStr(notifData.type), push_id: diagStr(notifData.push_id), error: diagStr(err && err.message ? err.message : String(err)) }], false); }) : Promise.resolve();

  event.waitUntil(
    persist.then(function(){
      // Rev 2.32.531 (MT-01): запобіжник — includeUncontrolled: вікно, яке ще не під контролем цього service worker (перший запуск після встановлення/оновлення), теж отримує push-action і фокус. Головне виправлення MT-01 — повторне читання IndexedDB на сторінці (pushResumeCheck)
      return self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function(clientsArr){
        // Rev 2.32.257 (PUSH-1): раніше фокусувалося ПЕРШЕ вікно зі списку, а якщо focus() відхилявся (згорнуте/застаріле вікно iOS) — нічого не відбувалося (ні переходу, ні нового вікна). Тепер: видимі вікна першими; дія надсилається КОЖНОМУ вікну (сторінка відсікає дублі за міткою _at); focus() пробується по черзі до першого успішного; якщо жодне не сфокусувалось — запасне openWindow з тим самим URL, що й для холодного старту. Ризик: за наявності кількох живих вікон дія надійде всім (дубль гаситься міткою). Альтернатива (лише перше вікно) лишала збій.
        const scope = (self.registration && self.registration.scope) || ''; // Rev 2.32.531 (рев'ю): з includeUncontrolled — лише вікна в області застосунку (на спільному домені *.github.io є інші сайти)
        const ordered = clientsArr.filter(function(c){ return 'focus' in c && (!scope || String(c.url || '').indexOf(scope) === 0); }).sort(function(x, y){ return (y.visibilityState === 'visible' ? 1 : 0) - (x.visibilityState === 'visible' ? 1 : 0); });
        if(ordered.length){
          if(notifData.type) ordered.forEach(function(c){ try{ c.postMessage({ type: 'push-action', action: notifData }); }catch(e){} });
          let idx = 0;
          const tryFocus = function(){
            if(idx >= ordered.length) return Promise.resolve(null);
            const c = ordered[idx++];
            return Promise.resolve().then(function(){ return c.focus(); }).then(function(){ return c; }, function(){ return tryFocus(); });
          };
          return tryFocus().then(function(done){
            if(notifData.type) try{ (done || ordered[0]).postMessage({ type: 'push-click-info', pushType: notifData.type, clients: clientsArr.length, focus: done ? 'ok' : 'fail' }); }catch(e){}
            if(done) return null;
            return openForPush(notifData); // жодне вікно не сфокусувалось
          });
        }
        return openForPush(notifData);
      });
    })
  );
});
function openForPush(notifData){
  let url = './';
  if(notifData.type){
    url = './index.html?pushAction=' + encodeURIComponent(notifData.type);
    if(notifData.installmentId) url += '&installmentId=' + encodeURIComponent(notifData.installmentId);
    if(Array.isArray(notifData.installmentIds) && notifData.installmentIds.length) url += '&installmentIds=' + encodeURIComponent(notifData.installmentIds.join(',')); // Rev 2.32.203 (PUSH-TAP): кілька ОЧ у нагадуванні
    if(notifData.bankId) url += '&bankId=' + encodeURIComponent(notifData.bankId); // Rev 2.32.443 (CARD-DUE): картка(и) зі сповіщення про платіж за карткою
    if(Array.isArray(notifData.bankIds) && notifData.bankIds.length) url += '&bankIds=' + encodeURIComponent(notifData.bankIds.join(','));
    if(notifData.target) url += '&target=' + encodeURIComponent(notifData.target);
    // Rev 2.32.163 (ACTOR-HL): записи зі сповіщення про дії іншого учасника для холодного старту. URL не розростається: коротка форма «e:id,id;i:id;d:id» лише коли вміщається (≤ 330 символів), інакше тільки pushId (клієнт читає ids із user_notifications). Повний notifData у IndexedDB і postMessage і так несе ids.
    if(notifData.ids && typeof notifData.ids === 'object'){
      const parts = [['e', 'expenses'], ['i', 'incomes'], ['d', 'debts']].filter(function(p){ return Array.isArray(notifData.ids[p[1]]) && notifData.ids[p[1]].length; }).map(function(p){ return p[0] + ':' + notifData.ids[p[1]].filter(function(x){ return typeof x === 'string'; }).join(','); });
      const compact = parts.join(';');
      if(compact && compact.length <= 330) url += '&ids=' + encodeURIComponent(compact);
    }
    if(notifData.push_id) url += '&pushId=' + encodeURIComponent(notifData.push_id);
    if(notifData.tag) url += '&tag=' + encodeURIComponent(notifData.tag); // Rev 2.32.161 (NOTIF-ROUTE): щоденне нагадування відрізняється від пачки й при холодному старті
    if(notifData.batch_ts) url += '&batchTs=' + encodeURIComponent(notifData.batch_ts); // Rev 2.32.95 (NOTIF-1 Rev 2): пачка Monobank для підсвітки при холодному старті
    if(notifData._at) url += '&at=' + encodeURIComponent(notifData._at); // Rev 2.23.31 (6D.200): куди веде зведення (journal/accounting/debts)
  }
  if(self.clients.openWindow) return self.clients.openWindow(url);
}

self.addEventListener('activate', function(event){
  event.waitUntil(
    caches.keys()
      .then(function(keys){
        return Promise.all(keys.filter(function(k){ return k !== CACHE_NAME && k !== VENDOR_CACHE; }).map(function(k){ return caches.delete(k); })); // Rev 2.32.453 (OFF-1): кеш бібліотек поточної версії лишається, старі budget-vendor-* видаляються
      })
      .then(function(){ return self.clients.claim(); })
      .then(function(r){ diagRecord([{ ts: Date.now(), ev: 'activate' }], false); return r; }) // не чекаємо: активація не залежить від діагностики
  );
});
// Rev 2.32.103 (NOTIF-3 Rev 2): події закриття сповіщення і зміни підписки: лише запис у журнал розробника (вимкнено: нічого не робить).
self.addEventListener('notificationclose', function(event){
  try{ const nd = event.notification.data || {}; event.waitUntil(diagRecord([{ ts: Date.now(), ev: 'closed', type: diagStr(nd.type), tag: diagStr(event.notification.tag), push_id: diagStr(nd.push_id) }], false)); }catch(e){}
});
self.addEventListener('pushsubscriptionchange', function(event){
  try{ event.waitUntil(diagRecord([{ ts: Date.now(), ev: 'subscription-change' }], false)); }catch(e){}
});

self.addEventListener('fetch', function(event){
  const req = event.request;
  if(req.method !== 'GET') return;

  // Rev 2.32.841 (BAR-LAB): сторінка-проба — повз воркер. Інакше навігаційна гілка нижче записала б її в кеш замість './index.html' (офлайн відкрилась би проба), а офлайн віддала б index.html замість проби.
  if(/\/dev\/bar-lab\.html(\?|$)/.test(req.url)) return;

  // Навігаційні запити (сам HTML): мережа-спочатку, щоб онлайн завжди
  // показувалась найсвіжіша ревізія (нове "Зберегти"/фічі підхоплюються
  // одразу після наступного відкриття), а офлайн — фолбек на кеш.
  if(req.mode === 'navigate'){
    event.respondWith(
      fetch(req)
        .then(function(res){
          // Rev 2.32.627 (SW-SAFE): у кеш лише успішна відповідь; 5xx/4xx онлайн (напр. 503 під час оновлення GitHub Pages) не замінює робочий index.html — показуємо кешовану копію, а без неї саму відповідь
          if(res && res.ok){
            const copy = res.clone();
            caches.open(CACHE_NAME).then(function(cache){ cache.put('./index.html', copy); });
            return res;
          }
          return caches.match('./index.html').then(function(cached){ return cached || res; });
        })
        .catch(function(){ return caches.match('./index.html'); })
    );
    return;
  }

  // Rev 2.32.453 (OFF-1): SheetJS — спершу окремий кеш бібліотек (переживає релізи застосунку), інакше мережа з записом у цей кеш.
  if(req.url.indexOf(self.location.origin + '/') === 0 && /\/vendor\/xlsx-[^/]+\.js(\?|$)/.test(req.url)){
    event.respondWith(
      caches.open(VENDOR_CACHE).then(function(vc){
        return vc.match(req, { ignoreSearch: true }).then(function(hit){
          return hit || fetch(req).then(function(res){ if(res && res.ok) vc.put(req, res.clone()); return res; });
        });
      })
    );
    return;
  }

  // Rev 2.32.333 (STRUCT-1): стилі окремим файлом (Rev 2.32.345: і скрипти js/*.js). Мережа-спочатку, як і сам HTML: раніше CSS їхав разом з index.html (навігація мережа-спочатку), тож нова ревізія завжди мала свої стилі; кеш-спочатку дав би новий HTML зі старим css/app.css до підтвердження оновлення. Офлайн (мережа не відповіла) — файл із кешу, куди він потрапляє при встановленні (APP_SHELL).
  if(req.url.indexOf(self.location.origin + '/') === 0 && /\/(css|js)\/[^/]+\.(css|js)(\?|$)/.test(req.url)){ // Rev 2.32.345 (STRUCT-2): і js/util-*.js — та сама стратегія, що й для стилів
    event.respondWith(
      fetch(req)
        .then(function(res){
          if(res && res.ok){ const copy = res.clone(); caches.open(CACHE_NAME).then(function(cache){ cache.put(req, copy); }); return res; }
          // Rev 2.32.347 (STRUCT-3a2): відповідь з помилкою (404/5xx, напр. під час оновлення GitHub Pages) не мусить ламати запуск: беремо копію з кешу; немає копії — віддаємо саму відповідь. Помилкові відповіді в кеш не пишемо.
          return caches.match(req, { ignoreSearch: true }).then(function(cached){ return cached || res; });
        })
        .catch(function(){ return caches.match(req, { ignoreSearch: true }); }) // Rev 2.32.334 (DS-1): у посиланнях мітка ?v=<версія>, а в кеші (APP_SHELL) файл без неї
    );
    return;
  }

  // Решта (іконки, маніфест, шрифти, xlsx.js з CDN): кеш-спочатку — рідко
  // змінюються, а офлайн-доступність важливіша за миттєву свіжість.
  event.respondWith(
    caches.match(req).then(function(cached){
      if(cached) return cached;
      return fetch(req)
        .then(function(res){
          if(res && res.ok && req.url.indexOf(self.location.origin) === 0){
            const copy = res.clone();
            caches.open(CACHE_NAME).then(function(cache){ cache.put(req, copy); });
          }
          return res;
        })
        .catch(function(){
          // Офлайн і немає в кеші (напр. Google Fonts/xlsx.js без інтернету
          // при першому візиті) — просто мовчки падає, це не критично для
          // основної дії "внести витрату".
        });
    })
  );
});
