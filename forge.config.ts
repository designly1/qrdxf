import type { ForgeConfig } from '@electron-forge/shared-types';
import { MakerSquirrel } from '@electron-forge/maker-squirrel';
import { MakerZIP } from '@electron-forge/maker-zip';
import { MakerDeb } from '@electron-forge/maker-deb';
import { MakerRpm } from '@electron-forge/maker-rpm';
import { VitePlugin } from '@electron-forge/plugin-vite';
import path from 'node:path';
import { scanReleaseArtifacts } from './metadefenderScan';
import {
  installVendorSdkSigntool,
  isArtifactSigningConfigured,
  squirrelAzureSignParams,
  windowsSign,
} from './windowsSign';

const artifactSigning = isArtifactSigningConfigured();

const iconBase = path.join(__dirname, 'assets', 'icon');

const config: ForgeConfig = {
  outDir: process.env.FORGE_OUT_DIR ?? '.pack-out',
  packagerConfig: {
    asar: true,
    icon: iconBase,
    extraResource: [
      path.join(__dirname, 'assets', 'icon.ico'),
      path.join(__dirname, 'assets', 'icon.icns'),
      path.join(__dirname, 'assets', 'icon.png'),
    ],
    ...(artifactSigning ? { windowsSign } : {}),
  },
  rebuildConfig: {},
  makers: [
    new MakerSquirrel({
      setupIcon: path.join(__dirname, 'assets', 'icon.ico'),
      ...(artifactSigning
        ? {
            signWithParams: squirrelAzureSignParams(),
          }
        : {}),
    }),
    new MakerZIP({}, ['darwin']),
    new MakerRpm({}),
    new MakerDeb({
      options: {
        icon: path.join(__dirname, 'assets', 'icon.png'),
      },
    }),
  ],
  plugins: [
    new VitePlugin({
      // `build` can specify multiple entry builds, which can be Main process, Preload scripts, Worker process, etc.
      // If you are familiar with Vite configuration, it will look really familiar.
      build: [
        {
          // `entry` is just an alias for `build.lib.entry` in the corresponding file of `config`.
          entry: 'src/main.ts',
          config: 'vite.main.config.ts',
          target: 'main',
        },
        {
          entry: 'src/preload.ts',
          config: 'vite.preload.config.ts',
          target: 'preload',
        },
      ],
      renderer: [
        {
          name: 'main_window',
          config: 'vite.renderer.config.ts',
        },
      ],
    }),
  ],
  hooks: {
    preMake: async () => {
      if (artifactSigning) {
        await installVendorSdkSigntool();
      }
    },
    postMake: async (_config, results) => {
      await scanReleaseArtifacts(results.flatMap((result) => result.artifacts));
    },
  },
};

export default config;
