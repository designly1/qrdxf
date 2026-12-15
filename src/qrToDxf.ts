import QRCode from 'qrcode-generator';
import {
  DxfWriter,
  point2d,
  Units,
  HatchBoundaryPaths,
  HatchPolylineBoundary,
  vertex,
  pattern,
  HatchPredefinedPatterns,
} from '@tarikjabiri/dxf';
import { ErrorCorrectionLevel, QrExportOptions, QrExportResult } from './types';

const QR_MODULE_MARGIN = 4;

const ANNOTATIVE_XDATA = [
  '1001',
  'AcadAnnotative',
  '1000',
  'AnnotativeData',
  '1002',
  '{',
  '1070',
  '1',
  '1070',
  '1',
  '1002',
  '}',
];

function markHatchesAnnotative(dxfString: string): string {
  const newline = dxfString.includes('\r\n') ? '\r\n' : '\n';
  const lines = dxfString.split(/\r?\n/);
  const out: string[] = [];
  let section = '';
  let inHatch = false;

  for (let i = 0; i < lines.length; i += 2) {
    const code = lines[i];
    const value = i + 1 < lines.length ? lines[i + 1] : undefined;

    if (code === '0') {
      if (inHatch) {
        out.push(...ANNOTATIVE_XDATA);
        inHatch = false;
      }
      if (value === 'ENDSEC') {
        section = '';
      } else if (section === 'ENTITIES' && value === 'HATCH') {
        inHatch = true;
      }
    } else if (code === '2' && i >= 2 && lines[i - 2] === '0' && lines[i - 1] === 'SECTION') {
      section = value ?? '';
    }

    out.push(code);
    if (value !== undefined) {
      out.push(value);
    }
  }

  return out.join(newline);
}

function createQrMatrix(text: string, errorCorrectionLevel: ErrorCorrectionLevel): boolean[][] {
  const typeNumber = 0; // automatic type selection
  const qr = QRCode(typeNumber, errorCorrectionLevel);
  qr.addData(text);
  qr.make();

  const size = qr.getModuleCount();
  const matrix: boolean[][] = [];

  for (let row = 0; row < size; row += 1) {
    const rowData: boolean[] = [];
    for (let col = 0; col < size; col += 1) {
      rowData.push(qr.isDark(row, col));
    }
    matrix.push(rowData);
  }

  return matrix;
}

function addQuietZone(matrix: boolean[][], quietZone: number): boolean[][] {
  if (quietZone <= 0) {
    return matrix;
  }

  const originalSize = matrix.length;
  const newSize = originalSize + quietZone * 2;
  const padded: boolean[][] = Array.from({ length: newSize }, () => Array(newSize).fill(false));

  for (let row = 0; row < originalSize; row += 1) {
    for (let col = 0; col < originalSize; col += 1) {
      padded[row + quietZone][col + quietZone] = matrix[row][col];
    }
  }

  return padded;
}

export function generateDxfFromText(
  text: string,
  options: QrExportOptions,
): QrExportResult {
  const trimmed = text.trim();
  if (!trimmed) {
    return { success: false, message: 'Text or URL cannot be empty.' };
  }

  if (!(options.printedSizeInches > 0)) {
    return { success: false, message: 'Printed QR size must be greater than zero.' };
  }

  if (!(options.quietZoneModules >= 0)) {
    return { success: false, message: 'Quiet zone must be zero or greater.' };
  }

  const matrix = createQrMatrix(trimmed, options.errorCorrectionLevel);
  const matrixWithQuietZone = addQuietZone(matrix, options.quietZoneModules);
  const moduleCount = matrixWithQuietZone.length;
  const moduleSize = options.printedSizeInches / moduleCount;

  const dxf = new DxfWriter();
  dxf.setUnits(Units.Inches);
  dxf.addLayer(options.layerName, 7, 'Continuous');
  dxf.setCurrentLayerName(options.layerName);
  if (options.annotative) {
    dxf.tables.addAppId('AcadAnnotative');
  }

  for (let row = 0; row < moduleCount; row += 1) {
    for (let col = 0; col < moduleCount; col += 1) {
      if (!matrixWithQuietZone[row][col]) {
        continue;
      }

      const left = col * moduleSize;
      const top = (moduleCount - row) * moduleSize;
      const right = left + moduleSize;
      const bottom = top - moduleSize;

      const boundary = new HatchBoundaryPaths();
      const polyline = new HatchPolylineBoundary();
      polyline.add(vertex(left, bottom));
      polyline.add(vertex(right, bottom));
      polyline.add(vertex(right, top));
      polyline.add(vertex(left, top));
      boundary.addPolylineBoundary(polyline);

      dxf.addHatch(
        boundary,
        pattern({ name: HatchPredefinedPatterns.SOLID }),
        { layerName: options.layerName },
      );
    }
  }

  const dxfString = options.annotative
    ? markHatchesAnnotative(dxf.stringify())
    : dxf.stringify();

  return {
    success: true,
    message: 'DXF generated successfully.',
    dxfString,
  };
}
