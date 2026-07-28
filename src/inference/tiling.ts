import type { TileRect } from './types'

/**
 * Splits an image into a gridCols x gridRows grid with `overlap` fraction
 * of overlap between adjacent tiles (default 2x2 / 15%, matching the
 * user-validated manual-quadrant-split workaround for small-object detail).
 */
export function computeTiles(
  imageWidth: number,
  imageHeight: number,
  gridCols = 2,
  gridRows = 2,
  overlap = 0.15,
): TileRect[] {
  const baseTileW = imageWidth / gridCols
  const baseTileH = imageHeight / gridRows
  const overlapX = baseTileW * overlap
  const overlapY = baseTileH * overlap

  const tiles: TileRect[] = []
  for (let row = 0; row < gridRows; row++) {
    for (let col = 0; col < gridCols; col++) {
      const x0 = Math.max(0, col * baseTileW - overlapX)
      const y0 = Math.max(0, row * baseTileH - overlapY)
      const x1 = Math.min(imageWidth, (col + 1) * baseTileW + overlapX)
      const y1 = Math.min(imageHeight, (row + 1) * baseTileH + overlapY)
      tiles.push({ x: x0, y: y0, width: x1 - x0, height: y1 - y0 })
    }
  }
  return tiles
}
