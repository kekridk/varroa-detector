export interface EditableBox {
  id: string
  x1: number
  y1: number
  x2: number
  y2: number
  score: number
  /** Manually added via click-drag (confidence forced to 1.0), vs. model-detected. */
  manual: boolean
}

export type ResizeHandle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'
