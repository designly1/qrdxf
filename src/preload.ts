import { contextBridge, ipcRenderer } from 'electron';
import type { QrExportOptions, QrExportResult, QrSavedSettings } from './types';

contextBridge.exposeInMainWorld('qrdxf', {
  exportDxf: async (options: QrExportOptions): Promise<QrExportResult> => {
    return ipcRenderer.invoke('qrdxf-export-dxf', options);
  },
  loadSettings: async (): Promise<QrSavedSettings> => {
    return ipcRenderer.invoke('qrdxf-load-settings');
  },
  saveSettings: async (settings: QrSavedSettings): Promise<{ success: boolean; message?: string }> => {
    return ipcRenderer.invoke('qrdxf-save-settings', settings);
  },
});
