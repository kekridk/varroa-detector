/**
 * Port of the desktop app's adjust_dynamic_brightness(): scales all RGB
 * channels by target/mean(R,G,B), clipped to [0,255]. Only ever applied to
 * HEIC/HEIF-decoded images, matching process_heic() -- plain JPEGs are left
 * untouched by the original app (load_image_safely() does no adjustment).
 */
export function adjustDynamicBrightness(imageData: ImageData, targetBrightness = 150): ImageData {
  const { data } = imageData
  let sum = 0
  let count = 0
  for (let i = 0; i < data.length; i += 4) {
    sum += data[i] + data[i + 1] + data[i + 2]
    count += 3
  }
  const currentBrightness = count > 0 ? sum / count : 0
  const factor = currentBrightness > 0 ? targetBrightness / currentBrightness : 1

  const out = new ImageData(new Uint8ClampedArray(data), imageData.width, imageData.height)
  for (let i = 0; i < out.data.length; i += 4) {
    out.data[i] = Math.min(255, Math.max(0, data[i] * factor))
    out.data[i + 1] = Math.min(255, Math.max(0, data[i + 1] * factor))
    out.data[i + 2] = Math.min(255, Math.max(0, data[i + 2] * factor))
  }
  return out
}
