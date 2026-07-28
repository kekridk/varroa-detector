const STRIDE = 32

function nearestStrideMultiple(value: number): number {
  return Math.ceil(value / STRIDE) * STRIDE
}

export interface LetterboxResult {
  data: Float32Array
  inputSize: number
  scale: number
  padX: number
  padY: number
}

/**
 * Letterboxes a source canvas region to a square, stride-32-aligned input,
 * always scaling the long side to exactly targetSize -- including scaling
 * UP smaller crops. The model was trained with every image forced to a
 * fixed 6016x6016 regardless of source resolution, so a tile smaller than
 * that must be upscaled to match, or mites appear far smaller than the
 * model was trained to recognize and confidence collapses (verified: the
 * same tile scored max 0.33 confidence at native ~2463px vs 0.88 upscaled
 * to 6016px).
 */
export function letterboxToTensor(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
  targetSize: number,
): LetterboxResult {
  const longSide = Math.max(srcWidth, srcHeight)
  const scale = targetSize / longSide
  const resizedW = Math.round(srcWidth * scale)
  const resizedH = Math.round(srcHeight * scale)
  const inputSize = nearestStrideMultiple(Math.max(resizedW, resizedH))

  const padX = Math.floor((inputSize - resizedW) / 2)
  const padY = Math.floor((inputSize - resizedH) / 2)

  const canvas = new OffscreenCanvas(inputSize, inputSize)
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = 'rgb(114,114,114)'
  ctx.fillRect(0, 0, inputSize, inputSize)
  ctx.drawImage(source, 0, 0, srcWidth, srcHeight, padX, padY, resizedW, resizedH)

  const imageData = ctx.getImageData(0, 0, inputSize, inputSize)
  const { data: pixels } = imageData

  const chw = new Float32Array(3 * inputSize * inputSize)
  const plane = inputSize * inputSize
  for (let i = 0; i < plane; i++) {
    const o = i * 4
    chw[i] = pixels[o] / 255 // R
    chw[plane + i] = pixels[o + 1] / 255 // G
    chw[2 * plane + i] = pixels[o + 2] / 255 // B
  }

  return { data: chw, inputSize, scale, padX, padY }
}
