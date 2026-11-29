# DUP-GUARD · Крок 0 (код застосунку не змінено)

## 1. Місця, де записи шукаються за назвою, а не за id (index.html, js/*.js; `файл:рядок`)
Підрахунок за шаблонами (повні списки рядків у кінці):
- **ОЧ** (`installmentAccounts…name ===`): 19 місць; **картки** (`bankAccounts…name ===`): 8; **категорії** (`CATEGORIES…name ===`): 22; **підкатегорії** (`SUBCATEGORIES…name/category ===`): 12.
- Похідні зв'язки за назвою: `expenses[].linkedInstallment === назва ОЧ` (12; поряд є `linkedInstallmentId`, який застосунок перевіряє першим), записи боргів `d.name === назва` (18; поряд `accountId`), `expenses.category` і `expenses.subcategory` зберігаються рядками-назвами (категорія за назвою — єдиний зв'язок у локальних витратах), `hiddenFrom` (ключ `kind:#id`, старий ключ — за назвою), слова словника (`DICTIONARY.cat/sub` — назви).
- Перелічені ризикові дії: `markCardMinPaid` (картка за назвою), «Внести платіж» (категорія «🏦 Оплати Частинами» за назвою), `payInstallmentPrefill` (ОЧ за назвою), `installmentChainSpec(name)`, `detectInstallmentMatches`.
- **Сервер**: `mono_accept(p_category, p_subcategory)` знаходить категорію й підкатегорію за точною назвою (`c.name = v_cat`, `s.name = v_sub`, `deleted_at is null and active`): при дублях результат двозначний.

## 2. Як зараз перевіряється назва
| Сутність | Створення | Перейменування | Правило |
|---|---|---|---|
| Картка | `addBankAccount` → `accountNameTaken` (≈ 12523) | `saveCardDebtDrawer` → `accountNameTaken` (≈ 12442) | лише **попередження** «Картка з такою назвою вже є. Створити ще одну?», ключ `trim().toLowerCase()` (емодзі в ключі лишається) |
| ОЧ | `addInstallmentAccount` (≈ 12147) | `saveInstallmentDrawer` (≈ 12038) | те саме «ОЧ з такою назвою вже є…» |
| Категорія | ≈ 14510: `CATEGORIES.some(c => c.name === name)` → `return false` (мовчки) | ≈ 14581 так само | **точний збіг, чутливий до регістру**, без повідомлення |
| Підкатегорія | ≈ 14670: `SUBCATEGORIES.some(s => s.name === name)` | ≈ 14691 | **глобально по всіх категоріях** (суворіше за рішення власника: однакова назва в різних категоріях має бути дозволена), чутливо до регістру |
| Слово словника | — | — | унікальність є й на сервері (`dictionary_live_keyword_uniq`), 23505 → `keyConflict`/`wordAdoptLive` (усиновлення) |
Імпорт Excel (≈ 13440): ОЧ за **точною** назвою (`installmentAccounts.find(a => a.name === label)`), знайдена оновлюється, нова додається; перевірки на регістр/емодзі нема. Відновлення з копії (`mergeBackupRecordsByCloudIdOrName`, `restoreSameName`, ≈ 3316): збіг за `trim().toLowerCase()` (підкатегорії — в парі з категорією); збіглий запис не додається (`skipped`). Monobank: клієнт нічого не створює; `mono_accept` лише читає назви категорій. Тобто **у клієнті 4 різні правила порівняння**.

## 3. Що буде, якщо сервер відхилить запис (23505/409)
Індексів зараз нема, тож це планова поведінка після SQL. За кодом (`idSendNew`/`idPushPlain`, push категорій/карток/ОЧ/підкатегорій):
- Вставка: 23505 не збігається з `spec.keyConstraint` (його задано лише словнику) → `resolve()` (GET за id) → `absent` → стан `error`; оновлення при перейменуванні: `r.error` → `null` → `error`. Далі `anyError = true`, запис лишається «брудним».
- **Повтор без відступу:** кожна не-realtime перевірка (`nameDomainsHaveDirty()` → `syncNameDomainsOnConnect`) знову шле той самий запис: фон, `online`, старт, push, кнопка (раз на 30 с) — нескінченно. Лічильник `SYNC_DIRTY_RETRY_MAX = 3` обмежує лише «повторну відправку після повної звірки», не цей шлях.
- Дочірні записи застрягають: підкатегорії, слова й витрати категорії, яку не вдалось створити, чекають її `cloudId` (пропускаються).
- Користувач **нічого конкретного не бачить**: загальний стан синхронізації (крапка/повідомлення про помилку), без причини.
- Рекомендація (Крок 1): `keyConstraint` для 4 таблиць, новий стан `nameTaken`: прапорець на записі (локальний, не синхронізується), **зупинка повторів, доки назву не змінено**, інші записи не блокуються; діти чекають, але без шуму; позначка «Назва зайнята — перейменуйте» у списку й тост один раз.

