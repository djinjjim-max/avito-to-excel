# Avito → Excel 📊

*Read in other languages: [Русский](README.md)*

![Chrome Extension](https://img.shields.io/badge/Chrome-Manifest_V3-4285F4?logo=googlechrome&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)
![License](https://img.shields.io/badge/License-MIT-yellow)

**A Chrome extension that exports your Avito listings and orders to Excel in one click.** Data is collected right from `avito.ru` pages using real `data-marker` selectors — no third-party servers, everything runs locally in the browser.

## Features

- Export **listings** and **orders** to an Excel file with a single button.
- On-the-fly data collection from Avito pages (content script via `data-marker` selectors).
- Fully local: permissions are limited to the `avito.ru` domain and file downloads.

## Tech stack

Chrome Extension (Manifest V3), vanilla JavaScript, Chrome APIs (`scripting`, `downloads`, `storage`).

## Project structure

```
avito-to-excel/
├─ manifest.json           # extension manifest (Manifest V3)
├─ content.js              # data collection on avito.ru pages
├─ popup.html / popup.js   # UI and Excel-export logic
├─ debug_dom.js            # helper script for DOM debugging
├─ icons/                  # extension icons
└─ docs/avito-dom-notes.md # notes on Avito's DOM structure (for development)
```

## Installation

1. Open `chrome://extensions/`.
2. Enable **Developer mode**.
3. Click **Load unpacked** and select the project folder.
4. Go to your Avito listings/orders page and click the extension icon → Excel export button.

## License

[MIT](LICENSE)

> This project is for educational purposes. Only data from your own account is exported; respect Avito's terms of use.
