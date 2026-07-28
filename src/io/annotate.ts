import type { EditableBox } from '../canvas/types'
import type { Point } from '../canvas/geometry'

/**
 * Port of save_image_with_boxes(): red 2px boxes, a semi-transparent white
 * banner top-left with the detection count, and (if present) a semi-
 * transparent yellow ROI fill + outline.
 */
export function drawAnnotatedImage(
  bitmap: ImageBitmap,
  boxes: EditableBox[],
  roi: Point[] | null,
): OffscreenCanvas {
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(bitmap, 0, 0)

  ctx.strokeStyle = 'rgb(255,0,0)'
  ctx.lineWidth = 2
  for (const box of boxes) {
    ctx.strokeRect(box.x1, box.y1, box.x2 - box.x1, box.y2 - box.y1)
  }

  const hasRoi = !!roi && roi.length >= 3
  const count = boxes.length
  const text = `${count} varroa mite${count !== 1 ? 's' : ''} detected${hasRoi ? ' in ROI' : ''}`

  const fontPx = Math.max(24, Math.round(bitmap.width / 60))
  ctx.font = `bold ${fontPx}px sans-serif`
  const padding = 10
  const metrics = ctx.measureText(text)
  const textWidth = metrics.width
  const textHeight = fontPx

  const rectX1 = 10
  const rectY1 = 10
  const rectX2 = rectX1 + textWidth + 2 * padding
  const rectY2 = rectY1 + textHeight + 2 * padding

  ctx.fillStyle = 'rgba(255,255,255,0.7)'
  ctx.fillRect(rectX1, rectY1, rectX2 - rectX1, rectY2 - rectY1)

  ctx.fillStyle = 'rgb(0,0,0)'
  ctx.textBaseline = 'top'
  ctx.fillText(text, rectX1 + padding, rectY1 + padding)

  if (hasRoi) {
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(roi![0].x, roi![0].y)
    for (const p of roi!.slice(1)) ctx.lineTo(p.x, p.y)
    ctx.closePath()
    ctx.fillStyle = 'rgba(255,255,0,0.2)'
    ctx.fill()
    ctx.strokeStyle = 'rgb(255,255,0)'
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.restore()
  }

  return canvas
}
