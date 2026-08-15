// popup.js — логика popup-окна расширения «Авито → Excel»

'use strict';

// ── Состояние ────────────────────────────────────────────
let collectedListings = [];
let collectedOrders   = [];
let isLoading = false;
let currentPageType   = 'other';

// ── DOM ──────────────────────────────────────────────────
const pageInfo         = document.getElementById('pageInfo');
const btnListings      = document.getElementById('btnScrapeListings');
const btnOrders        = document.getElementById('btnScrapeOrders');
const btnDownload      = document.getElementById('btnDownload');
const btnDownloadText  = document.getElementById('btnDownloadText');
const statusBox        = document.getElementById('statusBox');
const tipText          = document.getElementById('tipText');
const linkListings     = document.getElementById('linkListings');
const linkOrders       = document.getElementById('linkOrders');
const linkProfile      = document.getElementById('linkProfile');
const btnDebugDOM      = document.getElementById('btnDebugDOM');
const debugOutput      = document.getElementById('debugOutput');

// ── Утилиты UI ───────────────────────────────────────────
function setStatus(text, type = 'info') {
  statusBox.style.display = 'block';
  statusBox.className = 'status-box ' + type;
  statusBox.innerHTML = text;
}

function setLoading(on, btnEl, originalText) {
  isLoading = on;
  if (on) {
    btnEl.disabled = true;
    btnEl.innerHTML = `<span class="spinner"></span><span>Собираю данные...</span>`;
  } else {
    btnEl.disabled = false;
    btnEl.innerHTML = originalText;
  }
}

function updateDownloadBtn() {
  const total = collectedListings.length + collectedOrders.length;
  if (total > 0) {
    btnDownload.disabled = false;
    const parts = [];
    if (collectedListings.length) parts.push(`${collectedListings.length} объявл.`);
    if (collectedOrders.length)   parts.push(`${collectedOrders.length} заказов`);
    btnDownloadText.textContent = `⬇️  Скачать Excel — ${parts.join(' + ')}`;
  } else {
    btnDownload.disabled = true;
    btnDownloadText.textContent = 'Скачать Excel (CSV)';
  }
}

// ── Получить активную вкладку ────────────────────────────
async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

// ── Обнаружить страницу ──────────────────────────────────
async function detectCurrentPage() {
  const tab = await getActiveTab();
  if (!tab || !tab.url || !tab.url.includes('avito.ru')) {
    pageInfo.innerHTML = '⚠️ Открой страницу <span class="url">avito.ru</span>';
    btnListings.disabled = true;
    btnOrders.disabled = true;
    return;
  }

  try {
    const resp = await chrome.tabs.sendMessage(tab.id, { action: 'detect' });
    currentPageType = resp ? resp.pageType : 'other';
    const url = tab.url.replace('https://www.avito.ru', '');

    const labels = {
      listings:     '📋 Мои объявления',
      orders:       '📦 Список заказов',
      order_detail: '📄 Детали заказа',
      profile:      '👤 Профиль',
      other:        '🌐 Страница Авито',
    };

    let countInfo = '';
    if (resp && resp.itemCount > 0) {
      countInfo = ` (${resp.itemCount} элементов)`;
    }

    pageInfo.innerHTML = `${labels[currentPageType] || labels.other}${countInfo}<br><span style="color:#888;font-size:10px">${url.substring(0, 50)}${url.length > 50 ? '…' : ''}</span>`;

    // Подсказки и состояние кнопок
    if (currentPageType === 'listings') {
      tipText.textContent = 'Нажми «Собрать все объявления» — соберу все карточки на странице';
      btnListings.disabled = false;
      btnOrders.disabled = true;
    } else if (currentPageType === 'orders') {
      tipText.textContent = 'Нажми «Собрать заказы» — прокручу страницу и соберу все заказы';
      btnListings.disabled = true;
      btnOrders.disabled = false;
    } else if (currentPageType === 'order_detail') {
      tipText.textContent = 'Страница деталей заказа. Перейди в список заказов для массового сбора';
      btnListings.disabled = true;
      btnOrders.disabled = true;
    } else {
      tipText.textContent = 'Используй быстрые ссылки ниже чтобы перейти на нужную страницу';
      btnListings.disabled = false;
      btnOrders.disabled = false;
    }
  } catch (e) {
    pageInfo.innerHTML = '⚠️ Обнови страницу Авито (F5) и попробуй снова';
    console.error('[popup] detect error:', e);
  }
}

// ── Кнопка: Собрать объявления ───────────────────────────
let pollInterval = null;

