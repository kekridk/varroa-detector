import heic2any from 'heic2any'
import { adjustDynamicBrightness } from './brightness'
import { logDebug } from '../debug/debugLog'

export interface DecodedImage {
  bitmap: ImageBitmap
  width: number
  height: number
}

function isHeic(file: File): boolean {
  const name = file.name.toLowerCase()
  return name.endsWith('.heic') || name.endsWith('.heif') || file.type === 'image/heic' || file.type === 'image/heif'
}

export function isSupportedImage(file: File): boolean {
  const name = file.name.toLowerCase()
  return /\.(jpe?g|heic|heif)$/.test(name)
}

async function bitmapToAdjustedBitmap(bitmap: ImageBitmap): Promise<ImageBitmap> {
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(bitmap, 0, 0)
  const imageData = ctx.getImageData(0, 0, bitmap.width, bitmap.height)
  const adjusted = adjustDynamicBrightness(imageData, 150)
  ctx.putImageData(adjusted, 0, 0)
  return canvas.transferToImageBitmap()
}

export async function decodeImageFile(file: File): Promise<DecodedImage> {
  if (isHeic(file)) {
    logDebug(`decodeImageFile: HEIC/HEIF path for "${file.name}" (type=${file.type})`)
    if (typeof OffscreenCanvas === 'undefined') {
      throw new Error('OffscreenCanvas is not supported in this browser (needed for HEIC brightness adjustment).')
    }
    const result = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.92 })
    logDebug('decodeImageFile: heic2any conversion done, decoding JPEG...')
    const jpegBlob = Array.isArray(result) ? result[0] : result
    const rawBitmap = await createImageBitmap(jpegBlob)
    const bitmap = await bitmapToAdjustedBitmap(rawBitmap)
    rawBitmap.close()
    logDebug(`decodeImageFile: HEIC decode complete (${bitmap.width}x${bitmap.height})`)
    return { bitmap, width: bitmap.width, height: bitmap.height }
  }

  // JPEG: no brightness adjustment, matches load_image_safely() behavior.
  logDebug(`decodeImageFile: JPEG path for "${file.name}" (type=${file.type})`)
  const bitmap = await createImageBitmap(file)
  logDebug(`decodeImageFile: JPEG decode complete (${bitmap.width}x${bitmap.height})`)
  return { bitmap, width: bitmap.width, height: bitmap.height }
}
