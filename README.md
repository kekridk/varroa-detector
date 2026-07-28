# VarroDetector Web

Detect and count Varroa mites in smartphone photos of sticky sheets — entirely in your browser. No install, no server, no account: photos never leave your device.

This is a from-scratch browser rewrite of [jodivaso/varrodetector](https://github.com/jodivaso/varrodetector), a Python/Tkinter desktop app built by researchers at the University of Zaragoza. All detection logic, tiling, filtering, and output formats were reimplemented to match the original app's behavior; the trained detection model itself is the original project's.

## Using it

Open the deployed site (link in the repo's "About" section / GitHub Pages settings) in Chrome or Edge on desktop, or any modern mobile browser (iOS Safari, Android Chrome).

- **Desktop (Chrome/Edge)**: pick a whole folder of photos, batch-process them, review/edit detections, and save results directly back to a `results/` folder next to your photos.
- **Mobile / other browsers**: take a photo or pick from your library, review detections with touch gestures (pinch to zoom, tap to select/delete), and export a `results.zip` with the same output structure.

Detections are editable — add, move, resize, or delete boxes, draw a region of interest, and adjust the confidence threshold per photo.

## Why a rewrite

The original app is a great tool but requires installing Python/an executable. This version runs the same YOLO model client-side via [onnxruntime-web](https://github.com/microsoft/onnxruntime) (WebGPU-accelerated, WASM fallback), so it works as a plain web page — including as an installable PWA for offline use.

One deliberate improvement over the original: full-resolution photos are automatically split into overlapping tiles before detection (the model was trained at a fixed 6016×6016 resolution regardless of source size, so analyzing a photo in one pass makes mites look far smaller to the model than what it learned to recognize). This mirrors — and automates — a manual workaround the original app's users already relied on.

## Scope differences from the desktop app

- **JPEG and HEIC/HEIF only** — no DNG raw support (no mature browser-side raw decoder).
- **No green-line (physical string) auto-detection** — the manual ROI polygon tool covers the same "restrict counting to a sub-region" need.
- **Chromium required for folder-based batch workflows** (the File System Access API); other browsers get a camera/gallery-picker + ZIP-download flow instead.

## Local development

```bash
npm install
npm run dev
```

Requires Node 22.12+ (or 20.19+). Build for production with `npm run build`; output goes to `dist/`.

## License

AGPL-3.0 (see [LICENSE](LICENSE)) — inherited from the original project, which trained its detection model with [Ultralytics YOLO](https://github.com/ultralytics/ultralytics); Ultralytics' AGPL-3.0 terms apply to anything distributing or serving their trained weights, including this ONNX export of them. Per AGPL's network-use clause, this repository's source must remain publicly available to anyone using the deployed site.
