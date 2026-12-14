# Re:ZERO Lost in Memories English desktop

The current source builds v1.06 (internal version 1.0.6). Keep v1.0 installed until you have verified your saves.

## Automatic fixes in v1.06

**HD movie updates.** If you have older HD movies, choose **Update** at home or **Later** to keep playing. To update later, open **Settings → Additional Options → Update HD movies**. Desktop also has **Game → Update HD movie pack**. The current movies stay installed until the replacement passes verification. Future movie updates use the signed feed and require your choice before downloading.

After the home screen appears, the app checks GitHub for a signed list of viewer and English files. It downloads only changed files. The check sends no saves or game progress. GitHub receives a normal web request, including your IP address.

When a signed update is ready, choose **Restart to apply** to reload the game and return to the home screen without closing the app. Choose **Wait until later** to keep playing and apply the update next time you open the app. If the new viewer fails to reach home, close and reopen once more to restore the previous viewer. Offline play still works. The displayed version stays at v1.06 for these fixes. Native changes still require a new installer.

## Play and migrate

Launch the Windows installer or the unpacked EXE. On first launch choose one source.

* **Download original assets** fetches both Japanese v1.2 volumes from Kumiko7. Allow 7.1 GB free. Cancel and retry to resume a partial download.
* **Choose local archive** accepts the original `rezelos.7z.001` beside `rezelos.7z.002`, or the exact Android `Rezelos-v1.2-Full.zip` used for this build. A separately repacked ZIP has a different hash. Extract it yourself and use the folder option.
* **Copy from existing game folder** accepts an old PC game root, its viewer directory or public directory. It copies the Japanese files and any HD pack into the displayed game data folder, verifies them and leaves the original folder intact. A matching folder beside the executable gets a shortcut.

You can play offline after installation. Choose **Game → HD movie pack** or **Settings → Additional Options → HD movie pack** to download the optional 1.56 GB pack from hd-v2, select the released HD ZIP or copy a folder with movie-hd. Allow 3.4 GB free for the download and extraction. Save and restart after installing HD. Use F11 for fullscreen. Keep the profile when updating.

Since v1.03, choose **Exit Game** below **Hide UI** on the home screen, then confirm to close the app. **Cancel** leaves the game open. In a browser, close the tab manually if the browser prevents it from closing itself.

### Where v1.06 stores data

New installations stream the 55,526 Japanese assets into `japanese-v1.2.zip`. The desktop and Android readers share a ZIP64 format. JSON uses Deflate. Media stays seekable at its original byte offsets within each entry. The optional movies and their index stay in `hd-v1/movie-hd/`. The app includes the initial English files.

Existing loose installations launch immediately. **File → Convert installed assets** works offline and needs about 4 GB free. Your original files stay in place until you choose to convert them. After the new pack passes verification, the app switches to it and automatically removes matching loose base files. Older versions require loose assets. Keep your own backup if you plan to downgrade. If cleanup was interrupted, restart and use **File → Finish cleanup**.

* A new **Windows installation for the current user** puts downloads, temporary extraction files and installed packs in `ReZERO LIM Data` beside the EXE. Choosing a folder on another drive keeps those files on that drive. The uninstaller leaves that folder in place.
* **Updates keep the previous location.** All-users installations, unpacked builds, Mac and Linux use the per-user profile by default. **File → Show Game Data** opens the active folder. **File → Show Saves and Settings** opens the profile, which stays in place.
* To change drives, choose **File → Move Game Data**, then choose the parent folder for a new `ReZERO LIM Data` folder. Review the paths before confirming. You need free space for a copy of the packs. The app verifies the copies before switching, retains partial downloads and removes the verified originals. Existing destination folders are never overwritten. Future downloads use the new location.
* Moving loose files converts the base at the destination in the same operation. HD movies move separately. If you cancel before the switch, the source stays playable. After a forced shutdown, choose a new empty destination or move the incomplete destination aside.
* For a v1.0 browser installation, export your saves first. From setup choose **File → Move Game Data → Move and convert a v1.0 browser installation**. Select the old PC folder and then the destination parent. This removes verified original game files after success. **Copy from existing game folder** keeps the old installation playable.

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

Run **Windows installer and data move** to check a fresh per-user install, upgrade from v1.01, in-place reinstall, relocation and launch on disposable Windows runners.

The manual desktop workflow produces NSIS x64 on Windows, AppImage x64 on Linux and separate Intel and Apple Silicon DMGs. It uses lockfiles, a fixed Node version and named runner generations. The build is repeatable but timestamps and runner updates can change hashes. The workflow only uploads temporary Actions artifacts. On Linux make the AppImage executable and test FUSE and Chromium sandbox support on the target distribution. Keep Chromium sandboxing enabled.

