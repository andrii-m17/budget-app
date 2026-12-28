// Rev 2.14.0 — допоміжний модуль для тестів фінансової логіки.
//
// index.html — не ES-модуль (весь код у звичайних <script> тегах, змінні й
// функції спільні через глобальну область), тому напряму зробити
// `require('../index.html')` не можна — та й не варто: файл виконує DOM-
// ініціалізацію (event listeners, localStorage, рендер) одразу при завантаженні,
// а ми хочемо перевіряти ЛИШЕ чисті розрахункові функції без браузера.
//
// Рішення: витягуємо джерело потрібної function-декларації прямо з index.html
// (пошук збалансованих фігурних дужок від "function ім'я(" до кінця тіла) і
// виконуємо цей рядок коду в ізольованому vm.context, куди самі підставляємо
// лише ті глобальні змінні/функції, від яких конкретна функція залежить
// (напр. масив `debts`, хелпер `isHiddenForMonth`). Це і є "викликати
// ізольовано" для функцій, що технічно лишаються частиною монолітного файлу —
// без рефакторингу самого застосунку.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SOURCE_PATH = path.join(__dirname, '..', 'index.html');
// Rev 2.32.345 (STRUCT-2): допоміжні функції винесено в js/util-*.js (звичайні скрипти, підключені перед основним <script>); SOURCE = їхній вміст у порядку підключення + index.html, тож extractFunctionSource/extractConstSource знаходять функції незалежно від файлу.
const INDEX_TEXT = fs.readFileSync(SOURCE_PATH, 'utf8');
const UTIL_FILES = Array.from(INDEX_TEXT.matchAll(/<script src="\.\/(js\/[a-z0-9-]+\.js)(?:\?v=[^"]*)?"><\/script>/g)).map(m => m[1]);
const SOURCE = UTIL_FILES.map(f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')).join('\n') + '\n' + INDEX_TEXT;

// Повертає вихідний код однієї function-декларації (з тілом) за назвою.
// Rev #28.B — тепер розпізнає й `async function NAME(...)`: без цього
// маркер `function NAME(` знаходив старт ПІСЛЯ ключового слова `async `,
// і вирізаний фрагмент (function-тіло з `await` усередині, але без самого
// `async`) падав у vm.runInContext з "await is only valid in async
// functions" — перший async-код серед extract-тестів (idbAdapter*/
// migrateLocalStorageToIndexedDb, Stage B).
function extractFunctionSource(fnName){
  const marker = `function ${fnName}(`;
  let start = SOURCE.indexOf(marker);
  if(start === -1){
    throw new Error(`extractFunctionSource: функцію "${fnName}" не знайдено в index.html — можливо, її перейменували/видалили. Онови tests/.`);
  }
  const asyncPrefix = 'async ';
  if(SOURCE.slice(Math.max(0, start - asyncPrefix.length), start) === asyncPrefix){
    start -= asyncPrefix.length;
  }
  const braceOpen = SOURCE.indexOf('{', start);
  let depth = 0;
  let i = braceOpen;
  for(; i < SOURCE.length; i++){
    if(SOURCE[i] === '{') depth++;
    else if(SOURCE[i] === '}'){
      depth--;
      if(depth === 0){ i++; break; }
    }
  }
  if(depth !== 0){
    throw new Error(`extractFunctionSource: не вдалось знайти кінець тіла функції "${fnName}" (незбалансовані дужки).`);
  }
  return SOURCE.slice(start, i);
}

// Повертає вихідний код однієї top-level `const ІМ'Я = ...;` декларації
// (напр. UA_MONTHS) — на відміну від функцій, тут кінцем служить перший
// top-level ";", а не збалансована фігурна дужка, тому рахуємо глибину
// [](){} разом і ігноруємо ";" усередині рядкових літералів.
function extractConstSource(constName){
  const marker = `const ${constName} = `;
  const start = SOURCE.indexOf(marker);
  if(start === -1){
    throw new Error(`extractConstSource: константу "${constName}" не знайдено в index.html — можливо, її перейменували/видалили. Онови tests/.`);
  }
  let depth = 0;
  let i = start;
  let quote = null;
  for(; i < SOURCE.length; i++){
    const ch = SOURCE[i];
    if(quote){
      if(ch === '\\') { i++; continue; }
      if(ch === quote) quote = null;
      continue;
    }
    if(ch === '"' || ch === "'" || ch === '`'){ quote = ch; continue; }
    if(ch === '[' || ch === '(' || ch === '{') depth++;
    else if(ch === ']' || ch === ')' || ch === '}') depth--;
    else if(ch === ';' && depth === 0){ i++; break; }
  }
  return SOURCE.slice(start, i);
}

// Витягує кілька функцій/констант і виконує їх у одному vm.context разом із
// наданими глобальними змінними-заглушками (напр. { debts: [...] }).
// Повертає той самий context — виклик context.fnName(...) викликає РЕАЛЬНИЙ
// код з index.html. Ім'я з великої літери й ВСІМА ВЕЛИКИМИ (напр. UA_MONTHS)
// трактується як const-декларація, інакше — як function-декларація.
function buildSandbox(globals, names){
  const context = vm.createContext(Object.assign({ window: { crypto: require('node:crypto').webcrypto } }, globals)); // Rev 2.32.242: generateUUID() у sandbox
  // Rev 2.32.75 (K3): push-функції питають isCloudWriteReady()/isWriteBlocked(); у тестах за замовчуванням запис дозволений
  // (тест може передати власні версії в globals).
  vm.runInContext("if(typeof isWriteBlocked === 'undefined') var isWriteBlocked = function(){ return false; };"
    + "if(typeof blockedByReadOnly === 'undefined') var blockedByReadOnly = function(){ return false; };"
    + "if(typeof READONLY_USER_HINT === 'undefined') this.READONLY_USER_HINT = 'x';" // OPS-1: не var — інакше const READONLY_USER_HINT з index.html дає SyntaxError «already declared» у Node 22 (CI)
    + "if(typeof recErr === 'undefined') var recErr = function(){};"
    + "if(typeof kbKeep === 'undefined') var kbKeep = null;"
    + "if(typeof kbKeepAcceptUntil === 'undefined') var kbKeepAcceptUntil = 0;"
    + "if(typeof kbKeepGrow === 'undefined') var kbKeepGrow = null;"
    + "if(typeof kbBlurSnap === 'undefined') var kbBlurSnap = null;" // Rev 2.32.438 (KB-RESUME-7)
    + "if(typeof kbKeepShieldOff === 'undefined') var kbKeepShieldOff = function(){};" // Rev 2.32.437 (KB-RESUME-6)
    + "if(typeof kbKeepGrowClear === 'undefined') var kbKeepGrowClear = function(){};" // Rev 2.32.436 (KB-RESUME-5) // Rev 2.32.435 (KB-RESUME-4): стан «піднята шторка» живе в модулі клавіатури; у тестах за замовчуванням відсутній
    + "if(typeof kbResumeVariant === 'undefined') var kbResumeVariant = function(){ return 'control'; };" // ERR-1a: слід помилок у самописці; у тестах за замовчуванням порожня (тест може передати власну)
    + "if(typeof isCloudWriteReady === 'undefined') var isCloudWriteReady = function(){ return !isWriteBlocked() && (typeof isCloudSessionReady === 'function' ? isCloudSessionReady() : false); };", context);
  // Rev 2.32.192 (SHADOW-REV): тіньові помічники обліку версій викликаються з push/save-функцій; додаємо їх у кожен sandbox автоматично (тести не мусять перелічувати їх у NAMES).
  const SHADOW = ['ochRowPay', 'monoDupHit', 'ochKeyOf', 'ochByKey', 'expLinkKey', 'OCH_LINK_NAMES', 'OCH_GONE_OK', 'installmentLinkOptionsHtml', 'ochClosedInMonth', 'ochPayCaption', 'textFoldKey', 'formatTrashDateYear', 'avatarLetter', 'bankKeyText', 'ochScheduleMonthKeys', 'ochFirstDueMonth', 'ochStartMonth', 'ochFirstMonth', 'ochGraphStart', 'ochChainStart', 'draftDateRestore', 'ochBeforeStartText', 'OCH_EDIT_START_OK', 'ochLastDue', 'ochRowDue', 'ochNextDueOf', 'dateYearOk', 'excelDateToISORaw', 'recentJournalMonth', 'taxIdOf', 'journalResolveFilter', 'journalFilterOptions', 'journalApplyTaxFilter', 'listNum', 'SUGGEST_UNDO_WINDOW_MS', 'suggestUndoPick', 'recordGroupsOf', 'recordGroupHtml', 'writeJournalGroups', 'journalFlushChunks', 'journalSigOf', 'NOTIF_SET_SEQ', 'NOTIF_SET_STATE', 'notifSettingBegin', 'notifSettingIsLatest', 'notifSettingsRevertKeys', 'notifSettingsAfterLoadFail', 'notifStateLabel', 'themeOnStorage', 'pushToastRecordsVisible', 'notifGoneText', 'LS_KEY_NOTIF_READALL', 'notifReadAllMark', 'notifReadAllResume', 'NOTIF_LOCAL', 'notifOverlayRows', 'notifNavStale', 'notifMaxCreated', 'LOGIN_STATE', 'loginFieldsKey', 'loginSetBusy', 'swNotifyChange', 'listPurgedSet', 'watchAuthResponse', 'cloudRecoverSoon', 'cloudRecoverSession', 'CLOUD_RECOVER', 'watchPurgedResponse', 'PURGED_REJECT', 'purgedRejectCount', 'ADD_ATTEMPT', 'listKnownNote', 'listTime', 'listMergeStored', 'listReadStored', 'listPersist', 'LIST_KNOWN_IDS', 'LIST_TAB_ID', 'draftTabId', 'draftTabKey', 'draftTabKeys', 'readExpenseDraftRaw', 'writeExpenseDraftRaw', 'kyivParts', 'kyivView', 'PAY_MONTHS_LOC', 'ochStartShiftImpact', 'installmentPaymentsLeft', 'installmentChainCalc', 'installmentTypicalPay', 'ochOpeningBalance', 'ochPlannedPaymentsBefore', 'ochMonthIndex', 'installmentStandardPayment', 'ppNextMonth', 'ppAddDays', 'ppClampDate', 'ppDaysInMonth', 'ppPad', 'ochAllocate', 'ppDayDiff', 'ochAfterEnd', 'ochCapAmount', 'ochTarget', 'ochCapList', 'ochMissed', 'ochMissedText', 'payStackGoBack', 'ochStackModel', 'ochStackDate', 'ochMissed', 'installmentPaidOffState', 'ochIsClosed', 'ochCloseState', 'ochMonoOpDate', 'ochMonoMatch', 'monoDupFind', 'monoDupAsk', 'monoRowById', 'MONO_COLS', 'ppPrevMonth', 'ochResidual', 'OCH_DUP_OK', 'addRetryId', 'ochExpenseIsMine', 'ochPaidForMonth', 'incSaveSnapshot', 'visibleName', 'nameUniqKey', 'dictWordTaken', 'toastHasAction', 'expenseEnterSaves', 'draftDateOnlyKeep', 'catIsActiveByName', 'catPairFix', 'entIdOf', 'catById', 'subById', 'stampFormCatIds', 'markManualNone', 'catLocked', 'dictWordCh', 'dictMatch', 'PUSH_CHAINS', 'pushSerialMany', 'pushSerial', 'pushExpensesBatchCore', 'pushIncomesBatchCore', 'pushDebtsBatchCore', /* Rev 2.32.585 (PUSH-SERIAL) */ 'sanitizeBackupAmounts', 'RESTORE_AMOUNT_REJECTS', 'AMOUNT_MAX', 'AMOUNT_ERRORS', 'normalizeAmount', 'expSetInstallmentLink', /* Rev 2.32.582 (AMOUNT-GATE): restore*FromBackup проганяють суми через normalizeAmount */ 'SELF_ECHO_TTL_MS', 'SELF_ECHO', 'utcMicros', 'selfEchoEvent', 'selfPullSkip', 'selfEchoBegin', 'expRetFull', 'rowRetFull', 'incApplyPushedRow', 'debApplyPushedRow', 'selfEchoFinish', 'selfEchoCheck', 'expApplyPushedRow', 'expSnapFromRow', // Rev 2.32.300 (NET-1)
    'shadowNormalize', 'shadowNormalizeLazy', 'shadowNormalizeList', 'shadowNormalizeMap', 'shadowNormalizeAll', 'shadowSnap', 'shadowSetServer', 'shadowAfterPush', 'shadowRet', 'shadowServerAt', 'shadowServerDeleted', 'shadowAdoptDeleted', 'shadowDirtyNew', 'shadowDirtyOld', 'shadowDiffCounts', 'shadowDiffReport',
    // Rev 2.32.193 (MERGE-EXP): злиття витрат і журнал конфліктів; push/pull витрат викликають їх завжди
    'recordKey', 'EXP_MERGE_FIELDS', 'EXP_ROW_COLS', 'CONFLICT_TTL_MS', 'LS_KEY_CONFLICTS', 'CONFLICT_FIELD_ACC',
    'renderAfterSync', 'keyboardFieldActive', 'flushRenderAfterSync', 'MONO_NAV_EARLY_MS', 'PUSH_HIGHLIGHT_MS', 'pushHighlightStart', 'pushHighlightStop', 'expFieldVal', 'expSnap', 'expSnapFromRow', 'expLinkedNameForRow', 'expMigrateBase', 'pushExpenseCas', 'INC_MERGE_FIELDS', 'INC_ROW_COLS', 'DEBT_MERGE_FIELDS', 'DEBT_ROW_COLS', 'mdFieldVal', 'mdSnap', 'mdFieldEq', 'mdMerge', 'mdSetFromSnap', 'mdMergeServerRow', 'mdMigrateBase', 'mdPushCas', 'mdPullDirty', 'mdIsEcho', 'mdBatchCas', 'mdRecordConflicts', 'MERGE_DOMAINS', 'pushIncomeRecordPilotCore', 'pushDebtRecordPilotCore',
    'conflictLoad', 'conflictPrune', 'conflictSave', 'conflictOpenCount', 'conflictValueText', 'conflictActor', 'conflictVerb', 'conflictModel', 'conflictDoneModel', 'wordAdoptLive', 'mdRid', 'accSetField', 'ACC_NULLABLE_FIELDS', 'taxCasEligible', 'UUID_FORMAT_RE', 'restoreApplyAsEdit', 'kbIsIphone', 'kbgDeviceClass', 'kbgR', 'kbgSnapshot', 'restoreDropServerKnown', 'restoreCountWord', 'restoreNotSaved', 'RESTORE_DOMAIN_LABELS', 'restoreNotSavedText', 'AB_BEFORE_DAYS', 'AB_MAX_BYTES', 'AB_MONTHS', 'abDayMonth', 'abDateText', 'abExpiryText', 'abExpired', 'abCurrent', 'abBeforeRestore', 'HIDDEN_ORPHAN_CLEAN_KEY', 'HIDDEN_ORPHAN_CLEAN_REV', 'cleanupOrphanHiddenOnce', 'restoreStripServerState', 'restoreNoteConflicts', 'cascadeTaxonomyRename', 'subPrioKey', 'subPriorityOf', 'baselineCensusRows', 'setSelectOptionsIfChanged', 'setTextIfChanged', 'setAttrIfChanged', 'setJournalListHtml', 'markNotifRowsRead', 'notifIdSet', 'notifRowsForPush', 'markPushNotificationsRead', 'mdWhere', 'hiddenDecisionParts', 'hiddenTargetOf', 'NOTIF_TRASH_SVG', 'conflictValueForConfirm', 'conflictClearDone', 'conflictProcessedCount', 'SYNC_SLOT_SYNCING_MS', 'SYNC_SLOT_PENDING_MS', 'SYNC_SLOT_FADE_MS', 'SYNC_MIN_SYNCING_MS', 'SYNC_RESULT_MS', 'CLOUD_ICON_D', 'SYNC_SLOT_CLOUD_D', 'SYNC_SLOT_BANG', 'SYNC_SLOT_SVG', 'SYNC_SLOT_LABEL', 'expSyncEntry', 'expSyncClear', 'expSyncSlots', 'expSyncPaint', 'expSyncSet', 'expSyncDone', 'expRowBlink', 'expRowsFor', 'expSyncBegin', 'expSyncEnd', 'expSyncStateFor', 'expSyncSlotHtml', 'expPulledMark', 'expPulledPhase', 'pushExpenseRecordPilotCore', 'conflictRowsHtml', 'conflictRowsNode', 'CONFLICT_BTN_STYLE', 'conflictStillValid', 'conflictResolve', 'conflictUiBusy', 'conflictFlushCards', 'conflictSectionHtml', 'OCH_AMOUNT_AUTO', 'ochAmountAutoSet', 'ochAmountAutoGet', 'EXPENSE_FORM_EDITS', 'installmentPaidOffState', 'isInstallmentPaidOff', 'PAIDOFF_THRESHOLD'];
  vm.runInContext("if(typeof conflictLog === 'undefined') var conflictLog = [];"
    + "if(typeof conflictAnnounce === 'undefined') var conflictAnnounce = [];"
    + "if(typeof conflictFlushTimer === 'undefined') var conflictFlushTimer = null;"
    + "if(typeof editingRecordKey === 'undefined') var editingRecordKey = null;"
    + "if(typeof updateNotifBell === 'undefined') var updateNotifBell = function(){};"
    + "if(typeof authorInfoFor === 'undefined') var authorInfoFor = function(){ return null; };"
    + "if(typeof showToast === 'undefined') var showToast = function(){};"
    + "if(typeof expSyncEntries === 'undefined') var expSyncEntries = new Map();"
    + "if(typeof recentlyPulledExpenseState === 'undefined') var recentlyPulledExpenseState = new Map();"
    + "if(typeof recentlyPulledIncomeState === 'undefined') var recentlyPulledIncomeState = new Map();"
    + "if(typeof safeId === 'undefined') var safeId = function(x){ return String(x); };"
    + "if(typeof escapeAttr === 'undefined') var escapeAttr = function(x){ return String(x); };"
    + "if(typeof MutationObserver === 'undefined') var MutationObserver = function(){ this.observe = function(){}; this.disconnect = function(){}; };"
    + "if(typeof renderAfterSyncPending === 'undefined') var renderAfterSyncPending = null;"
    + "if(typeof lastSuggestKey === 'undefined') var lastSuggestKey = '';"
    + "if(typeof suggestTouchAt === 'undefined') var suggestTouchAt = 0;"
    + "if(typeof activeDebts === 'undefined') var activeDebts = function(){ return []; };" // Rev 2.32.813: addExpenseCore перевіряє, чи борг ОЧ погашено
    + "if(typeof performance === 'undefined') var performance = { now: function(){ return Date.now(); } };"
    + "if(typeof suggestTapTimer === 'undefined') var suggestTapTimer = null;"
    + "if(typeof suggestListTouching === 'undefined') var suggestListTouching = false;"
    + "if(typeof suggestListTouchAt === 'undefined') var suggestListTouchAt = 0;"
    + "if(typeof suggestClearPending === 'undefined') var suggestClearPending = false;"
    + "if(typeof suggestClearTimer === 'undefined') var suggestClearTimer = null;"
    + "if(typeof suggestHideTimer === 'undefined') var suggestHideTimer = null;"
    + "if(typeof suggestHandledRow === 'undefined') var suggestHandledRow = null;"
    + "if(typeof suggestHandledTouchIds === 'undefined') var suggestHandledTouchIds = [];"
    + "if(typeof pushHighlightHandle === 'undefined') var pushHighlightHandle = null;"
    + "if(typeof draftUndoInvalidate === 'undefined') var draftUndoInvalidate = function(){};" // Rev 2.32.444 (DRAFT-HINT): addExpenseCore скасовує «Повернути» чернетку
    + "if(typeof rolloverState === 'undefined') var rolloverState = { dateManual: false, dateSource: null }; "
    + "if(typeof syncRtTables === 'undefined') var syncRtTables = new Set(); if(typeof rtSubscribedAt === 'undefined') var rtSubscribedAt = 0; if(typeof RT_SUBSCRIBED_MIN_MS === 'undefined') var RT_SUBSCRIBED_MIN_MS = 5000; if(typeof kbOpenReleaseIfIdle === 'undefined') var kbOpenReleaseIfIdle = function(){ return false; }; if(typeof payLinkMonth === 'undefined') var payLinkMonth = null; if(typeof payMonthMismatch === 'undefined') var payMonthMismatch = function(){ return null; };" // Rev 2.32.570 (PAY-MONTH-WARN): набори без js/payments.js — без попередження про місяць платежу (його перевіряють pay-month-warn.test.js і e2e PAYLIST 12–13) // Rev 2.32.445 (RT-GAP) // Rev 2.32.444 (DRAFT-HINT): addExpenseCore скасовує «Повернути» чернетку
    + "if(typeof motionReduced === 'undefined') var motionReduced = function(){ return true; };"
    + "if(typeof recBgOn === 'undefined') var recBgOn = false;" // Rev 2.32.260 (REC-1): самописець у sandbox вимкнений; recOn/recTrigger — заглушки (власні тести REC підставляють справжні)
    + "if(typeof recOn === 'undefined') var recOn = function(){ try{ return !!(typeof debugRecordingActive !== 'undefined' && debugRecordingActive); }catch(e){ return false; } };"
    + "if(typeof recTrigger === 'undefined') var recTrigger = function(){};"
    + "if(typeof recPush === 'undefined') var recPush = function(){};"
    + "if(typeof setTimeout === 'undefined') var setTimeout = function(){ return 0; };"
    + "if(typeof clearTimeout === 'undefined') var clearTimeout = function(){};", context);
  names = names.concat(SHADOW.filter(n => !names.includes(n)));
  const source = names.map(name => {
    return /^[A-Z][A-Z0-9_]*$/.test(name) ? extractConstSource(name) : extractFunctionSource(name);
  }).join('\n\n');
  vm.runInContext(source, context, { filename: 'index.html (extracted)' });
  // Rev 2.32.80 (PAGING-1): pull*Core читають через fetchDeltaRows (сторінки по 500). Наявні тести мають власні прості фейк-клієнти (eq/gte без order/limit/or), тому за замовчуванням
  // у sandbox діє «стара» поведінка (один select + маркер); тести сторінкування (tests/paging.test.js) підставляють справжню fetchDeltaRows.
  if(!Object.prototype.hasOwnProperty.call(globals || {}, 'fetchDeltaRows') && !/function fetchDeltaRows\(/.test(source)){
    vm.runInContext("var fetchDeltaRows = async function(client, table, columns, domain){ let query = client.from(table).select(columns).eq('family_id', cloudFamilyId); query = applySyncMarker(query, domain); return await query; };", context);
  }
  return context;
}

// Виконує довільний вираз усередині вже створеного sandbox-контексту —
// потрібно, коли тестові дані мають бути "рідними" для реалму vm.Context
// (напр. new Date(...) для функції, що робить `instanceof Date`, бо Date з
// головного реалму Node не пройде цю перевірку в іншому vm.Context).
function evalInSandbox(context, expr){
  return vm.runInContext(expr, context);
}

// Rev 2.32.333 (STRUCT-1), Rev 2.32.334 (DS-1): стилі живуть у css/tokens.css і css/app.css (у порядку підключення в <head>), а не в index.html. cssLinks() — перелік файлів стилів із посилань index.html; readAppCss() — їхній вміст підряд; readIndexWithCss() — index.html, де перше посилання замінено блоком <style> з усім вмістом, а решту посилань прибрано (рівно там, де колись був блок <style>): тести з перевірками CSS і порядку частин документа читають текст як раніше.
const CSS_LINK_RE = /<link rel="stylesheet" href="\.\/(css\/[a-z0-9-]+\.css)(?:\?v=[^"]*)?">(?:<!--[^]*?-->)?/g;
function cssLinks(html){
  const h = html || require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'index.html'), 'utf8');
  return Array.from(h.matchAll(CSS_LINK_RE)).map(function(m){ return m[1]; });
}
function readAppCss(){
  return cssLinks().map(function(f){ return require('node:fs').readFileSync(require('node:path').join(__dirname, '..', f), 'utf8'); }).join('');
}
function readIndexWithCss(){
  const html = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'index.html'), 'utf8');
  if(!cssLinks(html).length) throw new Error('index.html: немає посилань на css/*.css');
  let first = true;
  let out = html.replace(CSS_LINK_RE, function(){ if(!first) return ''; first = false; return '<style>\n' + readAppCss() + '</style>'; });
  // Rev 2.32.346 (STRUCT-3a): <script src="./js/…"> замінюється вмістом файлу на тому ж місці (порядок підключення збережено), тож тести бачать увесь код як раніше в одному index.html
  out = out.replace(/<script src="\.\/(js\/[a-z0-9-]+\.js)(?:\?v=[^"]*)?"><\/script>/g, function(m, f){ return '<script>\n' + require('node:fs').readFileSync(require('node:path').join(__dirname, '..', f), 'utf8') + '</script>'; });
  return out;
}
module.exports = { extractFunctionSource, extractConstSource, buildSandbox, evalInSandbox, readAppCss, readIndexWithCss, cssLinks };
