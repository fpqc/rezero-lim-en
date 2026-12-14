# Re:ZERO Lost in Memories in English

An English localization and offline story viewer based on [Kumiko7/rezelos-port v1.2](https://github.com/Kumiko7/rezelos-port/releases/tag/v1.2). This distribution includes English text and captions, the viewer and Android build sources. The Japanese runtime and optional HD movies are separate downloads.

## Downloads

[Download v1.06](https://github.com/fpqc/rezero-lim-en/releases/tag/v1.06) for desktop and Android. Install over the previous version to keep your saves. Desktop packages include Electron and run without a separate browser or server.

| Device | Download |
| --- | --- |
| Windows x64 | [Windows installer](https://github.com/fpqc/rezero-lim-en/releases/download/v1.06/ReZERO-LIM-v1.06-win-x64.exe) |
| macOS on Apple Silicon | [arm64 DMG](https://github.com/fpqc/rezero-lim-en/releases/download/v1.06/ReZERO-LIM-v1.06-mac-arm64.dmg) |
| macOS on Intel | [x64 DMG](https://github.com/fpqc/rezero-lim-en/releases/download/v1.06/ReZERO-LIM-v1.06-mac-x64.dmg) |
| Linux x86_64 | [AppImage](https://github.com/fpqc/rezero-lim-en/releases/download/v1.06/ReZERO-LIM-v1.06-linux-x86_64.AppImage) |
| Android 9 or later | [Android APK](https://github.com/fpqc/rezero-lim-en/releases/download/v1.06/ReZERO-LIM-Archive.apk) |

Run the installer on Windows. On macOS drag the app into Applications. On Linux make the AppImage executable. On Android install the APK without uninstalling the previous app.

Windows builds are unsigned. Mac builds lack Developer ID signing and notarization. Check the SHA-256 checksums before installation. The Intel DMG includes the native x64 extractor. Neither v1.06 Mac build was play-tested. Please [report Mac issues](https://github.com/fpqc/rezero-lim-en/issues) with your Mac model and macOS version.

**Linux** requires Chromium sandbox support. An AppImage can fail to launch on systems that restrict unprivileged user namespaces. Keep sandboxing enabled.

Choose **Download original assets** on first launch. Allow 7.1 GB free for the 3.05 GB Japanese download and extraction. Already have the PC files? Choose **Copy from existing game folder** on desktop, or select [rezelos.7z.001](https://github.com/Kumiko7/rezelos-port/releases/download/v1.2/rezelos.7z.001) with [rezelos.7z.002](https://github.com/Kumiko7/rezelos-port/releases/download/v1.2/rezelos.7z.002) beside it. For the optional 1.56 GB [HD movies](https://github.com/fpqc/rezero-lim-en/releases/tag/hd-v2), use Settings → Additional Options → HD movie pack. Once installed, play offline.

### New in v1.06

When a signed update is ready, choose **Restart to apply** to reload the game and return to the home screen without closing the app. Choose **Wait until later** to keep playing and apply the update next time you open the app.

English ellipses now line up with periods in all three game fonts. Japanese punctuation is unchanged.

**HD movie updates.** If you have older HD movies, choose **Update** at home or **Later** to keep playing. To update later, open **Settings → Additional Options → Update HD movies**. Desktop also has **Game → Update HD movie pack**. The current movies stay installed until the replacement passes verification. Future movie updates use the signed feed and require your choice before downloading.

[HD v2](https://github.com/fpqc/rezero-lim-en/releases/tag/hd-v2) corrects scene boundaries and subtitle timing. The optional download is 1.56 GB. Versions before v1.05 use HD v1.

The app checks GitHub for signed viewer, English and pack updates after reaching home. Offline play still works. No saves or progress are sent. GitHub receives a normal web request including your IP address. Native code changes still require an installer.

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

We dedicate our own changes and fixes to the public domain under CC0. Other projects can reuse them freely. See [licensing and upstream rights](LICENSE.md).
