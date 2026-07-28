export interface Point {
  x: number
  y: number
}

/**
 * Ray-casting point-in-polygon test, direct port of the desktop app's
 * point_in_polygon(). Used to test whether a detection box's center falls
 * inside a user-drawn ROI polygon.
 */
export function pointInPolygon(point: Point, polygon: Point[]): boolean {
  let inside = false
  const { x, y } = point
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x
    const yi = polygon[i].y
    const xj = polygon[j].x
    const yj = polygon[j].y

    const intersects = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi
    if (intersects) inside = !inside
  }
  return inside
}

export function boxCenter(box: { x1: number; y1: number; x2: number; y2: number }): Point {
  return { x: (box.x1 + box.x2) / 2, y: (box.y1 + box.y2) / 2 }
}
