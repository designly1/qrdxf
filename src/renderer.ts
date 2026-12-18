/**
 * This file will automatically be loaded by vite and run in the "renderer" context.
 * To learn more about the differences between the "main" and the "renderer" context in
 * Electron, visit:
 *
 * https://electronjs.org/docs/tutorial/process-model
 *
 * By default, Node.js integration in this file is disabled. When enabling Node.js integration
 * in a renderer process, please be aware of potential security implications. You can read
 * more about security risks here:
 *
 * https://electronjs.org/docs/tutorial/security
 *
 * To enable Node.js integration in this file, open up `main.ts` and enable the `nodeIntegration`
 * flag:
 *
 * ```
 *  // Create the browser window.
 *  mainWindow = new BrowserWindow({
 *    width: 800,
 *    height: 600,
 *    webPreferences: {
 *      nodeIntegration: true
 *    }
 *  });
 * ```
 */

import './index.css';
import QRCode from 'qrcode-generator';

type ErrorCorrectionLevel = 'L' | 'M' | 'Q' | 'H';

type QrSavedSettings = {
  printedSizeInches: number;
  layerName: string;
  errorCorrectionLevel: ErrorCorrectionLevel;
  quietZoneModules: number;
  outputFilename: string;
  annotative: boolean;
};

type QrExportOptions = {
  text: string;
  printedSizeInches: number;
  layerName: string;
  errorCorrectionLevel: ErrorCorrectionLevel;
  quietZoneModules: number;
  outputFilename: string;
  annotative: boolean;
};

type QrExportResult = {
  success: boolean;
  message: string;
};

declare global {
  interface Window {
    qrdxf: {
      exportDxf: (options: QrExportOptions) => Promise<QrExportResult>;
      loadSettings: () => Promise<QrSavedSettings>;
      saveSettings: (settings: QrSavedSettings) => Promise<{ success: boolean; message?: string }>;
    };
  }
}

const DEFAULT_SETTINGS: QrSavedSettings = {
  printedSizeInches: 6,
  layerName: 'QR-CODE',
  errorCorrectionLevel: 'M',
  quietZoneModules: 4,
  outputFilename: 'qrcode.dxf',
  annotative: false,
};

const statusEl = document.getElementById('status');
const formEl = document.getElementById('export-form') as HTMLFormElement | null;
const historyEl = document.getElementById('cmd-history');
const coordsEl = document.getElementById('coords');
const layerReadout = document.getElementById('readout-layer');
const modulesReadout = document.getElementById('readout-modules');
const sizeReadout = document.getElementById('readout-size');
const canvas = document.getElementById('model') as HTMLCanvasElement | null;
const viewport = document.getElementById('viewport');
const crosshair = document.getElementById('crosshair');

const commandHistory: string[] = ['Ready.'];
let gridOn = true;
let modelView = { originX: 0, originY: 0, scale: 1 };
let view = { centerX: 0, centerY: 0, scale: 1, fitted: false };
let lastPointer: { x: number; y: number } | null = null;
let panning = false;
let panLast = { x: 0, y: 0 };
let lastPreviewError = '';

function pushHistory(message: string) {
  if (!message) return;
  commandHistory.push(message);
  if (commandHistory.length > 3) {
    commandHistory.splice(0, commandHistory.length - 3);
  }
  if (historyEl) historyEl.textContent = commandHistory.join('\n');
}

function setStatus(message: string, isError = false) {
  if (!statusEl) return;
  statusEl.textContent = message;
  statusEl.classList.toggle('err', isError);
  pushHistory(message);
}

function parseNumber(value: string, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function fieldValue(id: string) {
  const element = document.getElementById(id) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null;
  return element ? element.value : '';
}

function currentOptions() {
  return {
    text: fieldValue('qr-text').trim(),
    printedSizeInches: parseNumber(fieldValue('printed-size'), DEFAULT_SETTINGS.printedSizeInches),
    layerName: fieldValue('layer-name').trim() || DEFAULT_SETTINGS.layerName,
    errorCorrectionLevel: (fieldValue('error-level') || DEFAULT_SETTINGS.errorCorrectionLevel) as ErrorCorrectionLevel,
    quietZoneModules: parseNumber(fieldValue('quiet-zone'), DEFAULT_SETTINGS.quietZoneModules),
    annotative: (document.getElementById('annotative') as HTMLInputElement | null)?.checked === true,
  };
}

function createPreviewMatrix(text: string, level: ErrorCorrectionLevel, quietZone: number) {
  const qr = QRCode(0, level);
  qr.addData(text);
  qr.make();
  const size = qr.getModuleCount();
  const count = size + quietZone * 2;
  const matrix: boolean[][] = Array.from({ length: count }, () => Array(count).fill(false));
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      matrix[row + quietZone][col + quietZone] = qr.isDark(row, col);
    }
  }
  return matrix;
}

