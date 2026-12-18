// Екранування, безпечні ідентифікатори й рядкові утиліти (STRUCT-2). escapeHtml створює лише тимчасовий елемент, DOM застосунку не чіпає.
// Перенесено з index.html дослівно, без змін (Rev 2.32.345, STRUCT-2). Звичайний скрипт: функції й константи лишаються глобальними; підключається в index.html перед основним <script>.

function escapeLikeExact(text){
  return String(text).replace(/[\\%_]/g, '\\$&');
}

/* ============ Структура: списки в стилі «Налаштувань» (Rev 2.32.48, S1) ============ */
// Перший емодзі на початку назви → плитка; решта — назва. Без емодзі: emoji = '' (плитка з першою літерою).
function splitLeadingEmoji(name){
  const str = String(name == null ? '' : name);
  const m = str.match(/^(?:\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic}|[\u{1F3FB}-\u{1F3FF}])*)/u);
  if(!m) return { emoji: '', text: str.trim() };
  return { emoji: m[0], text: str.slice(m[0].length).trim() || str.trim() };
}

function stripLeadingEmoji(name){
  return (name||'').replace(/^[\p{Emoji_Presentation}\p{Extended_Pictographic}\uFE0F\s]+/gu, '').trim() || name;
}

// Rev 2.32.450 (DUP-GUARD): ключ порівняння назв карток, ОЧ, категорій і підкатегорій (єдине правило клієнта й чернетки SQL name_key): початкові символи, що не літера й не цифра (емодзі, пробіли, розділові), відкидаємо; trim; внутрішні пробіли в один; нижній регістр. Порожній ключ (назва лише з емодзі/символів) заборонено.
function nameKey(name){
  return String(name == null ? '' : name).replace(/^[^\p{L}\p{N}]+/u, '').trim().replace(/\s+/g, ' ').toLowerCase();
}

// Rev 2.32.593 (NAME-NORM, C): назва без видимого тексту (нульова ширина \u200B–\u200D, \uFEFF, \u2060, м'який перенос, керувальні) — порожня; видимий текст приводиться до NFC. Лише для ПЕРЕВІРОК нових назв: збережені назви не переписуються.
function visibleName(s){
  return String(s == null ? '' : s).normalize('NFC').replace(/[\u200B-\u200D\uFEFF\u2060\u00AD]/g, '').replace(/[\p{Cc}\s]+/gu, ' ').trim();
}
// Ключ УНІКАЛЬНОСТІ (категорії, підкатегорії, картки, ОЧ, слова Словника): NFC, невидимі, регістр, три види апострофа — один знак. nameKey (зіставлення збережених даних: відновлення, імпорт) НЕ змінено, щоб не розірвати наявні зв'язки.
// Rev 2.32.633 (SEARCH-FOLD): спільне зведення тексту для ПОРІВНЯННЯ (пошук Журналу, підказки назви, ключ унікальності): NFC, невидимі символи, NBSP/вузькі пробіли → один пробіл, три апострофи → один, регістр. Збережені назви не змінюються. Ризик: ключ довший за вхід не буває (лише зведення), альтернатива — окрема нормалізація в кожному місці (так і розходилось).
function textFoldKey(text){
  return visibleName(text).replace(/[\u02BC\u2019]/g, "'").toLowerCase();
}
function nameUniqKey(name){
  return textFoldKey(name).replace(/^[^\p{L}\p{N}]+/u, '');
}
// Слово Словника з таким самим ключем (живе) або null
function dictWordTaken(kw){
  const k = nameUniqKey(kw); if(!k) return null;
  return (typeof DICTIONARY !== 'undefined' ? DICTIONARY : []).find(function(d){ return d && !d.deletedAt && nameUniqKey(d.kw) === k; }) || null;
}

// Rev 2.32.451 (BUG-SUBCAT-PAIR): пріоритет підкатегорії ключується парою «категорія|назва»; старий ключ-назва (і типові значення) лишається запасним для записів без пари.
function subPrioKey(cat, name){ return String(cat == null ? '' : cat) + '|' + String(name == null ? '' : name); }
function subPriorityOf(prio, cat, name){ const P = prio || {}; return P[subPrioKey(cat, name)] || P[name]; }

function escapeHtml(s){ const d=document.createElement('div'); d.textContent=s; return d.innerHTML; }

function escapeAttr(s){
  return String(s==null?'':s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

function safeId(id){ return String(id==null?'':id).replace(/[^0-9A-Za-z_-]/g,''); }
(window.__MT_FILES = window.__MT_FILES || []).push('util-safe.js');
