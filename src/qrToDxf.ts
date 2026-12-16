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
const QR_BLOCK_NAME = 'QRCODE';

type DxfPair = { code: string; value: string };

/**
 * Annotative hatches disappear in AutoCAD: the scale copy is what gets drawn,
 * and a solid hatch's copy has nothing to fill. One annotative block insert
 * keeps the solid hatches as ordinary geometry and scales the whole code.
 */
function makeQrBlockAnnotative(dxfString: string): string {
  const newline = dxfString.includes('\r\n') ? '\r\n' : '\n';
  const lines = dxfString.split(/\r?\n/);
  const trailingNewline = lines.length > 0 && lines[lines.length - 1] === '';
  if (trailingNewline) {
    lines.pop();
  }

  const pairs: DxfPair[] = [];
  for (let i = 0; i < lines.length; i += 2) {
    pairs.push({ code: lines[i] ?? '', value: lines[i + 1] ?? '' });
  }

  const insert = findNamedRecord(pairs, 'ENTITIES', 'INSERT', QR_BLOCK_NAME);
  const blockRecord = findNamedRecord(pairs, 'TABLES', 'BLOCK_RECORD', QR_BLOCK_NAME);
  if (!insert || !blockRecord || insert.subclass < 0) {
    return dxfString;
  }

  let nextHandle = maxHandle(pairs) + 1;
  const alloc = () => (nextHandle++).toString(16).toUpperCase();
  const scaleListHandle = alloc();
  const scaleHandle = alloc();
  const variableDictHandle = alloc();
  const cannoscaleHandle = alloc();
  const xdict = alloc();
  const manager = alloc();
  const scales = alloc();
  const context = alloc();

  const handseed = nextHandle.toString(16).toUpperCase();
  const inserts: { at: number; pairs: DxfPair[] }[] = [
    {
      at: insert.subclass,
      pairs: [
        { code: '102', value: '{ACAD_XDICTIONARY' },
        { code: '360', value: xdict },
        { code: '102', value: '}' },
      ],
    },
    { at: insert.end, pairs: annotativeXData() },
    { at: blockRecord.end, pairs: annotativeXData() },
  ];
  inserts.sort((a, b) => b.at - a.at);
  for (const insert of inserts) {
    pairs.splice(insert.at, 0, ...insert.pairs);
  }

  setHandseed(pairs, handseed);
  insertBlockRefClass(pairs);

  const root = findRootDictionary(pairs);
  if (root) {
    pairs.splice(root.end, 0,
      { code: '3', value: 'ACAD_SCALELIST' },
      { code: '350', value: scaleListHandle },
      { code: '3', value: 'AcDbVariableDictionary' },
      { code: '350', value: variableDictHandle },
    );
    const objects = annotativeObjects({
      rootHandle: root.handle,
      scaleListHandle,
      scaleHandle,
      variableDictHandle,
      cannoscaleHandle,
      insertHandle: insert.handle,
      xdict,
      manager,
      scales,
      context,
    });
    const objectsEnd = findSectionEnd(pairs, 'OBJECTS');
    if (objectsEnd >= 0) {
      pairs.splice(objectsEnd, 0, ...objects);
    }
  }

  const out: string[] = [];
  for (const pair of pairs) {
    out.push(pair.code, pair.value);
  }
  return out.join(newline) + (trailingNewline ? newline : '');
}

interface NamedRecord {
  handle: string;
  end: number;
  subclass: number;
}

function findNamedRecord(
  pairs: DxfPair[],
  sectionName: string,
  type: string,
  name: string,
): NamedRecord | null {
  let section = '';

  for (let i = 0; i < pairs.length; i += 1) {
    const pair = pairs[i];
    if (pair.code === '0' && pair.value === 'SECTION' && pairs[i + 1]?.code === '2') {
      section = pairs[i + 1].value;
      continue;
    }
    if (pair.code === '0' && pair.value === 'ENDSEC') {
      section = '';
      continue;
    }
    if (section !== sectionName || pair.code !== '0' || pair.value !== type) {
      continue;
    }

    let end = i + 1;
    let handle = '';
    let subclass = -1;
    let found = false;
    while (end < pairs.length && pairs[end].code !== '0') {
      if (pairs[end].code === '5' && !handle) {
        handle = pairs[end].value.trim();
      }
      if (pairs[end].code === '100' && pairs[end].value === 'AcDbBlockReference') {
        subclass = end;
      }
      if (pairs[end].code === '2' && pairs[end].value.trim() === name) {
        found = true;
      }
      end += 1;
    }
    if (found) {
      return { handle, end, subclass };
    }
  }

  return null;
}

