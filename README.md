# Crosshair Color Picker

<p align="center">
  <img src="icons/icon128.png" width="96" height="96" alt="Crosshair Color Picker icon">
</p>

<p align="center">
  A lightweight Manifest V3 Chrome extension for picking real rendered colors with a crosshair cursor, circular magnifier, and live floating color card.
</p>

<p align="center">
  <img alt="Manifest V3" src="https://img.shields.io/badge/Manifest-V3-2563EB">
  <img alt="No Build Step" src="https://img.shields.io/badge/Build-none-16A34A">
  <img alt="Chrome Extension" src="https://img.shields.io/badge/Chrome-Extension-FACC15">
</p>

<p align="center">
  <img src="assets/readme-preview.svg" alt="Crosshair Color Picker preview">
</p>

## Features

- Crosshair cursor for precise screen targeting
- Optional circular magnifier, toggleable with `M`
- Floating color card that follows the cursor
- Large color swatch and HEX display
- RGB, HSL, viewport coordinates, Chinese color naming, and nearest CSS named color
- Left click copies the HEX value without leaving picker mode
- Right click or mouse wheel exits picker mode
- Draggable in-page tool window with a “Start Picking” button
- Keyboard shortcut support for quickly entering picker mode
- Screenshot-based pixel sampling for accurate rendered colors, including images, gradients, antialiased text, shadows, and transparent overlays

## Installation

1. Download or clone this repository.
2. Open `chrome://extensions/` in Chrome.
3. Enable “Developer mode”.
4. Click “Load unpacked”.
5. Select this project folder:

```text
~/Documents/codexxxxx/颜色识别
```

If you want to test on local `file://` pages, open the extension details page and enable “Allow access to file URLs”.

## Usage

Click the extension icon in the Chrome toolbar to open the draggable tool window on the current page.

| Action | Result |
| --- | --- |
| Drag the tool window title bar | Move the tool window |
| Click “Start Picking” | Enter screenshot picker mode |
| Move the mouse | Update the crosshair, magnifier, and color card |
| Left click | Copy the current HEX value and keep picking |
| Right click | Exit picker mode |
| Mouse wheel | Exit picker mode |
| Press `M` | Toggle the circular magnifier |

## Keyboard Shortcuts

The shortcut starts picker mode directly:

| Platform | Default shortcut |
| --- | --- |
| macOS | `Command+Shift+Y` |
| Windows | `Alt+I` |

Chrome extension shortcuts do not support the Windows key. Chrome also rejects `Command+Option+I` / `Command+Alt+I` in the manifest, so the default macOS shortcut uses `Command+Shift+Y`. You can customize shortcuts at `chrome://extensions/shortcuts`.

## Demo Page

The repository includes [demo.html](demo.html), which contains:

- Text for testing antialiased font pixels
- Four solid color cards
- A circular color wheel
- A soft gradient background

Use it to quickly verify text, flat color, color wheel, and gradient sampling.

## How It Works

When picker mode starts, the background service worker calls `chrome.tabs.captureVisibleTab()` to capture the current visible area of the active tab. The content script draws that screenshot to a hidden canvas and reads pixel data by viewport coordinates as the cursor moves.

This is more accurate than reading HTML/CSS styles because the sampled color comes from the browser’s final rendered pixels instead of a style-based guess.

## Limitations

- Chrome does not allow extensions to inject into `chrome://` pages, the Chrome Web Store, and some other internal browser pages.
- The screenshot only represents the current visible viewport. Scrolling would desync the screenshot and the page, so mouse wheel exits picker mode.
- Keyboard shortcuts may be unavailable if Chrome or the operating system already uses them.

## Project Structure

```text
.
├── manifest.json              # Chrome extension manifest
├── background.js              # Extension entry, screenshots, commands
├── content.js                 # Tool window, picker UI, pixel sampling
├── color-names.js             # CSS named color data
├── demo.html                  # Local test page
├── icons/                     # Extension icons
├── scripts/make-icons.js      # Icon generation script
├── test.js                    # Color utility self-check
└── THIRD_PARTY_NOTICES.md     # Third-party data notice
```

## Development

Run checks:

```bash
node test.js
node --check background.js
node --check content.js
node --check color-names.js
```

Regenerate icons:

```bash
node scripts/make-icons.js
```

Create a distributable zip:

```bash
zip -r crosshair-color-picker.zip manifest.json background.js content.js color-names.js README.md THIRD_PARTY_NOTICES.md demo.html test.js .gitignore icons scripts
```

## Third-Party Data

CSS named color data is derived from `color-name`, licensed under MIT. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
