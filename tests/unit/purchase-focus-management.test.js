const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '../..');
const purchases = fs.readFileSync(path.join(root, 'js/mall/mall-purchases.js'), 'utf8');
const purchaseCss = fs.readFileSync(path.join(root, 'tiendas/purchase.css'), 'utf8');
const helperStart = purchases.indexOf('    function rememberPurchaseFocusReturnTarget(');
const helperEnd = purchases.indexOf('\n    function ensurePurchaseModal()', helperStart);
const closeStart = purchases.indexOf('    function closePurchaseForm()');
const closeEnd = purchases.indexOf('\n    window.closePurchaseForm = closePurchaseForm;', closeStart);
assert.ok(helperStart >= 0 && helperEnd > helperStart, 'Shared focus helpers must remain available.');
assert.ok(closeStart >= 0 && closeEnd > closeStart, 'The shared close handler must remain available.');

const document = { activeElement: null, body: { classList: { remove() {} } } };
const classes = new Set(['purchase-catalog-modal']);
const modal = {
    style: { display: 'none' },
    classList: {
        contains(value) { return classes.has(value); },
        remove(value) { classes.delete(value); }
    },
    focus() { document.activeElement = this; },
    querySelectorAll() { return candidates; }
};
const makeFocusable = ({ hidden = false, visible = true, ariaHidden = null } = {}) => ({
    tabIndex: 0,
    hidden,
    getAttribute(name) { return name === 'aria-hidden' ? ariaHidden : null; },
    getClientRects() { return visible ? [{}] : []; },
    focus() { document.activeElement = this; }
});
const first = makeFocusable();
const last = makeFocusable();
const hidden = makeFocusable({ hidden: true });
const candidates = [first, last, hidden];
const opener = makeFocusable();
const purchaseState = { focusReturnTarget: null };
const removedClasses = [];
document.body.classList.remove = (value) => removedClasses.push(value);
document.getElementById = () => modal;

const context = { document, purchaseState };
vm.runInNewContext([
    purchases.slice(helperStart, helperEnd),
    purchases.slice(closeStart, closeEnd),
    'globalThis.rememberFocus = rememberPurchaseFocusReturnTarget;',
    'globalThis.handleKeydown = handlePurchaseKeydown;',
    'globalThis.close = closePurchaseForm;'
].join('\n'), context);

assert.match(purchases, /if \(isCatalog2d\) rememberPurchaseFocusReturnTarget\(modal\);/,
    'Opening the catalog modal must remember where keyboard focus came from.');
assert.match(purchases, /document\.addEventListener\('keydown', handlePurchaseKeydown\)/,
    'The shared dialog must install its keyboard focus handler.');

document.activeElement = opener;
context.rememberFocus(modal);
assert.equal(purchaseState.focusReturnTarget, opener);
modal.style.display = 'grid';

let prevented = false;
document.activeElement = last;
context.handleKeydown({ key: 'Tab', shiftKey: false, preventDefault() { prevented = true; } });
assert.equal(prevented, true);
assert.equal(document.activeElement, first, 'Tab from the final visible control wraps to the first.');

prevented = false;
document.activeElement = first;
context.handleKeydown({ key: 'Tab', shiftKey: true, preventDefault() { prevented = true; } });
assert.equal(prevented, true);
assert.equal(document.activeElement, last, 'Shift+Tab from the first visible control wraps to the final.');

context.handleKeydown({ key: 'Escape' });
assert.equal(modal.style.display, 'none');
assert.equal(document.activeElement, opener, 'Closing returns focus to the element that opened the dialog.');
assert.deepEqual(removedClasses, ['purchase-catalog-open']);
assert.equal(purchaseState.focusReturnTarget, null);
assert.match(purchaseCss, /@media \(max-width: 640px\)[\s\S]*?\.purchase-catalog-modal \.purchase-form-grid input,[\s\S]*?font-size: 16px;/,
    'Mobile checkout fields must avoid browser auto-zoom.');

console.log('2D purchase modal focus stays contained and returns to its opener.');
