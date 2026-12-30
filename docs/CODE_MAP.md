# Карта коду Money Tree (`index.html` і `js/*.js`; номери рядків звірено на Rev 2.32.455)

**Захист від білого екрана (Rev 2.32.347, STRUCT-3a2):** на початку основного `<script>` — `mtLoadCheck`, `mtShowLoadFail`, `mtLoadGuard` (порівняння `<script src="./js/…">` з `window.__MT_FILES`; кожен `js/*.js` останнім рядком пише свою позначку), `loadFailReport` (з `recBgStart`; ключ `mt-load-fail` → подія `load-fail`). `sw.js`: гілка `css/`/`js/` віддає копію з кешу при `!res.ok`.

**Область «Структура» (Rev 2.32.346, STRUCT-3b):** `js/structure.js` (24 функції, 8 const, 1 let): `renderStructure*`, `switchStructureTab`, словник (`dictionaryView`, `structDict*`, `toggleDictGroup`), `STRUCT_*`. Оператор `click` словника лишився в основному скрипті.

**Область «analytics» (Rev 2.32.348, STRUCT-3):** `js/analytics.js` — 78 функцій, 21 const, 5 let. Оператори верхнього рівня (load/visibilitychange для дашбордів) лишились в index.html. **Після DS-5e (Rev 2.32.395):** прибрано мертвий код старої «Аналітики» (`setKpiTrend`, `svgSparkline`, `svgBarChart`, `svgLineChart`, `roundedTopBarPath`, `setDashChart`/`clearDashChart`/`shouldReplaceChart`, `dashSnapshotFromDom`/`dashChanged`, `staggerDelay`, `chartDuration`, `pathLengthSupported`, `acctSelector`, `DASH_COUNTER_IDS`/`DASH_CHART_HOSTS`); хореографія M2 «Аналітики» зведена до появи карток (`dashRun`, `dashAfterRender`, `playDashboard` → лише `addUnit`, відкладена поява `onDashCardIntersect`/`dashRevealCard`; `balReplay` — повтор одометрів і графіків карток), спільні `makeDashRunner`, `countStep`, `bezierEase`, `setDashFinal` лишились для «Обліку».
**Картка «Сімейний баланс» (Rev 2.32.385, DS-5a):** кінець `js/analytics.js` — чисті функції F1–F3 (`dayBarModel`, `sameDayLimits`, `sumUpToDay`, `percentChange`, `freePerDay`, `balancePosition`), `odoRender` (одометр), `chartScrub` + `balLineChart` (дотик по графіку), `renderBalanceCard(ctx, replay)` (викликається з `renderDashboard` після `availableTrendData`), `toggleBalanceCard`, `balReplay` (з `playDashboard`). Розмітка `#analytics-bal-wrap` у `index.html` перед `#payments-card`; стилі `.bal-*` у кінці `css/app.css`.
**Плитки «Борг» і «ОЧ» та шторки (Rev 2.32.386, DS-5b):** кінець `js/analytics.js` — чисті `ochPaidFraction` (F5), `cardUsageModel` (F6), `debtPaidModel`, `debtDeltaCaption`; `renderDebtOchTiles(c, replay)` (з `renderDashboard`, дані з `cardAsOf`/`cardDeltaKnown`/`debtUiStatusNow`), `renderInstDot`, `debtSheetHtml`/`instSheetHtml`, `renderBalSheet`, `refreshBalSheets`, `openDebtSheet`/`closeDebtSheet`/`openInstSheet`/`closeInstSheet` (`balSheetOpen/Close`), реєстрація в `SHEET_CLOSERS` (`js/sheets.js`). Розмітка `#bal-pair` у `index.html`, шторки `#bal-sheet-debt`/`#bal-sheet-inst` поряд з іншими `.drawer`; стилі `.bal-tile*`, `.bal-sheet*` у кінці `css/app.css`.
**Картка «Деталізація витрат» і кільця (Rev 2.32.388, DS-5c-1):** кінець `js/analytics.js` — чисті `catBreakdown` (категорії, підкатегорії + «Без підкатегорії», сума витрат), `donutModel(items, 5)` (частки, «Інші», межа 7 %, дуги), `catPctText`, `catColor`; `renderCatCard(monthExp, month)` (з `renderDashboard`; перемальовує відкриту шторку через `refreshBalSheets`), `catRowHtml`, `renderCatsSheet(force)`, `renderBalDonut`, `applyCatSel`, `selectCat`, `openCatsSheet`/`closeCatsSheet`, `setCatMode`; стан `balCatMode`/`balCatSel`/`balCatData`. Розмітка `#bal-cat-card` (після `#bal-pair`) і `#bal-sheet-cats` у `index.html`; стилі `.bal-cat*`, `.bal-seg2`, `.bal-sg`, `.bal-dl`, `.bal-suc` у `css/app.css`; закривач у `SHEET_CLOSERS`.
**Картка «Потенціал економії» (Rev 2.32.390, DS-5c-2):** кінець `js/analytics.js` — чисті `savingsPotential(monthExp, prio)` (F7, колишня логіка топ-5), `potLevel`, `typicalMonth(values)` (F8); `renderPotentialCard(ctx, replay)` (з `renderDashboard`; вікно — `monthAggregates(shiftMonth(month,-i))`, i = 1…6), `togglePotCard`, `potMarkedHint`; стан `balPotOpen`. Розмітка `#bal-pot-card` (після `#bal-cat-card`) у `index.html`; стилі `.bal-pot`, `.bal-pli`, `.bal-plvl`, `.bal-potbar`, `.bal-emst` у `css/app.css`. Старі `cardVariants`/`ov-row3`/розгортання рядів прибрано.
**Картка «Динаміка за 6 місяців» і «Висновки» (Rev 2.32.392–393, DS-5d):** кінець `js/analytics.js` — чисті `niceAxisStep`/`axisModel`/`axisLabel` (F10), `dynBarPath`; `balAcChart(host, o)` (стовпчики/лінія, дотик через `chartScrub`), `renderDynCard(c, replay)` (з `renderDashboard`; режими `io`/`debt`, борг — лише факти), `setDynMode`, `dynReplay`; стан `dynMode`/`dynSel`/`dynMonth`. Розмітка `#bal-dyn-card` (після `#bal-pot-card`), стилі `.bal-dyn`, `.bal-ac*`. Висновки: `renderDashboard` будує `insights` (логіка без змін) і малює `.bal-ili` у `#summary-container` (картка `#bal-ins-card`).

**Область «shell» (Rev 2.32.349, STRUCT-3):** `js/shell.js` — 101 функцій, 38 const, 10 let. Оператори верхнього рівня (підписки, initSideNav, IIFE таббару/«вгору»/натискань) і keyboardFieldActive лишились в index.html. Додатково перевірено taps.spec.js і E2E таббару/вкладок.