function annotativeXData(): DxfPair[] {
  return [
    { code: '1001', value: 'AcadAnnotative' },
    { code: '1000', value: 'AnnotativeData' },
    { code: '1002', value: '{' },
    { code: '1070', value: '1' },
    { code: '1070', value: '1' },
    { code: '1002', value: '}' },
  ];
}

function maxHandle(pairs: DxfPair[]): number {
  let max = 0;
  for (const pair of pairs) {
    if (pair.code !== '5') {
      continue;
    }
    const value = Number.parseInt(pair.value.trim(), 16);
    if (Number.isFinite(value) && value > max) {
      max = value;
    }
  }
  return max;
}

function setHandseed(pairs: DxfPair[], handseed: string): void {
  for (let i = 0; i < pairs.length - 1; i += 1) {
    if (pairs[i].code === '9' && pairs[i].value === '$HANDSEED' && pairs[i + 1].code === '5') {
      pairs[i + 1].value = handseed;
      return;
    }
  }
}

function findSectionEnd(pairs: DxfPair[], name: string): number {
  let section = '';
  for (let i = 0; i < pairs.length; i += 1) {
    if (pairs[i].code === '0' && pairs[i].value === 'SECTION' && pairs[i + 1]?.code === '2') {
      section = pairs[i + 1].value;
      continue;
    }
    if (pairs[i].code === '0' && pairs[i].value === 'ENDSEC') {
      if (section === name) {
        return i;
      }
      section = '';
    }
  }
  return -1;
}

function insertBlockRefClass(pairs: DxfPair[]): void {
  const end = findSectionEnd(pairs, 'CLASSES');
  if (end < 0) {
    return;
  }
  pairs.splice(end, 0,
    { code: '0', value: 'CLASS' },
    { code: '1', value: 'ACDB_BLKREFOBJECTCONTEXTDATA_CLASS' },
    { code: '2', value: 'AcDbBlkRefObjectContextData' },
    { code: '3', value: 'ObjectDBX Classes' },
    { code: '90', value: '1153' },
    { code: '91', value: '1' },
    { code: '280', value: '0' },
    { code: '281', value: '0' },
  );
}

function findRootDictionary(pairs: DxfPair[]): { handle: string; end: number } | null {
  let section = '';
  for (let i = 0; i < pairs.length; i += 1) {
    if (pairs[i].code === '0' && pairs[i].value === 'SECTION' && pairs[i + 1]?.code === '2') {
      section = pairs[i + 1].value;
      continue;
    }
    if (pairs[i].code === '0' && pairs[i].value === 'ENDSEC') {
      section = '';
      continue;
    }
    if (section !== 'OBJECTS' || pairs[i].code !== '0' || pairs[i].value !== 'DICTIONARY') {
      continue;
    }
    let end = i + 1;
    let handle = '';
    let owner = '';
    while (end < pairs.length && pairs[end].code !== '0') {
      if (pairs[end].code === '5' && !handle) {
        handle = pairs[end].value.trim();
      }
      if (pairs[end].code === '330' && !owner) {
        owner = pairs[end].value.trim();
      }
      end += 1;
    }
    if (owner === '0' && handle) {
      return { handle, end };
    }
  }
  return null;
}

function dictionary(
  handle: string,
  owner: string,
  hardOwner: boolean,
  entries: Array<{ name: string; handle: string; hard: boolean }>,
): DxfPair[] {
  const pairs: DxfPair[] = [
    { code: '0', value: 'DICTIONARY' },
    { code: '5', value: handle },
    { code: '102', value: '{ACAD_REACTORS' },
    { code: '330', value: owner },
    { code: '102', value: '}' },
    { code: '330', value: owner },
    { code: '100', value: 'AcDbDictionary' },
    { code: '280', value: hardOwner ? '1' : '0' },
    { code: '281', value: '1' },
  ];
  for (const entry of entries) {
    pairs.push(
      { code: '3', value: entry.name },
      { code: entry.hard ? '360' : '350', value: entry.handle },
    );
  }
  return pairs;
}

