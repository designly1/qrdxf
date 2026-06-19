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

type ErrorCorrectionLevel = 'L' | 'M' | 'Q' | 'H';

type QrSavedSettings = {
  printedSizeInches: number;
  layerName: string;
  errorCorrectionLevel: ErrorCorrectionLevel;
  quietZoneModules: number;
  outputFilename: string;
};

type QrExportOptions = {
  text: string;
  printedSizeInches: number;
  layerName: string;
  errorCorrectionLevel: ErrorCorrectionLevel;
  quietZoneModules: number;
  outputFilename: string;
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
};

const statusEl = document.getElementById('status');
const formEl = document.getElementById('export-form') as HTMLFormElement | null;

function setStatus(message: string, isError = false) {
  if (!statusEl) return;
  statusEl.textContent = message;
  statusEl.style.color = isError ? 'var(--danger)' : 'var(--success)';
}

function parseNumber(value: string, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

async function initializeSettings() {
  const savedSettings = await window.qrdxf.loadSettings();
  const printedInput = document.getElementById('printed-size') as HTMLInputElement | null;
  const layerInput = document.getElementById('layer-name') as HTMLInputElement | null;
  const errorSelect = document.getElementById('error-level') as HTMLSelectElement | null;
  const quietInput = document.getElementById('quiet-zone') as HTMLInputElement | null;
  const filenameInput = document.getElementById('output-filename') as HTMLInputElement | null;

  if (printedInput) printedInput.value = String(savedSettings.printedSizeInches);
  if (layerInput) layerInput.value = savedSettings.layerName;
  if (errorSelect) errorSelect.value = savedSettings.errorCorrectionLevel;
  if (quietInput) quietInput.value = String(savedSettings.quietZoneModules);
  if (filenameInput) filenameInput.value = savedSettings.outputFilename;
}

async function saveCurrentSettings() {
  const printedInput = document.getElementById('printed-size') as HTMLInputElement | null;
  const layerInput = document.getElementById('layer-name') as HTMLInputElement | null;
  const errorSelect = document.getElementById('error-level') as HTMLSelectElement | null;
  const quietInput = document.getElementById('quiet-zone') as HTMLInputElement | null;
  const filenameInput = document.getElementById('output-filename') as HTMLInputElement | null;

  if (!printedInput || !layerInput || !errorSelect || !quietInput || !filenameInput) {
    return;
  }

  await window.qrdxf.saveSettings({
    printedSizeInches: parseNumber(printedInput.value, DEFAULT_SETTINGS.printedSizeInches),
    layerName: layerInput.value.trim() || DEFAULT_SETTINGS.layerName,
    errorCorrectionLevel: errorSelect.value as ErrorCorrectionLevel,
    quietZoneModules: parseNumber(quietInput.value, DEFAULT_SETTINGS.quietZoneModules),
    outputFilename: filenameInput.value.trim() || DEFAULT_SETTINGS.outputFilename,
  });
}

if (formEl) {
  initializeSettings().catch((error) => {
    console.error('Failed to load settings:', error);
  });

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

  formEl.addEventListener('submit', async (event) => {
    event.preventDefault();

    const text = (document.getElementById('qr-text') as HTMLTextAreaElement).value.trim();
    const printedSizeInches = parseNumber((document.getElementById('printed-size') as HTMLInputElement).value, 1.5);
    const layerName = (document.getElementById('layer-name') as HTMLInputElement).value.trim() || 'QR-CODE';
    const errorCorrectionLevel = (document.getElementById('error-level') as HTMLSelectElement).value as ErrorCorrectionLevel;
    const quietZoneModules = parseNumber((document.getElementById('quiet-zone') as HTMLInputElement).value, 4);
    const outputFilename = (document.getElementById('output-filename') as HTMLInputElement).value.trim() || 'qrcode.dxf';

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