function gridStepFor(scale: number, extent: number) {
  let step = 0.1;
  const steps = [0.1, 0.25, 0.5, 1, 2, 5, 10, 25, 50, 100, 250, 500];
  for (const candidate of steps) {
    if (candidate * scale >= 14) {
      step = candidate;
      break;
    }
    step = candidate;
  }
  while (extent / step > 80) step *= 2;
  return step;
}

function renderPreview() {
  if (!canvas || !viewport) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const cssW = viewport.clientWidth;
  const cssH = viewport.clientHeight;
  if (cssW < 2 || cssH < 2) return;

  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.floor(cssW * dpr);
  canvas.height = Math.floor(cssH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, cssW, cssH);

  const options = currentOptions();
  const printedSize = options.printedSizeInches > 0 ? options.printedSizeInches : DEFAULT_SETTINGS.printedSizeInches;
  const quietZone = options.quietZoneModules >= 0 ? Math.floor(options.quietZoneModules) : 0;

  if (!view.fitted) {
    const margin = 48;
    view.scale = Math.min(Math.max(20, cssW - margin * 2), Math.max(20, cssH - margin * 2)) / printedSize;
    view.centerX = printedSize / 2;
    view.centerY = printedSize / 2;
    view.fitted = true;
  }
  const scale = view.scale;
  const drawW = printedSize * scale;
  modelView = {
    originX: cssW / 2 - view.centerX * scale,
    originY: cssH / 2 + view.centerY * scale,
    scale,
  };

  if (gridOn) {
    const step = gridStepFor(scale, printedSize + 2);
    const min = -step;
    const max = printedSize + step;
    ctx.fillStyle = '#3a3a3a';
    for (let x = Math.ceil(min / step) * step; x <= max + step * 0.01; x += step) {
      for (let y = Math.ceil(min / step) * step; y <= max + step * 0.01; y += step) {
        const px = modelView.originX + x * scale;
        const py = modelView.originY - y * scale;
        if (px < -2 || py < -2 || px > cssW + 2 || py > cssH + 2) continue;
        ctx.fillRect(px, py, 1.5, 1.5);
      }
    }
  }

  let matrix: boolean[][] | null = null;
  if (options.text) {
    try {
      matrix = createPreviewMatrix(options.text, options.errorCorrectionLevel, quietZone);
      lastPreviewError = '';
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message !== lastPreviewError) {
        lastPreviewError = message;
        setStatus(message, true);
      }
    }
  }

  if (matrix) {
    const count = matrix.length;
    const moduleSize = printedSize / count;
    ctx.fillStyle = '#ffffff';
    for (let row = 0; row < count; row += 1) {
      for (let col = 0; col < count; col += 1) {
        if (!matrix[row][col]) continue;
        const x0 = modelView.originX + col * moduleSize * scale;
        const x1 = modelView.originX + (col + 1) * moduleSize * scale;
        const yTop = modelView.originY - (count - row) * moduleSize * scale;
        const yBot = modelView.originY - (count - row - 1) * moduleSize * scale;
        ctx.fillRect(x0, yTop, x1 - x0 + 0.35, yBot - yTop + 0.35);
      }
    }
  }

  ctx.strokeStyle = '#808080';
  ctx.lineWidth = 1;
  ctx.strokeRect(modelView.originX + 0.5, modelView.originY - drawW + 0.5, drawW, drawW);

  ctx.fillStyle = '#00ffff';
  ctx.font = '12px Consolas, "Courier New", monospace';
  ctx.fillText(`${printedSize.toFixed(4)}"`, modelView.originX, Math.min(cssH - 8, modelView.originY + 16));

  const ux = 28;
  const uy = cssH - 26;
  ctx.lineWidth = 1.25;
  ctx.strokeStyle = '#ff0000';
  ctx.beginPath();
  ctx.moveTo(ux, uy);
  ctx.lineTo(ux + 34, uy);
  ctx.stroke();
  ctx.fillStyle = '#ff0000';
  ctx.font = '11px "Segoe UI", Tahoma, sans-serif';
  ctx.fillText('X', ux + 38, uy + 4);
  ctx.strokeStyle = '#00ff00';
  ctx.beginPath();
  ctx.moveTo(ux, uy);
  ctx.lineTo(ux, uy - 34);
  ctx.stroke();
  ctx.fillStyle = '#00ff00';
  ctx.fillText('Y', ux - 3, uy - 40);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(ux - 2, uy - 2, 4, 4);

  if (layerReadout) layerReadout.textContent = options.layerName;
  if (sizeReadout) sizeReadout.textContent = `${printedSize.toFixed(2)} in`;
  if (modulesReadout) {
    modulesReadout.textContent = matrix ? `${matrix.length} x ${matrix.length}` : '';
  }
}