function startPollingProgress() {
  if (pollInterval) clearInterval(pollInterval);
  
  setLoading(true, btnListings, '<span>📋</span><span>Собрать все объявления</span>');
  
  pollInterval = setInterval(async () => {
    const result = await chrome.storage.local.get('scrapeProgress');
    const progress = result.scrapeProgress;

    if (!progress) return; // ещё не начали

    if (!progress.done) {
      // В процессе — обновляем статус
      setStatus(
        `⏳ Страница ${progress.page}… найдено ${progress.count} объявлений<br>
         <small>Не закрывай popup и не переключай вкладки</small>`,
        'loading'
      );
      return;
    }

    // Готово!
    clearInterval(pollInterval);
    pollInterval = null;
    collectedListings = progress.data || [];
    chrome.storage.local.remove('scrapeProgress');

    if (collectedListings.length > 0) {
      const totalViews = collectedListings.reduce((s, i) => s + (i.views || 0), 0);
      const totalPrice = collectedListings.reduce((s, i) => s + (i.price || 0), 0);
      const pagesInfo = progress.page > 1 ? ` с ${progress.page} страниц` : '';
      setStatus(
        `✅ Собрано <strong>${collectedListings.length} объявлений</strong>${pagesInfo}!<br>
         <small>Просмотров: ${totalViews} | Сумма цен: ${totalPrice.toLocaleString('ru-RU')} ₽</small><br>
         <small>Нажми «Скачать Excel» чтобы сохранить</small>`,
        'success'
      );
    } else {
      setStatus('⚠️ Объявления не найдены.', 'error');
    }

    setLoading(false, btnListings, '<span>📋</span><span>Собрать все объявления</span>');
    updateDownloadBtn();
  }, 2000);
}

async function checkActiveProgress() {
  const result = await chrome.storage.local.get('scrapeProgress');
  const progress = result.scrapeProgress;
  
  if (progress) {
    if (progress.done) {
      // Данные уже готовы в хранилище!
      collectedListings = progress.data || [];
      chrome.storage.local.remove('scrapeProgress');
      
      if (collectedListings.length > 0) {
        const totalViews = collectedListings.reduce((s, i) => s + (i.views || 0), 0);
        const totalPrice = collectedListings.reduce((s, i) => s + (i.price || 0), 0);
        const pagesInfo = progress.page > 1 ? ` с ${progress.page} страниц` : '';
        setStatus(
          `✅ Собрано <strong>${collectedListings.length} объявлений</strong>${pagesInfo}!<br>
           <small>Просмотров: ${totalViews} | Сумма цен: ${totalPrice.toLocaleString('ru-RU')} ₽</small><br>
           <small>Нажми «Скачать Excel» чтобы сохранить</small>`,
          'success'
        );
      }
      updateDownloadBtn();
    } else {
      // Ещё собирается! Запускаем поллинг
      startPollingProgress();
    }
  }
}

btnListings.addEventListener('click', async () => {
  if (isLoading) return;
  const tab = await getActiveTab();
  if (!tab) return;

  setLoading(true, btnListings, '<span>📋</span><span>Собрать все объявления</span>');
  setStatus('⏳ Собираю объявления со всех страниц…<br><small>Листаю пагинацию автоматически</small>', 'loading');

  try {
    // Очищаем предыдущий прогресс перед новым запуском
    await chrome.storage.local.remove('scrapeProgress');
    
    // Запускаем сбор
    await chrome.tabs.sendMessage(tab.id, { action: 'scrape_all_listings', maxPages: 50 });

    // Запускаем опрос прогресса
    startPollingProgress();

    // Таймаут — если за 3 минуты не закончилось
    setTimeout(() => {
      if (pollInterval) {
        clearInterval(pollInterval);
        pollInterval = null;
        chrome.storage.local.get('scrapeProgress', (result) => {
          const progress = result.scrapeProgress;
          if (progress && progress.count > 0) {
            collectedListings = progress.data || [];
          }
          chrome.storage.local.remove('scrapeProgress');
          setLoading(false, btnListings, '<span>📋</span><span>Собрать все объявления</span>');
          updateDownloadBtn();
        });
      }
    }, 180000);

  } catch (e) {
    setStatus(
      `❌ Ошибка: ${e.message}<br><small>Обнови страницу Авито (F5) и попробуй ещё раз</small>`,
      'error'
    );
    setLoading(false, btnListings, '<span>📋</span><span>Собрать все объявления</span>');
    updateDownloadBtn();
  }
});

// ── Кнопка: Собрать заказы ───────────────────────────────
let orderPollInterval = null;

