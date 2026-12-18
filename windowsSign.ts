import { copyFile } from 'node:fs/promises';
import path from 'node:path';
import type { WindowsSignOptions } from '@electron/packager';

/**
 * Azure Artifact Signing via signtool /dlib (see signing/README.md).
 * Env vars are injected via Infisical when running `npm run make` (see signing/README.md).
 */
export const windowsSign: WindowsSignOptions = {
  ...(process.env.SIGNTOOL_PATH ? { signToolPath: process.env.SIGNTOOL_PATH } : {}),
  signWithParams: `/v /debug /dlib ${process.env.AZURE_CODE_SIGNING_DLIB} /dmdf ${process.env.AZURE_METADATA_JSON}`,
  timestampServer: 'http://timestamp.acs.microsoft.com',
  hashes: ['sha256'],
};

export function isArtifactSigningConfigured(): boolean {
  return Boolean(
    process.env.AZURE_METADATA_JSON &&
      process.env.AZURE_CODE_SIGNING_DLIB &&
      process.env.SIGNTOOL_PATH,
  );
}

function quoteWinPath(filePath: string): string {
  return filePath.includes(' ') ? `"${filePath}"` : filePath;
}

/** Squirrel invokes vendor signtool.exe; avoid the SEA shim blocked by Smart App Control. */
export function squirrelAzureSignParams(): string {
  return [
    '/v',
    '/debug',
    '/fd',
    'sha256',
    '/tr',
    'http://timestamp.acs.microsoft.com',
    '/td',
    'sha256',
    '/dlib',
    quoteWinPath(process.env.AZURE_CODE_SIGNING_DLIB!),
    '/dmdf',
    quoteWinPath(process.env.AZURE_METADATA_JSON!),
  ].join(' ');
}

export async function installVendorSdkSigntool(): Promise<void> {
  const signToolPath = process.env.SIGNTOOL_PATH;
  if (!signToolPath) {
    return;
  }
  const vendorDir = path.join(__dirname, 'node_modules', 'electron-winstaller', 'vendor');
  for (const name of ['signtool.exe', 'signtool-original.exe'] as const) {
    await copyFile(signToolPath, path.join(vendorDir, name));
  }
}