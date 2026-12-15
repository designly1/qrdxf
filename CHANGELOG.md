# Changelog

## [1.1.0] - 2026-12-15

### Added

- CAD-style editor with a ribbon, live model preview, crosshair, and command line.
- Optional annotative hatches (`AcadAnnotative`) so exported QR geometry can scale with AutoCAD annotation scale.
- Application icons for the window and Windows, macOS, and Linux packages.

### Changed

- Windows signing secrets are injected with Infisical (`npm run package` / `make` / `publish`) instead of a local dotenv file.
- Package scripts use npm.

## [1.0.0] - 2026-12-15

- First release: export QR codes as DXF, with a signed Windows installer.
