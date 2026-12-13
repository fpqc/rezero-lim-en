# Re:ZERO Lost in Memories in English

An English localization and offline story viewer based on [Kumiko7/rezelos-port v1.2](https://github.com/Kumiko7/rezelos-port/releases/tag/v1.2). This distribution includes English text and captions, the viewer and Android build sources. The Japanese runtime and optional HD movies are separate downloads.

## Play on PC

1. Extract **ReZERO-LIM-PC.zip** from [Releases](https://github.com/fpqc/rezero-lim-en/releases) into a writable folder. Keep the folder structure.
2. Download [rezelos.7z.001](https://github.com/Kumiko7/rezelos-port/releases/download/v1.2/rezelos.7z.001) and [rezelos.7z.002](https://github.com/Kumiko7/rezelos-port/releases/download/v1.2/rezelos.7z.002) into the same folder as each other (3.05 GB total). Open **.001** with 7-Zip. Extract only **viewer/public/** into the PC folder. Merge the folders so that both **viewer/public/data/index.json** and **viewer/public/locale-en/index.json** exist. Keep the English viewer and launchers.
3. Optionally extract [ReZERO-LIM-HD-v1.zip](https://github.com/fpqc/rezero-lim-en/releases/download/hd-v1/ReZERO-LIM-HD-v1.zip) into **viewer/public/**. Verify **viewer/public/movie-hd/index.json** exists.
4. On Windows double-click **run.bat** and leave the console open. On macOS or Linux run `node viewer/serve.mjs` and open http://127.0.0.1:5180/. Reload after adding movies.

## Android

Install **ReZERO-LIM-Archive.apk** from Releases when available. Choose **Download original assets** on Wi-Fi. Once installed, open **Settings > Additional Options > HD movie pack** for the optional movies. Keep the app open while installing. See the [Android guide](android/README.md) for build and storage requirements.

## Build from source

The source ZIP requires a build. Use Python 3.10+, Node 20+, npm and 7-Zip. From the extracted repository root run

```sh
python -X utf8 localization/tools/restore.py
npm ci --prefix viewer
python -X utf8 localization/tools/localize.py build
node viewer/serve.mjs
```

The restore script verifies and extracts both Japanese volumes. To reuse downloads put both files in `.release/` first. For Android also extract the HD ZIP as described above before running the [Android build](android/README.md). See [localization setup](localization/SETUP.md) for details.

The original game and footage belong to their respective rights holders. This is an unofficial fan project.