function placeCrosshair(x: number, y: number, width: number, height: number) {
  if (!crosshair) return;
  const gap = 8;
  const parts: Record<string, HTMLElement | null> = {
    hl: crosshair.querySelector('[data-part="hl"]'),
    hr: crosshair.querySelector('[data-part="hr"]'),
    vt: crosshair.querySelector('[data-part="vt"]'),
    vb: crosshair.querySelector('[data-part="vb"]'),
    box: crosshair.querySelector('[data-part="box"]'),
  };
  const hl = parts.hl;
  const hr = parts.hr;
  const vt = parts.vt;
  const vb = parts.vb;
  const box = parts.box;
  if (!hl || !hr || !vt || !vb || !box) return;
  hl.style.top = `${y}px`;
  hl.style.left = '0';
  hl.style.width = `${Math.max(0, x - gap)}px`;
  hr.style.top = `${y}px`;
  hr.style.left = `${x + gap}px`;
  hr.style.width = `${Math.max(0, width - x - gap)}px`;
  vt.style.left = `${x}px`;
  vt.style.top = '0';
  vt.style.height = `${Math.max(0, y - gap)}px`;
  vb.style.left = `${x}px`;
  vb.style.top = `${y + gap}px`;
  vb.style.height = `${Math.max(0, height - y - gap)}px`;
  box.style.left = `${x - 5}px`;
  box.style.top = `${y - 5}px`;
}

function pointerInViewport(event: MouseEvent | WheelEvent) {
  if (!viewport) return null;
  const rect = viewport.getBoundingClientRect();
  return {
    x: event.clientX - rect.left,
    y: event.clientY - rect.top,
    width: rect.width,
    height: rect.height,
  };
}

function writeCoords(x: number, y: number) {
  if (!coordsEl || modelView.scale === 0) return;
  const inchesX = (x - modelView.originX) / modelView.scale;
  const inchesY = (modelView.originY - y) / modelView.scale;
  coordsEl.textContent = `${inchesX.toFixed(4)}, ${inchesY.toFixed(4)}, 0.0000`;
}

function zoomAt(x: number, y: number, width: number, height: number, factor: number) {
  const worldX = (x - modelView.originX) / modelView.scale;
  const worldY = (modelView.originY - y) / modelView.scale;
  const next = Math.min(20000, Math.max(0.2, view.scale * factor));
  view.scale = next;
  view.centerX = worldX + (width / 2 - x) / next;
  view.centerY = worldY + (y - height / 2) / next;
  renderPreview();
  writeCoords(x, y);
}

