# qrdxf

Desktop app for exporting **QR codes as DXF** (vector geometry for CAD, CNC, and laser workflows). Built with Electron.

## Releases

**[All releases](https://github.com/designly1/qrdxf/releases)** — download the latest Windows installer from the [Releases](https://github.com/designly1/qrdxf/releases/latest) page.

| Version | Windows | Scan | Notes |
|--------|---------|------|--------|
| [v1.1.0](https://github.com/designly1/qrdxf/releases/tag/v1.1.0) | [qrdxf-1.1.0.Setup.exe](https://github.com/designly1/qrdxf/releases/download/v1.1.0/qrdxf-1.1.0.Setup.exe) | [![MetaDefender scan of qrdxf-1.1.0.Setup.exe](https://api.metadefender.com/v4/hash/bb2e5c788f1521f0b5b0beeb740da43258d73123fb15065514f8d2519d0163e5/badge?size=small&type=svg)](https://metadefender.opswat.com/results#/hash/bb2e5c788f1521f0b5b0beeb740da43258d73123fb15065514f8d2519d0163e5) | CAD-style editor; annotative hatches; Authenticode-signed |
| [v1.0.0](https://github.com/designly1/qrdxf/releases/tag/v1.0.0) | [qrdxf-1.0.0.Setup.exe](https://github.com/designly1/qrdxf/releases/download/v1.0.0/qrdxf-1.0.0.Setup.exe) | | Squirrel installer; Authenticode-signed |

### Install (Windows)

1. Download **qrdxf-1.1.0.Setup.exe** from [Releases](https://github.com/designly1/qrdxf/releases/latest).
2. Run the installer. Windows may show SmartScreen until the publisher builds reputation; the build is signed (not “Unknown publisher”).
3. Launch **qrdxf** from the Start menu.

macOS and Linux packages are not published on Releases yet.

## User guide

Enter text or a URL, set the size and layer, then export a DXF for CAD, CNC, or laser work.

![qrdxf with a QR code in model space](docs/screenshots/editor.png)

1. **Text** — Type the text or URL. The model updates as you type.
2. **Geometry** — **Printed size** is the finished width and height in inches, including the quiet zone. **Quiet zone** is the blank margin in modules (4 is the usual minimum).
3. **Layer** — Name of the DXF layer. **Error correction** is L, M, Q, or H; higher levels add modules and survive more damage. **Annotative** writes AutoCAD annotative hatches so the code can follow annotation scale.
4. **Output** — The filename must end in `.dxf`. **Export DXF** opens a save dialog. Size, layer, error correction, quiet zone, filename, and Annotative are remembered. The text is not.

Model space is in inches. **GRID** toggles the dotted grid. The status bar shows the cursor (X, Y, Z), the layer color, the layer name, the module count, and the printed size. The command line reports results and errors.

![Export refused when the text field is empty](docs/screenshots/export-error.png)

Export is refused when the text is empty, the printed size is not greater than zero, the quiet zone is negative, or the filename does not end in `.dxf`. A successful save prints the file path on the command line.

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

## Support

If you found this app useful, please support its continued maintenance and development.

**[Buy me a coffee (PayPal)](https://www.paypal.com/donate/?hosted_button_id=AVANCJC658FE2)**

The app also shows this link at the bottom of the window.

## License

MIT — see [package.json](package.json).