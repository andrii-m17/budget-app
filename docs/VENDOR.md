# Сторонні бібліотеки й шрифти (`vendor/`, OFF-1, Rev 2.32.453)

Усе, що раніше вантажилось з CDN, лежить у репозиторії. Застосунок не звертається ні до яких сторонніх серверів, крім Supabase (хмара) і посилання на Monobank.

| Що | Файл | Версія | Ліцензія |
|---|---|---|---|
| idb (IndexedDB) | `vendor/idb-8.0.4.umd.js` | 8.0.4 | ISC |
| supabase-js | `vendor/supabase-js-2.119.0.umd.min.js` | 2.119.0 | MIT |
| SheetJS (Excel) | `vendor/xlsx-0.18.5.full.min.js` | 0.18.5 | Apache-2.0 |
| Inter, JetBrains Mono | `vendor/fonts/*.woff2` + `css/fonts.css` | Google Fonts v20 / v24 | OFL 1.1 |
Тексти ліцензій: `vendor/licenses/`.

## Як оновити версію бібліотеки (один рядок на файл)
1. Завантажити новий файл у `vendor/` під ім'ям з версією, старий видалити, оновити текст ліцензії.
2. Змінити назву в трьох місцях: константа в `index.html` (`IDB_LIB_URL` / `SUPABASE_SDK_URL` / `EXCEL_LIB_URL`), `sw.js` (`APP_SHELL`; для SheetJS ще `VENDOR_CACHE` і `VENDOR_XLSX_URL`), тест `tests/vendor-local.test.js`.
3. Підняти `APP_VERSION` / `CACHE_NAME` (Rev). Старий кеш SheetJS (`budget-vendor-*`) видаляється в `activate`, коли змінюється ім'я `VENDOR_CACHE`.
Шрифти: новий CSS з Google (UA iPhone), взяти woff2 підмножин cyrillic, cyrillic-ext (там ₴), latin, перегенерувати `css/fonts.css` (21 `@font-face`: Inter 400/500/600/700, JetBrains Mono 400/500/700).
