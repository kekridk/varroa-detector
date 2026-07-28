import type { EditableBox } from '../canvas/types'
import type { Point } from '../canvas/geometry'
import { pointInPolygon, boxCenter } from '../canvas/geometry'

export const DEFAULT_CONFIDENCE_THRESHOLD = 0.1

/**
 * Port of _get_final_boxes(): confidence threshold AND (if present) ROI
 * box-center containment. Manually added boxes (score=1.0) always pass the
 * threshold filter, matching the original.
 */
export function getFinalBoxes(boxes: EditableBox[], threshold: number, roi: Point[] | null): EditableBox[] {
  const aboveThreshold = boxes.filter((b) => b.score >= threshold)
  if (!roi || roi.length < 3) return aboveThreshold
  return aboveThreshold.filter((b) => pointInPolygon(boxCenter(b), roi))
}

/**
 * The Konva viewer only ever sees/edits the currently-filtered box list, but
 * edits (add/delete/move/resize) need to be applied back to the unfiltered
 * master list -- which also holds boxes currently hidden by the threshold/ROI
 * filter that must NOT be touched just because they're absent from the
 * filtered view. Diffing prevFiltered vs newFiltered (both subsets of
 * master, by construction) isolates exactly what the user changed.
 */
export function reconcileFilteredEdit(
  master: EditableBox[],
  prevFiltered: EditableBox[],
  newFiltered: EditableBox[],
): EditableBox[] {
  const prevIds = new Set(prevFiltered.map((b) => b.id))
  const newIds = new Set(newFiltered.map((b) => b.id))
  const deletedIds = new Set([...prevIds].filter((id) => !newIds.has(id)))

  const kept = master.filter((b) => !deletedIds.has(b.id)).map((b) => newFiltered.find((nb) => nb.id === b.id) ?? b)
  const additions = newFiltered.filter((b) => !prevIds.has(b.id))
  return [...kept, ...additions]
}
