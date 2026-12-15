# qrdxf

Desktop app for exporting **QR codes as DXF** (vector geometry for CAD, CNC, and laser workflows). Built with Electron.

## Releases

**[All releases](https://github.com/designly1/qrdxf/releases)** — download the latest Windows installer from the [Releases](https://github.com/designly1/qrdxf/releases/latest) page.

| Version | Windows | Notes |
|--------|---------|--------|
| [v1.1.0](https://github.com/designly1/qrdxf/releases/tag/v1.1.0) | [qrdxf-1.1.0.Setup.exe](https://github.com/designly1/qrdxf/releases/download/v1.1.0/qrdxf-1.1.0.Setup.exe) | CAD-style editor; annotative hatches; Authenticode-signed |
| [v1.0.0](https://github.com/designly1/qrdxf/releases/tag/v1.0.0) | [qrdxf-1.0.0.Setup.exe](https://github.com/designly1/qrdxf/releases/download/v1.0.0/qrdxf-1.0.0.Setup.exe) | Squirrel installer; Authenticode-signed |

### Install (Windows)

1. Download **qrdxf-1.1.0.Setup.exe** from [Releases](https://github.com/designly1/qrdxf/releases/latest).
2. Run the installer. Windows may show SmartScreen until the publisher builds reputation; the build is signed (not “Unknown publisher”).
3. Launch **qrdxf** from the Start menu.

macOS and Linux packages are not published on Releases yet.

## Development

Requirements: **Node.js 22.14+** (see `.nvmrc`), npm.

```bash
npm install
npm start
```

```bash
npm run package
npm run make
```

## License

MIT — see [package.json](package.json).