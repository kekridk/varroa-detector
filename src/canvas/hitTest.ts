import type { EditableBox, ResizeHandle } from './types'
import type { Point } from './geometry'

export interface HitResult {
  boxId: string
  handle: ResizeHandle | 'move'
}

/**
 * Finds the topmost box (last in array = drawn last = visually on top) whose
 * edge/corner/body is under the point, given a hit tolerance in image-space
 * pixels (caller should pass screen tolerance / current zoom scale so the
 * grab area feels consistent regardless of zoom level).
 */
export function hitTestBoxes(point: Point, boxes: EditableBox[], tolerance: number): HitResult | null {
  for (let i = boxes.length - 1; i >= 0; i--) {
    const box = boxes[i]
    const { x1, y1, x2, y2 } = box
    const nearLeft = Math.abs(point.x - x1) <= tolerance
    const nearRight = Math.abs(point.x - x2) <= tolerance
    const nearTop = Math.abs(point.y - y1) <= tolerance
    const nearBottom = Math.abs(point.y - y2) <= tolerance
    const withinX = point.x >= x1 - tolerance && point.x <= x2 + tolerance
    const withinY = point.y >= y1 - tolerance && point.y <= y2 + tolerance

    if (!withinX || !withinY) continue

    let handle: ResizeHandle | 'move' | null = null
    if (nearTop && nearLeft) handle = 'nw'
    else if (nearTop && nearRight) handle = 'ne'
    else if (nearBottom && nearLeft) handle = 'sw'
    else if (nearBottom && nearRight) handle = 'se'
    else if (nearTop) handle = 'n'
    else if (nearBottom) handle = 's'
    else if (nearLeft) handle = 'w'
    else if (nearRight) handle = 'e'
    else if (point.x > x1 && point.x < x2 && point.y > y1 && point.y < y2) handle = 'move'

    if (handle) return { boxId: box.id, handle }
  }
  return null
}

export function applyResize(box: EditableBox, handle: ResizeHandle, point: Point): EditableBox {
  const next = { ...box }
  if (handle.includes('n')) next.y1 = point.y
  if (handle.includes('s')) next.y2 = point.y
  if (handle.includes('w')) next.x1 = point.x
  if (handle.includes('e')) next.x2 = point.x
  return next
}

export function normalizeBox(box: EditableBox): EditableBox {
  return {
    ...box,
    x1: Math.min(box.x1, box.x2),
    x2: Math.max(box.x1, box.x2),
    y1: Math.min(box.y1, box.y2),
    y2: Math.max(box.y1, box.y2),
  }
}
