// Жест шторок: свайп донизу за будь-яке місце шторки (Rev 2.32.448, SHEET-DRAG; раніше лише смужка й заголовок), закриття верхньої шторки за Esc
// Перенесено з index.html (Rev 2.32.370, DS-4a0), переписано в Rev 2.32.371 (DS-4a). Звичайний скрипт: підключається в index.html після розмітки шторок і перед основним скриптом; виконується під час завантаження.

// Rev 2.32.371 (DS-4a): жест закриття шторки за макетом analytics-ds.
// - Зона: смужка (.drawer-handle), заголовок (.drawer-head; у «Структури» .sf-title); вміст шторки жест не вмикає (прокрутка й поля незалежні).
// - Пороги з макета: зсув > 110 pt, або швидкість > 0,6 px/мс при зсуві > 30 pt (sheetSwipeDecision).
// - Зсув іде в CSS-змінну --sheet-drag (а не в інлайн transform): базове правило .drawer.open { transform: translateY(var(--sheet-drag, 0px)) }; правило клавіатури (html.kb-sheet .drawer.open, --sheet-lift) не чіпається, а під час клавіатури жест вимкнено.
// - Затемнення слабшає разом зі шторкою; нижче порога шторка пружно повертається (--ease-spring), «зменшити рух» — миттєво.
// - Закриття — через наявну функцію закриття шторки (SHEET_CLOSERS), без стилів напряму: валідація/сценарії закриття не обходяться.
// - Pointer events (touch, миша, перо); без дублювання touch+pointer. Захоплення вказівника лише після руху понад SHEET_SWIPE_SLOP, щоб звичайний дотик по «×» чи заголовку лишався кліком.
const SHEET_SWIPE_CLOSE_PX = 110;
const SHEET_SWIPE_FAST_PX = 30;
const SHEET_SWIPE_FAST_V = 0.6; // px/мс
const SHEET_SWIPE_SLOP = 6;
const SHEET_SWIPE_ZONE = '.drawer-handle, .drawer-head, .sf-title';
const SHEET_CLOSERS = {
  'pay-action-drawer': 'closePayAction', 'mono-detail-drawer': 'closeMonoDetail', 'notifications-drawer': 'closeNotificationsDrawer',
  'trash-detail-drawer': 'closeTrashDetail', 'checks-drawer': 'closeChecksDrawer', 'testing-drawer': 'closeTestingDrawer',
  'rec-report-drawer': 'closeRecReport', 'debug-record-drawer': 'closeDebugRecordDrawer', 'settings-drawer': 'closeSettings', 'whatsnew-drawer': 'closeWhatsNew',
  'profile-drawer': 'closeProfileLoginDrawer', 'struct-drawer': 'closeStructForm', 'card-debt-drawer': 'closeCardDebtEditor',
  'installment-drawer': 'closeInstallmentEditor', 'income-drawer': 'closeIncomeEditor', 'app-modal': 'closeAppModal', 'bal-sheet-debt': 'closeDebtSheet', 'bal-sheet-inst': 'closeInstSheet', 'bal-sheet-cats': 'closeCatsSheet'
};
// Чиста функція: dy — зсув униз (pt), dt — тривалість жесту (мс) → { close, vel (px/мс) }
function sheetSwipeDecision(dy, dt){
  const d = Math.max(0, Number(dy) || 0), v = d / Math.max(1, Number(dt) || 1);
  return { close: d > SHEET_SWIPE_CLOSE_PX || (d > SHEET_SWIPE_FAST_PX && v > SHEET_SWIPE_FAST_V), vel: v };
}
// Закрити шторку за id через її власну функцію закриття; true — функція знайдена й викликана
function closeSheetById(id){
  const name = SHEET_CLOSERS[id]; const fn = name && window[name];
  if(typeof fn !== 'function') return false;
  fn(); return true;
}
// Відкриті шторки/діалоги, від верхньої до нижньої: .app-modal над шторками (z 96 / 91); серед шторок — за z-index, при рівності пізніша в DOM
function openSheetsTopFirst(){
  const out = [];
  const m = document.getElementById('app-modal'); if(m && m.classList.contains('open')) out.push({ id: 'app-modal', z: 1000, i: 1e9 });
  Array.prototype.forEach.call(document.querySelectorAll('.drawer.open'), function(d, i){ out.push({ id: d.id, z: Number(getComputedStyle(d).zIndex) || 91, i: i }); });
  out.sort(function(a, b){ return (b.z - a.z) || (b.i - a.i); });
  return out.map(function(o){ return o.id; });
}
// Esc: закриває лише верхню шторку чи діалог (раніше — усі разом, а п'ять шторок не закривав зовсім); false — відкритих немає
function closeTopSheet(){
  const ids = openSheetsTopFirst();
  for(let k = 0; k < ids.length; k++){ if(requestCloseSheet(ids[k], 'esc')) return true; } // Rev 2.32.376 (DS-4c): Esc теж через підтвердження для змінених форм
  return false;
}
// Rev 2.32.376 (DS-4c): підтвердження «Скасувати зміни?» при закритті зміненої форми. Один шлях для свайпу, затемнення, Esc і «Закрити»/«×»: requestCloseSheet(id, via).
// Збереження кнопкою викликає власні функції закриття напряму (без діалогу). Не змінена форма закривається мовчки, як раніше. Форма входу (profile-drawer) і довідкові шторки не охоплені.
// Ознака «змінено» — наявна saveFormChanged: порівняння з початковим станом без forceChange (відсутній запис за місяць не робить форму «зміненою» до першої правки).
const SHEET_DISCARD_FORMS = { 'card-debt-drawer': 'card', 'installment-drawer': 'inst', 'income-drawer': 'income', 'struct-drawer': 'struct', 'mono-detail-drawer': 'mono', 'debug-record-drawer': 'debug' };
function sheetIsDirty(id){
  const kind = SHEET_DISCARD_FORMS[id]; if(!kind) return false;
  const d = document.getElementById(id); if(!d || !d.classList.contains('open')) return false;
  try{
    if(kind === 'card' || kind === 'inst' || kind === 'income'){ const s = saveGateSnaps[kind]; return !!s && saveFormChanged(s.fields, readSaveGateFields(kind), false); }
    if(kind === 'struct') return !!(structForm && structForm.snap && structForm.read && saveFormChanged(structForm.snap, structForm.read(), false));
    if(kind === 'mono'){ if(!monoDetailSnap) return false; const cur = monoDetailFieldsNow(); return Object.keys(cur).some(function(k){ return cur[k] !== monoDetailSnap[k]; }); }
    if(kind === 'debug'){ const f = document.getElementById('debug-record-form'); if(!f || f.classList.contains('hidden')) return false; const el = document.getElementById('debug-record-scenario'); return !!el && el.value.trim() !== debugRecordSnap; }
  }catch(e){}
  return false;
}
function sheetDiscardRec(id, via, choice){ try{ if(typeof pushDebugEvent === 'function') pushDebugEvent({ type: 'sheet-discard', drawerId: id, via: via, choice: choice }); }catch(e){} }
// Клавіатура закривається штатно (blur → наявний конвеєр kb-*), діалог — коли лист опустився (без стрибка шторки). Стеля очікування 800 мс.
function sheetWhenKeyboardSettled(drawer, cb){
  const R = document.documentElement;
  const busy = function(){ return R.classList.contains('kb-sheet') || R.classList.contains('kb-sheet-closing') || document.body.classList.contains('kb-open'); };
  const a = document.activeElement;
  if(a && drawer.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)){ try{ a.blur(); }catch(e){} }
  if(!busy()){ cb(); return; }
  const t0 = performance.now();
  (function wait(){ if(!busy() || performance.now() - t0 > 800){ cb(); return; } setTimeout(wait, 40); })();
}
// Єдина точка закриття за дією користувача. true — подію оброблено (закрито або показано діалог); false — шторки з таким id нема
function requestCloseSheet(id, via){
  if(sheetIsDirty(id)){
    const drawer = document.getElementById(id);
    if(!document.getElementById('app-modal').classList.contains('open')) sheetWhenKeyboardSettled(drawer, function(){ if(sheetIsDirty(id)) showSheetDiscardConfirm(id, via); });
    return true;
  }
  return closeSheetById(id);
}
// Діалог app-modal (не системний confirm): «Продовжити редагування» — основна, «Скасувати зміни» — червона. Фон, Esc і закриття діалогу = «Продовжити».
function showSheetDiscardConfirm(id, via, after){ // Rev 2.32.832: after — що зробити після «Скасувати зміни»
  const drawer = document.getElementById(id);
  const text = document.getElementById('app-modal-text'); text.textContent = '';
  const title = document.createElement('div'); title.style.fontWeight = '700'; title.style.marginBottom = '6px'; title.id = 'app-modal-heading'; title.textContent = 'Скасувати зміни?';
  const body = document.createElement('div'); body.textContent = 'Внесені зміни не буде збережено.';
  text.appendChild(title); text.appendChild(body);
  const modal = document.getElementById('app-modal'); modal.setAttribute('aria-labelledby', 'app-modal-heading'); // VoiceOver читає заголовок
  const cancelBtn = document.getElementById('app-modal-cancel-btn'), confirmBtn = document.getElementById('app-modal-confirm-btn');
  cancelBtn.classList.remove('secondary'); cancelBtn.textContent = 'Продовжити редагування';
  confirmBtn.textContent = 'Скасувати зміни'; confirmBtn.className = 'submit-btn danger-outline';
  const field = drawer ? drawer.querySelector('input:not([type=hidden]), textarea, select') : null;
  confirmBtn.onclick = function(){
    sheetDiscardRec(id, via, 'discard');
    modal.removeAttribute('aria-labelledby');
    dropSheetFocusReturn(); // Rev 2.32.726: ДО closeAppModal() — він викликає restoreFocus()
    closeAppModal();
    closeSheetById(id);
    if(after) after();
  };
  appModalPurgeStyled = true;
  presentAppModal();
  lastFocusedBeforeDialog = field || drawer || lastFocusedBeforeDialog;
  sheetDiscardRec(id, via, 'ask');
  sheetDiscardWatch(modal, id, via);
}
// Закриття діалогу будь-яким іншим шляхом (Esc, фон, «Продовжити») = «Продовжити редагування»; фіксуємо вибір один раз
function sheetDiscardWatch(modal, id, via){
  let done = false;
  const fin = function(){ if(done) return; done = true; obs.disconnect(); modal.removeAttribute('aria-labelledby'); if(!(document.getElementById(id) && document.getElementById(id).classList.contains('open')) ) return; sheetDiscardRec(id, via, 'continue'); };
  const obs = new MutationObserver(function(){ if(!modal.classList.contains('open')) fin(); });
  obs.observe(modal, { attributes: true, attributeFilter: ['class'] });
}
function sheetSwipeRec(ev){ try{ if(typeof pushDebugEvent === 'function') pushDebugEvent(Object.assign({ type: 'sheet-swipe' }, ev)); }catch(e){} }
// Чому жест зараз вимкнено: '' — можна; 'kb' (клавіатура), 'desktop' (бічна панель ≥ 1280)
function sheetSwipeBlockedWhy(drawer){
  if(document.documentElement.classList.contains('kb-sheet') || document.body.classList.contains('kb-open')) return 'kb';
  const a = document.activeElement; if(a && drawer.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return 'kb';
  try{ if(window.matchMedia && window.matchMedia('(min-width:1280px)').matches) return 'desktop'; }catch(e){}
  return '';
}
// Rev 2.32.448 (SHEET-DRAG): жест закриття за будь-яке місце шторки, а не лише за смужку й заголовок (як у шторках iOS). Рішення власника (29.11): тягнути за будь-яке місце, крім полів вводу; шторка входу (profile-drawer) — лише смужка й заголовок (там нема «Скасувати зміни?», свайп стер би пароль); діалоги (app-modal) без жесту (це не .drawer).
// Старт: вміст і всі прокручувані предки до .drawer угорі (scrollTop <= 0) у момент дотику, нема горизонтальної прокрутки під пальцем; перші SHEET_SWIPE_SLOP pt руху йдуть униз і |dy| > |dx|, інакше це звичайна прокрутка. Жест може починатись із кнопок, посилань, підписів і рядків (після захоплення клік, що прийде після відпускання, гаситься одноразовим обробником у фазі перехоплення), крім полів вводу (SHEET_SWIPE_EXCLUDE). Пороги, пружина, requestCloseSheet і sheetSwipeBlockedWhy без змін.
// Дотик: смужка й заголовок лишаються на pointer events (DS-4a, не чіпали); решта вмісту — touch events (touchmove passive:false з preventDefault лише після підтвердження напрямку): на iOS для прокручуваної .drawer pointer events скасовуються (pointercancel) на початку вертикального руху. Миша й перо — pointer events скрізь.
const SHEET_SWIPE_EXCLUDE = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [data-no-sheet-drag]';
const SHEET_SWIPE_HEADER_ONLY = { 'profile-drawer': true };
// Чиста: чи можна починати жест від target усередині drawer. headerZone — старт у смужці/заголовку (для них умова «угорі» не застосовується, як і раніше).
function sheetSwipeStartAllowed(drawer, target, headerZone){
  if(!target || !target.closest || !drawer.contains(target)) return false;
  if(target.closest(SHEET_SWIPE_EXCLUDE)) return false;
  if(SHEET_SWIPE_HEADER_ONLY[drawer.id] && !headerZone) return false;
  if(headerZone) return true;
  for(let el = target; el; el = el.parentNode){
    if(el.nodeType === 1){
      const cs = getComputedStyle(el);
      if(/(auto|scroll)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 1 && el !== drawer) return false; // горизонтальна прокрутка під пальцем
      if(/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1 && el.scrollTop > 0) return false; // вміст прокручений: це прокрутка, не закриття
    }
    if(el === drawer) break;
  }
  return true;
}
(function initDrawerSwipeToDismiss(){
  document.querySelectorAll('.drawer').forEach(function(drawer){
    const backdrop = (drawer.previousElementSibling && drawer.previousElementSibling.classList.contains('drawer-backdrop')) ? drawer.previousElementSibling : null;
    let st = null; // { src: 'pointer'|'touch', id, x0, y0, t0, dy, dragging, why, noted }
    function setDrag(dy){
      drawer.style.setProperty('--sheet-drag', dy + 'px');
      if(backdrop) backdrop.style.opacity = String(Math.max(0, 1 - dy / 400));
    }
    function clearDrag(){
      drawer.style.removeProperty('--sheet-drag');
      if(backdrop) backdrop.style.opacity = '';
    }
    // Після захопленого жесту клік (на кнопці, рядку), що прийде після відпускання, гасимо: потягнутий рядок не відкривається. Обробник одноразовий, лише на цій шторці, знімається за 450 мс.
    function swallowNextClick(){
      let tm = null; // Rev 2.32.448 (SHEET-DRAG, рев'ю): 300 мс — клік після touchend/mouseup приходить одразу; довше гасити не треба
      const h = function(ev){ ev.preventDefault(); ev.stopPropagation(); cleanup(); };
      const cleanup = function(){ drawer.removeEventListener('click', h, true); if(tm) clearTimeout(tm); };
      drawer.addEventListener('click', h, true);
      tm = setTimeout(cleanup, 300);
    }
    function beginDrag(){ st.dragging = true; drawer.style.transition = 'none'; } // зсув і швидкість рахуємо від моменту дотику, як у макеті
    drawer.addEventListener('pointerdown', function(e){
      if(!drawer.classList.contains('open') || e.button > 0) return;
      const t = e.target; if(!t || !t.closest) return;
      const zone = t.closest(SHEET_SWIPE_ZONE), headerZone = !!(zone && drawer.contains(zone));
      if(e.pointerType !== 'mouse' && !headerZone) return; // вміст: миша — pointer-шлях; дотик і перо (Apple Pencil дає touch-події) — touch-шлях нижче
      if(!sheetSwipeStartAllowed(drawer, t, headerZone)) return;
      st = { src: 'pointer', id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: performance.now(), dy: 0, dragging: false, why: sheetSwipeBlockedWhy(drawer), noted: false };
    });
    drawer.addEventListener('pointermove', function(e){
      if(!st || st.src !== 'pointer' || e.pointerId !== st.id) return;
      const dy = Math.max(0, e.clientY - st.y0), dx = e.clientX - st.x0;
      if(!st.dragging){
        if(Math.abs(e.clientY - st.y0) < SHEET_SWIPE_SLOP && Math.abs(dx) < SHEET_SWIPE_SLOP) return;
        if(st.why){ if(!st.noted){ st.noted = true; sheetSwipeRec({ drawerId: drawer.id, delta: Math.round(dy), closed: false, why: st.why }); } return; } // вимкнено: нічого не рухаємо
        if(e.clientY < st.y0 || Math.abs(dx) >= Math.abs(e.clientY - st.y0)){ st = null; return; } // рух угору чи вбік — не наш жест
        beginDrag();
        try{ if(drawer.setPointerCapture) drawer.setPointerCapture(e.pointerId); }catch(err){}
        return;
      }
      st.dy = dy; setDrag(dy);
    });
    function end(e){
      if(!st) return;
      if(e && e.pointerId !== undefined && st.src === 'pointer' && e.pointerId !== st.id) return;
      const s = st; st = null;
      if(!s.dragging) return;
      const cancelled = !!e && (e.type === 'pointercancel' || e.type === 'touchcancel');
      if(!cancelled) swallowNextClick(); // після скасування (pointercancel/touchcancel, другий палець) клік не приходить: легітимний тап не гасимо
      const dec = sheetSwipeDecision(s.dy, performance.now() - s.t0);
      const reduced = (typeof motionReduced === 'function') && motionReduced();
      const askDiscard = dec.close && e && !cancelled && sheetIsDirty(drawer.id); // Rev 2.32.376 (DS-4c): змінена форма — пружне повернення, потім діалог
      if(askDiscard) dec.close = false;
      if(cancelled){ dec.close = false; }
      sheetSwipeRec({ drawerId: drawer.id, delta: Math.round(s.dy), vel: Math.round(dec.vel * 1000), closed: !!dec.close, why: askDiscard ? 'dirty' : '', src: s.src });
      if(dec.close){
        drawer.style.transition = ''; // закриття рухає наявний перехід .drawer від поточного положення до низу
        if(!closeSheetById(drawer.id)){ // запасний шлях: «×» шторки
          const btn = drawer.querySelector('.drawer-close'); if(btn) btn.click();
        }
        clearDrag();
      } else {
        drawer.style.transition = reduced ? 'none' : 'transform var(--t-m) var(--ease-spring)';
        clearDrag();
        setTimeout(function(){ drawer.style.transition = ''; }, reduced ? 0 : 380);
        if(askDiscard) setTimeout(function(){ requestCloseSheet(drawer.id, 'swipe'); }, reduced ? 0 : 330);
      }
    }
    drawer.addEventListener('pointerup', end);
    drawer.addEventListener('pointercancel', end);
    // Rev 2.32.377 (DS-4a2): лише власна втрата захоплення шторкою. На iOS дотик неявно захоплюється елементом під пальцем (смужкою/заголовком); коли наш setPointerCapture змінює власника, браузер шле lostpointercapture на елемент, що втратив захоплення: це не кінець жесту.
    drawer.addEventListener('lostpointercapture', function(e){ if(e.target !== drawer) return; if(st && st.src === 'pointer' && st.dragging && e.pointerId === st.id) end(e); });
    // Touch-шлях для вмісту (див. шапку блока): touchstart пасивний, touchmove — не пасивний (preventDefault лише коли жест підтверджено й захоплено).
    drawer.addEventListener('touchstart', function(e){
      if(!drawer.classList.contains('open') || !e.touches || e.touches.length !== 1){
        if(st && st.src === 'touch'){ if(st.dragging) end({ type: 'touchcancel' }); else st = null; } // другий палець під час захопленого жесту: завершуємо як скасований (пружне повернення), а не лишаємо шторку зсунутою
        return;
      }
      const t = e.target; if(!t || !t.closest) return;
      const zone = t.closest(SHEET_SWIPE_ZONE); if(zone && drawer.contains(zone)) return; // смужка й заголовок — pointer-шлях
      if(!sheetSwipeStartAllowed(drawer, t, false)) return;
      const p = e.touches[0];
      st = { src: 'touch', id: p.identifier, x0: p.clientX, y0: p.clientY, t0: performance.now(), dy: 0, dragging: false, why: sheetSwipeBlockedWhy(drawer), noted: false };
    }, { passive: true });
    drawer.addEventListener('touchmove', function(e){
      if(!st || st.src !== 'touch') return;
      const p = Array.prototype.filter.call(e.touches || [], function(x){ return x.identifier === st.id; })[0]; if(!p) return;
      const dyRaw = p.clientY - st.y0, dx = p.clientX - st.x0, dy = Math.max(0, dyRaw);
      if(!st.dragging){
        if(Math.abs(dyRaw) < SHEET_SWIPE_SLOP && Math.abs(dx) < SHEET_SWIPE_SLOP) return;
        if(st.why){ if(!st.noted){ st.noted = true; sheetSwipeRec({ drawerId: drawer.id, delta: Math.round(dy), closed: false, why: st.why, src: 'touch' }); } st = null; return; }
        if(dyRaw <= 0 || Math.abs(dx) >= Math.abs(dyRaw)){ st = null; return; } // угору чи вбік — звичайна прокрутка/горизонталь
        beginDrag();
      }
      if(e.cancelable) e.preventDefault(); // жест підтверджено: нативну прокрутку/відскок не віддаємо
      st.dy = dy; setDrag(dy);
    }, { passive: false });
    drawer.addEventListener('touchend', function(e){ if(st && st.src === 'touch') end(e); }, { passive: true });
    drawer.addEventListener('touchcancel', function(e){ if(st && st.src === 'touch') end(e); }, { passive: true });
  });
})();
// Rev 2.32.429 (NAV-STATE п.1): кожна детальна шторка (.drawer) щоразу відкривається з початку вмісту (прокручування 0), форми з чернеткою теж (чернетка лишається: чіпається лише scrollTop). Одне місце замість правок у кожній функції відкриття: спостерігач за класом `open`; його колбек іде мікрозавданням після синхронного коду відкривача й ДО першого кадру, тож шторка з'являється вже з нуля, а анімація появи (перехід CSS) стартує від поточного стану. Клавіатурний модуль і клавіатурна частина .drawer не чіпаються: лише присвоєння scrollTop при переході закрита → відкрита (повторні перемальовування відкритої шторки, що відновлюють прокручування, клас не змінюють). Ризик: відкривач, який навмисно прокручує шторку під час відкриття, програє — таких немає (перевірено пошуком scrollTop у відкривачах; WebKit-тест на кожну шторку).
function sheetScrollResetOnOpen(drawer){ try{ if(drawer.scrollTop) drawer.scrollTop = 0; }catch(e){} }
(function(){
  if(typeof MutationObserver !== 'function') return;
  const obs = new MutationObserver(function(list){
    list.forEach(function(m){
      const d = m.target;
      const was = (m.oldValue || '').split(/\s+/).indexOf('open') !== -1;
      if(!was && d.classList && d.classList.contains('open')) sheetScrollResetOnOpen(d);
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll('.drawer'), function(d){ obs.observe(d, { attributes: true, attributeFilter: ['class'], attributeOldValue: true }); });
})();
(window.__MT_FILES = window.__MT_FILES || []).push('sheets.js');
