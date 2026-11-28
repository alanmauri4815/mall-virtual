const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '../..');
const purchases = fs.readFileSync(path.join(root, 'js/mall/mall-purchases.js'), 'utf8');
const helperStart = purchases.indexOf('    function parseClpAmount(');
const helperEnd = purchases.indexOf('\n    function calculatePaymentAmounts(', helperStart);
assert.ok(helperStart >= 0 && helperEnd > helperStart, 'CLP price parser must remain available.');

const context = {};
vm.runInNewContext(
    `${purchases.slice(helperStart, helperEnd)}\nglobalThis.parseClpAmount = parseClpAmount;`,
    context
);

assert.equal(context.parseClpAmount('$5.500'), 5500);
for (const price of ['$5.500 - $8.000', '$5.500–$8.000', '$5.500 a $8.000', 'Desde $5.500', 'Desde los $5.500']) {
    assert.equal(context.parseClpAmount(price), null, `${price} must not become a numeric payment amount.`);
}

const submitStart = purchases.indexOf('    async function submitPurchase(event)');
const invalidPriceGuard = purchases.indexOf("if (paymentMethod !== 'cash_on_delivery' && unitPrice === null)", submitStart);
const amountCalculation = purchases.indexOf('const paymentAmounts = calculatePaymentAmounts(', submitStart);
const orderInsert = purchases.indexOf("client.from('store_orders').insert(payload)", submitStart);
assert.ok(submitStart >= 0 && invalidPriceGuard > submitStart, 'Unparseable prices must be rejected for calculated payment methods.');
assert.ok(amountCalculation > invalidPriceGuard, 'Invalid prices must be rejected before payment calculation.');
assert.ok(orderInsert > invalidPriceGuard, 'Invalid prices must be rejected before order submission.');

console.log('Price ranges and starting prices are rejected before calculated payments or order submission.');
