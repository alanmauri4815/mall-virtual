const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '../..');
const purchases = fs.readFileSync(path.join(root, 'js/mall/mall-purchases.js'), 'utf8');
const purchaseCss = fs.readFileSync(path.join(root, 'tiendas/purchase.css'), 'utf8');
const page = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

const helperStart = purchases.indexOf('    function rememberPurchaseFocusReturnTarget(');
const helperEnd = purchases.indexOf('\n    function ensurePurchaseModal()', helperStart);
const closeStart = purchases.indexOf('    function closePurchaseForm()');
const closeEnd = purchases.indexOf('\n    window.closePurchaseForm = closePurchaseForm;', closeStart);
assert.ok(helperStart >= 0 && helperEnd > helperStart, 'Shared focus helpers must remain available.');
assert.ok(closeStart >= 0 && closeEnd > closeStart, 'The shared close handler must remain available.');

const document = { activeElement: null, body: { classList: { remove() {} } } };
const modal = {
  style: { display: 'none' },
  focus() { document.activeElement = this; },
  contains(element) { return candidates.includes(element) || element === panel; },
  querySelectorAll() { return candidates; }
};
document.getElementById = () => modal;
const makeFocusable = (tabIndex = 0, { hidden = false, visible = true, ariaHidden = null } = {}) => ({
  tabIndex,
  hidden,
  focused: false,
  getAttribute(name) { return name === 'aria-hidden' ? ariaHidden : null; },
  getClientRects() { return visible ? [{}] : []; },
  focus() { this.focused = true; document.activeElement = this; }
});
const first = makeFocusable();
const middle = makeFocusable();
const last = makeFocusable();
const hidden = makeFocusable(0, { hidden: true });
const panel = makeFocusable(-1);
const outside = makeFocusable();
const candidates = [first, middle, last, hidden];
const opener = makeFocusable();
const purchaseState = { focusReturnTarget: null };
const removedClasses = [];
document.body.classList.remove = (value) => removedClasses.push(value);

const context = { document, modal, candidates, panel, purchaseState };
vm.runInNewContext([
  purchases.slice(helperStart, helperEnd),
  purchases.slice(closeStart, closeEnd),
  'globalThis.rememberFocus = rememberPurchaseFocusReturnTarget;',
  'globalThis.handleKeydown = handlePurchaseKeydown;',
  'globalThis.close = closePurchaseForm;'
].join('\n'), context);

assert.match(purchases, /rememberPurchaseFocusReturnTarget\(document\.getElementById\('purchase-modal'\)\);/,
  'Opening the shared modal must remember its current focus owner.');
assert.match(purchases, /document\.addEventListener\('keydown', handlePurchaseKeydown\)/,
  'The shared dialog must install its keyboard focus handler.');

document.activeElement = opener;
context.rememberFocus(modal);
assert.equal(purchaseState.focusReturnTarget, opener);
modal.style.display = 'grid';
document.activeElement = middle;
context.rememberFocus(modal);
assert.equal(purchaseState.focusReturnTarget, opener, 'Reopening an already-visible dialog must preserve its original focus target.');

let prevented = false;
document.activeElement = last;
context.handleKeydown({ key: 'Tab', shiftKey: false, preventDefault() { prevented = true; } });
assert.equal(prevented, true);
assert.equal(document.activeElement, first, 'Tab from the final control wraps to the first.');

prevented = false;
first.focused = false;
document.activeElement = first;
context.handleKeydown({ key: 'Tab', shiftKey: true, preventDefault() { prevented = true; } });
assert.equal(prevented, true);
assert.equal(document.activeElement, last, 'Shift+Tab from the first control wraps to the final control.');

prevented = false;
document.activeElement = panel;
context.handleKeydown({ key: 'Tab', shiftKey: false, preventDefault() { prevented = true; } });
assert.equal(prevented, true);
assert.equal(document.activeElement, first, 'Focus moved outside the control sequence is returned inside the dialog.');

prevented = false;
document.activeElement = middle;
context.handleKeydown({ key: 'Tab', shiftKey: false, preventDefault() { prevented = true; } });
assert.equal(prevented, false, 'Tab between interior controls follows normal browser behavior.');

modal.style.display = 'block';
document.activeElement = last;
prevented = false;
context.handleKeydown({ key: 'Tab', shiftKey: false, preventDefault() { prevented = true; } });
assert.equal(prevented, true, 'The shared trap also applies to the 3D display mode.');
assert.equal(document.activeElement, first);

context.handleKeydown({ key: 'Escape' });
assert.equal(modal.style.display, 'none');
assert.equal(document.activeElement, opener, 'Closing returns focus to the element that opened the shared modal.');
assert.deepEqual(removedClasses, ['purchase-catalog-open']);
assert.equal(purchaseState.focusReturnTarget, null);

assert.match(purchaseCss, /@media \(max-width: 640px\)[\s\S]*?\.purchase-catalog-modal \.purchase-form-grid input,[\s\S]*?font-size: 16px;/,
  'Mobile checkout fields must use at least 16px text to avoid Safari auto-zoom.');
assert.match(page, /mall-purchases\.js\?v=20261128-shared-purchase-focus-v1/,
  'The 3D page must load the current shared checkout script.');

console.log('Shared checkout focus is contained and restored in 2D and 3D display modes; mobile field sizing and script cache version are current.');