function startPollingOrdersProgress() {
  if (orderPollInterval) clearInterval(orderPollInterval);
  
  setLoading(true, btnOrders, '<span>📦</span><span>Собрать заказы</span>');
  
  orderPollInterval = setInterval(async () => {
    const result = await chrome.storage.local.get('orderScrapeProgress');
    const progress = result.orderScrapeProgress;

    if (!progress) return;

    if (!progress.done) {
      setStatus(
        `⏳ Прокручиваю страницу (прокрутка ${progress.scroll})… найдено ${progress.count} заказов<br>
         <small>Не закрывай popup и не переключай вкладки</small>`,
        'loading'
      );
      return;
    }

    // Готово!
    clearInterval(orderPollInterval);
    orderPollInterval = null;
    collectedOrders = progress.data || [];
    chrome.storage.local.remove('orderScrapeProgress');

    if (collectedOrders.length > 0) {
      const totalSum = collectedOrders.reduce((s, i) => s + (i.price || 0), 0);
      const statuses = {};
      collectedOrders.forEach(o => {
        const st = o.status || 'Без статуса';
        statuses[st] = (statuses[st] || 0) + 1;
      });
      const statusStr = Object.entries(statuses).map(([k, v]) => `${k}: ${v}`).join(', ');

      setStatus(
        `✅ Собрано <strong>${collectedOrders.length} заказов</strong>!<br>
         <small>Сумма: ${totalSum.toLocaleString('ru-RU')} ₽</small><br>
         <small style="font-size:10px;color:#666">${statusStr}</small><br>
         <small>Нажми «Скачать Excel» чтобы сохранить</small>`,
        'success'
      );
    } else {
      setStatus('⚠️ Заказы не найдены.', 'error');
    }

    setLoading(false, btnOrders, '<span>📦</span><span>Собрать заказы</span>');
    updateDownloadBtn();
  }, 2000);
}

async function checkActiveOrdersProgress() {
  const result = await chrome.storage.local.get('orderScrapeProgress');
  const progress = result.orderScrapeProgress;
  
  if (progress) {
    if (progress.done) {
      collectedOrders = progress.data || [];
      chrome.storage.local.remove('orderScrapeProgress');
      
      if (collectedOrders.length > 0) {
        const totalSum = collectedOrders.reduce((s, i) => s + (i.price || 0), 0);
        setStatus(
          `✅ Собрано <strong>${collectedOrders.length} заказов</strong>!<br>
           <small>Сумма: ${totalSum.toLocaleString('ru-RU')} ₽</small><br>
           <small>Нажми «Скачать Excel» чтобы сохранить</small>`,
          'success'
        );
      }
      updateDownloadBtn();
    } else {
      startPollingOrdersProgress();
    }
  }
}

btnOrders.addEventListener('click', async () => {
  if (isLoading) return;
  const tab = await getActiveTab();
  if (!tab) return;

  setLoading(true, btnOrders, '<span>📦</span><span>Собрать заказы</span>');
  setStatus('⏳ Запускаю сбор заказов…<br><small>Страница будет прокручиваться автоматически</small>', 'loading');

  try {
    await chrome.storage.local.remove('orderScrapeProgress');
    
    await chrome.tabs.sendMessage(tab.id, { action: 'scroll_and_scrape_orders', maxScrolls: 25 });

    startPollingOrdersProgress();

    // 2-минутный таймаут
    setTimeout(() => {
      if (orderPollInterval) {
        clearInterval(orderPollInterval);
        orderPollInterval = null;
        chrome.storage.local.get('orderScrapeProgress', (result) => {
          const progress = result.orderScrapeProgress;
          if (progress && progress.count > 0) {
            collectedOrders = progress.data || [];
          }
          chrome.storage.local.remove('orderScrapeProgress');
          setLoading(false, btnOrders, '<span>📦</span><span>Собрать заказы</span>');
          updateDownloadBtn();
        });
      }
    }, 120000);

  } catch (e) {
    setStatus(`❌ Ошибка: ${e.message}<br><small>Обнови страницу и попробуй снова</small>`, 'error');
    setLoading(false, btnOrders, '<span>📦</span><span>Собрать заказы</span>');
    updateDownloadBtn();
  }
});

// ── Кнопка: Скачать Excel (CSV) ──────────────────────────
btnDownload.addEventListener('click', () => {
  if (collectedListings.length === 0 && collectedOrders.length === 0) return;

  const now = new Date();
  const dateStr = `${now.getFullYear()}-${(now.getMonth()+1).toString().padStart(2,'0')}-${now.getDate().toString().padStart(2,'0')}`;

  if (collectedListings.length > 0) {
    downloadCSV(
      buildListingsCSV(collectedListings),
      `avito_listings_${dateStr}.csv`
    );
  }

  if (collectedOrders.length > 0) {
    setTimeout(() => {
      downloadCSV(
        buildOrdersCSV(collectedOrders),
        `avito_orders_${dateStr}.csv`
      );
    }, 500);
  }

  setStatus(
    `✅ Файл${collectedListings.length > 0 && collectedOrders.length > 0 ? 'ы' : ''} скачан${collectedListings.length > 0 && collectedOrders.length > 0 ? 'ы' : ''}!<br>
     <small>Файл сохранён в формате CSV (разделитель ;)<br>Откроется в Excel автоматически</small>`,
    'success'
  );
});

