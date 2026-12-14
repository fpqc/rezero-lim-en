# Re:ZERO LIM Archive for Android

This build uses the existing PixiJS player inside Android System WebView. The
APK includes the engine, English text and supplemental captions. Japanese
runtime data and optional HD media stay outside the APK. No PC server, ADB
connection, sign-in or shared storage permission is needed to play.

## Automatic fixes in v1.06

**HD movie updates.** If you have older HD movies, choose **Update** at home or **Later** to keep playing. To update later, open **Settings → Additional Options → Update HD movies**. Desktop also has **Game → Update HD movie pack**. The current movies stay installed until the replacement passes verification. Future movie updates use the signed feed and require your choice before downloading.

After the home screen appears, the app checks GitHub for a signed list of viewer and English files. It downloads only changed files. The check sends no saves or game progress. GitHub receives a normal web request, including your IP address.

When a signed update is ready, choose **Restart to apply** to reload the game and return to the home screen without closing the app. Choose **Wait until later** to keep playing and apply the update next time you open the app. If the new viewer fails to reach home, close and reopen once more to restore the previous viewer. Offline play still works. The displayed version stays at v1.06 for these fixes. Native changes still require a new installer.

## First launch

Extract only `ReZERO-LIM-Archive.apk` from the full ZIP or use the standalone APK.
Open **Re:ZERO Archive** on the launcher and choose one source.

Use **Settings → General → Text language → 日本語** to switch to the original text.
Choose **設定 → 基本 → テキスト言語 → English** to switch back. During a story,
the game saves your place and returns home. Movie subtitles have their own setting.

Since v1.03, tap **Exit Game** below **Hide UI** on the home screen.
Confirm to close the game and remove its task from Recents, or tap **Cancel** to stay.

- **Download original assets** retrieves the two pinned Japanese v1.2 volumes
  from the upstream GitHub release. Use Wi-Fi. The transfer is 3.05 GB. Allow
  7.1 GB free during setup and about 3.53 GB once packed. Retry resumes a
  partial transfer if the host supports it. Both SHA-256 checks must pass.
- **Choose local archive** opens Android's file picker. Select the intact
  `Rezelos-v1.2-Full.zip` (5.13 GB). It includes the Japanese runtime and all
  153 HD movie clips with their cue index. Allow at least 5.7 GB free beyond
  the archive. For a copy stored on the phone, plan for 11 GB free before
  transferring it. Use a filesystem capable of files larger than 4 GB.

Leave the app open during setup. The installer checks each asset against the
APK's inventory, then publishes complete packs in private storage. After a
successful offline install, choose **Keep archive** for troubleshooting or
**Delete archive** to remove the selected file from its original location.
Back and dismissal keep it. A read-only provider can refuse deletion.
Never send the signing directory.

Since v1.03, new installs write the Japanese assets directly into
`japanese-v1.2.zip`. HD movies stay in a separate `movie-hd/` folder.
An update can play the older loose files immediately. To convert offline,
allow 4 GB free and open **Settings → Additional Options → Game data →
Convert installed assets**. Your original files stay in place until you
choose to convert them. The app verifies the pack, switches to it and
automatically removes matching loose originals. Saves, settings and HD
movies stay in place. Older versions require loose files. Retry interrupted
conversion from Game data. If cleanup was interrupted after the switch,
restart and use **Finish cleanup**.

If HD is absent, open **Settings → Additional Options → HD movie pack**.
Choose **Download hd-v2** over Wi-Fi (1.56 GB, allow 1.8 GB free).
Keep the app open. Interrupted HD downloads start over. You can also select
the [HD ZIP](https://github.com/fpqc/rezero-lim-en/releases/download/hd-v2/ReZERO-LIM-HD-v2.zip) or the full ZIP locally. Original movies continue to work. The main game uses
the portrait story frame. Movies default to **Portrait crop** on Android.
Updates keep your saved **Video display** choice under **Settings → Additional Options**.
Choose **Automatic** for native landscape rotation. Background music pauses
during clips and resumes when they finish or you skip them.
Backgrounding the app pauses music, voices, effects, movies and Auto mode. Return to the game to resume. Settings and saves are local. Install an update over the existing app to keep
them. Uninstalling or clearing app data removes the installation and saves.

## Build from the repository root on Windows

Follow the [source setup](../README.md#build-from-source) first. Keep both
Japanese volumes in .release/ and extract the HD ZIP into viewer/public/
so viewer/public/movie-hd/index.json exists. Requires Node, Python 3.10+, 7-Zip, and JDK 24. Set
`JAVA_HOME` to the JDK directory if it is outside the default location.
Keep Android System WebView current. The minimum SDK is 28 and the target is
36. Android SDK tools and dependencies are staged locally.

```powershell
python -X utf8 android/setup.py
python -X utf8 android/pack.py
python -X utf8 android/build.py
python -X utf8 android/share.py
```

For ongoing text and layout work after initial setup, run this from the root.

```powershell
python -X utf8 android/build.py --preview --reuse-dex
```

This refreshes the English packs and viewer using the desktop build command.
It recompiles Android classes when native sources or dependencies change.
Use the preview APK with an existing installation or the existing offline ZIP.
To test the whole distribution, follow with `python -X utf8 android/share.py --preview`.
Both preview commands write to `.release/android/preview/`. Omit `--preview`
on both commands when preparing the final files in `.release/mobile/`.

The packer uses the original
7-Zip inventory, checks file CRCs and writes SHA-256 inventories for the APK.
Run it again if the runtime media changes. The optional `--base-only` switch on pack.py
also makes a ZIP without HD. The release key and its password are stored
under `.release/android/signing/`. Back up that directory privately before
cleaning the build cache. Updates need this same key and a higher versionCode.

The signed `viewer/public/asset-packs.json` supplies download locations and the HD inventory. The APK bundles a default copy for offline use. Movie ZIPs must have `movie-hd/` at the root. Keep the original full ZIP inventory for offline import.
