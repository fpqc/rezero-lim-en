# Re:ZERO Lost in Memories English v1.01 desktop

Internal version 1.0.1. Keep v1.0 installed until you have verified your saves.

## Play and migrate

Launch the Windows installer or the unpacked EXE. On first launch choose one source.

* **Download original assets** fetches both Japanese v1.2 volumes from Kumiko7. Allow 7.1 GB free. Cancel and retry to resume a partial download.
* **Choose local archive** accepts the original `rezelos.7z.001` beside `rezelos.7z.002`, or the exact Android `Rezelos-v1.2-Full.zip` used for this build. A separately repacked ZIP has a different hash. Extract it yourself and use the folder option.
* **Copy from existing game folder** accepts an old PC game root, its viewer directory or public directory. It copies the Japanese files and any HD pack into the app profile, verifies them and leaves the original folder intact. A matching folder beside the executable gets a shortcut.

You can play offline after installation. Choose **Game → HD movie pack** or **Settings → Additional Options → HD movie pack** to download the optional 1.60 GB pack from hd-v1, select the released HD ZIP or copy a folder with movie-hd. Allow 3.4 GB free for the download and extraction. Save and restart after installing HD. Use F11 for fullscreen. **Game → Show game data** reveals the profile. Keep the profile when updating.

### Bring saves from v1.0

1. In the desktop app after setup choose **Game → Get browser export page**. Save `export-saves.html` inside the old PC game's `viewer/dist/`.
2. Launch the old game normally in the browser profile where your saves appear. Keep the same scheme, host and port. Change only the path to `/export-saves.html`, for example http://127.0.0.1:5180/export-saves.html. Opening the HTML directly from disk cannot see the browser saves.
3. Check the slot count and download the JSON backup. In Electron choose **Game → Import saves**. Import replaces slots, progress, settings and language and reloads the game. The app writes a dated before-import backup in the profile first. Use only your own trusted backups.
4. Load a slot to check it. Use **Game → Export saves** for later transfers. Browser data stays in place.

## Build from the repository root

Use Node 24.22.3 with npm on PATH and a native host matching the target architecture. Install dependencies locally. For repeatable builds set npm_config_cache, ELECTRON_CACHE and ELECTRON_BUILDER_CACHE to absolute paths under .release as in the workflow.

```sh
npm ci --prefix viewer
npm ci --prefix desktop
npm run build --prefix viewer
npm test --prefix desktop
npm run start --prefix desktop
npm run pack --prefix desktop
```

The Vite build uses the committed English packs and captions. No asset restore, Android SDK, Python, system 7-Zip or signing keys are required for desktop packaging. Rebuild the viewer after source changes. The desktop preparation script rasterizes the Android vector icon and stages only the host extractor and license. Build on each host with the corresponding Node architecture. Cross-compiling on a different architecture will select the wrong extractor.

The manual desktop workflow produces NSIS x64 on Windows, AppImage x64 on Linux and separate Intel and Apple Silicon DMGs. It uses lockfiles, a fixed Node version and named runner generations. The build is repeatable but timestamps and runner updates can change hashes. The workflow only uploads temporary Actions artifacts. On Linux make the AppImage executable and test FUSE and Chromium sandbox support on the target distribution. Keep Chromium sandboxing enabled.

For a public release, arrange Windows Authenticode signing and replace Mac ad hoc signing with a Developer ID identity, hardened runtime, notarization and stapling. Include the native helper in signing checks. Test downloaded artifacts on clean machines. See [Electron signing](https://www.electronjs.org/docs/latest/tutorial/code-signing). No signing credentials belong in this checkout.

## Architecture and maintenance

* The main process owns native dialogs, downloads, extraction, window state and menus. The preload exposes separate installer and game operations. The renderer uses a sandbox, context isolation, no Node integration and a [private standard protocol](https://www.electronjs.org/docs/latest/api/protocol) at `lim://game/`. Keep that origin, the product name and the profile location stable across updates. The viewer needs runtime JS generation for PixiJS. The installer has a stricter policy. Navigation, popups and device permissions are denied.
* The protocol serves packaged HTML, JS, CSS, English JSON and only inventoried game paths. It checks the external Cubism JS hash on access. Byte ranges support WebM, MP4 and Ogg seeking. There is no listening server. The browser and Android launchers remain available.
* The two compressed inventories are Android pack.py output, containing sizes, paths and SHA-256 hashes only. When intentionally updating assets, regenerate trusted Android inventories, review changes to archive lengths and hashes in assets.cjs, then run the following from the root. Do not change the pinned v1.2 data or reuse hd-v1 for changed media.

```sh
node -e "const fs=require('fs');for(const p of ['base','hd'])fs.writeFileSync('desktop/inventory/'+p+'.tsv.gz',require('zlib').gzipSync(fs.readFileSync('.release/android/'+p+'.tsv'),{level:9}))"
```

* Downloads stay in profile/packs/downloads until successful installation. Only pinned whole archives reach 7-Zip. Folder import copies only inventoried paths. Files are verified in staging and complete groups are renamed into packs/japanese-v1.2 and packs/hd-v1. Cancelled staging is cleared on the next installation. Cold start checks index files for speed. To repair missing or damaged files, exit fully, move the affected pack directory aside and reinstall. Leave the rest of the profile alone.
* Test in disposable profiles under .release. The smoke test writes autosaves and changes settings. Use the packaged executable path and a profile directory name. A fresh profile tests setup and cancellation if the volumes exist. For game checks, install assets into a disposable profile by launching the EXE with an absolute `--user-data-dir` under .release. Set BROWSER_PATH to a Playwright-compatible Chromium for the optional browser migration test.

```sh
node desktop/smoke.mjs ".release/desktop/win-unpacked/ReZERO Lost in Memories English.exe" desktop-clean
node desktop/smoke.mjs ".release/desktop/win-unpacked/ReZERO Lost in Memories English.exe" desktop-test
```

For release QA test a full fresh download, local folders, Android full ZIP, interrupted setup, cold offline starts, language switching, real saves and route unlocks, Live2D, voice and movie audio, subtitles, both movie qualities, fullscreen and updates on each supported OS.
