export type ErrorCorrectionLevel = 'L' | 'M' | 'Q' | 'H';

export interface QrExportOptions {
  text: string;
  printedSizeInches: number;
  layerName: string;
  errorCorrectionLevel: ErrorCorrectionLevel;
  quietZoneModules: number;
  outputFilename: string;
}

export interface QrSavedSettings {
  printedSizeInches: number;
  layerName: string;
  errorCorrectionLevel: ErrorCorrectionLevel;
  quietZoneModules: number;
  outputFilename: string;
}

export interface QrExportResult {
  success: boolean;
  message: string;
  dxfString?: string;
}