**Область «payments» (Rev 2.32.350, STRUCT-3):** `js/payments.js` — 59 функцій, 11 const, 3 let. Оператор верхнього рівня (IIFE initPaymentsScreen) лишився в index.html. Побічно: у e2e/keyboard.spec.js тест 131 оновлено під DS-N3 (радіус 14 → 12); тест 45 — відомий нестабільний (KB-12), не пов'язаний з перенесенням. **Екран «Платежі» (Rev 2.32.418, DS-PAYLIST Rev 1):** `js/payments.js` — чиста модель `paymentsScreenModel(r, today)` → `tiles` (`payTilesModel`: «Чекає внесення» = `r.unconfirmed`, «Цей тиждень» до неділі `payWeekEnd`, «До кінця місяця» до `payMonthLast`), `wait` (картки «Чекає внесення»), `window` (групи днів `payDayGroups` з `payDayLabel`: Сьогодні/Завтра/Вчора/«<день>, <дата>»), `later` (місяці «Пізніше»), `undated`, `noday`; допоміжні `payRowModel`, `paySum`/`paySumText`; розмітка `renderPaymentsScreen` + `payTilesEl/payWaitEl/payDayGroupEl/payLaterEl/payRowBtn` (логотип `bankIcon`); `payLaterOpen` — розгорнуті місяці (скидаються при відкритті). «k з n» — поля `k`,`n` в елементах `upcomingPayments` (з `ochOvalsModel`, як на картці «ОЧ»). Стилі `.pl-*` (кінець блоку `.pay-line` у `css/app.css`), токени `--warn-text/--warn-bg`. Рядок платежу веде у шторку `#pay-action-drawer` (внесення — Rev 2). **Внесення (Rev 2.32.419, DS-PAYLIST Rev 2):** `payInstallmentPrefill(item)` → (чернетка? `showConfirmModal('Замінити чернетку?')`, `payFormDirty`) → `payApplyPrefill` (форма «Витрати»: назва, сума `payPrefillAmount` = Math.round, дата `payFormDate`: поточний місяць — сьогодні, інакше дата платежу, категорія ОЧ, `rememberInstallmentLink(i)`; з Rev 2.32.564 PAY-LINK-ID прив'язка тримає саму ОЧ — `confirmedInstallmentLinkRef`, позицію перераховує `resolveInstallmentLink`/`ochLinkFindIdx` перед збереженням і показом); блок `#pay-link-block` («Прив'язано до ОЧ · … · Платіж k з n · за дата», `payLinkText`, `renderPayLinkBlock` з `renderInstallmentLinkHint`) і `#pay-similar-hint` (`payFindSimilar`) лише для показу; рядок ОЧ і кнопка картки «Чекає внесення» ведуть одразу у форму (шторка `#pay-action-drawer` лишилась для карток). `upcomingPayments(opts.month)` + `computeUpcomingNow(h, month)`: вибраний минулий місяць додається до `[поточний, наступний]`, його невнесені — в `unconfirmed`; `renderPaymentsScreen` передає `selectedMonth`. **Rev 2.32.524 (PAY-PREV):** `monthsList` = [вибраний?, попередній, поточний, наступний] без дублів; `result.selMonth`; `paymentsScreenModel` → `selCaption` («Невнесені за <місяць>») і текст рядка «За <місяць> · сума» для не поточного місяця; `installmentDuePassed` — пільговий день і через межу місяця. **Rev 2.32.573–574 (PAY-MARK-ID/SAVE):** пункти карток несуть `accountId`/`recId` (і `payRowModel`); `markCardMinPaid` (гейт `actionGateEnter`) → `markCardMinPaidCore`: `payCardDebtIdx` (id запису → id картки → назва лише без id), `saveRecordSafely` з відкотом і тостом «Позначку не збережено».

**Область «diag» (Rev 2.32.351, STRUCT-3):** `js/diag.js` — 133 функцій, 28 const, 28 let. Білі списки REC_ALLOWED_* перенесено без змін. 9 клавіатурних діагностичних функцій (focusNeighborsOf, kbIsIphone, kbStickyBarOf, kbgDeviceClass, kbgMeasure, kbgR, kbgSchedule, kbgSettleTimer, kbgSnapshot) і оператори верхнього рівня лишились в index.html. Кодмод тестів розширено на читання через require('node:fs') (ще 8 входжень). Додатково: tests/rec-types, tests/rec-recorder, e2e/load-fail (подія load-fail у самописці).

**Як тепер шукати код (STRUCT-3, Rev 2.32.345+):** код застосунку розкладається по `js/*.js` за областями (план і порядок підключення — `docs/reports/STRUCT-3-step0.md`; уже винесено `js/util-*.js`). Шукай функцію за назвою одразу в `index.html` і `js/`: `grep -rn "function name" index.html js/`. Оператори верхнього рівня й `initApp` лишаються в основному `<script>` `index.html`. Порядок підключення й цілісність перевіряє `node scripts/struct3-check-load.js` (також у перевірці перед пушем). Тести читають увесь код через `readIndexWithCss()` / `SOURCE` у `tests/extract.js`.

**Допоміжні функції (Rev 2.32.345, STRUCT-2):** без стану, глобальні, підключені звичайними `<script src="./js/…?v=<APP_VERSION>">` перед основним `<script>` (мережа-спочатку в `sw.js`, у `APP_SHELL`; мітку перевіряє `pre-push-guard`). `tests/extract.js`: `SOURCE` = ці файли в порядку підключення + `index.html`.
- `js/util-format.js` (5): `pluralUa`, `fmt`, `fmtSigned`, `formatThousands`, `pluralizeRecords`.
- `js/util-date.js` (27): `monthStartISO`, `utcMicros`, `monthToDate`, `dateToMonth`, `ppPad`, `ppDaysInMonth`, `ppAddDays`, `ppDayDiff`, `ppNextMonth`, `ppClampDate`, `ppPrevMonth`, `kyivTodayISO`, `monthKey2`, `isoToUaDateText`, `parseUaMonth`, `localDateISO`, `monthKey`, `monthLabel`, `monthLabelShort`, `allMonths`, `shiftMonth`, `shiftDate`, `dayHeaderLabel`, `weekdayShort`, `monthGenitive`, `kyivDateKey`, `UA_MONTHS`.
- `js/util-safe.js` (6): `escapeLikeExact`, `splitLeadingEmoji`, `stripLeadingEmoji`, `escapeHtml`, `escapeAttr`, `safeId`.
- `js/util-misc.js` (5): `urlBase64ToUint8Array`, `ringBufferPush`, `safeCall`, `parseCssColor`, `relativeLuminance`.
- Лишились в `index.html`: усе, що читає DOM, стан, сховище, мережу, клавіатурний модуль; чисті, але предметні функції (моделі рядків, `planSync`, `upcomingPayments`, `kb*` обчислення, `generateUUID` через `window.crypto`) — для STRUCT-3.

**Стилі (Rev 2.32.333, STRUCT-1):** увесь CSS у `css/app.css` (колишній єдиний блок `<style>` дослівно; підключення `<link rel="stylesheet" href="./css/app.css">` у `<head>`); `sw.js`: у `APP_SHELL` і мережа-спочатку для `/css/*.css`. Тести читають стилі через `readAppCss()` / `readIndexWithCss()` (`tests/extract.js`); `readIndexWithCss()` підставляє css на місце `<link>`, тож перевірки порядку частин документа працюють як раніше.

**Токени (Rev 2.32.334, DS-1):** `css/tokens.css` — блоки змінних `:root` / `:root[data-theme="dark"]` (дослівно з колишнього `app.css`) і нові назви DS-PLAN §1 як псевдоніми; підключається перед `css/app.css`, обидва посилання з `?v=<APP_VERSION>`. Лишився лише `:root{--motion-*}` у `@media (prefers-reduced-motion)` в `app.css` (свідомо: перевизначення). `readAppCss()` (`tests/extract.js`) читає обидва файли в порядку підключення.

Номери рядків орієнтовні (зсуваються з правками): шукай за назвою функції (`grep -n "function name"`). Оновлюй карту, коли змінюєш описану тут частину.

## Конвеєр клавіатури й листів (єдиний для всіх `.drawer` і `.app-modal`)
- `kbSheetHostOf` 21451: хост логіки; будь-яке поле всередині `.drawer, .app-modal` автоматично на конвеєрі. Окремих гілок на форму немає (з Rev 2.32.248 прибрано стару формулу iPhone й гілку входу).
- `beginKbFocusProxy` 22236: перший дотик → проміжне поле `kb-focus-proxy` → передача фокуса на справжнє поле. `handleKeyboardFieldFocusIn` 23407: перемикання між полями, `runProxySwitchTrick`.
- `enterKbSheet` 22552 → `kbPipeEnter` 22690 → `kbPipeAnimate` 22933: автомат відкриття (armed → measuring → animating → settled); підйом = `computeSheetLift` 23025 за живим `visualViewport`, низ листа `kbRestBottomLayout` 23031; `updateKbSheetGeometry` 23055; `kbEnsureFieldVisible` (~28695): прокрутка поля в видиму область всередині листа (ландшафт).
- `exitKbSheet` 23185: закриття; слухач `visualViewport resize`: поки `kbFocusInTextField()`, кадри «закрито» ігноруються (Rev 2.32.259, таймера 250 мс нема); так само виходить `updateKbSheetGeometry`. `kbResetOnBackground` (Rev 2.32.258): hidden/pagehide → blur + `handleKeyboardFieldFocusSettle`. `kbWinDiag`: діагностичні події вікна/фокуса/висоти (`kb-win-focus`, `kb-win-blur`, `kb-visibility`, `kb-vv-resize`, `kb-transient-hide`).
- Обгортки для глобального коду: `kbSheetUsesProxy`, `focusCardFieldSafe` (~27270). Сценарій згортання: `npm run e2e:ios:bg` (`e2e/ios/kb5.mjs`). Push-клік у SW: `notificationclick` + `openForPush` (`sw.js`), тест `tests/push-tap-sw.test.js`. Тести: `tests/pilot-repository.test.js` (`kbSheetSandbox`, `pipeSandbox`), `e2e/ios/run.mjs` (симулятор).

## Ідентифікатори (id) і міграція
- `idMigrateUnlinked` 2683, `idMigrateUnlinkedOnce` 2691: одноразове присвоєння `cloudId` непов'язаним записам; `idPushPlain` 2777: створення/оновлення рядка за id.
- `isDomainMigrated` 7580, `DOMAIN_MIGRATION_KEYS`: міграція localStorage → IndexedDB за доменами; адаптер `idbAdapter*`. Межа часу (Rev 2.32.546, BOOT-GUARD): `idbWithTimeout` (відкриття 4 с, операції 10 с), `idbSafariWake`, `IDB_OPEN_STATE` (5 с швидкої відмови після тайм-ауту відкриття); сторож запуску `bootMark`/`bootWatchArm` (`mt-boot-v1`, `boot-stuck`).

## Синхронізація й злиття
- `PULL_DOMAINS` 9302 (FK-порядок), `pull*Core` (напр. `pullExpensesCore` 5685), `push*Pilot` / `push*RecordPilot` (8036, 8210, 8305, 4960…).
- `mdMerge` 4366, `mdMergeServerRow` 4386, `mdPullDirty` 4480, `mdLostToServer` 4475, `mdPushCas` 4421: LWW за `updated_at`, лічильники правок, конфлікти.
- `syncCheck` 9547 → `planSync` 9871 (через `sync_heads()`): лише змінені таблиці; повна звірка раз на 24 год або при зміні `purged_at` (`purgedAtChanged` 9842).
- Поява мережі (Rev 2.32.562, ONLINE-FLUSH): `onOnlineSync` — `syncCheck('online', { force: nameDomainsHaveDirty() })` (невідправлені правки рахунків/довідників не чекають інтервалу 30 с), далі `autoSyncStale('online')`.
- Одна дія з витратою = 1 запит (Rev 2.32.300, NET-1): `expApplyPushedRow`, `expRetFull`, гасіння луни `selfEchoBegin`/`selfEchoFinish`/`selfEchoCheck`/`utcMicros` (`SELF_ECHO`), події `echo-skip`/`pull-skip`; `retCols`/`applyPushRow` у `MERGE_DOMAINS.expenses`, `mdPushCas`. Rev 2.32.426 (NET-2ab): те саме для доходів і боргів (`rowRetFull`, `incApplyPushedRow`, `debApplyPushedRow`; `selfEchoFinish(id, at, table)`).
- Realtime: `setupRealtimeSync` 9338, `teardownRealtimeSync` 9364, `scheduleRealtimeSyncCheck` 9563.
- Середовища: `isWriteBlocked` 7998, `countingFetch` 8112, `NET_STATS` 8078; мок `dev/mock-cloud.js`.

## Видалення й кошик
- `deleteRecord` 11831: м'яке видалення (надгробок `deleted_at`). Кошик: `buildTrashItems` 15146, `filterTrashItems` 15207, `restoreBlockedReasonForMonthRecord` 15217, `restoreCategory` 15075, `restoreSubcategory` 15101, `restoreCascadedWords` 15061; остаточне: `purgeTrashItem` 19266, `purgeTrashFromDetail` 19503.

## Імпорт і відновлення з копії
- Копія: `buildBackupPayloadData` 6906, `exportBackup` 6955, `applyBackupData` 7019, `pilotBackupKeys` 6877.
- Відновлення за правилом id (Rev 2.32.246): `restore*FromBackup` 6335–6603, `mergeBackupRecordsByCloudIdOrName` 3331, `restoreDropServerKnown` 3300, `restoreApplyAsEdit` 3281.
- Назви (Rev 2.32.450, DUP-GUARD): `nameKey` (js/util-safe.js), `entityNameCheck`, `nameTakenError`/`parkNameTaken` (біля `accountNameKey`); `nameTaken` блокує планування push (`planCategoriesPush`, `planSubcategoriesPush`, `nameDomainsHaveDirty`); мітка `nameTakenMarkHtml`.
- Підкатегорія — пара (Rev 2.32.451): `subPrioKey`/`subPriorityOf` (js/util-safe.js), `taxonomyUsage` з `category`, `cascadeTaxonomyRename(…, parentCat)` переносить пари пріоритету; платіж ОЧ: `payFindPaid`/`payFindSimilar`, `ochLinkPaidText` (js/payments.js).
- Сторонні бібліотеки (Rev 2.32.453, OFF-1): `vendor/`, `css/fonts.css`; `IDB_LIB_URL`, `SUPABASE_SDK_URL`, `EXCEL_LIB_URL` + `loadExcelLibrary` (index.html); `sw.js`: `APP_SHELL`, `VENDOR_CACHE`, гілка fetch для `/vendor/xlsx-*`, очищення в `activate`. Опис: `docs/VENDOR.md`.
- Брама сховища (Rev 2.32.454, OFF-2): `STORAGE_GATE`, `storageGet`, `storageGateInit`, `storageRecover`, `reloadFromStorage`, `storageFlushAll`, `storageGateLoadFromCloud`, `storageGateRestoreFromCopy` (index.html, перед «Stage C» міграцією); екран — `mtShowFailScreen`/`mtHideFailScreen`; гачки: `initApp` (storageGateInit до loadX, канарка після loadAll), `isCloudSessionReady`, `performRestore`, `clearLocalAccountData`.
- Підказка «Стан даних» (Rev 2.32.456, POP-1): `placeAnchoredPopover` (js/util-misc.js), `positionDataStatusPopover`, `dataStatusInsets`, `safeInsetPx`, `openDataStatusPopover`/`closeDataStatusPopover` (index.html, біля `renderDataStatusDot`); CSS `.data-status-popover` (fixed, `--arrow-x`, `.pop-above`, `.pop-scroll`).
- «Облік → Доходи» (Rev 2.32.457, OBLIK-INC): чиста модель `js/income.js` (`incomeSummaryModel`, `incomeChartModel`, `incomeRowSub`, `incomeShares`, `incomeAvg`, `incomeTotalWith`); index.html: `populateIncomeTable`, `updateIncomeTotal`, `openIncomeEditor`, `incSheetUi`, `incSheetChartRender`, `incAddPartStart`/`incAddPartInput`/`incAddPartCancel`, `incClearStart`, `incSheetDataChanged`, `saveIncomeDrawer`; розмітка `#acct-tab-panel-data`, `#income-drawer`; CSS `.inc-*` (css/app.css).
- Шторка картки (Rev 2.32.458, FORM-1): `openAddBankModal`/`openCardDebtEditor`/`cddCreate`/`saveCardDebtDrawer`, стан `cdd`, чисті `cardSheetSub/Usage/PaidVisible/NoDebtVisible/Summary/MonthLabel/SaveEnabled`, `cddUi`, `ffSync` (поле `.ff`), `cddInactiveTap` (глобальний capture SAVE-DIRTY). Специфікація `docs/specs/FORM-1.md`; тести `tests/form-1.test.js`, `e2e/form-1.spec.js`.
- Місяць форми (Rev 2.32.581, MONTH-BIND): `formMonthOf(ctx)` (index.html, поряд з `rolloverState`); `cdd.month`, `IDD.month`, `incSheet.month` ставляться при відкритті шторки (`openCardDebtEditor`, `openAddBankModal`, `openIncomeEditor`, `openInstallmentEditor`, `openAddInstallmentModal`) і скидаються в `close*Editor`. Збереження (`saveCardDebtDrawerCore`, `saveInstallmentDrawerCore`, `saveIncomeDrawerCore`), `incClearStart`, `incSheetDataChanged`, `iddMonthRender`, `iddCreate`, `addBankAccount(…, month)` читають його, а не живий `selectedMonth`. Тести `tests/month-bind.test.js`, `e2e/month-bind.spec.js`.
- Суми (Rev 2.32.582, AMOUNT-GATE): `normalizeAmount` (js/shell.js) — єдиний розбір для полів, вставлення, Excel (`excelImportAmount`, `mapExcelExpenseRow`) і JSON (`sanitizeBackupAmounts` у `restore*FromBackup`); `amountFieldIssue(raw)` — порожнє = null, невалідне = текст помилки (збереження картки/ОЧ/доходу блокується до змін).
- Підтвердження над записом (Rev 2.32.583, CONFIRM-FRESH): `confirmForRecord` + `expSig`/`incRecSig` (поруч із `showConfirmModal`); користувачі: `confirmDeleteRecord`, `incClearStart`, `markCardMinPaidCore` (js/payments.js), `conflictResolve(…,'kept')`; `payCardDateText`.
- Прив'язка чека до ОЧ (Rev 2.32.584, LINK-ID): `expSetInstallmentLink` / `expBackfillLinkId` (поруч із `linkedOwnerAccount`); `mdSetFromSnap` для витрат ставить назву й ID разом; push бере ID через `MERGE_DOMAINS.expenses.pushCtx`.
- Черга відправок (Rev 2.32.585, PUSH-SERIAL): `pushSerial`/`pushSerialMany` + `PUSH_CHAINS` перед `mdPushCas`; `push*RecordPilot` і `push*Batch` (→ `push*BatchCore`) йдуть через неї, `opts.inChain` — усередині ланцюга.
- Шторки картки й ОЧ (Rev 2.32.586, FORM-DIRTY): знімок `cdd.snap` / `IDD.snap` (`iddFormSnap`) при відкритті; `saveCardDebtDrawerCore` і `saveInstallmentDrawerCore` пишуть лише змінені поля (`dirtyC` / `dirtyI`).
- Шторка картки за посиланням (Rev 2.32.587, SHEET-ID): `editingBankRef` / `cddCurrentIdx` / `cddGoneClose` поруч із `editingBankIdx`; `payAccountIdx` (перед `iddCurrentIdx`) для переходів із «Платежів».
- Збіг слів словника (Rev 2.32.588, DICT-MATCH): `dictMatch`/`dictWordCh` перед `autocategorize`; `keywordSuggestion` (Monobank) — обгортка.
- Вибір категорії у формі за id (Rev 2.32.589, CLASSIFY-KEEP): `catById`/`subById`/`stampFormCatIds`/`catLocked` перед `populateCategorySelect`; `collectExpenseDraft`/`applyExpenseDraft` несуть `categoryId`/`subcategoryId`/`manualNone`.
- Дата форми витрати (Rev 2.32.591, DATE-KEEP): `draftDateOnlyKeep`, `rolloverState.dateSource`, `saveExpenseDraft`/`restoreExpenseDraft`.
- Enter і тости (Rev 2.32.592, KEYS-TOAST): `expenseEnterSaves`, `showToast`/`toastPlainPending`.
- Унікальність назв (Rev 2.32.593, NAME-NORM): `visibleName`, `nameUniqKey`, `dictWordTaken` у `js/util-safe.js`, `entityNameCheck`.
- Збереження доходу (Rev 2.32.594, INC-SAVE-ISO): `incSaveSnapshot`, `saveIncomeDrawer` (черга), `incSheet.token`.
- Картка «Платежі»: `paymentsCardModel` (Rev 2.32.595: непозначені → не `allpaid`).
- Внесок ОЧ у місяці (Rev 2.32.596): `ochExpenseIsMine`, `ochPaidForMonth`, `linkedExpensesSum`, `OCH_DUP_OK`.
- Графік ОЧ (Rev 2.32.597): `ochResidual`, `installmentPaymentsLeft`/`installmentPayAmount`/`ochOvalsModel` з `residual`.
- Розподіл оплат ОЧ (Rev 2.32.598): `ochAllocate` (js/payments.js), `ochAllocFor` (index.html), стан з `alloc` у `installmentPaymentState`, підпис форми в `ochLinkContext`/`ochLinkLadder`.
- Типові умови ОЧ (Rev 2.32.599): `ochBankKey`, `ochDefaultSegments`, `ochNameDefaultsPlan` (js/payments.js), `ochNameDefaults`/`ochSegTouched` (index.html).
- Очікуваний внесок (Rev 2.32.600): `ochAllocate` `due` — єдине джерело для `instRowModel`, `iddMonthRender`, `upcomingPayments`; `partOf` для часткових.
- Прив'язка у формі (Rev 2.32.601): `updateInstallmentLinkDetection` більше не знімає підтверджену ОЧ; знімає `cancelInstallmentLink`.
- Зсув початку ОЧ (Rev 2.32.602): `ochStartShiftImpact` (js/payments.js), підтвердження в `saveInstallmentDrawerCore` (`OCH_START_OK`).
- Повернення прихованої ОЧ (Rev 2.32.603): `ochReactivateList`/`ochReactivateHtml`/`ochReactivate` (index.html ≈ `installmentPaidOffNow`), `installmentPaidOffState().balance`.
- Підписи «Платежів» (Rev 2.32.604): `PAY_MONTHS_LOC`, `payTilesModel`, `payDayLabel`, `paySum`/`paySumText` (`unknown`), `ochOvalsModel` (поділка), `installmentListTotals` (`payRef`).
- Незавершене відновлення (Rev 2.32.605): `restorePendingGet/Start/Clear`, `restoreContinue`, `restoreCloudCounts`, `restoreSummaryLines`, `renderBackupStatus`.
- Страхова копія (Rev 2.32.606): `abBeforeRestore` (без видалення старої), `abTooBig`, `abBigConfirm`.
- Очищення даних (Rev 2.32.607): `clearAllData` (js/payments.js) чистить `ADD_EXPENSE_PENDING`, чернетку, ознаку відновлення.
- Ручна синхронізація (Rev 2.32.608): `manualSyncVerdict`, `manualSyncOutcome`, `SYNC_TABLE_LABELS`; заголовок картки в `renderProfileUI`.
- Збереження ОЧ (Rev 2.32.609): `saveInstallmentDrawerCore` — `termsSaved`, відкат умов при збої залишку.
- Кошик (Rev 2.32.610): `restoreTrashItem` (черга), `restoreTrashMonthRecord`, `restoreCategory`/`restoreSubcategory` (`trashStructSnap`), `trashRefreshAfterLate`.
- Експорт копії (Rev 2.32.611): `exportBackup` (кнопка «Файл є» → `recordBackupDate(true)`), скасування в `handleRestoreBackupFile`.
- **CAT-PAIR-VIEW (2.32.612):** `catBreakdown`/`donutModel`: пара, `CAT_NONE_KEY`, `restLabel` (`js/analytics.js`).
- **FRESH-DAY (2.32.613):** `recentRecordsPlan`, `buildRecordGroupsHtml(items, dayNets)`, підпис `renderCatsSheet`.
- **NO-DATA (2.32.614):** `earliestDebtMonth(kind)`, плитка ОЧ без залишку (`renderDebtOchTiles`).
- **ROUND-PACE (2.32.615):** `largestRemainderPcts`, `barLabel`, `dayBarModel(…, spentToDate)`, `freePerDay` вниз (`js/analytics.js`).
- **KYIV-DATE (2.32.616):** `kyivParts`/`kyivView` (`js/util-date.js`), `localDateISO()` без аргументу = Київ, `scheduleMidnightCheck`.
- **DATE-STRICT (2.32.617):** `excelDateToISO(val, d1904)`, `mapExcelExpenseRow(r, d1904)`, лічильник `skippedBadDate`.
- **SHEETS-ONE (2.32.618):** `excelFinHasData`, `touchedAccs`/відкат пари в `handleImportFile`.
- **JSON-GUARD (2.32.619):** `backupGuard`, `restoreSettingsFailed`, `info.badSections` (`performRestore`).
- **EXPORT-TRUE (2.32.620):** `excelDateSerial`, `excelApplyDateColumn`, `excelExportDebtRow` (`exportToExcel`).
- **MANUAL-FLAG (2.32.621):** `rec.manual` (true/false/відсутнє), `saveRecordEdit` (`nameFlat`), експорт/імпорт мітки.
- **BACKUP-FROM-STORE (2.32.622):** `buildBackupPayloadDataFromStore`, `downloadBackupBlob(name, data)`, `exportBackup` (async).
- **TAB-MERGE (2.32.623):** `listPersist`, `listMergeStored`, `LIST_KNOWN_IDS`, `listChannel`; `draftTabKey`, `readExpenseDraftRaw`, `writeExpenseDraftRaw`.
- **STABLE-ID (2.32.624):** `ADD_ATTEMPT`, `attemptId` у `collectExpenseDraft`/`applyExpenseDraft`, `addExpenseCore`.
- **PURGE-WINS (2.32.625):** `watchPurgedResponse`, `onRecordPurged`, `PURGED_REJECT` (`countingFetch`).
- **SESSION-RECOVER (2.32.626):** `cloudRecoverSession`, `cloudRecoverSoon`, `watchAuthResponse` (`countingFetch`, `onOnlineSync`).
- **SW-SAFE (2.32.627):** `isRequiredShell`, install і навігація в `sw.js`.
- **UPDATE-STATE (2.32.628):** `swNotifyChange` (js/shell.js) і виклики в реєстрації SW.
- **LOGIN-LAST (2.32.629):** `LOGIN_STATE`, `loginFieldsKey`, `loginSetBusy`, `signInCloudAccount`.
- **NOTIF-SEQ (2.32.630):** `NOTIF_LOCAL`, `notifOverlayRows`, `notifReadAllMark`/`notifReadAllResume`, `retryNotifArchive`.
- **NOTIF-LINK (2.32.631):** `pushToastRecordsVisible`, `notifGoneText`, `monoNotifTarget` (deleted).
- **SETTINGS-TRUE (2.32.632):** `NOTIF_SET_SEQ`, `notifSettingsRevertKeys`, `notifStateLabel`, `themeOnStorage` (js/shell.js).
- **SEARCH-FOLD (2.32.633):** `textFoldKey` (js/util-safe.js), `filterJournalRecords`, `nameSuggestionsFor` (index.html).
- **TAB-VERTICAL (2.32.634):** touchmove таббара (gestureVertical), `chartScrub` (js/analytics.js).
- **JOURNAL-FAST (2.32.635):** `writeJournalGroups`, `recordGroupsOf`, `recordGroupHtml`, `journalFlushChunks` (index.html).
- **PAY-KEEP (2.32.636):** `paySaved`, `openPaymentsScreen(date, opts)`, `closePaymentsScreen` (js/payments.js).
- **REDUCED-DRAWER (2.32.637):** блок prefers-reduced-motion для `.drawer` в кінці css/app.css.
- **ROW-CANCEL (2.32.638):** `onTouchCancel` в `initExpenseRowSwipeActions` (index.html).
- **SUGGEST-MOVE (2.32.639):** `suggestUndoPick`, `handleSuggestionTouchMove/Cancel` (index.html).
- **MERGE-SERVER-WINS (2.32.640):** `listMergeStored` (pulledAt, localRev), `shadowNormalize` ставить pulledAt, `listPersist` нормалізує перед злиттям; мок `otherDevice({registry:false})`.
- **PURGE-ALL (2.32.641):** `watchPurgedResponse` (8 таблиць) → `onRecordPurgedOther` → `applyTaxonomyRemovalLocally`/`applyAccountRemovalLocally`.
- **FILTER-ID (2.32.642):** `journalResolveFilter`/`journalFilterOptions`/`journalApplyTaxFilter`, `journalDropMissingFilters`; стан фільтра = id (або 'n:назва', '__none__').
- **JOURNAL-REACH (2.32.643):** `recentJournalMonth`/`shortJournalMonth`, `journalRowIdsForDate` в `onJournalDatePicked`.
- **MONTH-AUTO (2.32.644):** `goCurrentMonth` знімає `monthManual`; `checkDayRollover` перемальовує перемикач; `populateMonths` зберігає ручний місяць зі списку.
- **MONTH-OCH-HIDE (2.32.645):** `monthsForHideDialog`, явний вибір у `showMonthPickerModal`; `onMonthChange` знімає ручний режим на поточному місяці.
- **YEAR-4 (2.32.646):** `dateYearOk`, строгий `monthKey`, `excelDateToISO` (обгортка над `excelDateToISORaw`), `findBadDateIssues` у diag.js.
- **LABELS-NAME (2.32.647):** `avatarLetter`, `bankKeyText` (js/analytics.js).
- **LABELS-TEXT (2.32.648):** `formatTrashDateYear`, `notifTimeLabel` з роком, `conflictFlushCards` рахує записи, `bad-year` у `mapExcelExpenseRow`.
- **VIEW-FIT (2.32.650):** ResizeObserver у js/analytics.js (`bal-dyn-chart`), ранній скрипт theme-color після meta.
- **DIAG-TRUTH (2.32.651):** `recOnSentUpdate` (index.html) викликається з `recSentSet` (diag.js); `checksRenderMeta` ділить «Пройдено» й «Прострочено».
- **VIEW-TEXT-HINT (2.32.652):** `renderDataStatusDot` — «ще N →» → `goToCardDebtsTab`; CSS `.jdh-net.is-negative` у світлій темі.
- **RETEST-A-1 (2.32.653):** `excelDateToISORaw` — гілка Date враховує `d1904`.
- **RETEST-A-2 (2.32.654):** `routeMonoNotification` приймає `nav`, перевіряє `notifNavStale`.
- **RETEST-A-3 (2.32.655):** `NOTIF_SAVE_CHAIN`, `notifMasterTok` у `onMasterToggle`.
- **RETEST-A-4 (2.32.656):** `journalFilterOptions` — службовий перший, колізія підписів і id.
- **RETEST-A-5 (2.32.657):** `syncPurgedRegistry` / `syncPurgedRegistryOncePerPass` (перед `fetchFullReconcileRows`) читають `purged_records` за чекпоінтом `LS_KEY_PURGED_CKPT` і викликають `onRecordPurged`; `applyFullReconcileEffects` лише скидає `syncedUpdatedAt` зниклих (повторна відправка).
- **RETEST-A-6 (2.32.658):** `termsHold` у `saveInstallmentDrawer`.
- **RETEST-A-7 (2.32.659):** CSS `.jdh-net.is-negative` у світлій темі → `--ui-danger-text`.
- **RETEST-A-8 (2.32.660):** `ochScheduleMonthKeys` (payments.js) → `dataMonthKeys` (shell.js).
- **JOURNAL-GUARD-1 (2.32.661):** `startEditRecord` → `focusActiveEditField` для вже відкритого рядка.
- **JOURNAL-GUARD-2 (2.32.662):** `renderJournalView` домішує рядок `editingRecordKey` (`foundCount` окремо).
- **JOURNAL-GUARD-3 (2.32.663):** тригери `journal-month`, `close-journal` у `EDIT_CLOSE_TRIGGERS`; `guardEditOpener` для `shiftJournalMonth`, `onJournalDatePicked`, `closeJournal`.
- **JOURNAL-GUARD-4 (2.32.664):** `onSwControllerChange`, `hasUnsavedWork`, `flushPendingReload` (index.html), `shouldDeferSwReload`/`swReloadPending` (js/shell.js).
- **OCH-POLISH-1 (2.32.665):** `ochRowDue`/`ochNextDueOf` (js/payments.js) → `upcomingPayments`, `payInstallmentQuick`.
- **OCH-POLISH-2 (2.32.666):** `ochFirstDueMonth` (js/payments.js) → `ochAllocate`, `upcomingPayments`; `ochSegPick`→`iddUi`; `installmentRowSub` + advanceAt.
- **OCH-POLISH-3 (2.32.667):** `ochLastDue` (js/payments.js) → `ochScheduleSummary`.
- **OCH-POLISH-4 (2.32.668):** `ochBeforeStartText` (js/payments.js) → `addExpenseCore`, `saveRecordEditCore`; `OCH_DUP_OK.snow`, `OCH_EDIT_START_OK`.
- **OCH-POLISH-5 (2.32.669):** `draftDateRestore` (index.html) у `applyExpenseDraft`.
- **OCH-POLISH-6 (2.32.670):** `paymentsScreenModel` → `waitGroups`, `payWaitEl(rows, title, caption, groups)` (js/payments.js).
- **OCH-POLISH-7 (2.32.671):** `paySetDateHint`/`renderPayDateHint`/`payDateHintApply` (js/payments.js), `#pay-date-hint` під `#date-caption`.
- **PAGES-STUCK (2.32.672):** тести mono-connect/notif-archive/mono-flow/mono-inbox; `scripts/hooks/pre-push-guard.js` TZ=UTC.
- **DATA-EDGE-1 П1 (2.32.673):** `restoreCategory`/`restoreSubcategory`, `trashStructPushAll`/`trashStructPersist` (лише локально).
- **DATA-EDGE-1 П2 (2.32.674):** `uniqueAccountByName`, `restoreExpensesFromBackup`/`restoreDebtsFromBackup` (лічильники unlinked/notImported у підсумку).
- **DATA-EDGE-1 П3 (2.32.675):** `handleRestoreBackupFile` (токен `restoreFileSeq`), `restoreFileLabel`.
- **DATA-EDGE-1 П4 (2.32.676):** `importReplaceLumpDebts`/`importLumpRevert`, `handleImportFile` (lumpNote).
- **DATA-EDGE-1 П5 (2.32.677):** `clearAllData` (js/payments.js).
- **DATA-EDGE-1 П6 (2.32.678):** `applyFullReconcileEffects` (syncOfflineTooLong, recIsCleanSynced, syncPrevFullAt).
- **FORM-HOTFIX П1 (2.32.679):** прибрано `hintField`/`clearFieldHint`/`clearAllFieldHints`/CSS `field-hint`.
- **DATA-EDGE-2 (2.32.680):** П1: рівень підкатегорії при зміні категорії/назви з сервера.
- **DATA-EDGE-2 (2.32.681):** П2: категорія платежу ОЧ — останній платіж цієї ОЧ.
- **DATA-EDGE-2 (2.32.682):** П3: детермінований порядок рівних у потенціалі економії.
- **DATA-EDGE-2 (2.32.683):** П5: кеш мініграфіків за місяцями й тренд у «Додати частину».
- **DATA-EDGE-2 (2.32.684):** П6: Delete перед пробілом групування суми.
- **DATA-EDGE-2 (2.32.685):** П4: «Дохід ще не внесено» замість від'ємного балансу.
- **DATA-EDGE-2 П7 (2.32.686):** `renderPayDateHint` будує SVG-іконку.
- **DATA-EDGE-2 (2.32.687):** `sfPickRow` `touched`; `manual-flag` без стилів.
- **KB-CARET (2.32.688):** `beginKbFocusProxy` (гілка `auto`) `kbPreHideCaret`; `KB_AUTO_CARET_MS` у `handleKeyboardFieldFocusIn`; охорона фокусу `tests/kb-caret-guard.test.js`.
- **П0 (2.32.689):** лише тест `e2e/form-2`.
- **П1 (2.32.690):** `monoRefundRestoreBlock` у `restoreTrashItemCore`.
- **П2 (2.32.691):** `monoInbox.refundSeq`/`loadSeq` у `monoRefundStart`, `loadMonoInbox`.
- **П3 (2.32.692):** `monoCandSub`.
- **П4 (2.32.693):** `runMonoAddAll(ids)`, `monoAddAllSummary`.
- **П5 (2.32.694):** `monoReviewToast`, `monoInbox.autoTotal`.
- **П6 (2.32.695):** групування в `monoRefundToastPlan`.
- **П7 (2.32.696):** порядок у `monoDetailRecategorize`.
- **П8 (2.32.697):** `balOpenIncomes`, `.bal-addinc` у `js/analytics.js`.
- **MONO-FIX (2.32.698):** `restoreTrashItemCore` (`source === 'mono'`), `monoAutoReviewAll` (ID з моделі групи).
- **DATA-EDGE-3 П1 (2.32.699):** `fetchDeltaRows` (без маркера), `fetchFullReconcileRows` (empty-index), `syncOfflineTooLong`.
- **DATA-EDGE-3 П2 (2.32.700):** `importLumpRedundant` у `handleImportFile`.
- **DATA-EDGE-3 П3 (2.32.701):** `deleteCategory`.
- **DATA-EDGE-3 П4 (2.32.702):** `restoreTrashItem`.
- **DATA-EDGE-3 (2.32.703):** `restoreTrashItem` (finally).
- **DATA-EDGE-3 (2.32.704):** `skipEmptyRecon`.
- **OCH-DRAFT П1 (2.32.705):** `installmentLinkDetachedName`, `linkState` у `collectExpenseDraft`/`applyExpenseDraft`.
- **OCH-DRAFT П2 (2.32.706):** `payConfirmReplace`, `payQuickApply`.
- **OCH-DRAFT П3 (2.32.707):** `expenseCatRequired` в `addExpenseCore`.
- **OCH-DRAFT (2.32.708):** `payInstallmentPrefill`, `payQuickApply` — пошук ОЧ за id після вікна.
- **UI-SMALL П1 (2.32.709):** `ochFirstMonth` (js/payments.js).
- **UI-SMALL П2 (2.32.710):** `journalSigOf`.
- **UI-SMALL П3 (2.32.711):** `.pay-date-hint`.
- **UI-SMALL П4 (2.32.712):** `SYNC_MANUAL_LIMIT_MS`, `manualSyncStalled`.
- **UI-SMALL П5 (2.32.713):** `ADD_EXPENSE_INFLIGHT`, `payConfirmReplace`.
- **UI-SMALL (2.32.714):** `syncAbandonHung`, `syncEpoch` у `withSyncIndicator`.
- **UI-SMALL П6 (2.32.715):** `ochStartMonth`, `ochFirstMonth`, `ochGraphStart`, `ochChainStart` (js/payments.js).
- **UI-SMALL (2.32.716):** `ochChainStart` (js/payments.js) — перший місяць ланцюжка залишків.
- **BAL-CARD (2.32.717):** `toggleBalanceCard` (FOLD-FRAME), `#bal-add`, `.bal-fold`; FLIP-копії й плитки 2×2 прибрано.
- **BAL-CARD (2.32.718):** плитка «Вільні гроші» без «решта / на день».
- **BAL-CARD-2 (2.32.719):** рядок під «Вільними грошима» — `freePerDay` або частка доходу.
- **KB-JUMPS (2.32.720):** `kbV2Resized` — на закритті v2 нова висота вмісту в цілі зсуву.
- **KB-JUMPS (2.32.721):** `window.kbV2Fold` — перший кадр тримає верх і кнопки, далі `kbSetLift`.
- **KB-JUMPS (2.32.722):** `window.kbFoldCaret` з `foldMotion`.
- **KB-JUMPS (2.32.723):** `toastAlignPill`.
- **KB-JUMPS (2.32.724):** `s.fold` — незавершене згортання у v2.
- **KB-JUMPS (2.32.725):** на `visible` keep-lift звільняється (`return`), `kbKeepOnVisible` не викликається.
- **KB-JUMPS-2 (2.32.726):** `dropSheetFocusReturn` перед `closeAppModal` у підтвердженнях (`showConfirmModal`, `showMonthPickerModal`, `sheets.js`).
- **KB-JUMPS-2 (2.32.727):** `cddNoDebt` — перемикач (`cardSheetNoDebtOn`, `cdd.noDebtPrev`); кнопка видима, доки місяць не внесено.
- **KB-QUICK (2.32.728):** `.cdd-chip` — `transition` кольору --t-micro.
- **KB-QUICK (2.32.729):** `#cdd-paid-row` схований лише для нової картки; без боргу `.off` + `disabled`.
- **KB-QUICK (2.32.730):** `kbKeepRelease('return')` → `kbKeepSettleNow`.
- **KB-QUICK (2.32.731):** `#cdd-paid-row` — `!isNew && cdd.entered`, вирішується при відкритті.
- **KB-QUICK (2.32.732):** `#cdd-paid-row` схований лише для нової картки.
- **KB-RESUME-TAP (2.32.733):** `kbReturnTapArmed` → `entry.returnTap` у touchstart/`kbTapEnd`.
- **OCH-TILE (2.32.734):** `allPaid` у плитці «ОЧ» (`js/analytics.js`).
- **OCH-TILE-2 (2.32.735):** `ochMonthPayState`, `ochVisibleAccounts`, `#bal-inst-nobal` (`js/analytics.js`).
- **OCH-TILE-3 (2.32.736):** рядок `#bal-inst-nobal` → `goToInstallmentsTab`.
- **KB-RESUME-FINAL (2.32.737):** після повернення шторка лишається піднятою (`kbKeep`); `kbKeepSettleNow`, `kbReturnTapArmed` прибрано.
- **KB-RESUME-FINAL (2.32.738):** `html.kb-keep .drawer.open` — лише радіус; заливку 435 прибрано.
- **KEEP-LIFT-2 (2.32.739):** `kbKeepClipSet`/`kbKeepClipOff`, `--kb-keep-cut`; `tap-other` лише поза шторкою.
- **KEEP-LIFT-3 (2.32.740):** `KB_KEEP_DRAG_PX` 30, `kbKeepPulled`, `en.down`/`en.sc0`; `--kb-keep-cut` прибрано.
- **REG-740 П1 (2.32.741):** `preventDefault` на `tap-other`; `kbKeepClipWait`.
- **REG-740 П2 (2.32.742):** `payQuickAmount`.
- **REG-740 П3 (2.32.743):** `installmentLinkLostDraft`, `draft.lostInstallment`.
- **REG-740 П4 (2.32.744):** `ochMissingAccounts`, `ochMissingRow`.
- **REG-740 П5 (2.32.745):** `.bal-lab` переноситься при ≤360px.
- **REG-740 П6 (2.32.746):** текст `#bal-m-pct` без доходу.
- **V2-DEFAULT (2.32.747):** `kbMotionV2On` (`KB_V2_OFF_KEY`), `kbKeepCut`.
KB-RETURN-REST (2.32.748): kbReturnBegin/kbReturnEnd/kbReturnClick, html.kb-return-wait; перемикач kbReturnRestOn.
- Пара категорія+підкатегорія (Rev 2.32.590, CATPAIR-MERGE): `mdMerge` (`dom.pairs`), `catPairFix`, `conflictResolve` із `pairMine`.
- Шторка ОЧ (Rev 2.32.462, FORM-2): `openAddInstallmentModal` (створення), `openInstallmentEditor`, `iddCreate`/`saveInstallmentDrawer`, стан `IDD`, `iddSetMode`, `iddUi`, `iddMonthRender`, `iddFoldSet`/`iddToggleFold`/`iddFlash`, чисті `ochDateLong/ContractSummary/ScheduleDates/ScheduleSummary/ProgressView/MonthBlock/NewSaveEnabled`, `ochPayTouched` (авто ↔ ручний платіж), `ochDateShort/ochDateFull` (підпис дати, FORM-2B), пробіли тисяч під час набору — `amountTypedState` (js/shell.js, Rev 2.32.552 AMOUNT-EDIT; разом із `amountPasteResult`, `amountApplyTyped`, `amountFocusSelect`/`amountReselect`/`amountSelectAll`, `isMoneyField`, `AMOUNT_MAX_DIGITS` і слухачами input/beforeinput/paste/compositionend/focusin/selectionchange/mouseup в index.html — для всіх полів суми). Специфікація `docs/specs/FORM-2.md`; тести `tests/form-2.test.js`, `e2e/form-2.spec.js`. **Rev 2.32.572 (OCH-SHEET-ID):** шторка тримає саму ОЧ — `editingInstallmentRef`; позицію дає `iddCurrentIdx()` (через `ochLinkFindIdx`), відкриту ОЧ видалено → `iddGoneClose()` (тост, шторка закривається).
- Списки «Борги»/«ОЧ» (Rev 2.32.463, LIST-1): `cardRowState`, `cardListTotals`, `installmentListTotals`, `installmentRowSub`, `listDaysWord`, `instRowModel`, `updateBankDebtTotal`, `updateInstallmentSummary`. Специфікація `docs/specs/LIST-1.md`; тести `tests/list-1.test.js`, `e2e/list-1.spec.js`.
- Згортні блоки (Rev 2.32.464, FOLD-SMOOTH): `foldMotion` (WAAPI; з 2.32.483 верх шторки лише clip-path зверху + FLIP усіх елементів над і під блоком, без translate шторки), `.fold-hold`, подія `fold-anim` (+ samplesBelow/scroll/tail, FOLD-JITTER); виклики з `cddToggleCard`, `iddToggleFold`. Специфікація `docs/specs/FOLD-SMOOTH.md`; `e2e/fold-smooth.spec.js`.
- Висота шторки з клавіатурою (Rev 2.32.465, KB-MAXH): `kbSheetTopGap`/`kbSheetBottomGap`, `kbMeasureNatural` (з 2.32.479 без `.fold-hold`), `kbMeasureRest` (2.32.485: висота шторки в справжньому спокої без `kb-sheet`, ціль росту при закритті), `kbRestMaxHeight`, `kbSheetNaturalRefresh`/`kbSheetNaturalSync` (window), `kbFlipScroll(…, grow)`, `closeTopTrajectory`, `exitKbSheet` (гілка росту); тести `tests/kb-maxh.test.js`, `e2e/fold-smooth.spec.js` №4–6.
- Рух шторки лише зсувами (Rev 2.32.491, SHEET-MOTION-3; прапор `kbMotionV2`, `kbMotionV2On`/`toggleKbV2`): `kbV2Eligible` (ОЧ, картка, iPhone-портрет), `kbV2Enter`/`kbV2Leave` (клас `kb-v2`, інлайн `height` спокою), `kbV2Plan`/`kbV2Cap` (L і hid), `kbV2Sync`/`kbV2MoveBar`/`kbV2Probe`/`kbV2Close` (ряд кнопок: липкий зсув + FLIP transform; зсув для закриття міряє `kbV2Probe` у `kbPlanBuild`, 2.32.492), `kbV2Hidden` (прокрутка до поля), `window.kbV2Fold` (блоки з клавіатурою, без анімації); CSS `html.kb-sheet.kb-v2`; тести `tests/sheet-motion-3.test.js`, `e2e/sheet-motion-3.spec.js`.
- «Зберегти» під час редагування витрати (Rev 2.32.452, EDIT-SAVE-TABBAR): `revealEditSave` (index.html, біля `beginEditRecord`) + `scroll-padding-bottom` у `.main-col` (css/app.css); слухач `focusout` панелі повторює прокрутку після закриття клавіатури.
- Excel: `handleImportFile`, `importEnsureAccounts`, `askImportNewAccounts`; суми боргів і ОЧ — `excelImportAmount` (Rev 2.32.576), збереження й підсумок — `importSaveDomain`/`importSummaryText` (2.32.577), стовпці боргів «Історії» — `excelDebtColumnsFor` (2.32.578, новий список на кожен файл).

## Push-сповіщення
- Клієнт: `requestPushSubscription` 8495, `openPushActionDb` 8540, `queuePushAction` 8699, `handlePushAction` 9235, `pendingPushState` 8684. Повернення на екран: `pushResumeCheck` (Rev 2.32.531, MT-01: IndexedDB одразу й через `PUSH_IDB_RECHECK_MS` 0,5/1,5/3 с; `checkPendingPushFromIdb`). SW `notificationclick` шукає вікна з `includeUncontrolled`. Декларативний пуш іншого учасника (Rev 2.32.532): `parseActorDeepLink` + гілка в `handleMonoHash` (`#actor/<target>/<push_id>`); сервер `declarativeNavigate`, `pickFormat` (_shared/push.ts), секрет `APP_URL`. Дотик зі згорнутого застосунку (Rev 2.32.546, RESUME-TAP): SW `writeShownPush` (ключ `shown`), сторінка `pushTapGuessCheck` → `readAndClearPushShown` → `pushTapGuess` (звірка з `getNotifications`), дубль за `handledPushIds` у `queuePushAction`.
- Service Worker `sw.js`: обробник `push` (~177), `CACHE_NAME`. Серверні функції змінює лише чат.
- Отримання сповіщень (Rev 2.32.298, PUSH-RCPT): воркер `rcptRecord`/`rcptWrite` (черга IndexedDB `budget-app-push-receipts`), сторінка `pushReceiptTrim`, `flushPushReceipts` (виклик з `requestPushSubscription`), `pushReceiptFromTap` (з `handleMonoHash`, декларативний формат); подія `push-receipt-fail`.

## Діагностика: бортовий самописець (Rev 2.32.260, REC-1)
- Код: блок «REC-1» у `index.html` перед `sendDebugLog`: чисті `recSanitizeEvent`, `recTrim`, `recChunk`, `recLimitReport`, `recRateCheck`, `recQueueAdd`, `recReportCode`, `recDetectSheetJump`, `recFieldHidden`; рантайм `recPush` (з `pushDebugEvent`), `recMirrorSave/Load` (IndexedDB, ключ `budget-rec-buffer-v1`), `recSendParts`, `recDeliver`, `recFlushQueue` (черга `budget-rec-queue-v1` в IndexedDB), `recTrigger` (автозвіт), `recReportNow` (кнопка), `recBgStart` (стартує з застосунком, слухачі vv/focus/visibility/touch). Стан `recBgOn`/`recOn()` оголошені на початку скрипта. Старий ручний запис (`startDebugRecording`, шторка `debug-record-drawer`) лишився в коді недосяжним з інтерфейсу.
- UI: «Сервіс → Допомога» (картка `rec-report-btn` → шторка `rec-report-drawer`: стани sending/sent/offline, код `MT-ММДД-NNNN`), «Для розробника» (`testing-drawer`: «Надіслані звіти», «Скопіювати запис», «Розширена діагностика», «Перевірка цілісності даних»).
- Буфер: останні 2 хв (`REC_WINDOW_MS`), до 1200 подій; події лише з білих списків `REC_ALLOWED_TYPES` / `REC_ALLOWED_KEYS` (без сум, назв, описів, email, токенів; рядки очищаються від email, uuid, довгих чисел). Звіт ≤ 450 КБ (`REC_MAX_REPORT_BYTES`), ділиться на частини ≤ 150 КБ і ≤ 600 подій.
- Автозвіти (`scenario='incident'`): помилка JS, помилка синхронізації, `sheet-jump` (рух листа >20 пт і назад за 600 мс), `field-hidden` (поле у фокусі під клавіатурою), `push-no-open` («Вхідні» не відкрились за 3 с після тапу по push). Не частіше 1 звіту кожного типу за 10 хв, не більше 20 на добу. Кнопка «Повідомити про проблему» (`manual`) без обмежень.
- Формат рядка `client_debug_logs`: `scenario='incident'`, `app_version`, `device` (userAgent, platform, screen, standalone, iosVersion, `appVersion`, `theme`, `online`, `sw`, `sdk`, `trigger`, `report: { code, trigger, part, parts, wall }`), `events` (масив подій: `t` мс від старту сторінки, `wall` мс від епохи, `type` + технічні поля).
- SQL для чату (усі частини звіту за кодом): `select id, created_at, device->'report'->>'part' as part, device->'report'->>'trigger' as trigger, jsonb_array_length(events) as n from client_debug_logs where scenario = 'incident' and device->'report'->>'code' = 'MT-1106-0193' order by (device->'report'->>'part')::int;` Події: `select e from client_debug_logs l, jsonb_array_elements(l.events) e where l.scenario = 'incident' and l.device->'report'->>'code' = 'MT-1106-0193' order by (l.device->'report'->>'part')::int, (e->>'wall')::bigint;`
- Закриття без змін кореня (Rev 2.32.489, KB-CLOSE-PHASE): `kbCloseRootQ`/`kbCloseTabQ` (черги записів кореня й таббару), `kbCloseRootFlush`/`kbCloseTabFlush`, `kbCloseMaxH` (змінна на шторці), `kbPhaseT0` (з 2.32.490 завжди null: фазу знято), `finishExit` чекає `.fold-hold`.
- План закриття (Rev 2.32.488, KB-CLOSE-ZERO): `kbPlanBuild`/`kbPlanTake`/`kbPlanInvalidate`/`kbPlanSchedule` (готує висоту спокою й FLIP, поки клавіатура відкрита; ResizeObserver і scroll інвалідують), `kbFlipRead` (вимір FLIP окремо від запуску `kbFlipScroll`, `opts.pre`); `exitKbSheet` з планом не читає розкладку (`cacheHit`).
- Підйом листа (Rev 2.32.267, Web Animations API): `kbSetLift` (перша нога; зміна цілі посеред руху: діюча анімація не чіпається, нова зі `startTime = timeline.currentTime + KB_LIFT_LEAD_MS` з положення й швидкості старої на цей момент, стара скасовується трохи після); модуль `kbMotion` (`// KB-MOTION-BEGIN…END`, один закон: 250 мс, `KB_MOTION_CURVE`; запис змінних руху поза модулем лише через `kbMotionVar`), `kbFlipScroll` (FLIP-прокрутка: `kbStartFieldScroll` при фокусі, `kbCloseScroll` при закритті; Rev 2.32.272), `kbMeasureBase`/`kbSessionBase` (база висоти на час відкриття), `recCheckSheetRest` (самоконтроль), `kbLiftState`, `kbLiftTransform`, `kbLiftCommit` (закриття посеред підйому), `kbLiftStop`/`kbLiftFinish`; клас `kb-lift-js` вимикає CSS-перехід `transform` на час руху; `--sheet-lift` = кінцева ціль, `--sheet-lift-target` дублює. `sheet-anim` close має `samplesExt`.
- Прокрутка до поля (Rev 2.32.264): `kbStartFieldScroll` (з `kbPipeAnimate`), `computeFieldScrollTarget`, `kbBezier`, `kbScrollDone`/`kbScrollWaiters`; курсор (`kb-sheet-moving`) знімає `beginSheetMoving.finish` після неї й `getAnimations()`.
- `kb-geometry` (Rev 2.32.262): `recordKbGeometry('vv-settled')` через 450 мс після зміни висоти клавіатури та `'rest-settled'` після зняття `kb-open`: `sheetTop/Bottom/Height`, `fieldTop/Bottom`, `kbHeightCalc`, `drawerScrollHeight/ClientHeight`, `drawerScrollTop`, `actionsTop/Bottom` (прикріплений блок кнопок, `kbStickyBarOf`, Rev 2.32.263).
- Діагностика шторок (Rev 2.32.470, SHEET-DIAG): `sheetVisTop`/`sheetScrollDiag` (js/diag.js) додають до `sheet-open`/`sheet-close`/`sheet-anim`/`kb-geometry` поля `drawerVisTop`, `bodyScrollTop/Max`, `deleteTop`; `sheet-anim` (close) — `samplesScroll`, `samplesVisTop`; подія `sheet-scroll` (`onSheetScrollRec`, жест із тишею 150 мс). `drawerTop` лишається розміткою без `clip-path`.
- Відскок шторок (Rev 2.32.474, SHEET-FIT): `sheetFitScroll`/`sheetFitSchedule` (index.html біля `kbMotionVar`) — `sheet-noscroll` при надлишку ≤ 16 пт; `overscroll-behavior-y:none` для шторок форм (css/app.css після `html.kb-sheet .drawer.open{ overflow-x:hidden`).
- Поле з фокусом (Rev 2.32.475, SHEET-FIT рев. 2): `kbFieldBoxOf` (рамка `.ff`) у `kbStartFieldScroll`; `foldMotion.done` викликає `kbMotionReveal` після розгортання.
- Кнопки ОЧ на закритті (Rev 2.32.476, OCH-BTN): `kbBtnExtras` + `exOwn` у `kbFlipScroll` (FLIP закріпленого ряду й «Видалити»); `finishExit` гасить зсув розкладки при знятті `kb-sheet`.
- Тести: `tests/rec-recorder.test.js` (буфер, приватність, частота, частини, черга), `e2e/cloud/rec.spec.js` (звіт частинами на тестовому сервері, офлайн-черга).
- E2E: `npm run e2e` (WebKit); симулятор `npm run e2e:ios` лише на прямий запит чату.

- Перехід за адресою `#mono/<id>` і запасне повідомлення (Rev 2.32.278, PUSH-2): `parseMonoDeepLink`, `handleMonoHash`, `routeMonoDeepLink`, `syncAppVisible`, `monoNewToastPlan`, `monoNewToastCheck` (поруч із `routeMonoNotification`); дія `mono-deeplink` у `handlePushAction`.

## Вхідні Monobank: повернення (Rev 2.32.330, MONO-REFUND)
- Модель: `monoNetUah`, `monoRefundedUah`, `monoSuggestLabelText`, `inboxRowModel(row, accounts, suggestMap)`; завантаження `loadMonoInbox` (+ `loadMonoSuggestRows`); рядок `monoInboxRowHtml`.
- Діалог і застосування: `monoRefundStart` (`mono_refund_options`), `monoOptionsSorted`, `monoRefundApplyCall`, `monoConsiderSuggested`, `monoRefundPickFromLabel`, `monoRefundApply`, `monoRefundUndoStart/Run`.
- Тост автоповернення: `monoRefundSignal` (виклики з `applyHeadsCounters` і `refreshMonoNewCount`), `monoRefundToastPlan`, ключі `MONO_REFUND_AT_KEY`, `MONO_REFUND_SEEN_KEY`; `toastModel('mono-refund-auto')`.

## Лапка Monobank, автододані, кнопки-категорії (Rev 2.32.331, MONO-FLOW)
- Лапка: `monoHeaderModel`, `updateMonoBadges`, `monoLoadConnection` (виклики з `runSyncCheck` при повній звірці й `recordManualFullSync`), кеш `MONO_HEADER_KEY`; лічильники `planSync.counters.monoAutoReview`.
- Автододані: `loadMonoInbox` (+ `autoRows`), `monoAutoGroupModel`, `monoAutoGroupHtml`, `monoAutoRpc`, `monoAutoFinish`, `monoAutoReviewAll`, `monoAutoRecat`, `monoAutoRevertStart`, `monoDetailRecategorize` (режим `isAuto` у `openMonoDetail`).
- Категорії: `monoSuggestOptions`, `monoCatLabel`, `monoAcceptOption`, `addAllCandidates` (рівно один варіант). Налаштування: `onMonoToggleAutoAdd`.
- Закриття шторок із підтвердженням (Rev 2.32.376, DS-4c): `js/sheets.js` — `requestCloseSheet`, `sheetIsDirty` (`SHEET_DISCARD_FORMS`: card/inst/income/struct/mono/debug), `showSheetDiscardConfirm` (app-modal), `sheetWhenKeyboardSettled`; знімки полів `monoDetailSnap` (index.html), `debugRecordSnap` (js/diag.js); подія `sheet-discard`.
- Навігація й стан (Rev 2.32.429, NAV-STATE): `js/sheets.js` — `MutationObserver` за класом `open` на `.drawer` скидає `scrollTop` при відкритті (`sheetScrollResetOnOpen`); `js/shell.js` — `tabRepeatTap`/`tabCollapseExpanded` (повторний тап по активній вкладці: згорнути розгорнуті картки цієї вкладки + `smoothScrollToTop`, миттєво при «зменшити рух»), викликається з `finishGesture` таббару (index.html); заголовок шапки при лапці на ≤ 360 pt — `html.mono-paw-on .page-header-text h1` (css/app.css).
- Шторка «Для розробника» і експерименти (Rev 2.32.432, TEST-CLEAN): розмітка `#testing-drawer` (index.html): Самописець (`#rec-report-row` → `openRecReport`) → Діагностика → Дані → «Експерименти» (`#testing-variants-label` + `#testing-variants-list`, показується лише коли в `TEST_VARIANTS` є запис: `renderTestingDrawer`, CSS `.chk-label.hidden`) → Середовище. Реєстр `TEST_VARIANTS` порожній; механізм `getVariant`/`setVariant`/`pruneVariants`/`getVariantsSnapshot` (`device.variants`) лишився для майбутніх експериментів. Прибрано: `login-arrows` (readonly, `login-ro`), `autofill-guard` (cloud-lazy/search-type/combined), `login-lab.html`.
- Піднята шторка keep-lift (Rev 2.32.433–440, KB-RESUME…-8; з 2.32.440 — звичайна поведінка, без перемикача й без гілки proxy-tap): чисті `KB_KEEP_FOCUS_MS`/`KB_KEEP_DRAG_PX`, `kbKeepTouchKind`/`kbKeepOutcome`, запис `kbResumeBegin`/`kbResumeEnd` (подія `kb-resume`; поле `variant: 'keep-lift'` лише в подіях keep-lift), у модулі клавіатури стан `kbKeep`/`kbKeepAcceptUntil` і `kbKeepEligible/Enter/TouchEnd/Release/Emit` (клас `html.kb-keep`, CSS заливки під піднятою шторкою — біля `.drawer`); виклики: гілка «клавіатура закрита» і гілка `kbKeep` у `touchstart`, `kbTapEnd` (`start.keepNative` → `kbKeepTouchEnd`), `touchmove` (міряє `moveMax`), `touchcancel`, `correctPanIfNeeded` (приймання зсуву), охоронці `kbKeep` у `exitKbSheet`, `updateKbSheetGeometry`, `handleKeyboardFieldFocusIn/Settle`, `focusout`, vv resize, `kbResetOnBackground`, `enterKbSheet`. KB-RESUME-6: `kbKeepCenterPlan` (чиста, закон центрування iOS), `kbKeepUngrown` (2.32.439: виміри без застосованого збільшення, `growBefore`), `kbKeepGrowApply/Clear` (inline min/max-height піднятої шторки; знімається в `exitKbSheet`, `kbKeepRelease` не tap-field, `handleKeyboardFieldFocusIn` для іншого поля). KB-RESUME-7: знімок `kbBlurSnap` (`kbBlurSnapNote` у vv resize, `kbBlurSnapOnBlur`), `kbKeepDecide` + чисті `kbKeepEntryBy`/`kbKeepPickKbH`/`kbKeepLiftPlan`/`kbKeepShieldMs`; спокій без переходу `kbKeepRest`, підйом `kbKeepOnVisible` → `kbKeepRunLift` (подія `kb-resume-lift`), щит `kbKeepShieldOn/Off`, повторний hidden `kbKeepBackAgain`.
- Закрита ОЧ (Rev 2.32.441, OCH-CLOSE): чисті `installmentPaidOffState` (поріг `PAIDOFF_THRESHOLD` 10; джерела chain/debt), `isInstallmentPaidOff(records, threshold)`, `paidOffHideFromMonth`; обгортки `installmentPaidOffOffer(name, month)`, `installmentPaidOffNow(name)`, `offerPaidOffOnTransition(name, wasPaid)`; діалог `offerHidePaidOffInstallment` → `applyHideInstallmentFrom`. Виклики переходу: `addExpenseCore`, збереження редагування витрати (`paidLink`), `saveInstallmentDrawer`; підпис у `populateInstallmentTable` (`.cdr-paidoff`).
- Сповіщення card-deadline (Rev 2.32.443, CARD-DUE): `routeForPushType` (case `card-deadline`), `highlightBankRows` (поряд з `highlightInstallments`), гілка `debts` з `bankIds` у `handlePushAction`, `notifIdSet`, мапи `PUSH_TOAST_SETTING`/`PUSH_TYPE_LABELS`/`NOTIF_ICON_BY_TYPE`, `sw.js` `openForPush` (bankId/bankIds), старт-парсинг `pushActionParams`; сервер: `DELIVERY` у `_shared/push.ts`.
- Чернетка витрати (Rev 2.32.444, DRAFT-HINT): `collectExpenseDraft`, `saveExpenseDraft(keepAt)`, `hideDraftHint`, `draftExpired` (7 діб), `draftHintText` (Київ), `restoreExpenseDraft` → `applyExpenseDraft`, `discardExpenseDraft` / `undoDiscardExpenseDraft` (`draftUndoSnapshot`, 5 с; скидання в `performSwitchTab` у js/shell.js і в `addExpenseCore`).
- Збереження з форм без втрати (Rev 2.32.553, SAVE-KEEP): `saveRecordSafely(save, push, rec, list, snap)` (біля `reportSaveResult`) → `local`/`cloud`/`none`; при `none` відкіт `saveKeepRollback`, пізній успіх push `saveKeepLate`, тост `saveKeepNotice`; `recInCloud`, `SAVE_KEEP_CLOUD_MS` 15 с, `ADD_EXPENSE_RETRY` (той самий id повтору). Викликачі: `addExpenseCore`, `saveRecordEditCore`, `saveIncomeDrawerCore`, `saveCardDebtDrawerCore`, `saveInstallmentDrawerCore` (обгортки без Core — `actionGate`). Тести `tests/save-keep.test.js`.
- Введення під час збереження (Rev 2.32.558, SAVE-TYPING): `EXPENSE_FORM_EDITS` (лічильник input/change, слухачі біля `rolloverState`), `expenseFormMark` / `expenseFormKept` (біля `ADD_EXPENSE_RETRY`), `resetExpenseFormKeepingNew(kept)` (біля `resetExpenseForm`); виклик у `addExpenseCore`. Тести `tests/save-typing.test.js`, `e2e/save-typing.spec.js`.
- Окремий повтор невдалої витрати (Rev 2.32.559, SAVE-RETRY): `ADD_EXPENSE_PENDING`, `expensePendingNotice`, `retryPendingExpenses` (виклик під час повтору → `RETRY_PENDING_AGAIN`, ще одна спроба після, Rev 2.32.563) (біля `ADD_EXPENSE_RETRY`); гілка `'none'` в `addExpenseCore`, автоповтор після вдалого додавання й на `online`.
- Видалення й зміна під час запису (Rev 2.32.565, SAVE-DEL/SAVE-NEWER): `deleteRecord` → `saveRecordSafely` (false при `none`); `saveKeepNewerNotice` (біля `saveKeepNotice`), порівняння полів до/після запису в `saveRecordEditCore` і `saveIncomeDrawerCore`. Тест `e2e/save-del.spec.js`.
- Умови й створення рахунків (Rev 2.32.560, SAVE-TERMS): `saveRecordSafely(…, inCloud)` з `accInCloud`, `SAVE_KEEP_ACC_PENDING`; викликачі `saveCardDebtDrawerCore`, `saveInstallmentDrawerCore`, `addBankAccount` (→ false), `cddCreate`, `iddCreate`. Тести `tests/save-terms.test.js`, `e2e/save-terms.spec.js`.
- Синхронізація, RT-GAP (Rev 2.32.445): `setupRealtimeSync` (колбек статусу підписки: `SUBSCRIBED` → `syncCheck('rt-subscribed')`, `RT_SUBSCRIBED_MIN_MS`, `rtSubscribedAt`), `scheduleRealtimeSyncCheck(table)` + `syncRtTables`, `runSyncCheck` (читає й чистить `syncRtTables`), `planSync(…, { rtTables })` → `plan.rt`, `SYNC_DELTA_OVERLAP_MS` = 10 с (`syncDeltaFrom`, `applySyncMarker`); тип самописця `rt-status`.
- Редагування запису під час синхронізації, EDIT-KEEP (Rev 2.32.568): перебудова списку записів — `writeRecordsListHtml` (`renderRecords`, `setJournalListHtml`) з `editDraftCapture`/`editDraftRestore`/`editDraftChangedFields` (незбережені поля відкритої панелі переносяться); утриманий рядок відкритого запису (`pullExpensesCore`/доходи) → `editHeldTables`, після закриття редагування `editHeldFlush` → `syncRtTables` + `syncCheck('edit-close', { force: true })`.
- Таббар і kb-open (Rev 2.32.446, KB-TABBAR): `kbOpenReleaseIfIdle(why)` поряд із `kbResetOnBackground` (виклики: `handleKeyboardFieldFocusSettle` без шторки, `kbResetOnBackground`, `visibilitychange visible`); `kb-open` ставить `handleKeyboardFieldFocusIn`, знімають vv-resize-слухач (KB-5b), `exitKbSheet(true)`, запобіжник 700 мс і ця функція.
- Жест закриття шторки (Rev 2.32.448, SHEET-DRAG; js/sheets.js): `SHEET_SWIPE_EXCLUDE`, `SHEET_SWIPE_HEADER_ONLY`, чиста `sheetSwipeStartAllowed(drawer, target, headerZone)`, `initDrawerSwipeToDismiss` (pointer-шлях для миші/пера і смужки-заголовка; touch-шлях для вмісту; `swallowNextClick`), `sheetSwipeBlockedWhy` без змін.
- Рядок прив'язки ОЧ у формі витрат (Rev 2.32.449, OCH-LINK-TOKEN): `renderInstallmentLinkHint` (index.html; один блок `#installment-link-hint` + бурштиновий `#pay-similar-hint`), `ochLinkContext`, `fitLinkLadder`/`fitInstallmentLinkHints`, `openLinkedInstallmentFromForm`; чиста логіка в js/payments.js: `ochPaymentNumber` (єдине k з n для «Платежів» і форми), `ochLinkShow`, `ochLinkHasDuplicate`, `ochLinkLadder`, `ochLinkSimilarLadder`, `ochLinkSuggestLadder`; стан `payLinkMonth` (місяць платежу з «Платежів»).

- «Сервіс» і налаштування (Rev 2.32.468, SVC-SET): розмітка `#view-service` (групи `.svc-group`/`.svc-row`), `#settings-drawer` (Загальні, Допомога, Про застосунок, Для розробника), `#whatsnew-drawer`; `WHATS_NEW`, `devToolsOn/setDevTools/applyDevToolsUI` (`budget-dev-tools-v1`), `renderSettingsExtra/renderSettingsAbout`, `settingsGo`, `openWhatsNew/closeWhatsNew`, `openRecSentFromSettings`. Специфікація `docs/specs/SVC-SET.md`.
SNAP-CLEAN (2.32.749–752): kbRestNow/kbBackFromAway/kbExitFinish, html.app-away; themeSystemCheckLater (js/shell.js); перемикач `budget-kb-return-rest-off`.
RETURN-SOFT (2.32.754): kbSoftHold/kbSoftOnVisible/kbSoftLower/kbSoftDrop, `budget-kb-return-soft`, KB_RETURN_HOLD_MS.
RETURN-EDGE (2.32.755–757): kbHiddenHandled, kbSettleClose, THEME_STABLE_MS.
RETURN-SOFT-2 (2.32.758): kbSoftSchedule/kbSoftRunHold/kbSoftRunRelease, KB_SOFT_* (замість KB_RETURN_HOLD_MS).
RETURN-CLEAN/STABLE (2.32.759–765): kbSnapOn/kbSnapOff/kbBarRun, kbSoftLabel, kbStuckArm/kbStuckCheck.
RETURN-SIGNS (2.32.766–769): kbSignLower (спільний вихід), kbAwayArm (А), kbFlipNote/kbFlipArm/kbVvHeld (Б, 573), KB_TAB_DUR_MS.
RETURN-EARLY (2.32.770–771): kbEarlyArm/kbEarlyTry/kbEarlyGo, KB_EARLY_MS; параметри руху kbSoftLower(branch, by, motion).
RETURN-SYNC (2.32.773–777): kbBaseSync/kbVvHeld (замість kbFlip*), KB_SOFT_FULL_WAIT_MS, kbRefocus.
RETURN-KEEP (2.32.778–779): kbHealNote/kbRefocus(field, by), kbSoftPrewarm, KB_EARLY_DELAY_MS.
RETURN-KEEP-2 (2.32.780): модуль kbStay* (режим «клавіатура лишається»), kbStayOn/kbSoftKeyOn.
RETURN-KEEP-3 (2.32.781–785): kbStayFull, kbKnown*, kbStripe*, kbStayBlink/kbStayTry/kbModeRestore, kbStayTapAt.
RETURN-CALM 3 (2.32.802): клавіатуру сховано на виході — kbExitLower / kbExitSettle (замінили стан Y 796–797: kbExitBack/Swap/Ok видалено).
OCH-PAID (2.32.803): ochPayBlock у js/payments.js — відмова перед payQuickApply / payApplyPrefill.
CARET-KEEP (2.32.804): kbRefocus зберігає виділення; kbUserTyped і kbComposing — поруч із правилами kbStay.
HIDDEN-REAL (2.32.805): tests/hidden-guard.test.js; ochMissingRow — статус закритої ОЧ.
RETURN-RULES (2.32.806): kbReturnLower, kbLeaveStart/kbLeaveHold, kbExitLower/kbExitSettle, KB_RETURN_DELAY_MS; kbBaseSync скидає базу після росту vv понад 120 pt. Замінює RETURN-KEEP/SIGNS/EARLY вище.
RETURN-RULES (2.32.807): перемикачів повернення й kbRestNow немає; kbAway лишився для першого дотику.
RETURN-RULES (2.32.809): kbLeaveStart перевіряє за 50 мс, чи vv уже повна (kbExitLower).
- Rev 2.32.810 OCH-LIVE: addExpenseCore — «Залишок внеску змінився»; OCH_AMOUNT_AUTO, ochAmountAutoSet/Get (index.html, поруч з OCH_DUP_OK).
- Rev 2.32.811 OCH-LIVE: renderDashboard (js/analytics.js) — порожній стан враховує ochVisibleAccounts(month).
- Rev 2.32.812 OCH-LIVE: retryId у перевірці внеску бере ADD_ATTEMPT.id; alBefore.closed.
- Rev 2.32.813 OCH-LIVE: paidOff813 у addExpenseCore — погашений борг теж «усі сплачено».
- Rev 2.32.814 JOURNAL-LINK: installmentLinkBadgeHtml(rec, cache) — нижній рядок картки; journalSigOf враховує номер платежу.
- Rev 2.32.815 OCH-PLAN: ochAllocate (вікно ±5 днів, банк рахує кількість), ochMissed, ochAfterEnd, ochMissedText (js/payments.js, index.html).
- Rev 2.32.816 OCH-STACK: ochStackModel, iddStackRender/Toggle/Click, payStackStart/Apply/GoBack (js/payments.js); блок #idd-stack у iddMonthRender.
- Rev 2.32.817: iddStackToggle → foldMotion + список із заголовком, перехресне гасіння стосу (js/payments.js).
- Rev 2.32.818 OCH-MONO: ochMonoMatch, monoDupFind/Ask, ochMonoLoad/Confirm, monoRowById (js/payments.js); MONO_COLS (index.html).
- Rev 2.32.819 OCH-PAYLIST: payWaitPay / payStackRun, ochMonoLoad(true), openInstallmentFromPayments({stack}) (js/payments.js, index.html).
- Rev 2.32.820 OCH-CLOSED: ochCloseState / ochIsClosed / ochClosedFrom, ochClosedModel, екран och-closed-screen (js/payments.js); видимість — isInstallmentVisibleForMonth (index.html).
- Rev 2.32.821: kbReturnMotion(shown) — KB_SHOWN_DELAY_MS/KB_SHOWN_DUR_MS для visible після hidden (index.html).
- Rev 2.32.822: applyLiveSheetLift синхронізує ряд кнопок і план закриття (kbV2Probe), коли міняється лише kbV2.hid (index.html).
- Rev 2.32.823: dateSource 'schedule' (payDateHintApply; скидання в addExpenseCore, resetExpenseForm, saveExpenseDraft).
- Rev 2.32.824: ochTarget / ochCapAmount / ochCapList / ochRetarget / payStackDoneText (js/payments.js); ochAllocFor несе al.debt.
- Rev 2.32.825: addRetryId, askKey у OCH_DUP_OK (index.html).
- Rev 2.32.826: purgeRefOf / purgeRefFind / purgeActiveText; purgeAccountPlan з account — без пошуку за назвою (index.html).
- Rev 2.32.827: ochAllocate — подія залишку несе місяць m і закриває лише rows.month < m (js/payments.js).
- Rev 2.32.828: ochRowPay (сума місяця в resolveInstallmentFact), ochProgressView(…, closed) (index.html).
- Rev 2.32.829: pointerdown по сфокусованому полю суми знімає __amtSelPending (index.html).
- 2.32.830: ochClosedInMonth (index.html), ochPayCaption/ochMonthPayState (js/analytics.js).
- 2.32.831: installmentLinkOptionsHtml/ochByKey/expLinkKey (index.html) — значення списку ОЧ є id.
- 2.32.832: ochMonoFresh/ochMonoDrop/monoDupHit (js/payments.js).
- 2.32.833: iddRefreshOpen (index.html) викликається з renderAll; повернення в «Платежі» — payStackReturn.fromPayments / ochMonoBack.fromPayments.
- 2.32.834: kbLeaveStart (index.html) опускає форму через 50 мс після blur без hidden.
- 2.32.835: ochMonoFresh (js/payments.js) — межа MONO_FRESH_WAIT_MS 2,5 с.
- 2.32.836: згода «Зберегти так» — OCH_DUP_OK.sflag/snow тримають ключ (ОЧ, дата, текст).
- 2.32.837: instRowModel дає due/got; installmentListTotals бере їх для несплаченого рядка.
- 2.32.838: amountTapEnd (index.html) — курсор після другого дотику по сумі.
- 2.32.839: ochRetarget (js/payments.js) не чіпає суму за незавершеної спроби.
- 2.32.840: instRowModel.due обмежений залишком боргу.
- 2.32.841: dev/bar-lab.html — проба смужки; sw.js її не перехоплює.
- 2.32.842: bar-lab відкривається з ?v=2.
- 2.32.843: kbBar* (index.html, після kbBaseSync) — прибирання смужки дотиком.
- 2.32.844: bar-lab відкривається з ?v=3.
- 2.32.845: kbStayTake/kbStayJudge/kbStayEnd (index.html) — чи лишити клавіатуру після повернення; kbStayHeights — пам'ять висот (budget-kb-stay-v1); KB_LEAVE_OUT_MS 700 замість 50 мс.
RETURN-SOLID 2 (2.32.798): kbCenterArgs / kbV2CenterPad / kbV2HandWatch (поле у верхній половині, s.extra), умова kbH у computeFieldScrollTarget.
RETURN-CALM 1 (2.32.800): kbUnder* і .kb-under видалено.
RETURN-CALM 2 (2.32.801): kbBarPin (межа прокрутки поля); kbV2CenterPad і s.extra видалено; «Видалити» їде з рядом (kbV2MoveBar).
RETURN-CALM 3 (2.32.802): kbExitSettle також на visible; kbBarPin діє і в докрутці keep-lift.
RETURN-KEEP-4 (2.32.786–787): kbStayDrop, kbStripeSwap/kbStripeLower (kbStayBlink/kbStayTry прибрано).
RETURN-FINAL (2.32.788–791): kbStayWanted/kbStayOn (типово увімкнено), kbDropCancel, KB_KEEP_DELAY_MS.
RETURN-HOTFIX (2.32.792–793): kbKnown.fields/kbKnownStripe, kbExitSeen/kbAutoAllowed; 2.32.794–795: kbStripeSwap (без опускання), KB_SWAP_LOG_MS, KB_DIP_MIN/MAX, kbBase.auto, kbTouchFocus.
