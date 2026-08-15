# Avito → Excel 📊

*Читать на других языках: [English](README.en.md)*

![Chrome Extension](https://img.shields.io/badge/Chrome-Manifest_V3-4285F4?logo=googlechrome&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)
![License](https://img.shields.io/badge/License-MIT-yellow)

**Расширение Chrome, которое выгружает твои объявления и заказы с Avito в Excel одним кликом.** Данные собираются прямо со страниц `avito.ru` по реальным `data-marker`-селекторам — без сторонних серверов, всё происходит локально в браузере.

## Возможности

- Экспорт **объявлений** и **заказов** в файл Excel одной кнопкой.
- Сбор данных на лету со страниц Avito (content script по `data-marker`-селекторам).
- Работает полностью локально: разрешения ограничены доменом `avito.ru` и загрузкой файлов.

## Стек

Chrome Extension (Manifest V3), ванильный JavaScript, Chrome APIs (`scripting`, `downloads`, `storage`).

## Структура проекта

```
avito-to-excel/
├─ manifest.json           # манифест расширения (Manifest V3)
├─ content.js              # сбор данных на страницах avito.ru
├─ popup.html / popup.js   # интерфейс и логика экспорта в Excel
├─ debug_dom.js            # вспомогательный скрипт для отладки DOM
├─ icons/                  # иконки расширения
└─ docs/avito-dom-notes.md # заметки по структуре DOM Avito (для разработки)
```

## Установка

1. Открой `chrome://extensions/`.
2. Включи **Режим разработчика** (Developer mode).
3. Нажми **Загрузить распакованное расширение** и выбери папку проекта.
4. Зайди на свою страницу объявлений/заказов Avito и нажми на иконку расширения → кнопка экспорта в Excel.

## Лицензия

[MIT](LICENSE)

> Проект создан в образовательных целях. Экспортируются только данные из твоего аккаунта; соблюдай условия использования Avito.