function bindModelPointer() {
  if (!viewport) return;
  viewport.addEventListener('mousemove', (event) => {
    const point = pointerInViewport(event);
    if (!point) return;
    lastPointer = point;
    if (panning) {
      if (crosshair) crosshair.hidden = true;
      return;
    }
    if (crosshair) crosshair.hidden = false;
    placeCrosshair(point.x, point.y, point.width, point.height);
    writeCoords(point.x, point.y);
  });
  viewport.addEventListener('mouseleave', () => {
    lastPointer = null;
    if (!panning && crosshair) crosshair.hidden = true;
  });
  viewport.addEventListener('wheel', (event) => {
    event.preventDefault();
    const point = pointerInViewport(event);
    if (!point || !view.fitted) return;
    const raw = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaMode === 2 ? event.deltaY * point.height : event.deltaY;
    zoomAt(point.x, point.y, point.width, point.height, Math.exp(-raw * 0.002));
  }, { passive: false });
  viewport.addEventListener('mousedown', (event) => {
    if (event.button !== 1) return;
    event.preventDefault();
    panning = true;
    panLast = { x: event.clientX, y: event.clientY };
    viewport.classList.add('panning');
    if (crosshair) crosshair.hidden = true;
  });
  window.addEventListener('mousemove', (event) => {
    if (!panning || !view.fitted) return;
    const dx = event.clientX - panLast.x;
    const dy = event.clientY - panLast.y;
    panLast = { x: event.clientX, y: event.clientY };
    view.centerX -= dx / view.scale;
    view.centerY += dy / view.scale;
    renderPreview();
    const point = pointerInViewport(event);
    if (point) writeCoords(point.x, point.y);
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button !== 1 || !panning) return;
    panning = false;
    viewport.classList.remove('panning');
    const point = pointerInViewport(event);
    const inside = point && point.x >= 0 && point.y >= 0 && point.x <= point.width && point.y <= point.height;
    if (inside && point && crosshair) {
      lastPointer = point;
      crosshair.hidden = false;
      placeCrosshair(point.x, point.y, point.width, point.height);
      writeCoords(point.x, point.y);
    } else if (crosshair) {
      lastPointer = null;
      crosshair.hidden = true;
    }
  });
  viewport.addEventListener('auxclick', (event) => {
    if (event.button === 1) event.preventDefault();
  });
}

function bindGridToggle() {
  const button = document.getElementById('grid-toggle');
  if (!button) return;
  button.addEventListener('click', () => {
    gridOn = !gridOn;
    button.classList.toggle('on', gridOn);
    button.setAttribute('aria-pressed', gridOn ? 'true' : 'false');
    renderPreview();
  });
}

const PRIVACY_SEEN_KEY = 'qrdxf-privacy-seen';

function bindPrivacyModal() {
  const overlay = document.getElementById('privacy-modal');
  const openBtn = document.getElementById('privacy-open');
  const closeBtn = document.getElementById('privacy-close');
  const ackBtn = document.getElementById('privacy-ack');
  const dialog = overlay?.querySelector('.modal-dialog');

  if (!overlay || !openBtn || !closeBtn || !ackBtn || !dialog) return;

  let lastFocused: HTMLElement | null = null;

  const markSeen = () => {
    try {
      localStorage.setItem(PRIVACY_SEEN_KEY, '1');
    } catch {
      /* ignore quota / private mode */
    }
  };

  const close = () => {
    overlay.hidden = true;
    if (lastFocused && document.contains(lastFocused)) {
      lastFocused.focus();
    }
    lastFocused = null;
  };

  const open = () => {
    lastFocused = document.activeElement instanceof HTMLElement ? document.activeElement : openBtn;
    overlay.hidden = false;
    closeBtn.focus();
  };

  openBtn.addEventListener('click', () => open());
  closeBtn.addEventListener('click', () => {
    markSeen();
    close();
  });
  ackBtn.addEventListener('click', () => {
    markSeen();
    close();
  });

  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) {
      markSeen();
      close();
    }
  });

  window.addEventListener('keydown', (event) => {
    if (overlay.hidden) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      markSeen();
      close();
      return;
    }
    if (event.key !== 'Tab') return;
    const focusable = Array.from(
      dialog.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], textarea, input, select, [tabindex]:not([tabindex="-1"])',
      ),
    ).filter((el) => el.offsetParent !== null);
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  try {
    if (!localStorage.getItem(PRIVACY_SEEN_KEY)) {
      window.requestAnimationFrame(() => open());
    }
  } catch {
  /* show only via footer link if storage unavailable */
  }
}

async function initializeSettings() {
  const savedSettings = await window.qrdxf.loadSettings();
  const printedInput = document.getElementById('printed-size') as HTMLInputElement | null;
  const layerInput = document.getElementById('layer-name') as HTMLInputElement | null;
  const errorSelect = document.getElementById('error-level') as HTMLSelectElement | null;
  const quietInput = document.getElementById('quiet-zone') as HTMLInputElement | null;
  const filenameInput = document.getElementById('output-filename') as HTMLInputElement | null;
  const annotativeInput = document.getElementById('annotative') as HTMLInputElement | null;

  if (printedInput) printedInput.value = String(savedSettings.printedSizeInches);
  if (layerInput) layerInput.value = savedSettings.layerName;
  if (errorSelect) errorSelect.value = savedSettings.errorCorrectionLevel;
  if (quietInput) quietInput.value = String(savedSettings.quietZoneModules);
  if (filenameInput) filenameInput.value = savedSettings.outputFilename;
  if (annotativeInput) annotativeInput.checked = savedSettings.annotative === true;
}

