import type { Detection } from './types'
import type { LetterboxResult } from './preprocess'
import { nms } from './nms'

/**
 * Decodes raw YOLO output of shape [1, 5, N] (cx, cy, w, h, score per anchor,
 * in letterboxed-input pixel space) into Detection boxes in the ORIGINAL
 * tile-crop pixel space (i.e. letterbox padding/scale already undone).
 */
export function decodeOutput(
  outputData: Float32Array,
  numAnchors: number,
  letterbox: LetterboxResult,
  confidenceThreshold: number,
  iouThreshold: number,
): Detection[] {
  const { scale, padX, padY } = letterbox
  const detections: Detection[] = []

  for (let i = 0; i < numAnchors; i++) {
    const score = outputData[4 * numAnchors + i]
    if (score < confidenceThreshold) continue

    const cx = outputData[0 * numAnchors + i]
    const cy = outputData[1 * numAnchors + i]
    const w = outputData[2 * numAnchors + i]
    const h = outputData[3 * numAnchors + i]

    // Undo letterbox: subtract padding, then unscale back to tile-crop pixels.
    const x1 = (cx - w / 2 - padX) / scale
    const y1 = (cy - h / 2 - padY) / scale
    const x2 = (cx + w / 2 - padX) / scale
    const y2 = (cy + h / 2 - padY) / scale

    detections.push({ x1, y1, x2, y2, score })
  }

  return nms(detections, iouThreshold)
}