For a public release, arrange Windows Authenticode signing and replace Mac ad hoc signing with a Developer ID identity, hardened runtime, notarization and stapling. Include the native helper in signing checks. Test downloaded artifacts on clean machines. See [Electron signing](https://www.electronjs.org/docs/latest/tutorial/code-signing). No signing credentials belong in this checkout.

## Architecture and maintenance

* The main process owns native dialogs, downloads, extraction, window state and menus. The preload exposes separate installer and game operations. The renderer uses a sandbox, context isolation, no Node integration and a [private standard protocol](https://www.electronjs.org/docs/latest/api/protocol) at `lim://game/`. Keep that origin, the product name and the profile location stable across updates. The viewer needs runtime JS generation for PixiJS. The installer has a stricter policy. Navigation, popups and device permissions are denied.
* The protocol serves packaged HTML, JS, CSS, English JSON and only inventoried game paths. It checks the external Cubism JS hash on access. Byte ranges support WebM, MP4 and Ogg seeking. There is no listening server. The browser and Android launchers remain available.
* The signed `asset-packs.json` contains download locations, archive sizes, SHA-256 hashes and the HD file list. Keep the bundled Japanese inventory and legacy full ZIP inventory intact. Version each new HD archive separately. The storage directory retains its original name across updates.

* Downloads stay in the active game data folder under downloads until successful installation. Only pinned whole archives reach 7-Zip. Folder import copies only inventoried paths. Installation checks entry sizes and SHA-256 while writing, reopens the index and publishes the completed pack by same-volume rename. Retry clears incomplete staging. To repair damaged files, exit fully, move the affected ZIP or HD directory aside and reinstall. Leave the rest of the profile alone.
* Test in disposable profiles under .release. The smoke test writes autosaves and changes settings. Use the packaged executable path and a profile directory name. A fresh profile tests setup and cancellation if the volumes exist. For game checks, install assets into a disposable profile by launching the EXE with an absolute `--user-data-dir` under .release. Set BROWSER_PATH to a Playwright-compatible Chromium for the optional browser migration test.

```sh
node desktop/smoke.mjs ".release/desktop/win-unpacked/ReZERO Lost in Memories English.exe" desktop-clean
node desktop/smoke.mjs ".release/desktop/win-unpacked/ReZERO Lost in Memories English.exe" desktop-test
```

For release QA test a full fresh download, local folders, Android full ZIP, interrupted setup, cold offline starts, language switching, real saves and route unlocks, Live2D, voice and movie audio, subtitles, both movie qualities, fullscreen and updates on each supported OS.

## Play the published packages in Actions

In Actions select **Desktop gameplay v1.01** and run on main. Choose all targets or one runner. By default each job downloads a published package and checks its pinned SHA-256. Select **rebuild** to package and test the chosen ref instead. Each job downloads about 4.65 GB of original assets and HD movies. Only a successful rebuild uploads its tested package for 14 days. Original assets and HD movies stay on the temporary runner. Update the filenames, hashes and tag together when changing releases.

Playwright launches the packaged executable with a disposable profile, default graphics on Mac and SwiftShader on Linux. It clicks through the real download UI, acknowledges the HD completion dialog automatically and restarts the app. Check the job log for home and prologue audio peaks, WebM and MP4 seeks, the second prologue choice and English backlog, autosave reload and Electron fullscreen state. Rebuilds must also cancel and confirm Exit Game and finish with exit code zero.

With **rebuild** enabled, **all** tests Linux, Apple Silicon and native Intel. The hosted Intel VM lacks WebGL, so its job builds the x64 DMG, checks the app and extractor architectures, runs the extractor, launches the game and installs both packs. Linux and Apple Silicon also run the prologue. On Ubuntu the test uses the bundled sandbox helper when the runner denies user namespaces.

For published v1.01, **all** covers Linux and Apple Silicon. Its Intel DMG contains an ARM64 extractor. Explicit macos-15-intel runs of v1.01 require WebGL and use folder import. Keep the native tool check in prepare.cjs.

Players should choose the DMG for their CPU. Rosetta is optional for developers who want an extra x64 gameplay test on Apple Silicon. Select macos-15-rosetta explicitly. To test the same Rosetta-tested DMG on native Intel hardware, run **Verify tested Mac DMG on Intel** with the numeric ID of the gameplay run on main. It checks the app and extractor architectures and installs both packs through the packaged app. It can run without WebGL and does not test gameplay.

These tests use a copy from the mounted DMG on macOS and the extracted AppImage under Xvfb on Linux. They do not cover Finder quarantine and Gatekeeper, FUSE mounting, hardware graphics or speaker output. Test those on physical desktops before claiming native integration coverage.
