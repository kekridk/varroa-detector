import type { EditableBox } from '../canvas/types'

/** Port of save_yolo_labels(): "0 x_center y_center width height confidence" per line, normalized. */
export function boxesToYoloText(boxes: EditableBox[], imgWidth: number, imgHeight: number): string {
  return boxes
    .map((b) => {
      const xCenter = (b.x1 + b.x2) / 2 / imgWidth
      const yCenter = (b.y1 + b.y2) / 2 / imgHeight
      const width = (b.x2 - b.x1) / imgWidth
      const height = (b.y2 - b.y1) / imgHeight
      return `0 ${xCenter} ${yCenter} ${width} ${height} ${b.score}`
    })
    .join('\n')
}
