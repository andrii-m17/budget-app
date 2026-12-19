// Rev 2.32.560 (SAVE-TERMS, клас C; ретест 2.32.558): умови й створення карток і ОЧ проходять ту саму модель, що записи (saveRecordSafely): не збережено ні на пристрої, ні в хмарі — значення в пам'яті повертаються, шторка відкрита, «Збережено» не показується.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSandbox, extractFunctionSource } = require('./extract');

test('accInCloud: правка рахунку дійшла на сервер лише коли syncedRev = localRev (> 0)', function(){
  const ctx = buildSandbox({}, ['shadowNormalize', 'accInCloud']);
  assert.equal(ctx.accInCloud({ localRev: 2, syncedRev: 1, revAt: 'a', updatedAt: 'a' }), false, 'брудна правка');
  assert.equal(ctx.accInCloud({ localRev: 2, syncedRev: 2, revAt: 'a', updatedAt: 'a' }), true);
  assert.equal(ctx.accInCloud({ localRev: 0, syncedRev: 0, revAt: 'a', updatedAt: 'a' }), false, 'ще ніколи не синхронізований');
  assert.equal(ctx.accInCloud(null), false);
});
test('ліміт/день картки, умови ОЧ, створення картки й ОЧ: через saveRecordSafely з accInCloud і відкотом; «Збережено» лише після успіху', function(){
  for(const fn of ['saveCardDebtDrawerCore', 'saveInstallmentDrawerCore', 'addBankAccount', 'iddCreate']){
    const src = extractFunctionSource(fn);
    assert.match(src, /saveRecordSafely\((save(Bank|Installment)AccountsLocal|termsLocalSave),[^\n]*accInCloud\) === 'none'/, fn);
    assert.doesNotMatch(src, /reportSaveResult\(await save(BankAccounts|InstallmentAccounts)\(\)\)/, fn + ': старий шлях без перевірки');
  }
  const create = extractFunctionSource('cddCreate');
  assert.match(create, /addBankAccount\(.*\) === false\) return/);
});
