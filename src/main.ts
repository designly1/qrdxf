import { app, BrowserWindow, ipcMain, dialog, shell } from 'electron';
import fs from 'node:fs/promises';
import path from 'node:path';
import started from 'electron-squirrel-startup';
import { generateDxfFromText } from './qrToDxf';
import type { QrExportOptions, QrExportResult, QrSavedSettings } from './types';

// Handle creating/removing shortcuts on Windows when installing/uninstalling.
if (started) {
  app.quit();
}

function resolveAppIcon(): string {
  const file =
    process.platform === 'win32'
      ? 'icon.ico'
      : process.platform === 'darwin'
        ? 'icon.icns'
        : 'icon.png';
  if (app.isPackaged) {
    return path.join(process.resourcesPath, file);
  }
  return path.join(app.getAppPath(), 'assets', file);
}

const createWindow = () => {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 1120,
    height: 760,
    minWidth: 880,
    minHeight: 620,
    backgroundColor: '#000000',
    autoHideMenuBar: true,
    icon: resolveAppIcon(),
    title: 'qrdxf QR to DXF - By Jay Simons',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http:') || url.startsWith('https:')) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  // and load the index.html of the app.
  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
    // Only open DevTools in development mode.
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(
      path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`),
    );
  }
};

const settingsFilePath = path.join(app.getPath('userData'), 'settings.json');

const DEFAULT_SETTINGS: QrSavedSettings = {
  printedSizeInches: 6,
  layerName: 'QR-CODE',
  errorCorrectionLevel: 'M',
  quietZoneModules: 4,
  outputFilename: 'qrcode.dxf',
  annotative: false,
};

async function loadSavedSettings(): Promise<QrSavedSettings> {
  try {
    const raw = await fs.readFile(settingsFilePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<QrSavedSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      annotative: parsed.annotative === true,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

async function saveSettings(settings: QrSavedSettings): Promise<{ success: boolean; message?: string }> {
  try {
    await fs.writeFile(settingsFilePath, JSON.stringify(settings, null, 2), 'utf8');
    return { success: true };
  } catch (error) {
    return {
      success: false,
      message: `Failed to save settings: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

ipcMain.handle('qrdxf-load-settings', async () => {
  return loadSavedSettings();
});

ipcMain.handle('qrdxf-save-settings', async (_event, settings: QrSavedSettings) => {
  return saveSettings(settings);
});

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.on('ready', createWindow);

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  // On OS X it's common to re-create a window in the app when the
  // dock icon is clicked and there are no other windows open.
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

ipcMain.handle('qrdxf-export-dxf', async (_event, options: QrExportOptions) => {
  if (!options || typeof options !== 'object') {
    return { success: false, message: 'Invalid export options.' } as QrExportResult;
  }

  const defaultFilename = options.outputFilename?.trim() || 'qrcode.dxf';
  const { canceled, filePath } = await dialog.showSaveDialog({
    title: 'Save QR DXF',
    defaultPath: defaultFilename.endsWith('.dxf') ? defaultFilename : `${defaultFilename}.dxf`,
    filters: [{ name: 'DXF File', extensions: ['dxf'] }],
    properties: ['createDirectory', 'showOverwriteConfirmation'],
  });

  if (canceled || !filePath) {
    return { success: false, message: 'Save operation was canceled.' };
  }

  if (!filePath.toLowerCase().endsWith('.dxf')) {
    return { success: false, message: 'Filename must end with .dxf' };
  }

  const result = generateDxfFromText(options.text, options);
  if (!result.success || !result.dxfString) {
    return result;
  }

  try {
    await fs.writeFile(filePath, result.dxfString, 'utf8');
    return { success: true, message: `Saved DXF to ${filePath}` };
  } catch (error) {
    return {
      success: false,
      message: `Failed to write file: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
});

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and import them here.
