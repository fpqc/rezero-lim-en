# Re:ZERO Lost in Memories in English

An English localization and offline story viewer based on [Kumiko7/rezelos-port v1.2](https://github.com/Kumiko7/rezelos-port/releases/tag/v1.2). This distribution includes English text and captions, the viewer and Android build sources. The Japanese runtime and optional HD movies are separate downloads.

## Downloads

[Download v1.04](https://github.com/fpqc/rezero-lim-en/releases/tag/v1.04) for desktop and Android. Install over the previous version to keep your saves. Desktop packages include Electron and run without a separate browser or server.

| Device | Download |
| --- | --- |
| Windows x64 | [Windows installer](https://github.com/fpqc/rezero-lim-en/releases/download/v1.04/ReZERO-LIM-v1.04-win-x64.exe) |
| macOS on Apple Silicon | [arm64 DMG](https://github.com/fpqc/rezero-lim-en/releases/download/v1.04/ReZERO-LIM-v1.04-mac-arm64.dmg) |
| macOS on Intel | [x64 DMG](https://github.com/fpqc/rezero-lim-en/releases/download/v1.04/ReZERO-LIM-v1.04-mac-x64.dmg) |
| Linux x86_64 | [AppImage](https://github.com/fpqc/rezero-lim-en/releases/download/v1.04/ReZERO-LIM-v1.04-linux-x86_64.AppImage) |
| Android 9 or later | [Android APK](https://github.com/fpqc/rezero-lim-en/releases/download/v1.04/ReZERO-LIM-Archive.apk) |

Run the installer on Windows. On macOS drag the app into Applications. On Linux make the AppImage executable. On Android install the APK without uninstalling the previous app.

Windows builds are unsigned. Mac builds lack Developer ID signing and notarization. Check the SHA-256 checksums before installation. The Intel DMG includes the native x64 extractor. Neither v1.04 Mac build was play-tested. Please [report Mac issues](https://github.com/fpqc/rezero-lim-en/issues) with your Mac model and macOS version.

**Linux** requires Chromium sandbox support. An AppImage can fail to launch on systems that restrict unprivileged user namespaces. Keep sandboxing enabled.

Choose **Download original assets** on first launch. Allow 7.1 GB free for the 3.05 GB Japanese download and extraction. Already have the PC files? Choose **Copy from existing game folder** on desktop, or select [rezelos.7z.001](https://github.com/Kumiko7/rezelos-port/releases/download/v1.2/rezelos.7z.001) with [rezelos.7z.002](https://github.com/Kumiko7/rezelos-port/releases/download/v1.2/rezelos.7z.002) beside it. For the optional 1.60 GB [HD movies](https://github.com/fpqc/rezero-lim-en/releases/tag/hd-v1), use Settings → Additional Options → HD movie pack. Once installed, play offline.

### New in v1.04

- **Automatic fixes.** After you reach the home screen, the app checks GitHub for signed viewer and English updates. It downloads changed files in the background. Fully exit and reopen the game to apply them. If the new viewer fails to reach home, close and reopen again to restore the previous viewer. You can still play offline.
- **Smoother sound loops.** The crowd on Chapter 1’s market street and other looping effects now repeat without the pause caused by restarting playback. The original audio files are unchanged.

Install v1.04 once to enable these updates. The browser viewer and older packages cannot receive them. Native changes still require a new package.

### Game data and updates

New Windows installations for the current user store game data beside the EXE. Updates keep your current location. On desktop **File → Move Game Data** moves the base pack and HD movies separately. Saves and settings stay in your profile.

Existing loose installations can play immediately. To convert offline allow 4 GB free and choose **File → Convert installed assets** or **Settings → Additional Options → Game data → Convert installed assets** on Android. Conversion and moves of loose installations automatically remove verified originals after success. Back them up first if you plan to downgrade.

### Moving from the v1.0 browser viewer

Keep the old game and browser profile. In the desktop app choose **Game → Get browser export page**, save it in the old viewer/dist directory, then open /export-saves.html at the same address and port as your old game. Download the backup and use **Game → Import saves**. See the [desktop guide](desktop/README.md) for detailed steps, recovery and builds. The [Android guide](android/README.md) covers phone installation and storage.

## Build from source

For Electron follow the [desktop build](desktop/README.md). For the legacy browser viewer and Android asset preparation, build from source as follows. Use Python 3.10+, Node 20+, npm and 7-Zip. From the extracted repository root run

```sh
python -X utf8 localization/tools/restore.py
npm ci --prefix viewer
python -X utf8 localization/tools/localize.py build
node viewer/serve.mjs
```

The restore script verifies and extracts both Japanese volumes. To reuse downloads put both files in `.release/` first. For Android also extract the HD ZIP into viewer/public/ before running the [Android build](android/README.md). See [localization setup](localization/SETUP.md) for details.

The original game and footage belong to their respective rights holders. This is an unofficial fan project.
