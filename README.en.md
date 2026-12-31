# MIU

[简体中文](README.md) · **English**

**My Invisible UID = Mask In-Game UID**

Choose where your games save screenshots and recordings. MIU watches those folders on your computer, masks player IDs in new captures and saves separate copies. For occasional edits, open the single HTML file and drop in a screenshot or clip.

## Install with an AI assistant

For folder watching, use the ZIP labeled with your OS and CPU. `MIU.zip` contains the web app.

```text
Install the MIU desktop app for my OS and CPU from https://github.com/cangercat/MIU/releases/latest in its own folder after verifying it against SHA256SUMS.txt from that release, preserve my settings, check that it starts and tell me how to open it.
```

**New in v0.4.1 · Fewer timeouts on the first screenshot**　The desktop app loads the recognition model on demand and times startup separately from image processing. If your tool embeds MIU, update the [Python or C# client](https://github.com/cangercat/MIU/releases/latest/download/MIU-integrations.zip) as well. [Timeout settings](docs/screenshot-api.md#timeouts)

**Mask as you capture**　[Download the capture page](https://github.com/cangercat/MIU/releases/latest/download/MIU-Capture.html) and open it in Chrome or Edge. Try the sample, then choose a single game window. Check the preview before you select **Copy PNG**. Disconnect when you finish.

If your tool already takes screenshots, add a **Mask UID automatically** checkbox. Pass an image or pixels to MIU, or ask MIU to capture a specific window. Receive the masked PNG in memory. [C#, Python and JavaScript examples](docs/screenshot-api.md#english)

**[Download the desktop app](#automatic-masking-on-windows-and-macos)** · [Download MIU.html](https://github.com/cangercat/MIU/releases/latest/download/MIU.html) · [ZIP](https://github.com/cangercat/MIU/releases/latest/download/MIU.zip) · [Release notes](https://github.com/cangercat/MIU/releases/latest) · [Integration guide](docs/integration.md)

**36-second demo** · [English captions](docs/media/MIU-en.srt)

Watch the UID under the cat and the one in the corner. The side-by-side comparison starts at 0:24.

https://github.com/user-attachments/assets/3804fc8c-f573-4a55-821e-6a95c901b1b5

## Automatic masking on Windows and macOS

| Desktop app | Download |
| --- | --- |
| Windows x64 | [MIU-Windows-x64.zip](https://github.com/cangercat/MIU/releases/latest/download/MIU-Windows-x64.zip) |
| Windows ARM64 | [MIU-Windows-arm64.zip](https://github.com/cangercat/MIU/releases/latest/download/MIU-Windows-arm64.zip) |
| Mac with Apple silicon | [MIU-macOS-arm64.zip](https://github.com/cangercat/MIU/releases/latest/download/MIU-macOS-arm64.zip) |
| Mac with Intel processor | [MIU-macOS-x64.zip](https://github.com/cangercat/MIU/releases/latest/download/MIU-macOS-x64.zip) |

1. Extract the archive and open `MIU.exe` or `MIU.app`.
2. Select **Add folder** and choose a folder where your game saves captures. Add more folders if needed. Enable **Start at login** to resume automatically next time you sign in.
3. Take screenshots or save recordings as usual. Closing the window keeps MIU running in the system tray or menu bar. Quit from there to stop watching.

On Mac, if you used v0.2.0, quit the old app, replace it with v0.2.1 or later and check **Start at login** again. Version 0.2.0 may have lost this preference.

### Where to find your copies

- **`MIU/Auto`** holds masked copies inside each capture folder. MIU waits for files to finish saving and processes them one at a time. It checks new or changed files in the selected folders, skips subfolders and checks for missed captures at startup.
- **`MIU/Review`** holds copies that need a closer look, for example when tracking stops or MIU finds another possible ID. You can route all copies here. If MIU finds no region to mask, it skips the export and logs the reason. Use **Manual editor** to add missing masks.
- **Always cover** adds a fixed mask over the bottom left, bottom right or both corners, even if no digits are visible. By default, MIU checks the corners and looks for text elsewhere in the frame.
- Clipboard monitoring is off by default. If enabled, MIU saves masked copies to the first folder. **The original stays on your clipboard** until you select **Preview and copy latest masked image**, check the result and choose **Confirm and copy**. Only the latest successful still in `Auto` is eligible. Open flagged images in the editor.

**Check the copy before sharing.** MIU processes files locally and never posts them. Turn off any automatic uploads of originals in your capture software. Check opening frames, menus, brief IDs, cuts, low contrast and fast zooms. Exports keep the main audio track by default. Enable muting if voices could identify someone.

For a livestream, use the separate [OBS overlay](https://github.com/cangercat/MIU/releases/latest/download/MIU-OBS.zip) to cover fixed corners. The desktop app processes saved files.

**Single-file option** · Open `MIU.html` and enable **Mask and download automatically**. Drop in files to start. Your browser remembers the setting if it allows local storage. Multiple images download as a ZIP with a report listing skipped files in input order. Use the desktop app for background folder monitoring.

[Automatic masking tests](docs/automatic.md) · [Integrations and OBS](docs/integration.md) (in Chinese)

## Manual review

![The MIU editor showing a fixed mask and a moving mask in a clip](docs/video.png)

Open `MIU.html` in a recent version of Chrome on Windows or macOS. You can also try Edge on Windows. No account, runtime installation or separate model download is needed. Select **Try demo** to explore the editor.

### Screenshots

1. Drop in images or paste with `Ctrl + V` on Windows or `⌘ + V` on Mac.
2. MIU checks the bottom-right corner and the full image. For batches with the same layout, fast mode checks only the bottom-right corner. Inspect other corners, menus and friend lists yourself.
3. Drag to add a mask. Resize it from a corner, nudge it with the arrow keys or press `Delete` to remove it. Hold the space bar to see the original.
4. Review each image before copying or saving a PNG. Review the whole batch to export a ZIP. Editing a mask clears the review for that image.

Supported still images include PNG, JPEG, WebP, uncompressed 24/32-bit BMP, AVIF and JXL. Animated WebP and APNG are rejected. A batch can contain up to 50 images totaling 320 MiB. Each image is limited to 32 MiB, 24 megapixels and 10,000 pixels per side. Output is an original-size 8-bit PNG with opaque black masks written into the pixels. HDR is discarded.

### Video

Try the [five-second sample](https://github.com/cangercat/MIU/releases/latest/download/MIU-demo.mp4). In manual mode, adjust the mask at the cut at 0:02.5 and compare your result with the [sample export](https://github.com/cangercat/MIU/releases/latest/download/MIU-demo-redacted.mp4). On Mac you can also extract the [offline test kit](https://github.com/cangercat/MIU/releases/latest/download/MIU-Mac-check.zip) and open `Start.html` to check your export.

Open one MP4, M4V, MOV or WebM at a time. Limits are 5 minutes, 250 MiB, 4,096 pixels per side and 9 megapixels per frame. Video export depends on WebCodecs and the codecs available on your computer.

- **Fixed IDs** · Manual mode initially checks the bottom-right corner of the first frame. Scan another frame or draw more masks as needed. New masks apply to the entire clip by default.
- **Moving IDs** · Draw a tight box around legible text and select **Track motion**. Tracking starts at the current frame and preserves earlier keyframes. Move or resize the mask at any point to correct its path.
- **Cuts** · Masks normally move in a straight line between keyframes. On the first frame after a cut, move the mask and select **Jump** to hold its previous position until the cut. If tracking stops, the mask stays in its last position. Select **Find tracking loss**, adjust the box and resume tracking. Use the arrow buttons to visit adjacent keyframes.
- **Export** · Play the entire clip before exporting a new MP4 or WebM. Watch for fast motion, zooms, occlusion, pop-ups and cuts. Preview is silent. Select **Mute output** to remove audio from the export. Subtitles, additional tracks and HDR may not carry over.

Automatic mode checks the first frame, scene cuts, sudden local changes and periodic samples, then tracks detected targets frame by frame. It can miss IDs or mask unrelated text. Check names, chat, subtitles, voices and QR codes separately. Closing the page discards the edit history.

## Integrate MIU with another tool

Use the [in-memory screenshot API](docs/screenshot-api.md#english) for a capture button. Supply existing frames without a file picker or ask for consent to capture a single window. Stop sharing if the API finds no UID or requests a review. Check collages, shifted layouts and scenes with several IDs even after a successful result.

Add an **Open with MIU** action to pass a local capture to the editor. You can also use detection, keyframe interpolation and pixel masking separately, or pass JSON through the command line.

- [Download the integration kit](https://github.com/cangercat/MIU/releases/latest/download/MIU-integrations.zip) · [Examples](docs/integration.md)
- [Project selection and compatibility checks](docs/compatibility.md)
- [Test methods, performance and limitations](docs/verification.md)

The screenshot API guide is bilingual. The older technical guides are in Chinese.

## Check a backup

1. Close the game and let your backup finish. Open the desktop checker or open the [standalone checker](https://github.com/cangercat/MIU/releases/latest/download/MIU-Check.html) in Chrome or Edge and select **EN**.
2. Select the original and backup folders. Confirm they are different folders, then click **Compare files**.
3. Review missing, changed and unreadable files. If a byte-for-byte copy has a different name or path, MIU lists it under **Other path**. A game may need the original path to load a save.
4. Select missing or changed originals, confirm and choose **Export incremental ZIP**. MIU verifies each file again. Each export can contain up to 512 files totaling 128 MiB. **The archive is unencrypted and may include unmasked originals or private saves.** Save it outside both folders.

MIU checks subfolders on demand, compares SHA-256 hashes locally and leaves the files untouched. It does not start a watcher or upload anything. Empty files, files over 128 MiB and read errors are reported separately. Redacted copies differ from the originals. Keep your originals until you know the backup is on independent storage and the game can load it. The checker cannot establish either of those facts or rule out hard links.

## Build and test

Use Node.js 20 or later for the web build. Installing dependencies requires internet access.

```sh
npm ci
npm run build
```

Build output goes to `dist/`. For desktop development, use Node.js 22 for your native architecture. Run `npm ci --include=optional` and `node node_modules/electron/install.js`, then `npm run desktop`. Use `npm run desktop:package` to package the app for your platform and `node scripts/overlays.mjs` to generate the OBS overlay. Mac builds use an ad hoc signature and have no Apple notarization. Windows builds have no commercial signing certificate.

```sh
npm test
npm run test:ocr
npm run test:ui
npm run test:video
npm run test:desktop
npm run test:backup
npm run test:api
node tests/capture-ui.mjs
node tests/preview-browser.mjs
npm run package
```

Browser tests use Chrome. Set `CHROME_BIN` to override its location. Video tests also need `ffmpeg` and `ffprobe`. The desktop screenshot API test uses Python 3.9 or later. See [GitHub Actions](https://github.com/cangercat/MIU/actions/workflows/macos-check.yml) for Apple silicon and Intel tests. Safari, Finder and system clipboard behavior still need separate checks on a Mac desktop.

`npm run release:build` rebuilds sample clips, test packages and checksums locally. It does not push commits or publish a release.

See [Windows x64 and ARM64 builds](https://github.com/cangercat/MIU/actions/workflows/windows-check.yml) and [macOS builds](https://github.com/cangercat/MIU/actions/workflows/macos-check.yml). For .NET integration, see [MiuAction.cs](examples/MiuAction.cs).

## License

MIU's own code uses the [MIT license](LICENSE). Third-party components retain their respective licenses. See `dist/THIRD-PARTY.txt` after building or the help panel in the single-file app. Keep those notices when redistributing MIU.
