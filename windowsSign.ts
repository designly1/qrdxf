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