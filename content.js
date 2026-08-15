// content.js — скрипт, работающий внутри страниц avito.ru
// Собирает данные объявлений и заказов по реальным data-marker селекторам

(function () {
  'use strict';

  // ── Утилиты ──────────────────────────────────────────────
  function parsePrice(text) {
    if (!text) return 0;
    const digits = text.replace(/[^\d]/g, '');
    return digits ? parseInt(digits, 10) : 0;
  }

  function parseNumber(text) {
    if (!text) return 0;
    const digits = text.replace(/[^\d]/g, '');
    return digits ? parseInt(digits, 10) : 0;
  }

  // ── Определение типа страницы ────────────────────────────
  function detectPage() {
    const path = window.location.pathname;

    // Профиль — объявления
    if (path === '/profile' || path.startsWith('/profile/') && !path.startsWith('/profile/orders')) {
      // Проверяем наличие карточек объявлений на странице
      if (document.querySelector('[data-marker^="item-snippet/"]') ||
          document.querySelector('[data-marker="personal-items-tabs"]') ||
          document.querySelector('[data-marker="profile/items-form"]')) {
        return 'listings';
      }
      return 'profile';
    }

    // Детали заказа — /orders/{id}
    if (path.match(/^\/orders\/\d+/)) {
      return 'order_detail';
    }

    // Список заказов — /orders
    if (path === '/orders' || path.startsWith('/orders')) {
      return 'orders';
    }

    return 'other';
  }

  // ── Скрапинг объявлений с /profile ───────────────────────
  function scrapeListings() {
    const items = [];

    const snippets = document.querySelectorAll('[data-marker^="item-snippet/"]');

    for (const snippet of snippets) {
      try {
        const marker = snippet.getAttribute('data-marker') || '';
        const itemId = marker.replace('item-snippet/', '');

        // ── Название: H4 > A (или H3 > A) внутри snippet ──
        const titleLink = snippet.querySelector('h4 a, h3 a, h2 a');
        let title = titleLink ? titleLink.innerText.trim() : '';
        let url = titleLink ? (titleLink.href || '') : '';

        // Фоллбэк — из URL slug
        if (!title && url) {
          const slug = url.split('/').pop() || '';
          title = slug.replace(/_\d+$/, '').replace(/[-_]/g, ' ');
        }
        if (!title) continue;
        if (url && url.startsWith('/')) url = 'https://www.avito.ru' + url;

        // ── Цена: ищем текст с ₽ во всём snippet ──
        let price = 0;
        const allEls = snippet.querySelectorAll('*');
        for (const el of allEls) {
          if (el.children.length === 0 && el.textContent) {
            const t = el.textContent.trim();
            if (t.match(/^\d[\d\s]*₽$/) || t.match(/\d[\d\s]+₽/)) {
              price = parsePrice(t);
              if (price > 0) break;
            }
          }
        }

        // ── Статистика: item-info/{id} содержит 3 ссылки ──
        // Каждая ссылка: SPAN (иконка) + P (число)
        // Порядок: контакты, избранное, просмотры
        const infoBlock = document.querySelector(`[data-marker="item-info/${itemId}"]`);
        let views = 0, favorites = 0, contacts = 0;
        if (infoBlock) {
          const statPs = infoBlock.querySelectorAll(':scope > div:first-child p');
          const statValues = [];
          statPs.forEach(p => {
            const val = parseInt(p.textContent.trim(), 10);
            statValues.push(isNaN(val) ? 0 : val);
          });
          if (statValues.length >= 3) {
            contacts = statValues[0];
            favorites = statValues[1];
            views = statValues[2];
          } else if (statValues.length === 2) {
            favorites = statValues[0];
            views = statValues[1];
          }
        }

        // ── Наличие: "Несколько штук в наличии" / "3 шт." ──
        let stock = '';
        for (const el of allEls) {
          if (el.children.length === 0 && el.textContent) {
            const t = el.textContent.trim();
            if (t.match(/в наличии|шт\./i) && t.length < 60) {
              stock = t;
              break;
            }
          }
        }

        // ── Дата/Автопубликация ──
        let date = '';
        const lifetimeEl = (infoBlock && infoBlock.querySelector('[data-marker="item/lifetime/lifetime-wrapper"]')) ||
                           snippet.querySelector('[data-marker="item/lifetime/lifetime-wrapper"]');
        if (lifetimeEl) {
          date = lifetimeEl.innerText.trim();
        }

        // ── Статус ──
        let status = 'Активно';
        const activeTab = document.querySelector('[data-marker="personal-items-tabs/tab(active)"]');
        if (activeTab && activeTab.getAttribute('aria-selected') === 'false') {
          status = 'Снято';
        }
        const errorEl = infoBlock && infoBlock.querySelector('[data-marker="item-info-row_error"]');
        if (errorEl && errorEl.innerText.trim()) {
          status = errorEl.innerText.trim();
        }

        // ── Чаты ──
        let chats = '';
        if (infoBlock) {
          const chatLink = infoBlock.querySelector('a[href*="messenger"]');
          if (chatLink) chats = chatLink.innerText.trim();
        }

        items.push({
          id: itemId,
          title,
          price,
          url,
          contacts,
          favorites,
          views,
          stock,
          date,
          status,
          chats,
        });
      } catch (e) {
        console.error('[Avito→Excel] Ошибка парсинга карточки:', e);
      }
    }

    return items;
  }

  // ── Скрапинг списка заказов с /orders ────────────────────
  function scrapeOrders() {
    const orders = [];
    const rows = document.querySelectorAll('[data-marker="order-row"]');

    for (const row of rows) {
      try {
        // ── Статус: H5[dm="order-status"] ──
        const statusEl = row.querySelector('[data-marker="order-status"]');
        const status = statusEl ? statusEl.innerText.trim() : '';

        // ── Ссылка: A[href*="/orders/"] → "Подробнее" ──
        let url = '';
        let orderId = '';
        const orderLink = row.querySelector('a[href*="/orders/"]');
        if (orderLink) {
          url = orderLink.href || '';
          const idMatch = url.match(/\/orders\/(\d+)/);
          if (idMatch) orderId = idMatch[1];
        }

        // ── Все P-элементы в строке (исключая внутри order-status) ──
        let price = 0;
        let delivery = '';
        let tracking = '';
        const allPs = row.querySelectorAll('p');
        for (const p of allPs) {
          // Пропускаем P внутри статус-блока
          if (p.closest('[data-marker="order-status"]')) continue;
          const t = p.textContent.trim();
          if (!t) continue;

          if (t.match(/\d[\d\s]*₽/) && price === 0) {
            // Цена — первый P с ₽
            price = parsePrice(t);
          } else if (!delivery && !t.match(/^\d/) && !t.match(/₽/) && t.length < 30) {
            // Способ доставки — текст без цифр в начале (5Post, Авито, СДЭК)
            delivery = t;
          } else if (!tracking && t.match(/^[A-ZА-Я0-9]/i) && t.length > 5 && !t.match(/₽/)) {
            // Трек-номер — буквенно-цифровой код
            tracking = t;
          }
        }

        // ── Название товара: из alt/title атрибутов изображений ──
        let title = '';
        const images = row.querySelectorAll('img[alt], img[title]');
        for (const img of images) {
          const alt = (img.getAttribute('alt') || img.getAttribute('title') || '').trim();
          if (alt && alt.length > 2 && !alt.match(/^(avatar|фото|photo)/i)) {
            title = alt;
            break;
          }
        }

        // Если названия нет — используем доставку + цену как идентификатор
        if (!title) {
          title = delivery || `Заказ ${orderId}`;
        }

        orders.push({
          orderId,
          title,
          price,
          status,
          delivery,
          tracking,
          url,
        });
      } catch (e) {
        console.error('[Avito→Excel] Ошибка парсинга заказа:', e);
      }
    }

    return orders;
  }


  // ── Скрапинг деталей одного заказа с /orders/{id} ────────
  function scrapeOrderDetail() {
    const detail = {
      orderId: '',
      title: '',
      price: 0,
      commission: 0,
      payout: 0,
      status: '',
      statuses: {},
      buyer: '',
      url: window.location.href,
    };

    // ID заказа из URL
    const idMatch = window.location.pathname.match(/\/orders\/(\d+)/);
    if (idMatch) detail.orderId = idMatch[1];

    // Контейнер деталей
    const container = document.querySelector('[data-marker="order-details"]');
    if (!container) return detail;

    // Название товара — обычно первый заголовок или ссылка внутри
    const headings = container.querySelectorAll('h1, h2, h3, h4');
    for (const h of headings) {
      const t = h.innerText.trim();
      if (t && t.length > 3 && !['Завершён', 'Отменён', 'В пути'].includes(t)) {
        detail.title = t;
        break;
      }
    }

    // Если нет заголовка — ищем через ссылку на товар
    if (!detail.title) {
      const links = container.querySelectorAll('a[href]');
      for (const l of links) {
        const href = l.href || '';
        if (href.includes('avito.ru/') && !href.includes('/orders') && !href.includes('/profile') && !href.includes('/messenger')) {
          detail.title = l.innerText.trim() || '';
          if (detail.title) break;
        }
      }
    }

    // Цены — собираем все суммы
    const priceTexts = [];
    container.querySelectorAll('*').forEach(el => {
      if (el.children.length === 0 && el.textContent && el.textContent.match(/\d[\d\s]*₽/)) {
        priceTexts.push(el.textContent.trim());
      }
    });
    // Обычно: цена товара, комиссия (-120 ₽), итого (1 080,00 ₽)
    for (const pt of priceTexts) {
      const val = parsePrice(pt);
      if (pt.startsWith('−') || pt.startsWith('-')) {
        detail.commission = val;
      } else if (pt.includes(',')) {
        detail.payout = val; // итого к выплате (с копейками)
      } else if (val > 0 && detail.price === 0) {
        detail.price = val;
      }
    }

    // Статус — текст рядом со статусом
    const statusEls = container.querySelectorAll('*');
    for (const el of statusEls) {
      if (el.children.length === 0 && el.textContent) {
        const t = el.textContent.trim();
        if (['Завершён', 'Отменён', 'В пути', 'Доставлен', 'Ожидает', 'Получен', 'Выкуплен', 'Оплачен'].some(s => t.includes(s))) {
          detail.status = t;
          break;
        }
      }
    }

    // Этапы заказа
    const statusMarkers = [
      'order-statuses/confirmed',
      'order-statuses/performed',
      'order-statuses/provided',
      'order-statuses/received',
      'order-statuses/payout_paid',
    ];
    for (const m of statusMarkers) {
      const el = document.querySelector(`[data-marker="${m}"]`);
      if (el) {
        const name = m.split('/').pop();
        detail.statuses[name] = el.innerText.trim();
      }
    }

    // Покупатель
    const userImg = document.querySelector('[data-marker="userImage"]');
    if (userImg) {
      // Имя покупателя обычно рядом с аватаром
      const parent = userImg.closest('div');
      if (parent) {
        const nameEl = parent.querySelector('span, p, h5');
        if (nameEl) detail.buyer = nameEl.innerText.trim();
      }
    }

    return detail;
  }

  // ── Слушатель сообщений от popup ─────────────────────────
  chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {

    if (msg.action === 'detect') {
      const pageType = detectPage();
      let itemCount = 0;
      if (pageType === 'listings') {
        itemCount = document.querySelectorAll('[data-marker^="item-snippet/"]').length;
      } else if (pageType === 'orders') {
        itemCount = document.querySelectorAll('[data-marker="order-row"]').length;
      }
      sendResponse({
        pageType,
        url: window.location.href,
        title: document.title,
        itemCount,
      });
      return true;
    }

    if (msg.action === 'scrape_listings') {
      const items = scrapeListings();
      sendResponse({ ok: true, data: items, count: items.length });
      return true;
    }

    if (msg.action === 'scrape_all_listings') {
      sendResponse({ started: true });
      chrome.storage.local.remove('scrapeProgress', () => {
        window.scrollTo(0, 0);
        setTimeout(() => startPaginationLoop(1, [], msg.maxPages || 50), 300);
      });
      return true;
    }


    if (msg.action === 'scrape_orders') {
      const items = scrapeOrders();
      sendResponse({ ok: true, data: items, count: items.length });
      return true;
    }

    if (msg.action === 'scrape_order_detail') {
      const detail = scrapeOrderDetail();
      sendResponse({ ok: true, data: detail });
      return true;
    }

    if (msg.action === 'scroll_and_scrape_orders') {
      sendResponse({ started: true });

      const maxScrolls = msg.maxScrolls || 20;
      let scrollCount = 0;
      let prevCount = 0;
      let sameCountTimes = 0;

      function saveOrderProgress(done, data = null) {
        chrome.storage.local.set({
          orderScrapeProgress: {
            done,
            scroll: scrollCount,
            count: data ? data.length : document.querySelectorAll('[data-marker="order-row"]').length,
            data,
            timestamp: Date.now(),
          }
        });
      }

      function doScroll() {
        const currentCount = document.querySelectorAll('[data-marker="order-row"]').length;
        
        if (currentCount === prevCount) {
          sameCountTimes++;
        } else {
          sameCountTimes = 0;
        }
        prevCount = currentCount;

        saveOrderProgress(false);

        if (scrollCount >= maxScrolls || sameCountTimes >= 3) {
          const items = scrapeOrders();
          console.log(`[Avito→Excel] Заказы собраны: ${items.length} шт.`);
          saveOrderProgress(true, items);
          return;
        }

        window.scrollTo(0, document.body.scrollHeight);
        scrollCount++;
        setTimeout(doScroll, 1500);
      }

      chrome.storage.local.remove('orderScrapeProgress', () => {
        doScroll();
      });
      return true;
    }

    if (msg.action === 'inspect_dom') {
      const result = {
        url: window.location.href,
        pageType: detectPage(),
        cards: [],
        orderRows: [],
      };

      // Детальная структура первых 2 карточек объявлений
      const snippets = document.querySelectorAll('[data-marker^="item-snippet/"]');
      for (let i = 0; i < Math.min(2, snippets.length); i++) {
        const sn = snippets[i];
        const marker = sn.getAttribute('data-marker');
        const itemId = marker.replace('item-snippet/', '');
        const info = document.querySelector(`[data-marker="item-info/${itemId}"]`);

        function dumpEl(el, depth) {
          if (depth > 5 || !el) return null;
          const n = { tag: el.tagName };
          if (el.getAttribute('data-marker')) n.dm = el.getAttribute('data-marker');
          if (el.href) n.href = el.href.substring(0, 100);
          if (el.children.length === 0 && el.textContent.trim()) n.txt = el.textContent.trim().substring(0, 80);
          if (el.children.length > 0) n.ch = Array.from(el.children).slice(0, 12).map(c => dumpEl(c, depth+1)).filter(Boolean);
          return n;
        }

        result.cards.push({
          itemId,
          snippet: dumpEl(sn, 0),
          info: info ? dumpEl(info, 0) : null,
        });
      }

      // Детальная структура первых 2 строк заказов
      const rows = document.querySelectorAll('[data-marker="order-row"]');
      for (let i = 0; i < Math.min(2, rows.length); i++) {
        result.orderRows.push({
          index: i,
          dump: (function dumpEl(el, depth) {
            if (depth > 4 || !el) return null;
            const n = { tag: el.tagName };
            if (el.getAttribute('data-marker')) n.dm = el.getAttribute('data-marker');
            if (el.href) n.href = el.href.substring(0, 100);
            if (el.children.length === 0 && el.textContent.trim()) n.txt = el.textContent.trim().substring(0, 80);
            if (el.children.length > 0) n.ch = Array.from(el.children).slice(0, 12).map(c => dumpEl(c, depth+1)).filter(Boolean);
            return n;
          })(rows[i], 0),
        });
      }

      sendResponse(result);
      return true;
    }
  });

  // ── Логика многостраничной пагинации ──
  function startPaginationLoop(startPage, initialItems, maxPages) {
    const allItems = [...initialItems];
    let currentPage = startPage;
    const seenIds = new Set(allItems.map(i => i.id));

    function saveProgress(done) {
      chrome.storage.local.set({
        scrapeProgress: {
          done,
          page: currentPage,
          count: allItems.length,
          data: done ? allItems : allItems, // Сохраняем промежуточные данные тоже, для восстановления
          timestamp: Date.now(),
        }
      });
    }

    function findNextPageButton() {
      const selectors = [
        '[data-marker="pagination-button/next"]',
        '[data-marker="pagination-button/nextPage"]',
      ];
      for (const sel of selectors) {
        const el = document.querySelector(sel);
        if (el && el.offsetParent !== null) return el;
      }
      const paginationContainers = document.querySelectorAll('[class*="pagination" i], [class*="Pagination" i], nav[aria-label*="страниц" i]');
      for (const container of paginationContainers) {
        const links = container.querySelectorAll('a, button');
        for (const link of links) {
          const text = link.innerText.trim();
          if (text === '›' || text === '>' || text === '→' || text === 'Дальше' || text === 'Вперёд') {
            if (link.offsetParent !== null && !link.disabled) return link;
          }
        }
        const ariaNext = container.querySelector('[aria-label*="след" i], [aria-label*="next" i]');
        if (ariaNext && ariaNext.offsetParent !== null) return ariaNext;
      }
      const ariaNext = document.querySelector('[aria-label*="Следующ" i], [aria-label*="next" i]');
      if (ariaNext && ariaNext.offsetParent !== null) return ariaNext;
      return null;
    }

    function scrapePage() {
      const pageItems = scrapeListings(); // Вызывает функцию из области видимости IIFE
      let newCount = 0;
      for (const item of pageItems) {
        if (!seenIds.has(item.id)) {
          seenIds.add(item.id);
          allItems.push(item);
          newCount++;
        }
      }

      console.log(`[Avito→Excel] Страница ${currentPage}: +${newCount} (всего ${allItems.length})`);
      saveProgress(false);

      const nextBtn = findNextPageButton();

      if (!nextBtn || currentPage >= maxPages || newCount === 0) {
        console.log(`[Avito→Excel] Готово! Собрано ${allItems.length} объявлений с ${currentPage} страниц`);
        saveProgress(true);
        return;
      }

      currentPage++;
      
      const prevUrl = window.location.href;
      nextBtn.click();

      // Ждём смены контента (SPA) или перезагрузки страницы
      const prevFirstId = document.querySelector('[data-marker^="item-snippet/"]')?.getAttribute('data-marker') || '';
      let waitCount = 0;

      function waitForPageUpdate() {
        waitCount++;
        const currentFirstId = document.querySelector('[data-marker^="item-snippet/"]')?.getAttribute('data-marker') || '';
        const currentUrl = window.location.href;

        if (currentFirstId !== prevFirstId || currentUrl !== prevUrl || waitCount >= 15) {
          window.scrollTo(0, 0);
          setTimeout(scrapePage, 500);
        } else {
          setTimeout(waitForPageUpdate, 1000);
        }
      }
      setTimeout(waitForPageUpdate, 1000);
    }

    scrapePage();
  }

  // ── Авто-восстановление после перезагрузки страницы (Full Page Reload) ──
  chrome.storage.local.get(['scrapeProgress'], (result) => {
    const prog = result.scrapeProgress;
    // Если пагинация была прервана перезагрузкой страницы менее 2 минут назад
    if (prog && !prog.done && (Date.now() - prog.timestamp < 120000)) {
      console.log(`[Avito→Excel] Возобновляем пагинацию со страницы ${prog.page}...`);
      setTimeout(() => startPaginationLoop(prog.page, prog.data || [], 50), 1500);
    }
  });

})();
