// debug_dom.js — Встроенный DOM-инспектор
// Вызывается из content.js по запросу popup

function inspectDOM() {
  const result = {
    url: window.location.href,
    path: window.location.pathname,
    markers: {},
    itemIds: [],
    selectorHits: {},
    prices: [],
    statuses: [],
    bodyPreview: ''
  };

  // 1. Все data-marker
  document.querySelectorAll('[data-marker]').forEach(el => {
    const m = el.getAttribute('data-marker');
    if (!result.markers[m]) result.markers[m] = 0;
    result.markers[m]++;
  });

  // 2. data-item-id
  document.querySelectorAll('[data-item-id]').forEach(el => {
    result.itemIds.push({
      id: el.getAttribute('data-item-id'),
      tag: el.tagName,
      cls: (el.className || '').substring(0, 80)
    });
  });

  // 3. Проверка селекторов
  const selectors = [
    '[data-marker="item"]',
    '[data-marker="profile/item"]',
    '[data-marker="profileItemList"]',
    '[data-marker="item-list"]',
    '[data-marker="items-list"]',
    '[data-marker="profile/items"]',
    '[data-marker="order-item"]',
    '[data-marker="order"]',
    '[class*="order"]',
    '[class*="Order"]',
    '[class*="styles-root"]',
    '[class*="item-snippet"]',
    'article',
    '[class*="iva-item"]',
    '[data-marker="catalog-serp"] [data-marker="item"]',
  ];
  selectors.forEach(sel => {
    try {
      const count = document.querySelectorAll(sel).length;
      if (count > 0) {
        const first = document.querySelectorAll(sel)[0];
        result.selectorHits[sel] = {
          count,
          tag: first.tagName,
          cls: (first.className || '').substring(0, 100),
          text: first.innerText ? first.innerText.substring(0, 150) : ''
        };
      }
    } catch(e) {}
  });

  // 4. Цены (листовые элементы с ₽)
  document.querySelectorAll('*').forEach(el => {
    if (el.children.length === 0 && el.textContent && el.textContent.match(/\d+\s*₽/)) {
      if (result.prices.length < 10) {
        result.prices.push({
          text: el.textContent.trim().substring(0, 50),
          tag: el.tagName,
          cls: (el.className || '').substring(0, 60),
          parentMarker: el.closest('[data-marker]')?.getAttribute('data-marker') || '',
        });
      }
    }
  });

  // 5. Статусы
  const statusWords = ['доставлен', 'получен', 'отменён', 'в пути', 'ожидает', 'завершён', 'оплачен', 'активн', 'продано', 'снято', 'заблокир'];
  document.querySelectorAll('*').forEach(el => {
    if (el.children.length === 0 && el.textContent) {
      const t = el.textContent.trim().toLowerCase();
      if (statusWords.some(w => t.includes(w)) && t.length < 60) {
        if (result.statuses.length < 10) {
          result.statuses.push({
            text: el.textContent.trim(),
            tag: el.tagName,
            cls: (el.className || '').substring(0, 60),
            parentMarker: el.closest('[data-marker]')?.getAttribute('data-marker') || '',
          });
        }
      }
    }
  });

  // 6. Body preview — первые 5 уровней
  function getTree(el, depth, maxD) {
    if (depth > maxD || !el) return null;
    const node = { tag: el.tagName.toLowerCase() };
    if (el.id) node.id = el.id;
    const dm = el.getAttribute && el.getAttribute('data-marker');
    if (dm) node.marker = dm;
    const did = el.getAttribute && el.getAttribute('data-item-id');
    if (did) node.itemId = did;
    if (el.children.length === 0 && el.textContent && el.textContent.trim().length > 0 && el.textContent.trim().length < 80) {
      node.text = el.textContent.trim();
    }
    if (el.children.length > 0) {
      node.children = Array.from(el.children).slice(0, 15).map(c => getTree(c, depth + 1, maxD)).filter(Boolean);
    }
    return node;
  }

  const main = document.querySelector('#app, #root, main, [role="main"]');
  if (main) {
    result.bodyPreview = JSON.stringify(getTree(main, 0, 4), null, 1);
  }

  return result;
}
