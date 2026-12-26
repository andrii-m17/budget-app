# UI_PATTERNS · виміряні компоненти Money Tree
_Виміряно Claude Code в Chrome (CDP), синтетичні дані, без Cloud-сесії; обчислені стилі реальних компонентів. Ширина 390 і 440 (iPhone), обидві теми; для шапки, списків і шторок також iPad 820 і десктоп 1280. Скріншоти: `docs/ui/<компонент>-<ширина>-<тема>.png`. Чат проєктує макети лише з цих значень._

**Як читати.** Розмір у пт (CSS-пікселі). Якщо значення однакове на всіх ширинах, наведено одне число, інакше розписано по ширинах. Колір: токен із `:root` (темна → світла, якщо відрізняється); без токена показано обчислений rgb. Радіус: px (+ токен, якщо збігається). Відступи, радіус, шрифт і рух наведено для найвужчої ширини, де елемент видно (зазвичай 390, темна); на інших ширинах і темі вони не відрізняються, окрім зазначеного в колонці розміру й кольору.
**Обмеження вимірювання.** Натискання (M1) перевірено програмним класом `.is-pressed`, не жестом; рух береться з `transition` (тривалість і крива), а не з покадрового запису. На iPhone-пристрої не перевірялось.

## Шапка вкладки
Контейнер `.top` спільний для всіх вкладок: ліворуч профіль, праворуч дзвіночок і шестерня, по центру заголовок і підзаголовок; нижче вибір місяця (`.month-picker`). Скріншоти: `docs/ui/shapka-390-dark.png`, `docs/ui/shapka-390-light.png`; `docs/ui/shapka-440-dark.png`, `docs/ui/shapka-440-light.png`; `docs/ui/shapka-820-dark.png`, `docs/ui/shapka-820-light.png`; `docs/ui/shapka-1280-dark.png`, `docs/ui/shapka-1280-light.png`.

| Елемент | Селектор | Розмір, пт (ширина екрана) | Відступи (т п н л) | Радіус | Шрифт (розмір/рядок вага) | Колір тексту (темна → світла) | Тло (темна → світла) | Межа | Тінь | Рух |
|---|---|---|---|---|---|---|---|---|---|---|
| Контейнер | `.top` | 390: 390×137.5; 440: 440×137.5; 820: 820×137.5; 1280: 974×77.9 | 18px 20px 20px 20px | 0px | 16px/normal 400 | --color-text-primary (+2) | прозорий | — | — | — |
| Заголовок | `#page-title` | 390: 198×27; 440: 248×27; 820: 628×27; 1280: 974×34 | — | 0px | 21px/27px 700 ls -0.21px | --color-text-primary (+2) | прозорий | — | — | — |
| Підзаголовок | `.page-subtitle` | 390: 198×17.5; 440: 248×17.5; 820: 628×17.5; 1280: 974×18.9 | — | 0px | 12.5px/17.5px 400 | --color-text-secondary (+2) | прозорий | — | — | — |
| Кругла кнопка (профіль/дзвіночок/шестерня) | `.top .gear-btn` | 390: 36×36; 440: 36×36; 820: 36×36; 1280: 0×0 | — | 12px (--ui-r-small|--radius-md) | 13.3333px/normal 400 | --color-text-secondary (+2) | прозорий | — | — | background, color 0.12s, 0.12s cubic-bezier(0.4, 0, 0.2, 1), cu |
| Вибір місяця (піл) | `.month-pill` | 390: 180×37; 440: 180×37; 820: 180×37; 1280: 0×0 | 9px 14px 9px 14px | 999px (--ui-r-pill) | 16px/normal 400 | --color-text-primary (+2) | --color-surface | --color-border-strong | rgba(0, 0, 0, 0.35) 0px 2px 10px 0px | — |
| Вибір місяця (select) | `.month-pill select` | 390: 107×17; 440: 107×17; 820: 107×17; 1280: 0×0 | — | 0px | 14px/normal 700 | --color-text-primary (+2) | прозорий | — | — | — |
| Десктоп ≥1280: бічна панель | `.side` | 390: 0×0; 440: 0×0; 820: 0×0; 1280: 250×800 | 26px 16px 26px 16px | 0px | 16px/normal 400 | --color-text-primary (+2) | прозорий | — | — | — |
| Десктоп: пункт меню | `.side-tab` | 390: 0×0; 440: 0×0; 820: 0×0; 1280: 217×44 | 11px 12px 11px 12px | 12px (--ui-r-small|--radius-md) | 14px/normal 600 | --ui-accent-text (+1) → --color-primary-hover | --color-primary-bg (+2) → --color-primary-bg (+1) | — | — | background, color 0.12s, 0.12s cubic-bezier(0.4, 0, 0.2, 1), cu |
| Десктоп: активний пункт | `.side-tab.active` | 390: 0×0; 440: 0×0; 820: 0×0; 1280: 217×44 | 11px 12px 11px 12px | 12px (--ui-r-small|--radius-md) | 14px/normal 600 | --ui-accent-text (+1) → --color-primary-hover | --color-primary-bg (+2) → --color-primary-bg (+1) | — | — | background, color 0.12s, 0.12s cubic-bezier(0.4, 0, 0.2, 1), cu |
| Десктоп: вибір місяця | `.side .month-picker select` | 390: 0×0; 440: 0×0; 820: 0×0; 1280: 146.4×37 | 8px 10px 8px 10px | 10px (--radius-sm) | 14px/normal 600 | --color-text-primary (+2) | --color-surface | --color-border-strong | — | — |

## Таббар
Плаваюча «скляна» панель знизу; ковзна бульбашка під активною вкладкою; центральна кнопка «Витрати» піднята. Скріншоти: `docs/ui/tabbar-390-dark.png`, `docs/ui/tabbar-390-light.png`; `docs/ui/tabbar-440-dark.png`, `docs/ui/tabbar-440-light.png`; `docs/ui/tabbar-820-dark.png`, `docs/ui/tabbar-820-light.png`; `docs/ui/tabbar-1280-dark.png`, `docs/ui/tabbar-1280-light.png`.

