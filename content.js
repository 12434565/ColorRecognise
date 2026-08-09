var CrosshairColorCore = globalThis.CrosshairColorCore || (() => {
  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function componentToHex(value) {
    return clamp(value, 0, 255).toString(16).padStart(2, "0").toUpperCase();
  }

  function rgbToHex({ r, g, b }) {
    return `#${componentToHex(r)}${componentToHex(g)}${componentToHex(b)}`;
  }

  function rgbToHsl({ r, g, b }) {
    r /= 255;
    g /= 255;
    b /= 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const lightness = (max + min) / 2;
    let hue = 0;
    let saturation = 0;

    if (max !== min) {
      const delta = max - min;
      saturation = lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min);
      switch (max) {
        case r:
          hue = (g - b) / delta + (g < b ? 6 : 0);
          break;
        case g:
          hue = (b - r) / delta + 2;
          break;
        default:
          hue = (r - g) / delta + 4;
      }
      hue *= 60;
    }

    return {
      h: Math.round(hue),
      s: Math.round(saturation * 100),
      l: Math.round(lightness * 100)
    };
  }

  function classifyColor(pixel) {
    if (pixel.a === 0) return "透明";
    const hsl = rgbToHsl(pixel);
    const hue = hueName(hsl.h);

    if (hsl.l <= 8) return "黑色";
    if (hsl.l <= 22) return hsl.s <= 14 ? "近黑色" : `近黑色（偏${hue}${hsl.s < 40 ? "灰" : ""}）`;
    if (hsl.l >= 97) return hsl.s <= 12 ? "白色" : `近白色（偏${hue}）`;
    if (hsl.l >= 90) return hsl.s <= 14 ? "近白灰色" : `极浅${hue}色`;
    if (hsl.s <= 8) return hsl.l < 55 ? "深灰色" : "浅灰色";
    if (hsl.s <= 26) return `${toneName(hsl.l)}${hue}灰色`;
    return `${toneName(hsl.l)}${hue}色`;
  }

  function describeColor(pixel) {
    const label = classifyColor(pixel);
    const nearest = nearestCssColor(pixel);
    return { label, nearest };
  }

  function hueName(hue) {
    if (hue < 15 || hue >= 345) return "红";
    if (hue < 45) return "橙";
    if (hue < 70) return "黄";
    if (hue < 165) return "绿";
    if (hue < 195) return "青";
    if (hue < 255) return "蓝";
    if (hue < 290) return "紫";
    return "粉";
  }

  function toneName(lightness) {
    if (lightness < 38) return "深";
    if (lightness > 72) return "浅";
    return "";
  }

  function nearestCssColor(pixel) {
    const names = globalThis.CrosshairCssNamedColors || {};
    let nearest = null;

    for (const [name, rgb] of Object.entries(names)) {
      const distance =
        (pixel.r - rgb[0]) ** 2 +
        (pixel.g - rgb[1]) ** 2 +
        (pixel.b - rgb[2]) ** 2;
      if (!nearest || distance < nearest.distance) {
        nearest = { name, rgb, distance };
      }
    }

    if (!nearest) return null;
    return {
      name: nearest.name,
      hex: rgbToHex({ r: nearest.rgb[0], g: nearest.rgb[1], b: nearest.rgb[2] })
    };
  }

  function readableTextColor({ r, g, b }) {
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance > 0.62 ? "#111827" : "#FFFFFF";
  }

  return { clamp, rgbToHex, rgbToHsl, classifyColor, describeColor, nearestCssColor, readableTextColor };
})();

globalThis.CrosshairColorCore = CrosshairColorCore;

if (typeof module !== "undefined") {
  module.exports = CrosshairColorCore;
}

