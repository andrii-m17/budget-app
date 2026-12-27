// Rev 2.32.587 (SHEET-ID): шторка картки працює за посиланням, а не за позицією; «Відкрити в Обліку» шукає за id.
const test = require('node:test'); const assert = require('node:assert/strict');
const fs = require('fs'); const path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const PAY = fs.readFileSync(path.join(__dirname, '..', 'js', 'payments.js'), 'utf8');
test('охорона: у коді немає bankAccounts[editingBankIdx] і removeBankAccount(editingBankIdx', () => {
  assert.ok(!/bankAccounts\[editingBankIdx\]/.test(SRC), 'збереження за позицією');
  assert.ok(!/removeBankAccount\(editingBankIdx/.test(SRC), 'видалення за позицією');
  assert.match(SRC, /removeBankAccount\(cddCurrentIdx\(\), closeCardDebtEditor\)/);
  assert.match(SRC, /const acc = bankAccounts\[cddCurrentIdx\(\)\]/);
});
test('«Відкрити в Обліку» і «ОЧ без дати» шукають за id (payAccountIdx), без findIndex за назвою', () => {
  assert.ok(!/function openPaymentInAccounts[\s\S]*?findIndex[\s\S]*?\n\}/.test(PAY.slice(PAY.indexOf('function openPaymentInAccounts'), PAY.indexOf('function typicalMonthlyPayment'))));
  assert.match(PAY, /payAccountIdx\(bankAccounts, item\.name, item\.accountId\)/);
  assert.match(PAY, /payAccountIdx\(installmentAccounts, item\.name, item\.accountId\)/);
  assert.match(PAY, /accountId: inst\.cloudId \|\| null/);
  assert.match(SRC, /function openInstallmentFromPayments\(name, accountId, opts\)\{\n  const idx = payAccountIdx\(installmentAccounts, name, accountId\)/);
});
test('охорона: у js/payments.js не лишилось пошуку ОЧ чи картки за a.name === item.name', () => {
  assert.ok(!/find(Index)?\(function\((a|b)\)\{ return \w+\.name === item\.name; \}\)/.test(PAY), 'пошук рахунку за назвою');
  assert.match(PAY, /function payInstallmentPrefill\(item\)\{\n  const i = payAccountIdx\(installmentAccounts, item\.name, item\.accountId\)/);
});