// ── CSV генератор (разделитель ; для русской локали Excel) ─
function escapeCSV(val) {
  if (val === null || val === undefined) return '';
  const s = String(val);
  // Экранируем если содержит ; , " или перенос строки
  if (s.includes(';') || s.includes('"') || s.includes('\n') || s.includes(',')) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}

function buildListingsCSV(data) {
  const sep = ';';
  const headers = ['№','ID','Название','Цена (руб)','Контакты','Избранное','Просмотры','Наличие','Дата','Статус','Чаты','Ссылка'];
  const rows = data.map((item, i) => [
    i + 1,
    item.id        || '',
    item.title     || '',
    item.price     || 0,
    item.contacts  || 0,
    item.favorites || 0,
    item.views     || 0,
    item.stock     || '',
    item.date      || '',
    item.status    || '',
    item.chats     || '',
    item.url       || '',
  ]);
  // BOM + headers + rows, разделитель ;
  return '\uFEFF' + [headers, ...rows].map(r => r.map(escapeCSV).join(sep)).join('\n');
}

function buildOrdersCSV(data) {
  const sep = ';';
  const headers = ['№','ID заказа','Товар','Сумма (руб)','Статус','Доставка','Трек-номер','Ссылка'];
  const rows = data.map((item, i) => [
    i + 1,
    // Оборачиваем ID в ="..." чтобы Excel не превращал в 7E+16
    item.orderId ? `="${item.orderId}"` : '',
    item.title    || '',
    item.price    || 0,
    item.status   || '',
    item.delivery || '',
    item.tracking || '',
    item.url      || '',
  ]);
  return '\uFEFF' + [headers, ...rows].map(r => r.map(escapeCSV).join(sep)).join('\n');
}

function downloadCSV(csvContent, filename) {
  // Используем chrome.downloads API — надёжнее чем Blob + <a> в popup
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const reader = new FileReader();
  reader.onloadend = function() {
    chrome.downloads.download({
      url: reader.result,
      filename: filename,
      saveAs: true,
    }, (downloadId) => {
      if (chrome.runtime.lastError) {
        console.error('[popup] Download error:', chrome.runtime.lastError);
        // Фоллбэк на старый способ если downloads API не сработал
        fallbackDownload(csvContent, filename);
      }
    });
  };
  reader.readAsDataURL(blob);
}

function fallbackDownload(csvContent, filename) {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 100);
}

// ── Быстрые ссылки ───────────────────────────────────────
linkListings.href = 'https://www.avito.ru/profile';
linkOrders.href   = 'https://www.avito.ru/orders?source=sidebar';
linkProfile.href  = 'https://www.avito.ru/profile';

[linkListings, linkOrders, linkProfile].forEach(link => {
  link.addEventListener('click', async (e) => {
    e.preventDefault();
    const tab = await getActiveTab();
    chrome.tabs.update(tab.id, { url: link.href });
    window.close();
  });
});

// ── Кнопка: Инспектор DOM (отладка) ──────────────────────
if (btnDebugDOM) {
  btnDebugDOM.addEventListener('click', async () => {
    const tab = await getActiveTab();
    if (!tab) return;

    btnDebugDOM.disabled = true;
    btnDebugDOM.innerHTML = '<span class="spinner"></span><span>Сканирую...</span>';

    try {
      const resp = await chrome.tabs.sendMessage(tab.id, { action: 'inspect_dom' });
      if (resp && debugOutput) {
        debugOutput.style.display = 'block';
        debugOutput.textContent = JSON.stringify(resp, null, 2);
      }
    } catch (e) {
      if (debugOutput) {
        debugOutput.style.display = 'block';
        debugOutput.textContent = 'Error: ' + e.message + '\nОбнови страницу Авито (F5) и попробуй снова.';
      }
    }

    btnDebugDOM.disabled = false;
    btnDebugDOM.innerHTML = '<span>🔍</span><span>Инспектор DOM (для отладки)</span>';
  });
}

// ── Инициализация ────────────────────────────────────────
detectCurrentPage();
updateDownloadBtn();
checkActiveProgress();
checkActiveOrdersProgress();
