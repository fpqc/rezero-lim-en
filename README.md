# Re:ZERO Lost in Memories in English

An English localization and offline story viewer based on [Kumiko7/rezelos-port v1.2](https://github.com/Kumiko7/rezelos-port/releases/tag/v1.2). This distribution includes English text and captions, the viewer and Android build sources. The Japanese runtime and optional HD movies are separate downloads.

## Downloads

> [!WARNING]
> **Intel Macs** — Automatic setup and archive extraction are broken in the v1.01 Intel Mac build. We’re working on a fix. If you already have the extracted files, use **Copy from existing game folder**. Apple Silicon Macs are unaffected.

Download [Android v1.02](https://github.com/fpqc/rezero-lim-en/releases/tag/v1.02) or [desktop v1.01](https://github.com/fpqc/rezero-lim-en/releases/tag/v1.01). Desktop packages include the viewer and Electron. You do not need a browser or a separate server to play.

| Device | Package |
| --- | --- |
| Windows x64 | Run the EXE installer |
| macOS on Apple Silicon | Open the arm64 DMG and drag the app into Applications |
| macOS on Intel | Use the x64 DMG with already extracted game files. See the workaround below. |
| Linux x64 | Make the AppImage executable and run it on a system with AppImage support |
| Android 9 or later | Install [ReZERO-LIM-Archive.apk](https://github.com/fpqc/rezero-lim-en/releases/download/v1.02/ReZERO-LIM-Archive.apk) over your previous installation to keep saves |

Windows builds are unsigned. Mac builds lack Developer ID signing and notarization. Your OS may warn or block launch. Check the SHA-256 checksums before installation.

**Intel Mac workaround** — Use **Copy from existing game folder** with an extracted PC game folder containing `viewer/public` or select `public` itself. For HD, import a folder containing the extracted `movie-hd` directory. Apple Silicon users can use automatic setup.

**Linux** requires Chromium sandbox support. An AppImage can fail to launch on systems that restrict unprivileged user namespaces. Keep sandboxing enabled.

Choose **Download original assets** on first launch. Allow 7.1 GB free for the 3.05 GB Japanese download and extraction. Already have the PC files? Choose **Copy from existing game folder** on desktop, or select [rezelos.7z.001](https://github.com/Kumiko7/rezelos-port/releases/download/v1.2/rezelos.7z.001) with [rezelos.7z.002](https://github.com/Kumiko7/rezelos-port/releases/download/v1.2/rezelos.7z.002) beside it. For the optional 1.60 GB [HD movies](https://github.com/fpqc/rezero-lim-en/releases/tag/hd-v1), use Settings → Additional Options → HD movie pack. Once installed, play offline.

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
