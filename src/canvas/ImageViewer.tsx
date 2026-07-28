import { useEffect, useRef, useState } from 'react'
import { Stage, Layer, Image as KonvaImage, Rect, Line, Circle } from 'react-konva'
import type Konva from 'konva'
import type { EditableBox } from './types'
import type { Point } from './geometry'
import { hitTestBoxes, applyResize, normalizeBox, type HitResult } from './hitTest'
import { generateId } from '../utils/id'

const HANDLE_SCREEN_TOLERANCE = 8
// Touch contact is far less precise than a mouse cursor, so give fingers a much bigger grab area.
const TOUCH_HANDLE_TOLERANCE = 22
const TAP_MOVE_THRESHOLD = 6
const ZOOM_MIN_FACTOR = 0.5
const ZOOM_MAX_FACTOR = 7

interface DragState {
  mode: 'pan' | 'draw-box' | 'move-box' | 'resize-box'
  startImagePoint: Point
  startScreenPoint: Point
  startStagePos: Point
  hit?: HitResult
  originalBox?: EditableBox
  drawingBoxId?: string
}

interface TouchState {
  mode: 'pan' | 'draw-box' | 'move-box' | 'resize-box' | 'pinch'
  moved: boolean
  startImagePoint?: Point
  startScreenPoint?: Point
  startStagePos?: Point
  hit?: HitResult
  originalBox?: EditableBox
  drawingBoxId?: string
  pinchStartDistance?: number
  pinchStartScale?: number
  pinchStartMidpoint?: Point
  pinchStartStagePos?: Point
}

function touchPoint(touch: Touch, rect: DOMRect): Point {
  return { x: touch.clientX - rect.left, y: touch.clientY - rect.top }
}

function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y)
}

function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}

export interface ImageViewerProps {
  bitmap: ImageBitmap
  boxes: EditableBox[]
  onBoxesChange: (boxes: EditableBox[]) => void
  roi: Point[] | null
  onRoiChange: (roi: Point[] | null) => void
  roiEditing: boolean
  /** Touch-only: when set, 1-finger-drag-on-empty-area draws a box instead of panning. */
  addBoxMode?: boolean
}