if (
  typeof window !== "undefined" &&
  typeof chrome !== "undefined" &&
  chrome.runtime &&
  chrome.runtime.onMessage &&
  !window.__crosshairColorPickerBooted
) {
  window.__crosshairColorPickerBooted = true;

  let picker = null;
  let toolWindow = null;

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message) return false;

    if (message.type === "COLOR_TOOL_SHOW") {
      if (!toolWindow) toolWindow = new ToolWindow(message.options || {});
      toolWindow.show(message.options || {});
      sendResponse({ ok: true });
      return true;
    }

    if (message.type === "COLOR_TOOL_HIDE") {
      if (toolWindow) toolWindow.hideForPicker();
      sendResponse({ ok: true });
      return true;
    }

    if (message.type === "COLOR_PICKER_START") {
      if (picker) picker.destroy(false);
      picker = new ColorPicker(message.screenshot, message.options || {});
      picker.start();
      sendResponse({ ok: true });
      return true;
    }

    return false;
  });

  class ToolWindow {
    constructor(options) {
      this.options = this.normalizeOptions(options);
      this.root = null;
      this.style = null;
      this.hiddenForPicker = false;
      this.drag = null;
      this.onStart = this.onStart.bind(this);
      this.onClose = this.onClose.bind(this);
      this.onPointerDown = this.onPointerDown.bind(this);
      this.onPointerMove = this.onPointerMove.bind(this);
      this.onPointerUp = this.onPointerUp.bind(this);
    }

    show(options) {
      this.options = this.normalizeOptions(options || this.options);
      if (!this.root) this.mount();
      this.hiddenForPicker = false;
      this.root.hidden = false;
      this.magnifier.checked = this.options.magnifier;
      this.zoom.value = this.options.zoom;
      this.resetStartButton();
      chrome.storage.local.get("toolWindowPosition", ({ toolWindowPosition }) => {
        this.place(toolWindowPosition || { x: 16, y: 16 });
      });
    }

    hide() {
      this.hiddenForPicker = false;
      if (this.root) this.root.hidden = true;
    }

    hideForPicker() {
      if (!this.root || this.root.hidden) return;
      this.hiddenForPicker = true;
      this.root.hidden = true;
    }

    restoreAfterPicker() {
      if (!this.hiddenForPicker) return;
      this.show(this.options);
    }

    normalizeOptions(options) {
      return {
        magnifier: options.magnifier !== false,
        zoom: CrosshairColorCore.clamp(Number(options.zoom) || 8, 4, 12)
      };
    }

    mount() {
      this.root = document.createElement("div");
      this.root.id = "crosshair-color-tool";
      this.root.innerHTML = `
        <div class="cct-title">
          <strong>十字取色器</strong>
          <button class="cct-close" type="button" title="关闭">×</button>
        </div>
        <button class="cct-start" type="button">开始取色</button>
        <label class="cct-row">
          <span>圆形放大器</span>
          <input class="cct-magnifier" type="checkbox">
        </label>
        <label class="cct-row">
          <span>倍率</span>
          <input class="cct-zoom" type="range" min="4" max="12">
        </label>
      `;
      this.style = document.createElement("style");
      this.style.textContent = toolStyleText();
      document.documentElement.append(this.style, this.root);

      this.title = this.root.querySelector(".cct-title");
      this.startButton = this.root.querySelector(".cct-start");
      this.closeButton = this.root.querySelector(".cct-close");
      this.magnifier = this.root.querySelector(".cct-magnifier");
      this.zoom = this.root.querySelector(".cct-zoom");

      this.root.addEventListener("click", (event) => event.stopPropagation());
      this.startButton.addEventListener("click", this.onStart);
      this.closeButton.addEventListener("click", this.onClose);
      this.title.addEventListener("pointerdown", this.onPointerDown);
    }

    place(position) {
      if (!this.root) return;
      const rect = this.root.getBoundingClientRect();
      const maxX = Math.max(8, window.innerWidth - rect.width - 8);
      const maxY = Math.max(8, window.innerHeight - rect.height - 8);
      const x = CrosshairColorCore.clamp(Number(position.x) || 16, 8, maxX);
      const y = CrosshairColorCore.clamp(Number(position.y) || 16, 8, maxY);
      this.root.style.transform = `translate(${x}px, ${y}px)`;
    }

    currentPosition() {
      const match = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(this.root.style.transform);
      return match ? { x: Number(match[1]), y: Number(match[2]) } : { x: 16, y: 16 };
    }

    onStart(event) {
      event.preventDefault();
      event.stopPropagation();

      this.options = {
        magnifier: this.magnifier.checked,
        zoom: Number(this.zoom.value)
      };
      chrome.storage.sync.set(this.options);
      this.startButton.disabled = true;
      this.startButton.textContent = "启动中";
      this.hideForPicker();

      requestAnimationFrame(() => {
        chrome.runtime.sendMessage({ type: "START_PICKER", options: this.options }, (response) => {
          const ok = !chrome.runtime.lastError && response && response.ok;
          this.resetStartButton();
          if (ok) return;

          this.hiddenForPicker = false;
          this.show(this.options);
          this.startButton.textContent = "启动失败";
          setTimeout(() => this.resetStartButton(), 900);
        });
      });
    }

    onClose(event) {
      event.preventDefault();
      event.stopPropagation();
      this.hide();
    }

    onPointerDown(event) {
      if (event.button !== 0 || event.target.closest("button,input")) return;
      event.preventDefault();
      event.stopPropagation();
      const current = this.currentPosition();
      this.drag = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        x: current.x,
        y: current.y
      };
      this.title.setPointerCapture(event.pointerId);
      window.addEventListener("pointermove", this.onPointerMove, true);
      window.addEventListener("pointerup", this.onPointerUp, true);
    }

    onPointerMove(event) {
      if (!this.drag || event.pointerId !== this.drag.pointerId) return;
      event.preventDefault();
      const rect = this.root.getBoundingClientRect();
      const x = this.drag.x + event.clientX - this.drag.startX;
      const y = this.drag.y + event.clientY - this.drag.startY;
      const maxX = Math.max(8, window.innerWidth - rect.width - 8);
      const maxY = Math.max(8, window.innerHeight - rect.height - 8);
      this.place({
        x: CrosshairColorCore.clamp(x, 8, maxX),
        y: CrosshairColorCore.clamp(y, 8, maxY)
      });
    }

    onPointerUp(event) {
      if (!this.drag || event.pointerId !== this.drag.pointerId) return;
      event.preventDefault();
      this.title.releasePointerCapture(event.pointerId);
      window.removeEventListener("pointermove", this.onPointerMove, true);
      window.removeEventListener("pointerup", this.onPointerUp, true);
      chrome.storage.local.set({ toolWindowPosition: this.currentPosition() });
      this.drag = null;
    }

    resetStartButton() {
      if (!this.startButton) return;
      this.startButton.disabled = false;
      this.startButton.textContent = "开始取色";
    }
  }

  class ColorPicker {
    constructor(screenshot, options) {
      this.screenshot = screenshot;
      this.options = {
        magnifier: options.magnifier !== false,
        zoom: CrosshairColorCore.clamp(Number(options.zoom) || 8, 4, 12)
      };
      this.canvas = document.createElement("canvas");
      this.context = this.canvas.getContext("2d", { willReadFrequently: true });
      this.image = new Image();
      this.lastSample = null;
      this.pixelData = null;
      this.pendingPoint = null;
      this.frameId = 0;
      this.toastTimer = 0;
      this.onMove = this.onMove.bind(this);
      this.renderFrame = this.renderFrame.bind(this);
      this.onClick = this.onClick.bind(this);
      this.onContextMenu = this.onContextMenu.bind(this);
      this.onWheel = this.onWheel.bind(this);
      this.onKeyDown = this.onKeyDown.bind(this);
      this.destroy = this.destroy.bind(this);
    }

    start() {
      this.image.onload = () => {
        this.canvas.width = this.image.naturalWidth;
        this.canvas.height = this.image.naturalHeight;
        this.context.drawImage(this.image, 0, 0);
        this.pixelData = this.context.getImageData(0, 0, this.canvas.width, this.canvas.height).data;
        this.scaleX = this.canvas.width / window.innerWidth;
        this.scaleY = this.canvas.height / window.innerHeight;
        this.mount();
      };
      this.image.src = this.screenshot;
    }

    mount() {
      this.root = document.createElement("div");
      this.root.id = "crosshair-color-picker";
      this.root.innerHTML = `
        <div class="ccp-line ccp-line-x"></div>
        <div class="ccp-line ccp-line-y"></div>
        <div class="ccp-lens"><span></span></div>
        <div class="ccp-panel">
          <span class="ccp-swatch"></span>
          <b class="ccp-hex">#000000</b>
          <strong class="ccp-kind"></strong>
          <small class="ccp-rgb"></small>
          <small class="ccp-coord"></small>
        </div>
        <div class="ccp-toast">已复制</div>
      `;
      this.style = document.createElement("style");
      this.style.textContent = styleText();
      document.documentElement.append(this.style, this.root);

      this.lineX = this.root.querySelector(".ccp-line-x");
      this.lineY = this.root.querySelector(".ccp-line-y");
      this.lens = this.root.querySelector(".ccp-lens");
      this.panel = this.root.querySelector(".ccp-panel");
      this.toast = this.root.querySelector(".ccp-toast");
      this.lens.style.backgroundImage = `url(${this.screenshot})`;
      this.lens.style.backgroundSize = `${window.innerWidth * this.options.zoom}px ${window.innerHeight * this.options.zoom}px`;
      this.fields = {
        swatch: this.root.querySelector(".ccp-swatch"),
        hex: this.root.querySelector(".ccp-hex"),
        kind: this.root.querySelector(".ccp-kind"),
        rgb: this.root.querySelector(".ccp-rgb"),
        coord: this.root.querySelector(".ccp-coord")
      };

      document.documentElement.classList.add("ccp-is-picking");
      window.addEventListener("mousemove", this.onMove, true);
      window.addEventListener("click", this.onClick, true);
      window.addEventListener("contextmenu", this.onContextMenu, true);
      window.addEventListener("wheel", this.onWheel, { capture: true, passive: false });
      window.addEventListener("keydown", this.onKeyDown, true);
      this.onMove({ clientX: window.innerWidth / 2, clientY: window.innerHeight / 2 });
    }

    onMove(event) {
      const x = CrosshairColorCore.clamp(Math.round(event.clientX), 0, window.innerWidth - 1);
      const y = CrosshairColorCore.clamp(Math.round(event.clientY), 0, window.innerHeight - 1);
      this.pendingPoint = { x, y };
      if (!this.frameId) {
        this.frameId = requestAnimationFrame(this.renderFrame);
      }
    }

    renderFrame() {
      const point = this.pendingPoint;
      this.frameId = 0;
      if (!point) return;
      this.renderAt(point.x, point.y);
    }

    renderAt(x, y) {
      const sample = this.sampleAt(x, y);
      const hsl = CrosshairColorCore.rgbToHsl(sample);
      const hex = CrosshairColorCore.rgbToHex(sample);
      const color = CrosshairColorCore.describeColor(sample);
      const textColor = CrosshairColorCore.readableTextColor(sample);

      this.lastSample = { ...sample, hex, hsl, label: color.label, nearest: color.nearest, x, y };
      this.lineX.style.transform = `translateY(${y}px)`;
      this.lineY.style.transform = `translateX(${x}px)`;
      this.fields.swatch.style.background = hex;
      this.fields.hex.textContent = hex;
      this.fields.hex.style.background = hex;
      this.fields.hex.style.color = textColor;
      this.fields.kind.textContent = `${color.label}${color.nearest ? ` · 近似 ${color.nearest.name} ${color.nearest.hex}` : ""}`;
      this.fields.rgb.textContent = `RGB(${sample.r}, ${sample.g}, ${sample.b}) · HSL(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`;
      this.fields.coord.textContent = `坐标 X:${x} Y:${y}`;
      this.positionPanel(x, y);
      this.updateLens(x, y);
    }

    sampleAt(x, y) {
      const sx = CrosshairColorCore.clamp(Math.round(x * this.scaleX), 0, this.canvas.width - 1);
      const sy = CrosshairColorCore.clamp(Math.round(y * this.scaleY), 0, this.canvas.height - 1);
      const index = (sy * this.canvas.width + sx) * 4;
      return {
        r: this.pixelData[index],
        g: this.pixelData[index + 1],
        b: this.pixelData[index + 2],
        a: this.pixelData[index + 3]
      };
    }

    positionPanel(x, y) {
      const gap = 22;
      const lensOffset = this.options.magnifier ? 94 : gap;
      const rect = this.panel.getBoundingClientRect();
      const left = x + gap + rect.width > window.innerWidth ? x - rect.width - gap : x + gap;
      const top = y + lensOffset + rect.height > window.innerHeight ? y - rect.height - lensOffset : y + lensOffset;
      this.panel.style.transform = `translate(${Math.max(8, left)}px, ${Math.max(8, top)}px)`;
    }

    updateLens(x, y) {
      this.lens.hidden = !this.options.magnifier;
      if (!this.options.magnifier) return;

      const size = 144;
      const zoom = this.options.zoom;
      const left = x + 22 + size > window.innerWidth ? x - size - 22 : x + 22;
      const top = y - size / 2 < 8 ? 8 : y - size / 2;
      this.lens.style.transform = `translate(${Math.max(8, left)}px, ${Math.min(window.innerHeight - size - 8, top)}px)`;
      this.lens.style.backgroundPosition = `${size / 2 - x * zoom}px ${size / 2 - y * zoom}px`;
    }

    onClick(event) {
      event.preventDefault();
      event.stopPropagation();
      this.renderAt(
        CrosshairColorCore.clamp(Math.round(event.clientX), 0, window.innerWidth - 1),
        CrosshairColorCore.clamp(Math.round(event.clientY), 0, window.innerHeight - 1)
      );
      if (!this.lastSample) return;

      chrome.storage.local.set({ lastColor: this.lastSample });
      copyText(this.lastSample.hex).then((ok) => {
        this.toast.textContent = ok ? `已复制 ${this.lastSample.hex}` : `复制失败 ${this.lastSample.hex}`;
        this.toast.classList.add("ccp-toast-show");
        clearTimeout(this.toastTimer);
        this.toastTimer = setTimeout(() => {
          this.toast.classList.remove("ccp-toast-show");
        }, 900);
      });
    }

    onContextMenu(event) {
      event.preventDefault();
      event.stopPropagation();
      this.destroy();
    }

    onWheel(event) {
      event.preventDefault();
      event.stopPropagation();
      this.destroy();
    }

    onKeyDown(event) {
      if (event.key.toLowerCase() === "m") {
        this.options.magnifier = !this.options.magnifier;
      }
    }

    destroy(restoreTool = true) {
      window.removeEventListener("mousemove", this.onMove, true);
      window.removeEventListener("click", this.onClick, true);
      window.removeEventListener("contextmenu", this.onContextMenu, true);
      window.removeEventListener("wheel", this.onWheel, true);
      window.removeEventListener("keydown", this.onKeyDown, true);
      if (this.frameId) cancelAnimationFrame(this.frameId);
      clearTimeout(this.toastTimer);
      document.documentElement.classList.remove("ccp-is-picking");
      if (this.root) this.root.remove();
      if (this.style) this.style.remove();
      if (picker === this) picker = null;
      if (restoreTool && toolWindow) toolWindow.restoreAfterPicker();
    }
  }

  function toolStyleText() {
    return `
      #crosshair-color-tool {
        position: fixed;
        left: 0;
        top: 0;
        z-index: 2147483646;
        display: grid;
        gap: 10px;
        width: 220px;
        padding: 10px;
        border: 1px solid rgba(255, 255, 255, 0.16);
        border-radius: 8px;
        color: #f8fafc;
        background: rgba(15, 23, 42, 0.94);
        box-shadow: 0 12px 32px rgba(0, 0, 0, 0.28);
        backdrop-filter: blur(8px);
        font: 13px/1.35 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      }

      #crosshair-color-tool[hidden] {
        display: none;
      }

      #crosshair-color-tool .cct-title,
      #crosshair-color-tool .cct-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }

      #crosshair-color-tool .cct-title {
        cursor: move;
        user-select: none;
      }

      #crosshair-color-tool .cct-title strong {
        font-size: 14px;
      }

      #crosshair-color-tool button {
        border: 0;
        border-radius: 8px;
        color: inherit;
        font: inherit;
        cursor: pointer;
      }

      #crosshair-color-tool .cct-close {
        width: 26px;
        height: 26px;
        background: rgba(255, 255, 255, 0.1);
      }

      #crosshair-color-tool .cct-start {
        min-height: 36px;
        color: #111827;
        font-weight: 800;
        background: #facc15;
      }

      #crosshair-color-tool .cct-start:disabled {
        cursor: wait;
        opacity: 0.68;
      }

      #crosshair-color-tool .cct-row {
        min-height: 30px;
        color: #d6deea;
      }

      #crosshair-color-tool input[type="checkbox"] {
        width: 18px;
        height: 18px;
        accent-color: #facc15;
      }

      #crosshair-color-tool input[type="range"] {
        width: 92px;
        accent-color: #facc15;
      }
    `;
  }

  function styleText() {
    return `
      html.ccp-is-picking, html.ccp-is-picking * {
        cursor: crosshair !important;
      }

      #crosshair-color-picker {
        position: fixed;
        inset: 0;
        z-index: 2147483647;
        pointer-events: none;
        font: 13px/1.35 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      }

      #crosshair-color-picker .ccp-line {
        position: fixed;
        background: rgba(255, 255, 255, 0.92);
        box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.75);
      }

      #crosshair-color-picker .ccp-line-x {
        left: 0;
        right: 0;
        top: 0;
        height: 1px;
      }

      #crosshair-color-picker .ccp-line-y {
        top: 0;
        bottom: 0;
        left: 0;
        width: 1px;
      }

      #crosshair-color-picker .ccp-lens {
        position: fixed;
        width: 144px;
        height: 144px;
        overflow: hidden;
        border: 2px solid #fff;
        border-radius: 50%;
        box-shadow: 0 12px 40px rgba(0, 0, 0, 0.32), 0 0 0 1px rgba(0, 0, 0, 0.38);
        image-rendering: pixelated;
      }

      #crosshair-color-picker .ccp-lens::before,
      #crosshair-color-picker .ccp-lens::after {
        content: "";
        position: absolute;
        background: rgba(255, 255, 255, 0.95);
        box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.65);
      }

      #crosshair-color-picker .ccp-lens::before {
        left: 50%;
        top: 0;
        width: 1px;
        height: 100%;
      }

      #crosshair-color-picker .ccp-lens::after {
        left: 0;
        top: 50%;
        width: 100%;
        height: 1px;
      }

      #crosshair-color-picker .ccp-lens span {
        position: absolute;
        left: 50%;
        top: 50%;
        width: 9px;
        height: 9px;
        border: 2px solid #fff;
        transform: translate(-50%, -50%);
        box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.75);
      }

      #crosshair-color-picker .ccp-panel {
        position: fixed;
        left: 0;
        top: 0;
        display: grid;
        grid-template-columns: 72px minmax(0, 1fr);
        gap: 4px 12px;
        width: min(360px, calc(100vw - 16px));
        padding: 12px;
        border: 1px solid rgba(255, 255, 255, 0.16);
        border-radius: 8px;
        color: #f8fafc;
        background: rgba(15, 23, 42, 0.92);
        box-shadow: 0 12px 32px rgba(0, 0, 0, 0.28);
        backdrop-filter: blur(8px);
      }

      #crosshair-color-picker .ccp-swatch {
        grid-row: 1 / span 4;
        width: 72px;
        height: 72px;
        border: 1px solid rgba(255, 255, 255, 0.68);
        border-radius: 50%;
      }

      #crosshair-color-picker .ccp-hex {
        width: fit-content;
        max-width: 100%;
        padding: 3px 8px;
        border-radius: 5px;
        font-size: 26px;
        letter-spacing: 0;
      }

      #crosshair-color-picker .ccp-kind {
        display: block;
        min-width: 0;
        overflow: hidden;
        color: #ffffff;
        font-size: 16px;
        font-weight: 800;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      #crosshair-color-picker small {
        display: block;
        min-width: 0;
        overflow: hidden;
        color: #d6deea;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      #crosshair-color-picker .ccp-toast {
        position: fixed;
        left: 50%;
        bottom: 28px;
        padding: 8px 12px;
        border-radius: 8px;
        color: #fff;
        background: rgba(17, 24, 39, 0.92);
        opacity: 0;
        transform: translate(-50%, 8px);
        transition: opacity 140ms ease, transform 140ms ease;
      }

      #crosshair-color-picker .ccp-toast-show {
        opacity: 1;
        transform: translate(-50%, 0);
      }
    `;
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (error) {
      // Try the older click-activation path below.
    }

    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.left = "-999px";
    textarea.style.top = "0";
    document.documentElement.append(textarea);
    textarea.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (error) {
      ok = false;
    }
    textarea.remove();
    return ok;
  }
}
