# KB-TABBAR · `kb-open` лишається після повернення з фону, таббару немає · клас C

Запис: MT-1129-1782 (client_debug_logs, 2.32.444, iPhone, iOS 18.7). Симптом: на «Витратах» фокус у полі з відкритою клавіатурою → інший застосунок → назад: таббару нема 2–6 с, поки знову не торкнутись поля й не вийти з нього.

Факти запису: шлях вади (події 14–25 і 56–67): `kb-win-blur` → `kb-vv-resize` до vvH=894 (клавіатури нема, `kbOpen` лишається true) → `visibilitychange hidden` → `kb-bg-reset` → `focusout` (expfielda7) → `visibilitychange visible`; після цього `bodyClasses=kb-open`, `tabbarHeight=0`, `activeElement=BODY`. Нормальний шлях (32–35, 85–88): `focusout` → `kb-vv-resize` до 894 → `kb-open-class-changed false` → `tabbarHeight=75`. Клас знімається лише при зміні висоти після `focusout`; через фон висота повертається раніше за `focusout`.

## Крок 0
1) де ставиться й знімається `kb-open`, що робить `kb-bg-reset`; 2) тест у WebKit, що відтворює порядок (фокус → висота повна → hidden → focusout → visible) і падає на поточному коді; 3) мінімальне виправлення: у `focusout`, `kb-bg-reset` і `visibilitychange → visible` знімати `kb-open`, якщо фокусу в полі нема й висота вже повна; звірити з KB-RESUME-8 (keep-lift не зламати).

## Критерії
X1 після повернення без фокусу в полі таббар видно в першому кадрі після `visibilitychange → visible`; X2 тести KB-RESUME-8 зелені; X3 новий тест зелений, `node --test`, E2E клавіатури, `e2e:smoke` зелені. iPhone: 3 рази фокус у полі → інший застосунок → назад (таббар на місці); повторний вихід з фокусом у полі як у KB-RESUME-8.