export function ImageViewer({
  bitmap,
  boxes,
  onBoxesChange,
  roi,
  onRoiChange,
  roiEditing,
  addBoxMode = false,
}: ImageViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<Konva.Stage>(null)
  const [containerSize, setContainerSize] = useState({ width: 800, height: 600 })
  const [scale, setScale] = useState(1)
  const [pos, setPos] = useState<Point>({ x: 0, y: 0 })
  const initialScaleRef = useRef(1)
  const dragRef = useRef<DragState | null>(null)
  const touchRef = useRef<TouchState | null>(null)
  const [hoveredBox, setHoveredBox] = useState<{ box: EditableBox; screenX: number; screenY: number } | null>(null)
  const [selectedBoxId, setSelectedBoxId] = useState<string | null>(null)

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const observer = new ResizeObserver((entries) => {
      const { width, height } = entries[0].contentRect
      setContainerSize({ width: Math.max(1, width), height: Math.max(1, height) })
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // Fit image to container whenever the image or container size changes.
  useEffect(() => {
    const fitScale = Math.min(containerSize.width / bitmap.width, containerSize.height / bitmap.height)
    initialScaleRef.current = fitScale
    setScale(fitScale)
    setPos({
      x: (containerSize.width - bitmap.width * fitScale) / 2,
      y: (containerSize.height - bitmap.height * fitScale) / 2,
    })
  }, [bitmap, containerSize.width, containerSize.height])

  function toImagePoint(screenPoint: Point): Point {
    return { x: (screenPoint.x - pos.x) / scale, y: (screenPoint.y - pos.y) / scale }
  }

  function handleWheel(e: Konva.KonvaEventObject<WheelEvent>) {
    e.evt.preventDefault()
    const stage = stageRef.current
    if (!stage) return
    const pointer = stage.getPointerPosition()
    if (!pointer) return

    const mousePointTo = toImagePoint(pointer)
    const zoomFactor = 1.08
    const direction = e.evt.deltaY > 0 ? -1 : 1
    let newScale = direction > 0 ? scale / zoomFactor : scale * zoomFactor
    const minScale = initialScaleRef.current * ZOOM_MIN_FACTOR
    const maxScale = initialScaleRef.current * ZOOM_MAX_FACTOR
    newScale = Math.min(maxScale, Math.max(minScale, newScale))

    setScale(newScale)
    setPos({
      x: pointer.x - mousePointTo.x * newScale,
      y: pointer.y - mousePointTo.y * newScale,
    })
  }

  function handleMouseDown(e: Konva.KonvaEventObject<MouseEvent>) {
    const stage = stageRef.current
    if (!stage) return
    const pointer = stage.getPointerPosition()
    if (!pointer) return
    const imagePoint = toImagePoint(pointer)
    const button = e.evt.button

    if (selectedBoxId) setSelectedBoxId(null)

    if (roiEditing) {
      if (button === 0) {
        onRoiChange([...(roi ?? []), imagePoint])
      }
      return
    }

    if (button === 1) {
      dragRef.current = { mode: 'pan', startImagePoint: imagePoint, startScreenPoint: pointer, startStagePos: pos }
      return
    }

    if (button !== 0) return

    const tolerance = HANDLE_SCREEN_TOLERANCE / scale
    const hit = hitTestBoxes(imagePoint, boxes, tolerance)

    if (hit) {
      const originalBox = boxes.find((b) => b.id === hit.boxId)!
      dragRef.current = {
        mode: hit.handle === 'move' ? 'move-box' : 'resize-box',
        startImagePoint: imagePoint,
        startScreenPoint: pointer,
        startStagePos: pos,
        hit,
        originalBox,
      }
    } else {
      const newBox: EditableBox = {
        id: generateId(),
        x1: imagePoint.x,
        y1: imagePoint.y,
        x2: imagePoint.x,
        y2: imagePoint.y,
        score: 1,
        manual: true,
      }
      onBoxesChange([...boxes, newBox])
      dragRef.current = {
        mode: 'draw-box',
        startImagePoint: imagePoint,
        startScreenPoint: pointer,
        startStagePos: pos,
        drawingBoxId: newBox.id,
      }
    }
  }

  function handleMouseMove() {
    const stage = stageRef.current
    if (!stage) return
    const pointer = stage.getPointerPosition()
    if (!pointer) return

    const drag = dragRef.current
    if (!drag) {
      if (roiEditing) {
        if (hoveredBox) setHoveredBox(null)
        return
      }
      const imagePoint = toImagePoint(pointer)
      const tolerance = HANDLE_SCREEN_TOLERANCE / scale
      const hit = hitTestBoxes(imagePoint, boxes, tolerance)
      const box = hit ? boxes.find((b) => b.id === hit.boxId) : undefined
      if (box) {
        setHoveredBox({ box, screenX: pointer.x, screenY: pointer.y })
      } else if (hoveredBox) {
        setHoveredBox(null)
      }
      return
    }

    if (hoveredBox) setHoveredBox(null)

    if (drag.mode === 'pan') {
      setPos({
        x: drag.startStagePos.x + (pointer.x - drag.startScreenPoint.x),
        y: drag.startStagePos.y + (pointer.y - drag.startScreenPoint.y),
      })
      return
    }

    const imagePoint = toImagePoint(pointer)

    if (drag.mode === 'draw-box' && drag.drawingBoxId) {
      onBoxesChange(
        boxes.map((b) => (b.id === drag.drawingBoxId ? { ...b, x2: imagePoint.x, y2: imagePoint.y } : b)),
      )
      return
    }

    if (drag.mode === 'move-box' && drag.originalBox) {
      const dx = imagePoint.x - drag.startImagePoint.x
      const dy = imagePoint.y - drag.startImagePoint.y
      const ob = drag.originalBox
      onBoxesChange(
        boxes.map((b) =>
          b.id === ob.id ? { ...b, x1: ob.x1 + dx, y1: ob.y1 + dy, x2: ob.x2 + dx, y2: ob.y2 + dy } : b,
        ),
      )
      return
    }

    if (drag.mode === 'resize-box' && drag.originalBox && drag.hit) {
      const handle = drag.hit.handle
      if (handle === 'move') return
      const resized = applyResize(drag.originalBox, handle, imagePoint)
      onBoxesChange(boxes.map((b) => (b.id === resized.id ? resized : b)))
      return
    }
  }

  function handleMouseUp() {
    const drag = dragRef.current
    if (drag?.mode === 'draw-box' && drag.drawingBoxId) {
      onBoxesChange(
        boxes
          .map((b) => (b.id === drag.drawingBoxId ? normalizeBox(b) : b))
          .filter((b) => b.id !== drag.drawingBoxId || Math.abs(b.x2 - b.x1) > 2 || Math.abs(b.y2 - b.y1) > 2),
      )
    } else if (drag?.mode === 'resize-box') {
      onBoxesChange(boxes.map((b) => (b.id === drag.hit?.boxId ? normalizeBox(b) : b)))
    }
    dragRef.current = null
  }

  function handleContextMenu(e: Konva.KonvaEventObject<PointerEvent>) {
    e.evt.preventDefault()
    const stage = stageRef.current
    if (!stage) return
    const pointer = stage.getPointerPosition()
    if (!pointer) return
    const imagePoint = toImagePoint(pointer)

    if (roiEditing || roi) {
      onRoiChange(null)
      return
    }

    const tolerance = HANDLE_SCREEN_TOLERANCE / scale
    const hit = hitTestBoxes(imagePoint, boxes, tolerance)
    if (hit) {
      onBoxesChange(boxes.filter((b) => b.id !== hit.boxId))
      if (selectedBoxId === hit.boxId) setSelectedBoxId(null)
    }
  }

  function handleTouchStart(e: Konva.KonvaEventObject<TouchEvent>) {
    e.evt.preventDefault()
    const container = containerRef.current
    if (!container) return
    const rect = container.getBoundingClientRect()
    const touches = e.evt.touches

    if (touches.length === 2) {
      const p1 = touchPoint(touches[0], rect)
      const p2 = touchPoint(touches[1], rect)
      touchRef.current = {
        mode: 'pinch',
        moved: false,
        pinchStartDistance: distance(p1, p2),
        pinchStartScale: scale,
        pinchStartMidpoint: midpoint(p1, p2),
        pinchStartStagePos: pos,
      }
      return
    }

    if (touches.length !== 1) return
    const pointer = touchPoint(touches[0], rect)

    if (roiEditing) {
      onRoiChange([...(roi ?? []), toImagePoint(pointer)])
      return
    }

    const imagePoint = toImagePoint(pointer)
    const tolerance = TOUCH_HANDLE_TOLERANCE / scale
    const hit = hitTestBoxes(imagePoint, boxes, tolerance)

    if (hit) {
      const originalBox = boxes.find((b) => b.id === hit.boxId)!
      setSelectedBoxId(hit.boxId)
      touchRef.current = {
        mode: hit.handle === 'move' ? 'move-box' : 'resize-box',
        moved: false,
        startImagePoint: imagePoint,
        startScreenPoint: pointer,
        startStagePos: pos,
        hit,
        originalBox,
      }
      return
    }

    setSelectedBoxId(null)

    if (addBoxMode) {
      const newBox: EditableBox = {
        id: generateId(),
        x1: imagePoint.x,
        y1: imagePoint.y,
        x2: imagePoint.x,
        y2: imagePoint.y,
        score: 1,
        manual: true,
      }
      onBoxesChange([...boxes, newBox])
      touchRef.current = {
        mode: 'draw-box',
        moved: false,
        startImagePoint: imagePoint,
        startScreenPoint: pointer,
        startStagePos: pos,
        drawingBoxId: newBox.id,
      }
    } else {
      touchRef.current = {
        mode: 'pan',
        moved: false,
        startImagePoint: imagePoint,
        startScreenPoint: pointer,
        startStagePos: pos,
      }
    }
  }

  function handleTouchMove(e: Konva.KonvaEventObject<TouchEvent>) {
    e.evt.preventDefault()
    const container = containerRef.current
    const touch = touchRef.current
    if (!container || !touch) return
    const rect = container.getBoundingClientRect()
    const touches = e.evt.touches

    if (touch.mode === 'pinch' && touches.length === 2) {
      const p1 = touchPoint(touches[0], rect)
      const p2 = touchPoint(touches[1], rect)
      const newDistance = distance(p1, p2)
      const mid = midpoint(p1, p2)
      const rawScale = touch.pinchStartScale! * (newDistance / touch.pinchStartDistance!)
      const minScale = initialScaleRef.current * ZOOM_MIN_FACTOR
      const maxScale = initialScaleRef.current * ZOOM_MAX_FACTOR
      const newScale = Math.min(maxScale, Math.max(minScale, rawScale))

      // Anchor on the image point under the pinch's starting midpoint, then pan to
      // follow the (possibly moving) midpoint -- so the pinch feels attached to the fingers.
      const anchorImagePoint = {
        x: (touch.pinchStartMidpoint!.x - touch.pinchStartStagePos!.x) / touch.pinchStartScale!,
        y: (touch.pinchStartMidpoint!.y - touch.pinchStartStagePos!.y) / touch.pinchStartScale!,
      }
      setScale(newScale)
      setPos({
        x: mid.x - anchorImagePoint.x * newScale,
        y: mid.y - anchorImagePoint.y * newScale,
      })
      return
    }

    if (touches.length !== 1) return
    const pointer = touchPoint(touches[0], rect)

    if (touch.startScreenPoint && distance(pointer, touch.startScreenPoint) > TAP_MOVE_THRESHOLD) {
      touch.moved = true
    }

    if (touch.mode === 'pan') {
      setPos({
        x: touch.startStagePos!.x + (pointer.x - touch.startScreenPoint!.x),
        y: touch.startStagePos!.y + (pointer.y - touch.startScreenPoint!.y),
      })
      return
    }

    const imagePoint = toImagePoint(pointer)

    if (touch.mode === 'draw-box' && touch.drawingBoxId) {
      onBoxesChange(
        boxes.map((b) => (b.id === touch.drawingBoxId ? { ...b, x2: imagePoint.x, y2: imagePoint.y } : b)),
      )
      return
    }

    if (touch.mode === 'move-box' && touch.originalBox) {
      const dx = imagePoint.x - touch.startImagePoint!.x
      const dy = imagePoint.y - touch.startImagePoint!.y
      const ob = touch.originalBox
      onBoxesChange(
        boxes.map((b) =>
          b.id === ob.id ? { ...b, x1: ob.x1 + dx, y1: ob.y1 + dy, x2: ob.x2 + dx, y2: ob.y2 + dy } : b,
        ),
      )
      return
    }

    if (touch.mode === 'resize-box' && touch.originalBox && touch.hit) {
      const handle = touch.hit.handle
      if (handle === 'move') return
      const resized = applyResize(touch.originalBox, handle, imagePoint)
      onBoxesChange(boxes.map((b) => (b.id === resized.id ? resized : b)))
      return
    }
  }

  function handleTouchEnd(e: Konva.KonvaEventObject<TouchEvent>) {
    e.evt.preventDefault()
    const touch = touchRef.current
    if (!touch) return

    if (touch.mode === 'draw-box' && touch.drawingBoxId) {
      onBoxesChange(
        boxes
          .map((b) => (b.id === touch.drawingBoxId ? normalizeBox(b) : b))
          .filter((b) => b.id !== touch.drawingBoxId || Math.abs(b.x2 - b.x1) > 2 || Math.abs(b.y2 - b.y1) > 2),
      )
    } else if (touch.mode === 'resize-box') {
      onBoxesChange(boxes.map((b) => (b.id === touch.hit?.boxId ? normalizeBox(b) : b)))
    }
    touchRef.current = null
  }

  const selectedBox = selectedBoxId ? (boxes.find((b) => b.id === selectedBoxId) ?? null) : null

  return (
    <div ref={containerRef} className="image-viewer-container">
      <Stage
        ref={stageRef}
        width={containerSize.width}
        height={containerSize.height}
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={() => setHoveredBox(null)}
        onContextMenu={handleContextMenu}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        <Layer x={pos.x} y={pos.y} scaleX={scale} scaleY={scale}>
          <KonvaImage image={bitmap} width={bitmap.width} height={bitmap.height} />
        </Layer>
        <Layer x={pos.x} y={pos.y} scaleX={scale} scaleY={scale}>
          {boxes.map((box) => (
            <Rect
              key={box.id}
              x={box.x1}
              y={box.y1}
              width={box.x2 - box.x1}
              height={box.y2 - box.y1}
              stroke={box.manual ? '#e53935' : '#1a73e8'}
              strokeWidth={(hoveredBox?.box.id === box.id || selectedBoxId === box.id ? 3.5 : 2) / scale}
              listening={false}
            />
          ))}
          {roi && roi.length > 0 && (
            <Line
              points={roi.flatMap((p) => [p.x, p.y])}
              closed={roi.length >= 3}
              stroke="#f9c74f"
              strokeWidth={2 / scale}
              fill={roi.length >= 3 ? 'rgba(249,199,79,0.25)' : undefined}
              listening={false}
            />
          )}
          {roiEditing &&
            roi?.map((p, i) => <Circle key={i} x={p.x} y={p.y} radius={5 / scale} fill="#f9c74f" listening={false} />)}
        </Layer>
      </Stage>
      {hoveredBox && (
        <div
          style={{
            position: 'absolute',
            left: hoveredBox.screenX + 12,
            top: hoveredBox.screenY + 12,
            background: 'rgba(0,0,0,0.8)',
            color: '#fff',
            padding: '3px 7px',
            borderRadius: 4,
            fontSize: 12,
            fontFamily: 'sans-serif',
            pointerEvents: 'none',
            whiteSpace: 'nowrap',
          }}
        >
          {hoveredBox.box.manual ? 'manual' : `confidence: ${hoveredBox.box.score.toFixed(2)}`}
        </div>
      )}
      {selectedBox && (
        <div
          style={{
            position: 'absolute',
            left: selectedBox.x2 * scale + pos.x,
            top: selectedBox.y1 * scale + pos.y - 36,
            display: 'flex',
            gap: 4,
            transform: 'translateX(-100%)',
          }}
        >
          <div
            style={{
              background: 'rgba(0,0,0,0.8)',
              color: '#fff',
              padding: '4px 8px',
              borderRadius: 4,
              fontSize: 12,
              fontFamily: 'sans-serif',
              whiteSpace: 'nowrap',
              display: 'flex',
              alignItems: 'center',
            }}
          >
            {selectedBox.manual ? 'manual' : `confidence: ${selectedBox.score.toFixed(2)}`}
          </div>
          <button
            type="button"
            onClick={() => {
              onBoxesChange(boxes.filter((b) => b.id !== selectedBox.id))
              setSelectedBoxId(null)
            }}
            style={{
              background: '#e53935',
              color: '#fff',
              border: 'none',
              borderRadius: 4,
              width: 32,
              height: 32,
              fontSize: 16,
              lineHeight: 1,
              cursor: 'pointer',
            }}
            aria-label="Delete box"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  )
}