## 4. Правило порівняння (пропозиція)
- Ключ: `лише початкові символи, що не літера й не цифра, відкидаємо (емодзі, пробіли, розділові) → trim → нижній регістр → внутрішні пробіли стискаємо в один`. У JS `name.replace(/^[^\p{L}\p{N}]+/u, '').trim().toLowerCase().replace(/\s+/g, ' ')`. Це трохи ширше за `stripLeadingEmoji` (ще прибирає початкові розділові на кшталт «(», «#»): так сервер у SQL не відрізнятиметься від клієнта (див. п. 6).
- Підкатегорії: унікальні в межах своєї категорії (і лише невидалені). Категорії, картки, ОЧ — у межах родини. Враховуємо **й неактивні** (`active = false`, але `deleted_at is null`): їхні назви лишаються в історичних витратах.
- Дозволено: однакова підкатегорія в різних категоріях (зараз заборонено; Крок 1 це послаблює: усі пошуки підкатегорії за назвою мають стати **парою (категорія, назва)**, 12 місць).
- Відновлення з кошика й копії: для цих 4 сутностей кошика нема (картка/ОЧ ховаються `hiddenFrom`, категорія/підкатегорія деактивуються `active=false`), тож конфлікт можливий лише при відновленні з копії, де вже є збіг за назвою → запис **не дублюється** (як зараз `skipped`); зайняту назву запис отримує, лише якщо збіглий — той самий (за `cloudId`). Якщо назва зайнята іншим записом (інший `cloudId`): пропускаємо й показуємо в підсумку відновлення «не відновлено: назва зайнята».

## 5. План Кроку 1 (клієнт; пуш до індексів на сервері)
1. Одна функція `entityNameTaken(kind, name, { exceptId, category })` за правилом п. 4; всі форми (картка, ОЧ, категорія, підкатегорія, імпорт Excel) викликають її. Текст: **«Така назва вже є. Оберіть іншу.»**, поле підсвічується, без кнопки «Створити ще одну»; DUP-NAME-діалоги прибираються.
2. Імпорт Excel: збіг за ключем → оновлення існуючої (як зараз), нових дублів нема.
3. Відмова сервера (`keyConstraint` для 4 таблиць): стан `nameTaken`, без повторів по колу, позначка в списку «Назва зайнята — перейменуйте»; тост один раз; перейменування знімає прапорець і повторює відправку.
4. Підкатегорії: перевірка в межах категорії; пошуки за назвою — парою (категорія, назва).
5. Тести на моці (з `dev/mock-cloud.js`, розширити мок ключовими обмеженнями): створення/перейменування ×4, регістр/пробіли/емодзі, підкатегорії в різних категоріях, два телефони (23505 на другому), офлайн-створення з подальшою синхронізацією, імпорт, відновлення з копії, відсутність повторів.
6. Клас C: після Кроку 0 чекаємо підтвердження; `spec-reviewer`; E2E `e2e:cloud` на тестовому проєкті.

## 6. Чернетка SQL для чату (НЕ застосовувати)
```sql
-- 0. перевірка: дублів нема (має повернути 0 рядків)
select family_id, public.name_key(name), count(*) from public.categories where deleted_at is null group by 1,2 having count(*) > 1;
-- (те саме для bank_accounts, installment_accounts; для subcategories: group by category_id, public.name_key(name))

create or replace function public.name_key(t text) returns text
  language sql immutable parallel safe as
$$ select regexp_replace(lower(btrim(regexp_replace(coalesce(t, ''), '^[^[:alnum:]]+', ''))), '\s+', ' ', 'g') $$;

create unique index bank_accounts_live_name_uniq        on public.bank_accounts        (family_id,   public.name_key(name)) where deleted_at is null;
create unique index installment_accounts_live_name_uniq on public.installment_accounts (family_id,   public.name_key(name)) where deleted_at is null;
create unique index categories_live_name_uniq           on public.categories           (family_id,   public.name_key(name)) where deleted_at is null;
create unique index subcategories_live_name_uniq        on public.subcategories        (category_id, public.name_key(name)) where deleted_at is null;
```
Ризики: (а) `[[:alnum:]]` для кирилиці залежить від локалі бази (перевірити на тестовому проєкті: `select public.name_key('🏦 Банк А')`, `select public.name_key('Ґанок')`); (б) `lower()` для українських літер так само залежить від локалі; (в) JS-правило з п. 4 має збігатися із SQL (початкові не-літери/цифри) — тому клієнт теж відкидає початкові не-літери, а не лише емодзі; (г) застосовувати **після** пуша клієнта і на тестовому проєкті першим; (д) `mono_accept` не змінюється (стає однозначним).

## Додаток: рядки пошуку за назвою (файл:рядок)
    installmentAccounts:
    js/diag.js:1523 js/diag.js:1538 js/payments.js:807 js/payments.js:833 js/analytics.js:1225 index.html:5255 index.html:7488 index.html:7625 index.html:11681 index.html:11697 index.html:11906 index.html:12039 index.html:12150 index.html:12164 index.html:12215 index.html:12224 index.html:13438 index.html:13449 index.html:14503 
    bankAccounts:
    js/diag.js:1519 js/payments.js:837 index.html:6058 index.html:7630 index.html:12443 index.html:12525 index.html:12542 index.html:13448 
    CATEGORIES:
    js/payments.js:796 index.html:1759 index.html:2278 index.html:2306 index.html:2571 index.html:2572 index.html:2907 index.html:2911 index.html:4736 index.html:11963 index.html:14462 index.html:14466 index.html:14510 index.html:14581 index.html:14670 index.html:14691 index.html:14768 index.html:14773 index.html:14794 index.html:14798 index.html:14800 index.html:19138 
    SUBCATEGORIES:
    index.html:2278 index.html:2572 index.html:2911 index.html:4736 index.html:10957 index.html:14466 index.html:14618 index.html:14670 index.html:14691 index.html:14798 index.html:14800 index.html:20976 
    linkedInstallment:
    js/payments.js:254 js/payments.js:261 js/payments.js:872 index.html:3940 index.html:7534 index.html:7535 index.html:7601 index.html:11685 index.html:12197 index.html:14995 index.html:15033 index.html:19085 
    debts by name:
    js/diag.js:302 js/payments.js:252 js/payments.js:254 js/payments.js:259 js/payments.js:265 js/payments.js:275 js/payments.js:845 js/shell.js:773 index.html:6816 index.html:7494 index.html:7598 index.html:7641 index.html:11632 index.html:11647 index.html:11737 index.html:11761 index.html:12198 index.html:14994 
