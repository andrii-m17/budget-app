// Дрібні утиліти без стану: безпечний виклик, кільцевий буфер, base64url, розбір кольору, яскравість (STRUCT-2).
// Перенесено з index.html дослівно, без змін (Rev 2.32.345, STRUCT-2). Звичайний скрипт: функції й константи лишаються глобальними; підключається в index.html перед основним <script>.

function urlBase64ToUint8Array(base64String){
  const padding = '='.repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for(let i = 0; i < rawData.length; i++) outputArray[i] = rawData.charCodeAt(i);
  return outputArray;
}

// ringBufferPush(buffer, event, maxSize) — чиста функція: повертає НОВИЙ
// масив (immutable), найстаріші (з початку) відкидаються понад maxSize.
function ringBufferPush(buffer, event, maxSize){
  const next = buffer.concat([event]);
  if(next.length > maxSize) return next.slice(next.length - maxSize);
  return next;
}

function safeCall(fn, label){
  try{ fn(); }
  catch(err){ console.error(`[Money Tree] Помилка в ${label}:`, err); try{ if(typeof recErr === 'function') recErr('safe-' + label, err); }catch(e2){} } // Rev 2.32.422 (ERR-1a): слід у самописці (подія err), поведінка та сама
}

// Колір: 'rgb(r,g,b)' / 'rgba(r,g,b,a)' / '#rgb' / '#rrggbb' / [r,g,b(,a)] → [r,g,b,a].
function parseCssColor(c){
  if(Array.isArray(c)) return [c[0], c[1], c[2], c.length > 3 ? c[3] : 1];
  const str = String(c || '').trim();
  let m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+%?))?\s*\)$/i.exec(str);
  if(m){ let a = m[4] === undefined ? 1 : (m[4].slice(-1) === '%' ? parseFloat(m[4]) / 100 : parseFloat(m[4])); return [parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3]), a]; }
  m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(str);
  if(m){ let h = m[1]; if(h.length === 3) h = h.split('').map(x => x + x).join(''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1]; }
  return null;
}

function relativeLuminance(rgb){
  const ch = rgb.slice(0, 3).map(v => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}
// Rev 2.32.456 (POP-1): розміщення підказки біля якоря (крапка «Стан даних»). Чиста функція.
// anchorRect { top, bottom, left, right }; popW, popH — розміри підказки; viewport { w, h }; insets { top (безпечна зона + 8), bottom (від верху таббара до низу екрана + 8) }.
// Правила: ширина не більша за vw − 32; спершу під якорем (bottom + 8), інакше над ним (top − 8 − h), інакше бік із більшим місцем із maxHeight; по горизонталі центр на якорі, не ближче 16 pt до країв; стрілка (12 pt) на центр якоря, не ближче 16 pt до кутів підказки.
function placeAnchoredPopover(anchorRect, popW, popH, viewport, insets){
  const GAP = 8, EDGE = 16;
  const w = Math.min(popW, viewport.w - 2 * EDGE);
  const usableTop = insets.top, usableBottom = viewport.h - insets.bottom;
  const spaceBelow = usableBottom - (anchorRect.bottom + GAP), spaceAbove = (anchorRect.top - GAP) - usableTop;
  let side, top, maxHeight = null, h = popH;
  if(popH <= spaceBelow){ side = 'below'; }
  else if(popH <= spaceAbove){ side = 'above'; }
  else{ side = spaceBelow >= spaceAbove ? 'below' : 'above'; h = Math.max(0, side === 'below' ? spaceBelow : spaceAbove); maxHeight = h; }
  top = side === 'below' ? anchorRect.bottom + GAP : anchorRect.top - GAP - h;
  const cx = (anchorRect.left + anchorRect.right) / 2;
  const left = Math.max(EDGE, Math.min(cx - w / 2, viewport.w - EDGE - w));
  const arrowX = Math.max(EDGE, Math.min(cx - left, w - EDGE));
  return { top: top, left: left, side: side, arrowX: arrowX, width: w, maxHeight: maxHeight };
}
(window.__MT_FILES = window.__MT_FILES || []).push('util-misc.js');