async function saveCurrentSettings() {
  const printedInput = document.getElementById('printed-size') as HTMLInputElement | null;
  const layerInput = document.getElementById('layer-name') as HTMLInputElement | null;
  const errorSelect = document.getElementById('error-level') as HTMLSelectElement | null;
  const quietInput = document.getElementById('quiet-zone') as HTMLInputElement | null;
  const filenameInput = document.getElementById('output-filename') as HTMLInputElement | null;
  const annotativeInput = document.getElementById('annotative') as HTMLInputElement | null;

  if (!printedInput || !layerInput || !errorSelect || !quietInput || !filenameInput || !annotativeInput) {
    return;
  }

  await window.qrdxf.saveSettings({
    printedSizeInches: parseNumber(printedInput.value, DEFAULT_SETTINGS.printedSizeInches),
    layerName: layerInput.value.trim() || DEFAULT_SETTINGS.layerName,
    errorCorrectionLevel: errorSelect.value as ErrorCorrectionLevel,
    quietZoneModules: parseNumber(quietInput.value, DEFAULT_SETTINGS.quietZoneModules),
    outputFilename: filenameInput.value.trim() || DEFAULT_SETTINGS.outputFilename,
    annotative: annotativeInput.checked === true,
  });
}

if (formEl) {
  initializeSettings()
    .catch((error) => {
      console.error('Failed to load settings:', error);
    })
    .finally(() => {
      renderPreview();
    });

  bindModelPointer();
  bindGridToggle();
  bindPrivacyModal();

  const inputElements = Array.from(
    document.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input, select'),
  );

  inputElements.forEach((element) => {
    element.addEventListener('change', () => {
      saveCurrentSettings().catch((error) => {
        console.error('Failed to save settings:', error);
      });
    });
  });

  Array.from(document.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input, select, textarea')).forEach((element) => {
    element.addEventListener('input', () => {
      renderPreview();
    });
  });

  if (viewport && typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(() => {
      renderPreview();
    });
    observer.observe(viewport);
  }

  formEl.addEventListener('submit', async (event) => {
    event.preventDefault();

    const text = (document.getElementById('qr-text') as HTMLTextAreaElement).value.trim();
    const printedSizeInches = parseNumber((document.getElementById('printed-size') as HTMLInputElement).value, 1.5);
    const layerName = (document.getElementById('layer-name') as HTMLInputElement).value.trim() || 'QR-CODE';
    const errorCorrectionLevel = (document.getElementById('error-level') as HTMLSelectElement).value as ErrorCorrectionLevel;
    const quietZoneModules = parseNumber((document.getElementById('quiet-zone') as HTMLInputElement).value, 4);
    const outputFilename = (document.getElementById('output-filename') as HTMLInputElement).value.trim() || 'qrcode.dxf';
    const annotative = (document.getElementById('annotative') as HTMLInputElement).checked === true;

    if (!text) {
      setStatus('Please enter text or a URL before exporting.', true);
      return;
    }

    if (printedSizeInches <= 0) {
      setStatus('Printed size must be greater than zero.', true);
      return;
    }

    if (quietZoneModules < 0) {
      setStatus('Quiet zone must be zero or greater.', true);
      return;
    }

    if (!outputFilename.toLowerCase().endsWith('.dxf')) {
      setStatus('Output filename must end with .dxf', true);
      return;
    }

    setStatus('Generating DXF and opening save dialog...', false);

    try {
      const result = await window.qrdxf.exportDxf({
        text,
        printedSizeInches,
        layerName,
        errorCorrectionLevel,
        quietZoneModules,
        outputFilename,
        annotative,
      });

      setStatus(result.message, !result.success);
      if (result.success) {
        saveCurrentSettings().catch((error) => {
          console.error('Failed to save settings after export:', error);
        });
      }
    } catch (error) {
      setStatus(`Unexpected error: ${error instanceof Error ? error.message : String(error)}`, true);
    }
  });
}
