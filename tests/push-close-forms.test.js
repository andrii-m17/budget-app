// Rev 2.32.527 (PUSH-CLOSE-FORM): перехід за сповіщенням закриває й шторки-форми без «×» (ОЧ, картка, «Структура»; FORM-1/FORM-2 прибрали «×»), через requestCloseSheet — той самий шлях, що «Скасувати».
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSandbox } = require('./extract');
const SRC = require('./extract').readIndexWithCss();
function fakeDrawer(id, hasX, log){
  return { id: id, querySelector: function(sel){ return (hasX && sel === '.drawer-close') ? { click: function(){ log.push('x:' + id); } } : null; } };
}
function run(drawers){
  const log = [];
  const open = drawers.map(function(d){ return fakeDrawer(d[0], d[1], log); });
  const g = {
    installmentReturnToPayments: true,
    document: { activeElement: { blur: function(){ log.push('blur'); } }, querySelector: function(){ return null; },
      querySelectorAll: function(sel){ return sel === '.drawer.open' ? open : open.filter(function(d){ return d.querySelector('.drawer-close'); }).map(function(d){ return d.querySelector('.drawer-close'); }); } },
    requestCloseSheet: function(id, via){ log.push('req:' + id + ':' + via); return true; },
    closeNotifArchive: function(){ log.push('archive'); },
  };
  const ctx = buildSandbox(g, ['closeOpenSheetsForPush']);
  ctx.closeOpenSheetsForPush();
  return log;
}
test('PUSH-CLOSE-FORM: відкрита шторка ОЧ (без «×») закривається при переході за сповіщенням', function(){
  const log = run([['installment-drawer', false]]);
  assert.ok(log.indexOf('req:installment-drawer:push') !== -1, log.join(','));
});
test('PUSH-CLOSE-FORM: картка й «Структура» (без «×») теж закриваються', function(){
  const log = run([['card-debt-drawer', false], ['struct-drawer', false]]);
  assert.ok(log.indexOf('req:card-debt-drawer:push') !== -1, log.join(','));
  assert.ok(log.indexOf('req:struct-drawer:push') !== -1, log.join(','));
});
test('PUSH-CLOSE-FORM: шторки з «×» закриваються, як і раніше, її натисканням (без подвійного закриття)', function(){
  const log = run([['income-drawer', true], ['installment-drawer', false]]);
  assert.deepEqual(log.filter(function(s){ return /^(x|req):/.test(s); }), ['x:income-drawer', 'req:installment-drawer:push']);
});
test('PUSH-CLOSE-FORM: кожна шторка в розмітці має «×» або функцію закриття в SHEET_CLOSERS', function(){
  const re = /<div class="drawer(?: [^"]*)?" id="([^"]+)"/g; const ms = []; let m;
  while((m = re.exec(SRC))) ms.push({ id: m[1], at: m.index });
  assert.ok(ms.length > 10);
  ms.forEach(function(d, k){
    const blk = SRC.slice(d.at, k + 1 < ms.length ? ms[k + 1].at : d.at + 30000);
    if(blk.indexOf('drawer-close') !== -1) return;
    assert.ok(new RegExp("'" + d.id + "': '").test(SRC), d.id + ': немає ні «×», ні запису в SHEET_CLOSERS');
  });
});