function annotativeObjects(args: {
  rootHandle: string;
  scaleListHandle: string;
  scaleHandle: string;
  variableDictHandle: string;
  cannoscaleHandle: string;
  insertHandle: string;
  xdict: string;
  manager: string;
  scales: string;
  context: string;
}): DxfPair[] {
  const pairs: DxfPair[] = [
    ...dictionary(args.scaleListHandle, args.rootHandle, false, [
      { name: 'A0', handle: args.scaleHandle, hard: false },
    ]),
    { code: '0', value: 'SCALE' },
    { code: '5', value: args.scaleHandle },
    { code: '102', value: '{ACAD_REACTORS' },
    { code: '330', value: args.scaleListHandle },
    { code: '102', value: '}' },
    { code: '330', value: args.scaleListHandle },
    { code: '100', value: 'AcDbScale' },
    { code: '70', value: '0' },
    { code: '300', value: '1:1' },
    { code: '140', value: '1.0' },
    { code: '141', value: '1.0' },
    { code: '290', value: '0' },
    ...dictionary(args.variableDictHandle, args.rootHandle, false, [
      { name: 'CANNOSCALE', handle: args.cannoscaleHandle, hard: false },
    ]),
    { code: '0', value: 'DICTIONARYVAR' },
    { code: '5', value: args.cannoscaleHandle },
    { code: '102', value: '{ACAD_REACTORS' },
    { code: '330', value: args.variableDictHandle },
    { code: '102', value: '}' },
    { code: '330', value: args.variableDictHandle },
    { code: '100', value: 'DictionaryVariables' },
    { code: '280', value: '0' },
    { code: '1', value: '1:1' },
  ];

  pairs.push(
    ...dictionary(args.xdict, args.insertHandle, true, [
      { name: 'AcDbContextDataManager', handle: args.manager, hard: true },
    ]),
    ...dictionary(args.manager, args.xdict, true, [
      { name: 'ACDB_ANNOTATIONSCALES', handle: args.scales, hard: true },
    ]),
    ...dictionary(args.scales, args.manager, true, [
      { name: '*A1', handle: args.context, hard: true },
    ]),
    { code: '0', value: 'ACDB_BLKREFOBJECTCONTEXTDATA_CLASS' },
    { code: '5', value: args.context },
    { code: '102', value: '{ACAD_REACTORS' },
    { code: '330', value: args.scales },
    { code: '102', value: '}' },
    { code: '330', value: args.scales },
    { code: '100', value: 'AcDbObjectContextData' },
    { code: '70', value: '4' },
    { code: '290', value: '1' },
    { code: '100', value: 'AcDbAnnotScaleObjectContextData' },
    { code: '340', value: args.scaleHandle },
    { code: '50', value: '0.0' },
    { code: '10', value: '0.0' },
    { code: '20', value: '0.0' },
    { code: '30', value: '0.0' },
    { code: '41', value: '1.0' },
    { code: '42', value: '1.0' },
    { code: '43', value: '1.0' },
  );

  return pairs;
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
  const annotative = options.annotative === true;
  const block = annotative ? dxf.addBlock(QR_BLOCK_NAME) : null;
  if (annotative) {
    dxf.tables.addAppId('AcadAnnotative');
  }
  const destination = block ?? dxf;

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

      destination.addHatch(
        boundary,
        pattern({ name: HatchPredefinedPatterns.SOLID }),
        { layerName: options.layerName },
      );
    }
  }

  if (block) {
    dxf.addInsert(QR_BLOCK_NAME, { x: 0, y: 0, z: 0 }, { layerName: options.layerName });
  }

  const dxfString = annotative
    ? makeQrBlockAnnotative(dxf.stringify())
    : dxf.stringify();

  return {
    success: true,
    message: 'DXF generated successfully.',
    dxfString,
  };
}
