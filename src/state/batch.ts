import { useState } from 'react'
import { pickInputFolder, collectImages, type ImageEntry } from '../io/folder'
import { decodeImageFile } from '../imaging/decode'
import { detectVarroa, DEFAULT_DETECT_OPTIONS } from '../inference/detect'
import { logDebug } from '../debug/debugLog'
import type { Detection } from '../inference/types'

// Raw detections are cached at DEFAULT_DETECT_OPTIONS.confidenceThreshold (0.1)
// per image, mirroring the desktop app's _stats_cache: per-image threshold/ROI
// filtering (Step 8) is applied on top of this cache without re-running
// inference every time a slider moves.

export interface ImageResult {
  entry: ImageEntry
  detections: Detection[]
  width: number
  height: number
  backend: 'webgpu' | 'wasm'
  error?: string
}

export interface BatchProgress {
  done: number
  total: number
}

export function useBatchProcessor() {
  const [images, setImages] = useState<ImageEntry[]>([])
  const [results, setResults] = useState<Record<string, ImageResult>>({})
  const [progress, setProgress] = useState<BatchProgress>({ done: 0, total: 0 })
  const [processing, setProcessing] = useState(false)
  const [rootHandle, setRootHandle] = useState<FileSystemDirectoryHandle | null>(null)

  async function loadFolder(): Promise<void> {
    const dirHandle = await pickInputFolder()
    const entries = await collectImages(dirHandle)
    setRootHandle(dirHandle)
    setImages(entries)
    setResults({})
    setProgress({ done: 0, total: entries.length })
  }

  /** Appends images (e.g. from a mobile camera/gallery pick) without disturbing existing results. */
  function addImages(entries: ImageEntry[]): void {
    setImages((prev) => {
      const existingPaths = new Set(prev.map((e) => e.relativePath))
      return [...prev, ...entries.filter((e) => !existingPaths.has(e.relativePath))]
    })
  }

  /** Only processes images that don't already have a result, so re-running after adding more is incremental. */
  async function processAll(): Promise<void> {
    const toProcess = images.filter((img) => !results[img.relativePath])
    if (toProcess.length === 0) return

    setProcessing(true)
    setProgress({ done: 0, total: toProcess.length })
    for (let i = 0; i < toProcess.length; i++) {
      const entry = toProcess[i]
      try {
        logDebug(`[${i + 1}/${toProcess.length}] Decoding "${entry.relativePath}" (${entry.name})...`)
        const file = await entry.fileHandle.getFile()
        logDebug(`  file: type=${file.type || '(none)'} size=${(file.size / 1024).toFixed(0)}KB`)
        const { bitmap, width, height } = await decodeImageFile(file)
        logDebug(`  decoded ${width}x${height}, running tiled inference...`)
        const detectResult = await detectVarroa(bitmap, width, height, DEFAULT_DETECT_OPTIONS)
        logDebug(
          `  done: backend=${detectResult.backend} detections=${detectResult.detections.length} totalMs=${detectResult.timings.totalMs.toFixed(0)}`,
        )
        setResults((prev) => ({
          ...prev,
          [entry.relativePath]: {
            entry,
            detections: detectResult.detections,
            width,
            height,
            backend: detectResult.backend,
          },
        }))
      } catch (err) {
        const message = err instanceof Error ? (err.stack ?? err.message) : String(err)
        logDebug(`  ERROR processing "${entry.relativePath}": ${message}`)
        setResults((prev) => ({
          ...prev,
          [entry.relativePath]: {
            entry,
            detections: [],
            width: 0,
            height: 0,
            backend: 'wasm',
            error: err instanceof Error ? err.message : String(err),
          },
        }))
      }
      setProgress({ done: i + 1, total: toProcess.length })
    }
    setProcessing(false)
  }

  return { images, results, progress, processing, rootHandle, loadFolder, addImages, processAll }
}
