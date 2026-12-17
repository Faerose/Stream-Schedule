# Stream Schedule
Windows desktop app (Electron) for designing a weekly stream schedule and exporting it as PNG.

- Choose font, size and color (global default, or override per day)
- Upload a background for the whole canvas and one for each day
- Drag days to move them, drag corner handles to resize
- Export PNG (File dialog)

## Run / build
    npm install
    npm start          # run
    npm run dist       # builds dist/Stream Schedule Setup 1.0.0.exe (NSIS installer)
The GitHub Actions workflow builds the installer on Windows automatically.

## Releases and auto-update
Installed copies check GitHub Releases on launch and offer to restart into the new version.
To ship an update: bump `version` in package.json, commit, then
    git tag v1.0.2 && git push origin main v1.0.2
The tag build publishes the installer and `latest.yml` to a GitHub Release.
