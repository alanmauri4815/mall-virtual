const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '../..');
const catalogSource = fs.readFileSync(path.join(root, 'tiendas/catalog.js'), 'utf8');
const purchaseSource = fs.readFileSync(path.join(root, 'js/mall/mall-purchases.js'), 'utf8');
const purchaseCss = fs.readFileSync(path.join(root, 'tiendas/purchase.css'), 'utf8');
const catalogHtml = fs.readFileSync(path.join(root, 'tiendas/index.html'), 'utf8');

class Element {
  constructor() {
    this.dataset = {};
    this.hidden = false;
    this.value = '';
    this.listeners = {};
    this.attributes = {};
    this.classList = { add() {}, remove() {}, toggle() {} };
  }

  addEventListener(type, handler) { this.listeners[type] = handler; }
  setAttribute(name, value) { this.attributes[name] = value; }
  querySelectorAll() { return []; }
  focus() {}
}

const nodes = new Map();
const getNode = (selector) => {
  if (!nodes.has(selector)) nodes.set(selector, new Element());
  return nodes.get(selector);
};
const documentListeners = {};
const stores = [{ id: 'store-42', local_code: 'M-42', name: 'Tienda Estrella', service_status: 'active' }];
const products = [{
  id: 'product-7',
  store_id: 'store-42',
  local_code: 'M-42',
  name: 'Producto de prueba',
  price: '$12.990',
  payment_methods: ['cash_on_delivery', 'bank_transfer']
}];
const client = {
  from(table) {
    let selection = '';
    return {
      select(value) { selection = value; return this; },
      order() { return this; },
      limit() { return this; },
      then(resolve, reject) {
        const data = table === 'stores' ? stores : selection === '*' ? products : [];
        return Promise.resolve({ data, error: null }).then(resolve, reject);
      }
    };
  }
};

let purchaseCall;
const window = {
  location: { href: 'https://mallcreaciones.maucore.cl/tiendas/', hostname: 'mallcreaciones.maucore.cl' },
  MALL_SUPABASE_CONFIG: { url: 'https://example.supabase.co', publishableKey: 'test-key' },
  mallContext: { displayName: 'Mall Creaciones', scopeQuery: (query) => query },
  supabase: { createClient: () => client },
  openPurchaseForm: (product, options) => { purchaseCall = { product, options }; }
};
const document = {
  title: '',
  body: new Element(),
  activeElement: new Element(),
  querySelector: getNode,
  querySelectorAll: () => [],
  addEventListener(type, handler) { documentListeners[type] = handler; }
};

vm.runInNewContext(catalogSource, { window, document, console, URL, Intl, Promise, Map, Set });

(async () => {
  await new Promise((resolve) => setImmediate(resolve));

  const productButton = new Element();
  productButton.dataset.openProduct = 'product-7';
  documentListeners.click({ target: { closest: (selector) => selector === '[data-open-product]' ? productButton : null } });
  assert.match(getNode('[data-dialog-content]').innerHTML, /data-buy-product="product-7"/);

  const buyButton = new Element();
  buyButton.dataset.buyProduct = 'product-7';
  documentListeners.click({ target: { closest: (selector) => selector === '[data-buy-product]' ? buyButton : null } });

  assert.deepEqual(JSON.parse(JSON.stringify(purchaseCall)), {
    product: {
      id: 'product-7',
      storeId: 'store-42',
      n: 'Producto de prueba',
      p: '$12.990',
      paymentMethods: ['cash_on_delivery', 'bank_transfer'],
      storeCode: 'M-42',
      storeName: 'Tienda Estrella'
    },
    options: { surface: 'catalog-2d' }
  });

  assert.match(catalogHtml, /purchase\.css/);
  assert.match(purchaseSource, /class="purchase-catalog-panel"/);
  assert.match(purchaseCss, /#purchase-modal\.purchase-catalog-modal\s*\{/);
  assert.match(purchaseCss, /\.purchase-catalog-modal \.purchase-form-grid/);
  assert.match(purchaseCss, /@media \(max-width: 640px\)/);
  console.log('2D catalog Comprar maps the product fields, opens the shared purchase form, and includes its responsive production stylesheet.');
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