| Елемент | Селектор | Розмір, пт (ширина екрана) | Відступи (т п н л) | Радіус | Шрифт (розмір/рядок вага) | Колір тексту (темна → світла) | Тло (темна → світла) | Межа | Тінь | Рух |
|---|---|---|---|---|---|---|---|---|---|---|
| Панель | `.tabbar` | 390: 362×74; 440: 412×74; 820: 460×74; 1280: 0×0 | — | 0px | 16px/normal 400 | --color-text-primary (+2) | прозорий | — | — | — |
| Скляний шар | `.tabbar-glass` | 390: 362×74; 440: 412×74; 820: 460×74; 1280: 0×0 | 6px 6px 6px 6px | 26px (--ui-r-container) | 16px/normal 400 | --color-text-primary (+2) | --color-glass-bg (+1) | --color-active-overlay (+3) | rgba(0, 0, 0, 0.5) 0px 10px 32px 0px, rgba(0, 0, 0, 0.3) 0px 2px 8px 0px, rgba(255, 255, 2 | transform, background 0.82s, 0.82s cubic-bezier(0.22, 1, 0.36, 1),  |
| Кнопка вкладки | `.tabbar-glass > button` | 390: 69.6×60; 440: 79.6×60; 820: 89.2×60; 1280: 0×0 | 8px 4px 8px 4px | 18px (--ui-r-control) | 10.5px/normal 600 | --ui-accent-text (+1) → --color-primary-hover | прозорий | — | — | background, color 0.12s, 0.12s cubic-bezier(0.4, 0, 0.2, 1), cu |
| Активна вкладка | `.tabbar-glass > button.active` | 390: 69.6×60; 440: 79.6×60; 820: 89.2×60; 1280: 0×0 | 8px 4px 8px 4px | 18px (--ui-r-control) | 10.5px/normal 600 | --ui-accent-text (+1) → --color-primary-hover | прозорий | — | — | background, color 0.12s, 0.12s cubic-bezier(0.4, 0, 0.2, 1), cu |
| Бульбашка | `.tabbar-bubble` | 390: 70×60; 440: 80×60; 820: 89×60; 1280: 0×0 | — | 18px (--ui-r-control) | 16px/normal 400 | --color-text-primary (+2) | --color-primary-bg (+2) → --ui-accent-bg | --ui-accent-border | rgba(34, 197, 94, 0.22) 0px 2px 8px 0px | transform, opacity 0.6s, 0.22s cubic-bezier(0.34, 1.56, 0.64, 1 |
| Кнопка «Витрати» | `.tabbar-glass > button.tab-vytraty` | 390: 69.6×60; 440: 79.6×60; 820: 89.2×60; 1280: 0×0 | 8px 4px 8px 4px | 18px (--ui-r-control) | 10.5px/normal 600 | --color-text-secondary (+2) | прозорий | — | — | background, color 0.12s, 0.12s cubic-bezier(0.4, 0, 0.2, 1), cu |

## Сегменти (скляний індикатор)
Компонент `.struct-tabs` із `.seg-indicator` (ковзна бульбашка) і необов'язковим бейджем. Динамічні сегменти підключати через `initSegments()`. Скріншоти: `docs/ui/segmenty-390-dark.png`, `docs/ui/segmenty-390-light.png`; `docs/ui/segmenty-440-dark.png`, `docs/ui/segmenty-440-light.png`.

| Елемент | Селектор | Розмір, пт (ширина екрана) | Відступи (т п н л) | Радіус | Шрифт (розмір/рядок вага) | Колір тексту (темна → світла) | Тло (темна → світла) | Межа | Тінь | Рух |
|---|---|---|---|---|---|---|---|---|---|---|
| Контейнер | `.struct-tabs` | 390: 350×43.5; 440: 400×43.5; 820: 780×43.5; 1280: 974×43.5 | 4px 4px 4px 4px | 26px (--ui-r-container) | 16px/normal 400 | --color-text-primary (+2) | --color-glass-bg (+1) | — | rgba(255, 255, 255, 0.1) 0px 0px 0px 1px inset, rgba(255, 255, 255, 0.08) 0px 1px 0px 0px  | — |
| Кнопка | `.struct-tab-btn` | 390: 111.3×35.5; 440: 128×35.5; 820: 254.7×35.5; 1280: 319.3×35.5 | 9px 4px 9px 4px | 18px (--ui-r-control) | 13px/normal 600 | --ui-accent-text (+1) → --ui-accent-text | прозорий | — | — | background, color 0.12s, 0.12s cubic-bezier(0.4, 0, 0.2, 1), cu |
| Активна | `.struct-tab-btn.active` | 390: 111.3×35.5; 440: 128×35.5; 820: 254.7×35.5; 1280: 319.3×35.5 | 9px 4px 9px 4px | 18px (--ui-r-control) | 13px/normal 600 | --ui-accent-text (+1) → --ui-accent-text | прозорий | — | — | background, color 0.12s, 0.12s cubic-bezier(0.4, 0, 0.2, 1), cu |
| Індикатор | `.seg-indicator` | 390: 111×35; 440: 128×35; 820: 255×35; 1280: 319×35 | — | 18px (--ui-r-control) | 16px/normal 400 | --color-text-primary (+2) | --color-primary-bg (+2) → --ui-accent-bg | --ui-accent-border | rgba(34, 197, 94, 0.22) 0px 2px 8px 0px | transform, opacity 0.48s, 0.2s cubic-bezier(0.34, 1.56, 0.64, 1 |
| Бейдж | `.seg-badge` | 16×16 | 0px 4px 0px 4px | 999px (--ui-r-pill) | 10px/16px 700 | rgb(255, 255, 255) → --color-surface | --ui-warning-strong → --ui-warning-strong (+1) | — | — | — |

## Групований список і рядок (48/52/56)
Підсумкова картка + підпис розділу + список компактних рядків (`.card-debt-compact-row`: аватар, текст, суми). Висоти рядків у застосунку: компактний рядок списку (нижче), рядок форми `.sf-row` 48, рядок повідомлення картки платежів 34. Скріншоти: `docs/ui/spysok-390-dark.png`, `docs/ui/spysok-390-light.png`; `docs/ui/spysok-440-dark.png`, `docs/ui/spysok-440-light.png` (820/1280: зміна лише ширини контейнера, див. розмір).

| Елемент | Селектор | Розмір, пт (ширина екрана) | Відступи (т п н л) | Радіус | Шрифт (розмір/рядок вага) | Колір тексту (темна → світла) | Тло (темна → світла) | Межа | Тінь | Рух |
|---|---|---|---|---|---|---|---|---|---|---|
| Підсумкова картка | `.card-summary` | 390: 350×57; 440: 400×57; 820: 780×57; 1280: 974×57 | 16px 18px 16px 18px | 18px (--ui-r-control) | 16px/normal 400 | --color-text-primary (+2) | --color-surface | --color-active-overlay (+3) | rgba(255, 255, 255, 0.08) 0px 1px 0px 0px inset, rgba(0, 0, 0, 0.35) 0px 2px 8px 0px | — |
| Рядок підсумку | `.card-summary-row` | 390: 312×23; 440: 362×23; 820: 742×23; 1280: 936×23 | — | 0px | 16px/normal 400 | --color-text-primary (+2) | прозорий | — | — | — |
| Підпис підсумку | `.card-summary-label` | 95.2×15 | — | 0px | 12px/normal 600 | --color-text-secondary (+2) | прозорий | — | — | — |
| Значення підсумку | `.card-summary-value` | 32.4×23 | — | 0px | 18px/normal 800 | --color-text-primary (+2) | прозорий | — | — | — |
| Підпис розділу | `.section-label` | 390: 346×14; 440: 396×14; 820: 776×14; 1280: 970×14 | — | 0px | 11px/normal 700 ls 0.6px | --color-text-secondary (+2) | прозорий | — | — | — |
| Список | `.bank-debt-table` | 390: 350×206; 440: 400×206; 820: 780×206; 1280: 974×206 | — | 0px | 16px/normal 400 | --color-text-primary (+2) | прозорий | — | — | — |
| Рядок | `.card-debt-compact-row` | 390: 350×62; 440: 400×62; 820: 780×62; 1280: 974×62 | 11px 12px 11px 12px | 18px (--ui-r-control) | 13.3333px/normal 400 | rgb(255, 255, 255) → rgb(0, 0, 0) | --color-surface | --color-active-overlay (+3) | rgba(255, 255, 255, 0.08) 0px 1px 0px 0px inset, rgba(0, 0, 0, 0.35) 0px 2px 8px 0px | background 0.12s cubic-bezier(0.4, 0, 0.2, 1) |
| Рядок (вкладка «Борги») | `#bank-debt-table .card-debt-compact-row` | 390: 350×62; 440: 400×62; 820: 780×62; 1280: 974×62 | 11px 12px 11px 12px | 18px (--ui-r-control) | 13.3333px/normal 400 | rgb(255, 255, 255) → rgb(0, 0, 0) | --color-surface | --color-active-overlay (+3) | rgba(255, 255, 255, 0.08) 0px 1px 0px 0px inset, rgba(0, 0, 0, 0.35) 0px 2px 8px 0px | background 0.12s cubic-bezier(0.4, 0, 0.2, 1) |
| Аватар | `.cdr-avatar` | 38×38 | — | 0px | 13.3333px/normal 400 | rgb(255, 255, 255) → rgb(0, 0, 0) | прозорий | — | — | — |
| Текстова частина | `.cdr-main` | 390: 218.9×32; 440: 268.9×32; 820: 648.9×32; 1280: 842.9×32 | — | 0px | 13.3333px/normal 400 | rgb(255, 255, 255) → rgb(0, 0, 0) | прозорий | — | — | — |
| Суми | `.cdr-amounts` | 26.1×19 | — | 0px | 13.3333px/normal 400 | rgb(255, 255, 255) → rgb(0, 0, 0) | прозорий | — | — | — |

## Журнал (екран на всю висоту)
Повноекранний шар `#journal-overlay`: верхня смуга з кнопкою «назад», рядок пошуку, групи за днями. Скріншоти: `docs/ui/zhurnal-390-dark.png`, `docs/ui/zhurnal-390-light.png`; `docs/ui/zhurnal-440-dark.png`, `docs/ui/zhurnal-440-light.png`; `docs/ui/zhurnal-820-dark.png`, `docs/ui/zhurnal-820-light.png`; `docs/ui/zhurnal-1280-dark.png`, `docs/ui/zhurnal-1280-light.png`.

| Елемент | Селектор | Розмір, пт (ширина екрана) | Відступи (т п н л) | Радіус | Шрифт (розмір/рядок вага) | Колір тексту (темна → світла) | Тло (темна → світла) | Межа | Тінь | Рух |
|---|---|---|---|---|---|---|---|---|---|---|
| Верхня смуга | `.journal-overlay-top` | 390: 350×51; 440: 400×51; 820: 780×51; 1280: 974×51 | 0px 0px 14px 0px | 0px | 16px/normal 400 | --color-text-primary (+2) | прозорий | — | — | — |
| Пошук | `.journal-search-input-wrap` | 390: 350×44; 440: 400×44; 820: 780×44; 1280: 974×44 | — | 0px | 16px/normal 400 | --color-text-primary (+2) | прозорий | — | — | — |
| Навігація місяцем | `#journal-overlay .journal-month-nav` | 390: 350×69; 440: 400×69; 820: 780×69; 1280: 974×59 | — | 0px | 16px/normal 400 | --color-text-primary (+2) | прозорий | — | — | — |
| Група дня | `#journal-overlay .journal-day-group` | 390: 350×180; 440: 400×180; 820: 780×180; 1280: 974×180 | — | 0px | 16px/normal 400 | --color-text-primary (+2) | прозорий | — | — | — |
| Рядок запису | `#journal-overlay .expense-row` | 390: 350×68; 440: 400×68; 820: 780×68; 1280: 974×68 | 12px 14px 12px 14px | 18px (--ui-r-control) | 16px/normal 400 | --color-text-primary (+2) | --color-surface | --color-active-overlay (+3) | rgba(255, 255, 255, 0.08) 0px 1px 0px 0px inset, rgba(0, 0, 0, 0.35) 0px 2px 8px 0px | background, transform 0.12s, 0.12s cubic-bezier(0.4, 0, 0.2, 1), cu |

## Шторка `.drawer` (форма)
Домінантний патерн форм: плаваюча шторка знизу з ручкою, шапкою (заголовок + «×»), групами `.sf-group` з рядками `.sf-row` по 48, кнопками «Скасувати / Додати» внизу. Зразок: форма «Нова категорія» (`openStructForm`). Прозорий `select` поверх рядка, значення малюється окремо. Скріншоти: `docs/ui/shtorka-390-dark.png`, `docs/ui/shtorka-390-light.png`; `docs/ui/shtorka-440-dark.png`, `docs/ui/shtorka-440-light.png`; `docs/ui/shtorka-820-dark.png`, `docs/ui/shtorka-820-light.png`; `docs/ui/shtorka-1280-dark.png`, `docs/ui/shtorka-1280-light.png`.

| Елемент | Селектор | Розмір, пт (ширина екрана) | Відступи (т п н л) | Радіус | Шрифт (розмір/рядок вага) | Колір тексту (темна → світла) | Тло (темна → світла) | Межа | Тінь | Рух |
|---|---|---|---|---|---|---|---|---|---|---|
| Шторка | `.drawer.open` | 390: 358×316.4; 440: 408×316.4; 820: 788×298.9; 1280: 360×700 | 20px 20px 20px 20px | 26px (--ui-r-container) | 16px/normal 400 | --color-text-primary (+2) | --color-surface | — | rgba(255, 255, 255, 0.08) 0px 1px 0px 0px inset, rgba(0, 0, 0, 0.45) 0px 4px 18px 0px | transform 0.24s cubic-bezier(0.4, 0, 0.2, 1) |
| Ручка | `.drawer-handle` | 390: 358×18; 440: 408×18; 820: 788×18; 1280: 0×0 | 8px 0px 6px 0px | 0px | 16px/normal 400 | --color-text-primary (+2) | прозорий | — | — | — |
| Заголовок | `#sf-title` | 390: 318×23.4; 440: 368×23.4; 820: 748×23.4; 1280: 320×23.4 | — | 0px | 18px/23.4px 700 | --color-text-primary (+2) | прозорий | — | — | — |
| Підказка під полем | `.struct-caption` | 390: 310×35; 440: 360×35; 820: 740×17.5; 1280: 312×35 | — | 0px | 12.5px/17.5px 400 | --color-text-secondary (+2) | прозорий | — | — | — |
| Ряд кнопок | `.sf-actions` | 390: 318×56; 440: 368×56; 820: 748×56; 1280: 320×56 | — | 0px | 16px/normal 400 | --color-text-primary (+2) | прозорий | — | — | — |
| Група | `.sf-group` | 390: 318×50; 440: 368×50; 820: 748×50; 1280: 320×50 | — | 18px (--ui-r-control) | 16px/normal 400 | --color-text-primary (+2) | --color-glass-bg (+1) | --color-border | — | — |
| Рядок | `.sf-row` | 390: 316×48; 440: 366×48; 820: 746×48; 1280: 318×48 | 0px 14px 0px 14px | 0px | 16px/normal 400 | --color-text-primary (+2) | прозорий | — | — | — |
| Поле вводу | `.sf-input` | 390: 244×48; 440: 294×48; 820: 674×48; 1280: 246×48 | — | 0px | 16px/normal 400 | --color-text-primary (+2) | прозорий | — | — | — |
| Кнопка (основна) | `#sf-save` | 390: 153×50; 440: 178×50; 820: 368×50; 1280: 154×50 | 14px 14px 14px 14px | 18px (--ui-r-control) | 15px/normal 600 | rgb(255, 255, 255) → --color-surface | --ui-accent-strong (+1) | — | rgba(255, 255, 255, 0.25) 0px 1px 0px 0px inset, rgba(16, 24, 40, 0.14) 0px 2px 8px 0px | background 0.12s cubic-bezier(0.4, 0, 0.2, 1) |
| Кнопка (вторинна) | `#sf-cancel` | 390: 155×50; 440: 180×50; 820: 370×50; 1280: 156×50 | 14px 14px 14px 14px | 18px (--ui-r-control) | 15px/normal 600 | --color-text-primary (+2) | прозорий | --color-border-strong | — | background 0.12s cubic-bezier(0.4, 0, 0.2, 1) |
| Підкладка | `.drawer-backdrop.open` | 390: 390×844; 440: 440×956; 820: 820×1180; 1280: 1280×800 | — | 0px | 16px/normal 400 | --color-text-primary (+2) | rgb(16, 24, 40, 0.45) | — | — | — |

### Шторка з шапкою і «×» (зразок «Тестування»)
У шторок із заголовком і кнопкою закриття (`.drawer-head`) інший каркас, ніж у форм «Структури». Скріншоти: `docs/ui/shtorka-z-shapkoyu-390-dark.png`, `docs/ui/shtorka-z-shapkoyu-390-light.png`; `docs/ui/shtorka-z-shapkoyu-440-dark.png`, `docs/ui/shtorka-z-shapkoyu-440-light.png`; `docs/ui/shtorka-z-shapkoyu-820-dark.png`, `docs/ui/shtorka-z-shapkoyu-820-light.png`; `docs/ui/shtorka-z-shapkoyu-1280-dark.png`, `docs/ui/shtorka-z-shapkoyu-1280-light.png`.

| Елемент | Селектор | Розмір, пт (ширина екрана) | Відступи (т п н л) | Радіус | Шрифт (розмір/рядок вага) | Колір тексту (темна → світла) | Тло (темна → світла) | Межа | Тінь | Рух |
|---|---|---|---|---|---|---|---|---|---|---|
| Шторка | `#testing-drawer.open` | 390: 358×624.5; 440: 408×707.4; 820: 788×873.2; 1280: 360×700 | 20px 20px 20px 20px | 26px (--ui-r-container) | 16px/normal 400 | --color-text-primary (+2) | --color-surface | — | rgba(255, 255, 255, 0.08) 0px 1px 0px 0px inset, rgba(0, 0, 0, 0.45) 0px 4px 18px 0px | transform 0.24s cubic-bezier(0.4, 0, 0.2, 1) |
| Шапка | `#testing-drawer .drawer-head` | 390: 318×37; 440: 368×37; 820: 748×37; 1280: 320×37 | — | 0px | 16px/normal 400 | --color-text-primary (+2) | прозорий | — | — | — |
| Заголовок | `#testing-drawer .drawer-head h2` | 217.7×20 | — | 0px | 17px/normal 700 | --color-text-primary (+2) | прозорий | — | — | — |
| Підзаголовок | `#testing-drawer .drawer-head-sub` | 217.7×15 | — | 0px | 12px/normal 400 | --color-text-secondary (+2) | прозорий | — | — | — |
| Кнопка «×» | `#testing-drawer .drawer-close` | 32×32 | 1px 6px 1px 6px | min(18px, 50%) | 13.3333px/normal 400 | --color-text-primary (+2) | --color-glass-bg (+1) | --color-active-overlay (+3) | rgba(255, 255, 255, 0.08) 0px 1px 0px 0px inset, rgba(0, 0, 0, 0.35) 0px 2px 8px 0px | background, color 0.12s, 0.12s cubic-bezier(0.4, 0, 0.2, 1), cu |
| Підпис розділу | `#testing-drawer .section-label` | 390: 314×14; 440: 364×14; 820: 744×14; 1280: 316×14 | — | 0px | 11px/normal 700 ls 0.6px | --color-text-secondary (+2) | прозорий | — | — | — |

**Видалення в шторці форми (Rev 2.32.459, FORM-GAP):** «Видалити …» — червоний текст під рядком кнопок «Скасувати»/«Зберегти» (не над ними), відступ від кнопок не менше 16 пт (`--sp-4`), зона дотику 44 пт, обов'язкове підтвердження перед видаленням. Посилання під кнопками й НЕ ховається при клавіатурі (Rev 2.32.460: приховування давало окремий стрибок верху листа 73→189 пт); якщо не вміщується, шторка прокручується. Причина розташування під кнопками: над кнопками воно зсувало б «Зберегти» під пальцем. Еталон: `#card-debt-drawer .cdd-delete-link`.

**Згортний блок у формі (Rev 2.32.461, FORM-COLLAPSE):** заголовок `.fold-head` (рядок 56 пт, підпис + поточні значення, стрілка вниз — згорнуто, вгору — розгорнуто, поворот 180°, `aria-expanded`) і тіло `.fold-body > .fold-in` (grid `0fr → 1fr` за 0,25 с, `--ease-standard`; вміст проявляється `opacity` 0,15 с із затримкою 0,1 с; згорнуте тіло `inert` і `visibility:hidden`; без руху при `prefers-reduced-motion`). Стан — клас `cdd-cf-open` на шторці. Тап по заголовку не забирає фокус із поля (`mousedown.preventDefault`; `pointerdown.preventDefault` не можна — скасовує `click`). Рядок показує поточні (навіть незбережені) значення; помилка в полі не дає згорнути (підсвітка поля); кожне нове відкриття згорнуто, крім створення. Призначений для «Договору» й «Умов» в ОЧ. Еталон: `#cdd-cardrow` у `#card-debt-drawer`.

**Шторка ОЧ (Rev 2.32.462, FORM-2):** той самий стандарт форм: поля `.ff` 56 пт, пари «Загальна сума + Місяців» і «Платіж/міс · авто + Дата оформлення»; смуга відрізків у плашці `--surface-2` (непройдені `--line-strong`), блок місяця (рядок 56 пт: «5 813 ₴ · до 1 січня» + «Оплатити» 40 пт або «✓ Сплачено» зеленим); «Договір» і «Умови» — `.fold-head` 56 пт (значення в підписі), у створенні «Договір» розгорнутий без заголовка; ряд кнопок 50 пт, закріплений; «Видалити ОЧ» 44 пт, червоний, 16 пт під кнопками. Без «×».

**Підсумок списку (Rev 2.32.463, LIST-1):** `.card-summary.acct-sum` — заголовок + позначка `.inc-delta`, велика сума, рядок `.acct-sum-foot`, смуга `.acct-sum-bar` 6 пт (`--line`, заповнення `--accent`). Рядок списку: підпис `.cdr-sub` (`.ok` — зелений, warning — прострочено), праворуч сума + «мін. X ₴»/«ще X ₴» або пігулка «Внести».

**Рух згортного блока (Rev 2.32.464, FOLD-SMOOTH):** розмітка змінюється одним кадром, рух — translate/clip-path/opacity (WAAPI) 0,28 с, крива (0.35,0.45,0.5,0.95); згортання: розмітка після руху. Не анімувати висоту/`grid-template-rows`.

## Діалог підтвердження
`showConfirmModal(текст, onConfirm, підпис, варіант)`; варіант `danger` для руйнівних дій. Скріншоти: `docs/ui/dialog-390-dark.png`, `docs/ui/dialog-390-light.png`; `docs/ui/dialog-440-dark.png`, `docs/ui/dialog-440-light.png`.

| Елемент | Селектор | Розмір, пт (ширина екрана) | Відступи (т п н л) | Радіус | Шрифт (розмір/рядок вага) | Колір тексту (темна → світла) | Тло (темна → світла) | Межа | Тінь | Рух |
|---|---|---|---|---|---|---|---|---|---|---|
| Діалог | `#app-modal.open` | 390: 350×152.5; 440: 360×152.5; 820: 360×152.5; 1280: 360×152.5 | 22px 20px 22px 20px | 26px (--ui-r-container) | 16px/normal 400 | --color-text-primary (+2) | --color-surface | — | rgba(255, 255, 255, 0.08) 0px 1px 0px 0px inset, rgba(0, 0, 0, 0.45) 0px 4px 18px 0px | opacity, transform 0.18s, 0.18s cubic-bezier(0.4, 0, 0.2, 1), cu |
| Текст | `#app-modal-text` | 390: 310×43.5; 440: 320×43.5; 820: 320×43.5; 1280: 320×43.5 | — | 0px | 14.5px/21.75px 400 | --color-text-primary (+2) | прозорий | — | — | — |

Кнопки діалогу (390, темна):
- кнопка 1: 151×49, радіус 18px (--ui-r-control), шрифт 15px/normal 600, колір --color-text-primary (+2), тло --color-glass-bg (+1), межа --color-active-overlay (+3)
- кнопка 2: 149×49, радіус 18px (--ui-r-control), шрифт 15px/normal 600, колір rgb(255, 255, 255), тло --ui-danger-strong, межа —

## Верхнє сповіщення (тост)
`showToast({kind, title, subtitle, icon})`; види `success`, `info`, `warning`, `error`; **черги немає (Rev 2.32.297, TOAST-1)**: нове повідомлення замінює поточне в тому самому елементі (старий вміст 120 мс угору на 6 px → новий 160 мс зі зсуву 6 px → розмір 200 мс `cubic-bezier(.2,.8,.2,1)`), той самий вміст лише продовжує час і пульсує (`scale` 1 → 1,03 → 1, 180 мс); зменшений рух: лише прозорість. Скріншоти: `docs/ui/tost-390-dark.png`, `docs/ui/tost-390-light.png`; `docs/ui/tost-440-dark.png`, `docs/ui/tost-440-light.png`.

| Елемент | Селектор | Розмір, пт (ширина екрана) | Відступи (т п н л) | Радіус | Шрифт (розмір/рядок вага) | Колір тексту (темна → світла) | Тло (темна → світла) | Межа | Тінь | Рух |
|---|---|---|---|---|---|---|---|---|---|---|
| Контейнер-хост | `#success-toast-host` | 390: 358×57.4; 440: 408×57.4; 820: 788×57.4; 1280: 1248×57.4 | — | 0px | 16px/normal 400 | --color-text-primary (+2) | прозорий | — | — | — |
| Тост | `.success-toast` | 178.1×57.4 | 10px 10px 10px 12px | 22px | 16px/normal 400 | --color-text-primary (+2) | --color-glass-bg (+1) | --color-active-overlay (+3) | rgba(255, 255, 255, 0.08) 0px 1px 0px 0px inset, rgba(0, 0, 0, 0.45) 0px 4px 18px 0px | — |
| Заголовок | `.success-toast-title` | 112.1×18.2 | — | 0px | 14px/18.2px 600 | --color-text-primary (+2) | прозорий | — | — | — |
| Підзаголовок | `.success-toast-sub` | 112.1×16.3 | — | 0px | 12.5px/16.25px 400 | --color-text-secondary (+2) | прозорий | — | — | — |

## Картка «Аналітики»
Два зразки: KPI-картка (`.kpi-card.v2`) і картка «Найближчі платежі» (`.pay-card`, смуга днів у три рядки). Скріншоти: `docs/ui/kpi-card-390-dark.png`, `docs/ui/kpi-card-390-light.png`; `docs/ui/kpi-card-440-dark.png`, `docs/ui/kpi-card-440-light.png`; `docs/ui/pay-card-390-dark.png`, `docs/ui/pay-card-390-light.png`; `docs/ui/pay-card-440-dark.png`, `docs/ui/pay-card-440-light.png`.

| Елемент | Селектор | Розмір, пт (ширина екрана) | Відступи (т п н л) | Радіус | Шрифт (розмір/рядок вага) | Колір тексту (темна → світла) | Тло (темна → світла) | Межа | Тінь | Рух |
|---|---|---|---|---|---|---|---|---|---|---|
| KPI-картка | `.kpi-card.v2.income` | 390: 169×180; 440: 194×180; 820: 384×180; 1280: 182×180 | 16px 16px 16px 16px | 18px (--ui-r-control) | 16px/normal 400 | --color-text-primary (+2) | --color-surface | --color-active-overlay (+3) | rgba(255, 255, 255, 0.08) 0px 1px 0px 0px inset, rgba(0, 0, 0, 0.35) 0px 2px 8px 0px | — |
| KPI: підпис | `.kpi-card.v2.income .kpi-label` | 51.4×14 | — | 0px | 11px/14px 700 | --color-text-primary (+2) | прозорий | — | — | — |
| KPI: іконка | `.kpi-card.v2.income .kpi-icon-circle` | 40×40 | — | 50% | 16px/normal 400 | --color-primary (+3) | --color-primary-bg (+2) → --color-primary-bg (+1) | — | — | — |
| Платежі: картка | `#payments-card` | 390: 350×208; 440: 400×208; 820: 780×208; 1280: 974×208 | 12px 14px 0px 14px | 20px (--radius-lg) | 16px/normal 400 | --color-text-primary (+2) | --color-surface | --color-border | — | — |
| Платежі: заголовок | `#payments-card .pay-line1` | 390: 320×34; 440: 370×34; 820: 750×34; 1280: 944×34 | — | 0px | 14px/normal 400 | --color-text-primary (+2) | прозорий | — | — | — |
| Платежі: комірка дня | `#payments-card .pay-day` | 390: 43.1×53; 440: 50.3×53; 820: 104.6×53; 1280: 132.3×53 | 4px 0px 4px 0px | 12px (--ui-r-small|--radius-md) | 16px/normal 400 | --color-text-primary (+2) | прозорий | --color-border-strong | — | background, color 0.12s, 0.12s cubic-bezier(0.4, 0, 0.2, 1), cu |
| Платежі: рядок повідомлення | `#payments-card .pay-msg` | 390: 320×34; 440: 370×34; 820: 750×34; 1280: 944×34 | — | 0px | 13px/normal 400 | --ui-warning-text (+1) → --color-warning | прозорий | — | — | — |

### Картка «Найближчі платежі» (Rev 2.32.79, CARD-1): короткі факти замість назв
> **Відкочено 16.10 (Rev 2.32.82) до рішення по адаптивному варіанту.** Застосунок знову показує картку Rev 2.32.72 (з назвами платежів); цей розділ і скріншоти `docs/ui/card1-*` лишаються як архів (тег `rev-2.32.79`), адаптивний варіант («рядок вибирає найбагатший текст, що влізає») робиться окремим Rev від відкоченої бази.

Рішення власника (16.10): без «…» і без назв платежів на картці (назви — на екрані «Платежі» по натисканню). Було (Rev 2.32.72): `pay-line1` «Наступний · дата · назва» з `text-overflow: ellipsis`, «Усе сплачено.» могло переноситись на два рядки (скріншоти «до»: `docs/ui/pay-card-*`). Стало: лише факти фіксованої довжини; кожен текст має три варіанти `l`/`m`/`s` (`.pay-v-l/m/s`), показується той, що вміщається за шириною **контейнера** картки (`.pay-card{ container-type:inline-size }`), а не обрізанням. Скріншоти «після»: `docs/ui/card1-<стан>-<тема>-<ширина>.png` (стани `week`, `empty`, `allpaid`; ширини 320, 360, 375, 390, 430, 440, 820, 1280; обидві теми).

| Елемент | Селектор | Розмір | Шрифт | Примітка |
|---|---|---|---|---|
| Рядок статусу | `.pay-status` | висота 32 на всіх станах | 15px 700 | «3 платежі · ≈ 12 400 ₴», «Тиждень без платежів», «✓ Усе сплачено» |
| Найближчий | `.pay-line1` | висота 34 | 14px 400, `--color-text-secondary` | l «Найближчий · 10 лис · ≈ 3 200 ₴», m «Далі · …», s «10 лис · …»; кілька в один день: «10 лис · 2 платежі · ≈ 6 400 ₴», s «2 пл.» |
| Попередження | `.pay-msg` | висота 34 | 13px, `--color-warning` | l «2 без позначки · найстаріший 10 жов», m «… · з 10 жов», s «2 без позначки»; «Картки без дати · N» / «Без дати · N» + сума праворуч; «N ОЧ без дня платежу» / «N ОЧ без дня» |
| Сума в комірці смуги | `.pay-sum` | 11px, висота 12 | | до 9 999 повністю, далі «12к», від мільйона «1,2М» (комірка ≈ 36 пт) |

Пороги контейнера (ширина вмісту картки = ширина картки − 28): ≥ 272 пт → `l`; 242–271 → `m`; ≤ 241 → `s`. Виміряні найширші тексти в картці (найгірший випадок «≈ 1 234 567 ₴»): `l` 261, `m` 233, `s` 200 пт. Вміст картки за шириною екрана: 320 → 250 (`m`), 360 → 290 (`l`), 375 → 305, 390 → 320, 440 → 370. Висота картки: week 240, empty 171, allpaid 104 пт на всіх ширинах 320–440 (раніше week 208). Перевірено на ширинах 290 (`s`), 320, 360, 375, 390, 430, 440, 820, 1280: жодного рядка з `scrollWidth > clientWidth` (48 скріншотів: 8 ширин × 2 теми × 3 стани).

### Картка «Найближчі платежі»: адаптація еталона (Rev 2.32.84, CARD-1, нова специфікація)
**Еталон** = картка Rev 2.32.72 (з назвами; повернена в Rev 2.32.82). Структура, порядок рядків, кольори, радіуси, відступи й висоти рядків (шапка 24, смужка, `.pay-line1` 34, `.pay-msg` 34) не змінено. Адаптація вмикається лише там, де еталонний текст не влізає: кожен адаптивний рядок має **драбину** текстів від найбагатшого до найкоротшого; `fitPaymentsCard` тимчасово ставить текст сходинки й перевіряє, чи він не виходить за свій бокс (`scrollWidth > clientWidth`), і лишає першу сходинку, що влізає (чиста `pickCardVariant(fits, count)`). Без `text-overflow`/«…»; суми праворуч повні (скорочення «1,2М» лише останнім кроком); перевибір при зміні ширини (`ResizeObserver`), до першого малювання (синхронно в `renderPaymentsCard`), без мерехтіння.

| Рядок | Драбина (перша, що влізає) |
|---|---|
| R0 шапка | «Найближчі платежі · 7 днів» → «Найближчі платежі» → «Платежі»; сума праворуч повна |
| R2 найближчий | «Наступний · Сб 17 · Назва» → «Далі · Сб 17 · Назва» → «Сб 17 · Назва» → «Далі · Сб 17» (назва випадає цілою) |
| R3 без позначки, N = 1 | «1 без позначки · Назва, 4 жов» → «1 без позначки · з 4 жов» → «1 без позначки» |
| R3, N > 1 | «N без позначки · А, Б, 4 жов» → «N без позначки · А +K · 4 жов» → «N без позначки · з 4 жов» → «N без позначки» |
| R4 | «Картки без дати · N» → «Без дати · N»; «N ОЧ без дня платежу» → «N ОЧ без дня» |
| «Усе сплачено.» + наступний | ті самі сходинки R2 + остання «4 лис» (значок і заголовок не переносяться) |
| Смужка (суми в комірках) | повна сума (11 пт) → «5к», «4,9к», «1,2М» (для всіх комірок разом) |

**Виміри.** Висоти картки не залежать від ширини (екран 290–1280): є платежі 208, порожній тиждень 164, усе сплачено 84, великі суми 174 пт (різниця лише в наборі рядків). На 440 і 390 з еталонними даними «є платежі» ідентична еталону (різниця скріншотів 0 пікселів у темній темі, 2–3 у світлій: згладжування); «порожній тиждень» ідентична на 440 (0 і 1 піксель), на 390 відрізняється (еталонний текст не влізав і переносився); «усе сплачено»: еталон на 390 і 440 переносить «Усе сплачено.» на два рядки (сам дефект, заради якого робилась адаптація), нова картка лишає один рядок. На ширинах 290, 320, 360, 375, 390, 430, 440, 820, 1280, у двох темах і 7 станах (є платежі, багато «без позначки», довгі назви з емодзі, семизначні суми, порожній тиждень, усе сплачено, усе сплачено з довгою назвою) жодного елемента з `scrollWidth > clientWidth` чи рядка вище 24 пт (еталон на тих самих даних: переноси й виходи за межі). Скріншоти: `docs/ui/card2-before-<стан>-<тема>-<ширина>.png` (еталон), `docs/ui/card2-after-<стан>-<тема>-<ширина>.png` (стани `week`, `empty`, `allpaid` на 390 і 440; `weekmany`, `long`, `big`, `allpaidlong` на 290, 320, 360). Дані синтетичні («Розстрочка А», «Картка Б», 3 200, 9 800).

## Порожній стан
Порожня аналітика (`#analytics-empty`): піктограма, заголовок, пояснення. Скріншоти: `docs/ui/porozhniy-390-dark.png`, `docs/ui/porozhniy-390-light.png`; `docs/ui/porozhniy-440-dark.png`, `docs/ui/porozhniy-440-light.png`.

| Елемент | Селектор | Розмір, пт (ширина екрана) | Відступи (т п н л) | Радіус | Шрифт (розмір/рядок вага) | Колір тексту (темна → світла) | Тло (темна → світла) | Межа | Тінь | Рух |
|---|---|---|---|---|---|---|---|---|---|---|
| Контейнер | `#analytics-empty` | 390: 350×207; 440: 400×173; 820: 780×158; 1280: 974×158 | 40px 20px 40px 20px | 0px | 16px/normal 400 | --color-text-secondary (+2) | прозорий | — | — | — |
| Піктограма | `#analytics-empty .glyph` | 390: 310×30; 440: 360×30; 820: 740×30; 1280: 934×30 | — | 0px | 16px/normal 400 | --color-text-secondary (+2) | прозорий | — | — | — |
| Заголовок | `#analytics-empty .ae-title` | 390: 310×38; 440: 360×19; 820: 740×19; 1280: 934×19 | — | 0px | 15px/normal 700 | --color-text-primary (+2) | прозорий | — | — | — |
| Пояснення | `#analytics-empty .ae-sub` | 390: 310×45; 440: 360×30; 820: 740×15; 1280: 934×15 | — | 0px | 12.5px/normal 400 | --color-text-secondary (+2) | прозорий | — | — | — |

## Кнопки: основна, обведена, текстова, руйнівна
Скріншот сторінки «Сервіс» з кнопками: `docs/ui/knopky-390-dark.png`, `docs/ui/knopky-390-light.png`; `docs/ui/knopky-440-dark.png`, `docs/ui/knopky-440-light.png`.

| Елемент | Селектор | Розмір, пт (ширина екрана) | Відступи (т п н л) | Радіус | Шрифт (розмір/рядок вага) | Колір тексту (темна → світла) | Тло (темна → світла) | Межа | Тінь | Рух |
|---|---|---|---|---|---|---|---|---|---|---|
| Широка картка «Сервісу» | `.service-wide-card` | 390: 350×72; 440: 400×72; 820: 780×72; 1280: 974×72 | 16px 16px 16px 16px | 18px (--ui-r-control) | 13.3333px/normal 400 | rgb(255, 255, 255) → rgb(0, 0, 0) | --color-surface | --color-active-overlay (+3) | rgba(255, 255, 255, 0.08) 0px 1px 0px 0px inset, rgba(0, 0, 0, 0.35) 0px 2px 8px 0px | background, color 0.12s, 0.12s cubic-bezier(0.4, 0, 0.2, 1), cu |
| Основна (`.submit-btn.pill`) | `.submit-btn.pill` | 390: 316×47; 440: 366×47; 820: 746×47; 1280: 940×47 | 14px 14px 14px 14px | 18px (--ui-r-control) | 15px/normal 600 | rgb(255, 255, 255) → --color-surface | --ui-accent-strong (+1) | — | rgba(255, 255, 255, 0.25) 0px 1px 0px 0px inset, rgba(16, 24, 40, 0.14) 0px 2px 8px 0px | background 0.12s cubic-bezier(0.4, 0, 0.2, 1) |
| Обведена/вторинна (`.secondary`) | `.submit-btn.pill.secondary` | 390: 318×50; 440: 368×50; 820: 748×50; 1280: 320×50 | 14px 14px 14px 14px | 18px (--ui-r-control) | 15px/normal 600 | --color-text-primary (+2) | прозорий | --color-border-strong | — | background 0.12s cubic-bezier(0.4, 0, 0.2, 1) |
| Руйнівна обведена (`.danger-outline`) | `.submit-btn.pill.danger-outline` | 0×0 | 14px 14px 14px 14px | 18px (--ui-r-control) | 15px/normal 600 | --ui-danger-text (+2) → --ui-danger-text | --ui-danger-glass | --color-error (+2) | — | background 0.12s cubic-bezier(0.4, 0, 0.2, 1) |

Текстова кнопка: `.cdd-delete-link` (посилання «Видалити» в шторках карток), без тла й межі.

### Натискання (M1, клас `.is-pressed`, 390 темна)
| Елемент | До | Після |
|---|---|---|
| btn-pill | transform none; opacity 1 | transform none; opacity 1; тло rgb(21, 128, 61); рух 0.12s |
| list-row | transform none; opacity 1 | transform none; opacity 1; тло rgb(21, 27, 38); рух 0.12s |
| tabbar-btn | transform none; opacity 1 | transform none; opacity 1; тло rgba(0, 0, 0, 0); рух 0.12s, 0.12s |
| segment-btn | transform none; opacity 1 | transform none; opacity 1; тло rgba(0, 0, 0, 0); рух 0.12s, 0.12s |

## Токени кольорів і руху
Значення з `:root` у кожній темі (кольори `--color-*` і `--ui-*`, відступи `--space-*`, радіуси, тіні, рух `--motion-*`/`--duration-*`/`--ease-*`).

| Токен | Темна | Світла |
|---|---|---|
| `--color-accent-pink` | #F472B6 | #EC4899 |
| `--color-accent-pink-bg` | rgba(236,72,153,.2) | #FCE7F3 |
| `--color-accent-purple` | #C084FC | #9333EA |
| `--color-accent-purple-bg` | rgba(147,51,234,.2) | #F5E9FE |
| `--color-active-overlay` | rgba(255,255,255,.1) | rgba(16,24,40,.07) |
| `--color-bg` | #0B0F16 | #F7F8FA |
| `--color-border` | #262E3B | #E6EAF2 |
| `--color-border-strong` | #2E3745 | #E6EAF2 |
| `--color-chart-grid` | #29323F | #D1D5DB |
| `--color-disabled-bg` | #1A212C | #F2F4F7 |
| `--color-disabled-text` | #4B5563 | #D0D5DD |
| `--color-error` | #F87171 | #EF4444 |
| `--color-error-bg` | rgba(239,68,68,.18) | #FDECEC |
| `--color-error-hover` | #FCA5A5 | #DC2626 |
| `--color-expense` | #F1F4F8 | #101828 |
| `--color-expense-bg` | #1E2530 | #F1F3F5 |
| `--color-glass-bg` | rgba(21,27,38,.62) | rgba(255,255,255,.52) |
| `--color-glass-border` | rgba(255,255,255,.1) | rgba(255,255,255,.7) |
| `--color-glass-pressed-bg` | rgba(31,38,52,.82) | rgba(255,255,255,.74) |
| `--color-glass-shimmer` | rgba(255,255,255,.22) | rgba(255,255,255,.65) |
| `--color-hover-overlay` | rgba(255,255,255,.06) | rgba(16,24,40,.04) |
| `--color-info` | #60A5FA | #3B82F6 |
| `--color-info-bg` | rgba(59,130,246,.18) | #EAF1FE |
| `--color-muted` | #94A0B4 | #64748B |
| `--color-primary` | #22C55E | #22C55E |
| `--color-primary-bg` | rgba(34,197,94,.16) | #EAFBF1 |
| `--color-primary-hover` | #34D673 | #16A34A |
| `--color-success` | #22C55E | #22C55E |
| `--color-success-bg` | rgba(34,197,94,.16) | #EAFBF1 |
| `--color-surface` | #151B26 | #FFFFFF |
| `--color-surface-hover` | #1E2530 | #F1F3F5 |
| `--color-text-primary` | #F1F4F8 | #101828 |
| `--color-text-secondary` | #94A0B4 | #64748B |
| `--color-text-tertiary` | #7C8BA3 | #94A3B8 |
| `--color-track-bg` | #1E2530 | #F1F5F9 |
| `--color-warning` | #F59E0B | #F59E0B |
| `--color-warning-bg` | rgba(245,158,11,.16) | #FEF3E2 |
| `--color-warning-hover` | #FBBF24 | #D97706 |
| `--duration-base` | 180ms | 180ms |
| `--duration-fast` | 120ms | 120ms |
| `--duration-slow` | 240ms | 240ms |
| `--ease-out` | cubic-bezier(.22,1,.36,1) | cubic-bezier(.22,1,.36,1) |
| `--ease-spring` | cubic-bezier(.34,1.56,.64,1) | cubic-bezier(.34,1.56,.64,1) |
| `--ease-standard` | cubic-bezier(.4,0,.2,1) | cubic-bezier(.4,0,.2,1) |
| `--easing-standard` | cubic-bezier(.4,0,.2,1) | cubic-bezier(.4,0,.2,1) |
| `--motion-bars` | calc(700ms * 1) | calc(700ms * 1) |
| `--motion-card` | calc(420ms * 1) | calc(420ms * 1) |
| `--motion-chart` | calc(900ms * 1) | calc(900ms * 1) |
| `--motion-count` | calc(1000ms * 1) | calc(1000ms * 1) |
| `--motion-k` | 1 | 1 |
| `--motion-l` | calc(480ms * 1) | calc(480ms * 1) |
| `--motion-m` | calc(320ms * 1) | calc(320ms * 1) |
| `--motion-micro` | calc(120ms * 1) | calc(120ms * 1) |
| `--motion-s` | calc(200ms * 1) | calc(200ms * 1) |
| `--radius-lg` | 20px | 20px |
| `--radius-md` | 12px | 12px |
| `--radius-sm` | 10px | 10px |
| `--radius-xl` | 24px | 24px |
| `--shadow-glass` | 0 10px 32px rgba(0,0,0,.5), 0 2px 8px rgba(0,0,0,.3), inset 0 1px 0 rgba(255,255,255,.08) | 0 10px 32px rgba(16,24,40,.16), 0 2px 8px rgba(16,24,40,.06), inset 0 1px 0 rgba(255,255,255,.5) |
| `--shadow-lg` | 0 4px 18px rgba(0,0,0,.45) | 0 2px 10px rgba(15,23,42,.05) |
| `--shadow-md` | 0 2px 12px rgba(0,0,0,.35) | 0 2px 10px rgba(15,23,42,.05) |
| `--shadow-sm` | 0 2px 10px rgba(0,0,0,.35) | 0 2px 10px rgba(15,23,42,.05) |
| `--space-1` | 4px | 4px |
| `--space-2` | 8px | 8px |
| `--space-3` | 12px | 12px |
| `--space-4` | 16px | 16px |
| `--space-5` | 24px | 24px |
| `--space-6` | 32px | 32px |
| `--space-7` | 40px | 40px |
| `--space-8` | 48px | 48px |
| `--space-9` | 64px | 64px |
| `--ui-accent` | #22C55E | #22C55E |
| `--ui-accent-bg` | rgba(34,197,94,.16) | rgba(34,197,94,.16) |
| `--ui-accent-border` | rgba(34,197,94,.32) | rgba(34,197,94,.32) |
| `--ui-accent-strong` | #15803D | #15803D |
| `--ui-accent-text` | #34D673 | #166534 |
| `--ui-btn-border` | rgba(255,255,255,.10) | rgba(16,24,40,.10) |
| `--ui-btn-highlight` | rgba(255,255,255,.08) | rgba(255,255,255,.9) |
| `--ui-btn-shadow` | 0 2px 8px rgba(0,0,0,.35) | 0 2px 8px rgba(16,24,40,.08) |
| `--ui-danger` | #F87171 | #EF4444 |
| `--ui-danger-glass` | rgba(239,68,68,.08) | rgba(239,68,68,.08) |
| `--ui-danger-strong` | #DC2626 | #DC2626 |
| `--ui-danger-text` | #F87171 | #B91C1C |
| `--ui-glass` | rgba(21,27,38,.62) | rgba(255,255,255,.52) |
| `--ui-glass-border` | rgba(255,255,255,.1) | rgba(255,255,255,.7) |
| `--ui-glass-press` | rgba(31,38,52,.82) | rgba(255,255,255,.74) |
| `--ui-h-control` | 48px | 48px |
| `--ui-hit` | — | — |
| `--ui-hit-l` | — | — |
| `--ui-hit-r` | — | — |
| `--ui-hit-y` | — | — |
| `--ui-min-target` | 44px | 44px |
| `--ui-r-container` | 26px | 26px |
| `--ui-r-control` | 18px | 18px |
| `--ui-r-pill` | 999px | 999px |
| `--ui-r-small` | 12px | 12px |
| `--ui-success` | #22C55E | #22C55E |
| `--ui-success-strong` | #15803D | #15803D |
| `--ui-text` | #F1F4F8 | #101828 |
| `--ui-text-2` | #94A0B4 | #64748B |
| `--ui-warning-strong` | #B45309 | #B45309 |
| `--ui-warning-text` | #F59E0B | #B45309 |

> **Rev 2.32.102 (NOTIF-2):** вигляд повернуто до 2.32.95; розділи про пілюлі стану, крапку, підпис «джерело · час» і «Очистити» в шапці нижче не діють (залишились свайп-видалення й кошик).

## Журнал сповіщень: історія (NOTIF-1 Rev 3, Rev 2.32.96)
Виміри на синтетичних даних (`node scripts/notif-history-shots.mjs after`, 320/390/440, обидві теми): рядки не виходять за межі, горизонтальної прокрутки немає, свайп уліво (реальний жест через CDP) відкриває кнопку «Видалити» шириною **84 pt** висотою в рядок. Скріншоти: `docs/ui/notif3-before-*` (до), `docs/ui/notif3-after-*` (після), `notif3-after-swipe-light-390.png` (свайп).
- **Рядок** = `.expense-row-swipe.notif-swipe` (спільний свайп Журналу, без радіуса й відступів усередині `.mono-group`) + `.expense-row.notif-row` (div, `role="button"`, `tabindex="0"`; Enter/Пробіл відкривають). Непрозорий фон рядка (кнопка дій під ним). Іконка за типом 36 pt, заголовок 15 px, текст 14 px, підпис стану 12,5 px.
- **Стани** (підпис = стан + « · » + час): **Нове**: заповнена крапка 8 px кольору `--color-info`, заголовок 600, фон `--notif-unread-bg`; **Оброблено** (лише Monobank): порожня крапка 8 px (рамка 1,5 px), рядок приглушений; **Прочитано**: без крапки, приглушено. Час: «сьогодні, 10:42», «вчора, 18:39», «14 жов, 09:00».
- **Висоти** (390 пт): 85 пт (заголовок + 1 рядок тексту + підпис), 104 пт (2 рядки тексту), 122–141 пт (довгий текст у 3–4 рядки); 320 пт: 85–141 пт. Правої колонки з часом більше немає (час у підписі).
- **Видалення**: свайп (84 pt, червоний `--color-error`, кошик 17 px), кнопка-кошик 32×32 праворуч угорі на десктопі (лише при наведенні `(hover:hover) and (pointer:fine)` або фокусі клавіатурою `:focus-visible`), `aria-label="Видалити сповіщення"`.
- **Очистити**: рядок у кінці списку «Очистити»; підтвердження «Видалити всі сповіщення? Це не можна скасувати.» з кнопкою «Видалити».

### Журнал сповіщень: правка за макетом (Rev 2.32.98)
Джерело істини: опис макета від чату (16.10). Скріншоти «після» оновлено: `docs/ui/notif3-after-dark-{290,320,390,440}.png`, `notif3-after-light-{320,390}.png`, `notif3-after-swipe-light-390.png`; перевірка 290/320/360/390/440 × дві теми: `node scripts/notif-history-shots.mjs after` (шапка без накладання, дії в межах екрана, рядки без виходу за межі, свайп 84 pt).
- **Шапка** (`.notif-top`): ліворуч стрілка «назад» (без підпису «Назад») і «Сповіщення» 17 px (ліворуч), праворуч дві текстові дії 12 px кольору `--color-info`: «Прочитати всі», «Очистити» (в кінці списку рядка «Очистити» більше немає). Висота 48 пт. На ширині **< 360 пт** дії переносяться **другим рядком під назвою праворуч** (висота шапки 82 пт); від 360 пт без змін.
- **Рядок:** ліворуч крапка 10 px (нове: заповнена `--color-info`; решта: порожня з рамкою 1,5 px), далі іконка типу 36 пт, далі колонка: **заголовок + пілюля стану** («Нове»: фон `--color-info-bg`, текст `--color-info`; «Оброблено»/«Прочитано»: фон `--color-surface-hover`, текст `--color-text-secondary`; 11 px, радіус 8 px, відступи 2/8 px), **під заголовком підпис «джерело · час»** (12 px secondary; джерело з `PUSH_TYPE_LABELS`, невідомий тип — «Money Tree»; приклад «Monobank · сьогодні, 10:42»), далі текст сповіщення. Оброблені й прочитані: непрозорість вмісту (іконка, крапка, колонка) 0,75; фон рядка непрозорий (кнопка свайпу не просвічує).
- Висоти рядка (390 пт): 83–155 пт залежно від довжини тексту; нових відхилень від структури Rev 2.32.96 (свайп 84 пт, кошик на десктопі) немає.
- Контраст: `--color-info` 12 px на світлому фоні нижчий за 4,5:1 (за макетом); приглушені рядки при 0,75 також нижчі. Відомий компроміс макета, при скаргах на читабельність — змінити токен/непрозорість.

## «Перевірки» і «Діагностика» (Rev 2.32.189, CHECKS-1)
Макет: `docs/ui/mockups/checks-mockup.html` (+ `checks-dark.png`, `checks-light.png`). Виміряно в preview, 390 пт, темна тема. Кольори лише з токенів застосунку: рамка `--color-border`, текст `--color-text-primary/-secondary`, значок `--ui-success-strong`, «Ок» `--color-success(-bg)`, «Не ок» `--color-error(-bg)`.

| Елемент | Селектор | Розмір, пт (390) | Відступи | Радіус | Шрифт | Тло / межа |
|---|---|---|---|---|---|---|
| Шторка (каркас `.drawer`, як «Тестування») | `#checks-drawer.open` | 358×596 | 20 | 26 (`--ui-r-container`) | h2 17/700 | `--color-surface` |
| Групований список (картка) | `.chk-card` | 318 завширшки | — | 22 | — | `--color-surface`, межа 1px `--color-border` |
| Рядок групи | `.chk-row` | 316×48 (min-height 48) | 0 14 | — | 15/400 | роздільник 1px `--color-border`; натиск `--color-surface-hover` |
| Заголовок кроку | `.chk-hd` | 316×50 | 0 16 | — | 15/500 | закреслення `line-through` + `--color-text-secondary` |
| Кроки / очікується | `.chk-steps`, `.chk-exp` | 288 завширшки | тіло 0 16 16; очікується зверху 8, знизу 14 | — | 14/1.55; 13 | очікується `--color-text-secondary` |
| Кнопки кроку «Працює» / «Не працює» (без іконок; «Не працює» вибрано або «Не можу…» вибрано → «Працює» бліда: `--ui-accent-strong` 16%, світла 10%, текст `--ui-accent-text`; «Не працює» при «Не можу…» лишається блідою) | `.chk-fl.k`, `.chk-fl.n` | по 40 пт, пара на всю ширину (1fr 1fr) | 0 12, проміжок 10 | 14 | 15 | «Працює» `--ui-accent-strong`, текст білий; «Не працює» `color-mix(--color-error 16%)` (світла 10%), текст `--ui-danger-text`; вибране: суцільне `--ui-danger-strong`, білий текст; «Працює» вибране — обведення 2 пт з відступом 2; натиск opacity .7; зона дотику 44 (псевдоелемент) |
| «Не можу перевірити зараз» | `.chk-sk` | на всю ширину ×40 | — | 14 | 14 | пунктирна 1px `--color-border-strong`, текст `--color-text-secondary`; вибрана — текст `--color-text-primary` |
| Список причин | `.chk-grp` | рядок 48 | 0 14 | 14 | 15 | `--color-surface-hover`, роздільник 1px `--color-border`; галочка в обраному (червона `--ui-danger-text`; для «відкладено» сіра); розкриття `max-height .28 с` + `opacity .2 с` |
| Поле «Інше» | `.chk-fld` | ×34 | 0 12 | 12 | 14 | `--color-surface-hover`, межа 1px `--color-border`; фокус межа `--ui-accent-strong`; id `fldchkN` |
| «Надіслати» | `.chk-send` | ×40 | — | 14 | 15 | `--ui-accent-strong`, текст білий |
| Значок кількості | `.chk-badge` | 24×24 (min-width 24) | 0 6 | 12 | 13 | `--ui-success-strong`, текст білий |
| Рух | — | згортання `max-height`/`opacity` .35 с ease; закреслення `color` .2 с + пауза 0,6 с до згортання; шеврон .2 с | | | | `prefers-reduced-motion`: без переходів, лише зникнення |

## Лист вибору джерела відновлення (Rev 2.32.235)
Еталон `docs/ui/mockups/restore-sources-mockup.html`; знімки реалізації `docs/ui/restore-sources-{2-after,3-sheet,4-confirm-undo,5-confirm-file}-{dark,light}-390.png`. Токени: `--color-surface`, `--color-border`, `--color-text-*`, `--color-primary-bg/-hover`, `--color-info-bg/-info`, `--color-surface-hover`, `--color-active-overlay`; кольорів не додано.
| Елемент | Клас | 390: розмір | Радіус | Шрифт | Примітка |
|---|---|---|---|---|---|
| Група | `.rs-grp` | 370×(заголовок + рядки) | 24 | — | лист знизу, відступ 10 від країв, `max-width` 440 |
| Заголовок | `.rs-hd` | 368×39,5 | — | 13 | по центру, `--color-text-secondary` |
| Рядок | `.rs-rw` | 368×58,1 (мін. 56) | — | 16 / підпис 13 | кнопка, `line-height` 1,35, роздільник зверху 1px |
| Іконка рядка | `.rs-ri` (g/b/n) | 34×34 | 11 | — | зелена · синя · нейтральна |
| Скасувати | `.rs-cancel` | 370×52 | 24 | 16/500 | відступ зверху 8 |
| Діалог | `.rs-dlg` | 334×(≈303–309) | 22 | заг. 17/500, текст 14 (21) | padding 18; кнопки 296×44, радіус 14, шрифт 15 |
Підкладка `rgba(16,24,40,.45)`, поява 180 мс (opacity, transform), `prefers-reduced-motion` без переходів.

## «Вхідні»: повернення Monobank (Rev 2.32.330, MONO-REFUND)
Еталон `docs/ui/mockups/mono-refund-mockup.html`; знімки перевірки `e2e-results/mono-refund-new-{dark,light}-390.png` (WebKit, 390 пт). Кольорів і токенів не додано.
| Елемент | Клас | Виміри | Токени |
|---|---|---|---|
| Сума списання (чиста) | `.exp-amount.mono` | 16 px, моноширинний | як було |
| Стара сума | `.mono-old-amount` | 12 px, 400, закреслена, відступ зверху 3 px, під сумою праворуч | `--color-text-secondary` |
| Мітка «Повернено N із M» | `.mono-refund-label` (span) | 12 px / 600, padding 4/10, радіус 20, відступ зверху 6; форма `.mono-inst-label` | тло `--color-info-bg`, текст `--color-info` |
| Мітка-підказка | `button.mono-refund-label` | те саме + курсор; текст переноситься (нерозривний пробіл у сумі), «›» наприкінці | ті самі |
| Свайп підказки | `.expense-row-actions` | «Ігнорувати» (96) + «Врахувати» (88) як у «Нових» | як було |
| Тост автоповернення | `showToast` info | «Повернення N ₴ враховано», підзаголовок «<назва>: M ₴ → K ₴», без кнопки | наявний info |

## Лапка Monobank і швидкий вибір категорії (Rev 2.32.331, MONO-FLOW)
Еталон `docs/ui/mockups/mono-flow-mockup.html`; знімки `e2e-results/mono-flow-{390,320}-{dark,light}.png`, `mono-flow-header-*.png`. Нових токенів немає.
| Елемент | Клас | Виміри | Токени |
|---|---|---|---|
| Лапка | `.gear-btn.notif-bell-btn#mono-paw-btn` | 36×36, радіус 12, межа 1,5, зона дотику 44 (`::after`) | як шестерня |
| Лічильник | `.notif-bell-count.mono-paw-count` | 16 pt, радіус 8, 10px/700 | тло `--color-info` |
| Крапка | `.mono-paw-dot` | 8 pt | `--color-info` |
| Група | `.mono-group` + `.mono-auto-row` | рядок ≥ 48, назва 15, підпис 12 secondary, сума 15 моноширинна | `--color-surface`, `--color-border` |
| «Все вірно» | `.mono-auto-ok` | висота 44, 15/600 | `--color-info` |
| Кнопка-категорія | `.mono-cat-btn` | висота 32, радіус 999, 13 px; зона дотику ≥ 44 (`::after`); перша `.first` | `--ui-accent-bg/-text`; інші `--color-surface-hover` + межа; «Інше…» secondary |
Лапка стоїть у правій групі шапки перед дзвіночком (відступ 8 pt); при видимій лапці `html.mono-paw-on` тимчасово зсуває заголовок (≤ 440 пт: −28, ≤ 360 пт: −36 і 21 px) до нового макета шапки з DS (MONO-FLOW-2, Rev 2.32.332).

## Таббар не ховається під клавіатурою (Rev 2.32.516, TABBAR-STAY)
Панель вкладок (`nav.tabbar`) завжди на місці: відкрита клавіатура iOS лише накриває її, як у нативних застосунках. `body.kb-open` більше не ховає таббар і не обнуляє `padding-bottom` у `.main-col`; правила `html.kb-sheet nav.tabbar` і `kb-sheet-closing` прибрано. Запасний варіант, якщо на iPhone 26 таббар просвічує крізь клавіатуру: `nav.tabbar{opacity:0}` лише коли поле у фокусі й `vv` коротша.

## Підкладка під клавіатурою (`.kb-under`, Rev 2.32.799)

Фіксований шар від лінії клавіатури до низу екрана: ширина й ліве положення як у шторки, фон `var(--surface)`, без тіні, `z-index:92` (над шторкою, під підтвердженнями й сповіщеннями), `pointer-events:none`, `aria-hidden`. Рух лише `transform` разом зі шторкою; дотик по ньому нічого не натискає. Є лише в шторках v2 (ОЧ, картка; iPhone, портрет).
