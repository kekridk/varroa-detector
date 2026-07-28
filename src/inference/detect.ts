import { getSession, ort } from './session'
import { letterboxToTensor } from './preprocess'
import { decodeOutput } from './postprocess'
import { computeTiles } from './tiling'
import { nms } from './nms'
import type { Detection, TileRect } from './types'

export interface DetectOptions {
  confidenceThreshold: number
  iouThreshold: number
  gridCols: number
  gridRows: number
  overlap: number
  tileTargetSize: number
}

export const DEFAULT_DETECT_OPTIONS: DetectOptions = {
  confidenceThreshold: 0.1,
  iouThreshold: 0.5,
  gridCols: 2,
  gridRows: 2,
  overlap: 0.15,
  // Matches the model's training resolution (6016x6016) exactly -- tiles are
  // always scaled to this, upscaling smaller tiles too, or confidence collapses.
  tileTargetSize: 6016,
}

export interface DetectResult {
  detections: Detection[]
  backend: 'webgpu' | 'wasm'
  timings: {
    totalMs: number
    perTileMs: number[]
  }
  tiles: TileRect[]
}

async function runTile(
  session: ort.InferenceSession,
  source: CanvasImageSource,
  tile: TileRect,
  options: DetectOptions,
): Promise<{ detections: Detection[]; ms: number }> {
  const t0 = performance.now()

  const tileCanvas = new OffscreenCanvas(tile.width, tile.height)
  const tileCtx = tileCanvas.getContext('2d')!
  tileCtx.drawImage(source, tile.x, tile.y, tile.width, tile.height, 0, 0, tile.width, tile.height)

  const letterbox = letterboxToTensor(tileCanvas, tile.width, tile.height, options.tileTargetSize)

  const inputTensor = new ort.Tensor('float32', letterbox.data, [1, 3, letterbox.inputSize, letterbox.inputSize])
  const inputName = session.inputNames[0]
  const outputs = await session.run({ [inputName]: inputTensor })
  const outputName = session.outputNames[0]
  const outputTensor = outputs[outputName]
  const [, numChannels, numAnchors] = outputTensor.dims as [number, number, number]
  if (numChannels !== 5) {
    throw new Error(`Unexpected output channel count: ${numChannels} (expected 5 for single-class YOLO)`)
  }

  const localDetections = decodeOutput(
    outputTensor.data as Float32Array,
    numAnchors,
    letterbox,
    options.confidenceThreshold,
    options.iouThreshold,
  )

  // Map tile-local coords back to full-image coords.
  const detections = localDetections.map((d) => ({
    x1: d.x1 + tile.x,
    y1: d.y1 + tile.y,
    x2: d.x2 + tile.x,
    y2: d.y2 + tile.y,
    score: d.score,
  }))

  const ms = performance.now() - t0
  return { detections, ms }
}

export async function detectVarroa(
  source: CanvasImageSource,
  imageWidth: number,
  imageHeight: number,
  options: DetectOptions = DEFAULT_DETECT_OPTIONS,
): Promise<DetectResult> {
  const t0 = performance.now()
  const { session, backend } = await getSession()

  const tiles = computeTiles(imageWidth, imageHeight, options.gridCols, options.gridRows, options.overlap)

  const perTileMs: number[] = []
  let allDetections: Detection[] = []
  for (const tile of tiles) {
    const { detections, ms } = await runTile(session, source, tile, options)
    perTileMs.push(ms)
    allDetections = allDetections.concat(detections)
  }

  const merged = nms(allDetections, options.iouThreshold)
  const totalMs = performance.now() - t0

  return { detections: merged, backend, timings: { totalMs, perTileMs }, tiles }
}
