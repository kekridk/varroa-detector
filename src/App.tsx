import { useEffect, useRef, useState } from 'react'
import { decodeImageFile } from './imaging/decode'
import { useBatchProcessor } from './state/batch'
import { isFileSystemAccessSupported } from './io/folder'
import { FileInputImageSource } from './io/imageSource'
import { DirectWriteExporter, ZipExporter } from './io/exporter'
import { useIsMobileLayout } from './state/useIsMobileLayout'
import { getFinalBoxes, reconcileFilteredEdit, DEFAULT_CONFIDENCE_THRESHOLD } from './state/filtering'
import { saveResults } from './io/saveResults'
import { ImageViewer } from './canvas/ImageViewer'
import { DebugPanel } from './debug/DebugPanel'
import { logDebug } from './debug/debugLog'
import { generateId } from './utils/id'
import type { EditableBox } from './canvas/types'
import type { Point } from './canvas/geometry'
import './App.css'

function detectionsToEditableBoxes(detections: { x1: number; y1: number; x2: number; y2: number; score: number }[]): EditableBox[] {
  return detections.map((d) => ({
    id: generateId(),
    x1: d.x1,
    y1: d.y1,
    x2: d.x2,
    y2: d.y2,
    score: d.score,
    manual: false,
  }))
}

function App() {
  const [selectedPath, setSelectedPath] = useState<string | null>(null)
  const [selectedBitmap, setSelectedBitmap] = useState<ImageBitmap | null>(null)
  const [editedBoxes, setEditedBoxes] = useState<Record<string, EditableBox[]>>({})
  const [roiByImage, setRoiByImage] = useState<Record<string, Point[] | null>>({})
  const [confidenceThresholds, setConfidenceThresholds] = useState<Record<string, number>>({})
  const [roiEditing, setRoiEditing] = useState(false)
  const [addBoxMode, setAddBoxMode] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveProgress, setSaveProgress] = useState<{ done: number; total: number; name: string } | null>(null)
  const [saveStatus, setSaveStatus] = useState('')
  const fsaSupported = isFileSystemAccessSupported()
  const isMobile = useIsMobileLayout()
  const fileInputSource = useRef(new FileInputImageSource()).current

  const { images, results, progress, processing, rootHandle, loadFolder, addImages, processAll } =
    useBatchProcessor()

  async function handleCaptureCamera() {
    try {
      logDebug('Opening camera capture...')
      const entries = await fileInputSource.captureFromCamera()
      logDebug(`Camera capture returned ${entries.length} file(s): ${entries.map((e) => e.name).join(', ')}`)
      addImages(entries)
    } catch (err) {
      logDebug(`ERROR in handleCaptureCamera: ${err instanceof Error ? (err.stack ?? err.message) : String(err)}`)
    }
  }

  async function handlePickLibrary() {
    try {
      logDebug('Opening photo library picker...')
      const entries = await fileInputSource.pickFromLibrary()
      logDebug(`Library picker returned ${entries.length} file(s): ${entries.map((e) => e.name).join(', ')}`)
      addImages(entries)
    } catch (err) {
      logDebug(`ERROR in handlePickLibrary: ${err instanceof Error ? (err.stack ?? err.message) : String(err)}`)
    }
  }

  // The master (unfiltered) box list for an image: user edits if the image
  // has been opened in the viewer, otherwise the raw cached detections.
  function getMasterBoxes(relativePath: string): EditableBox[] {
    if (editedBoxes[relativePath]) return editedBoxes[relativePath]
    const result = results[relativePath]
    return result ? detectionsToEditableBoxes(result.detections) : []
  }

  function getFinalBoxesForImage(relativePath: string): EditableBox[] {
    const master = getMasterBoxes(relativePath)
    const threshold = confidenceThresholds[relativePath] ?? DEFAULT_CONFIDENCE_THRESHOLD
    const roi = roiByImage[relativePath] ?? null
    return getFinalBoxes(master, threshold, roi)
  }

  async function handleSaveResults() {
    if (images.length === 0) return
    setSaving(true)
    setSaveStatus('')
    setSaveProgress({ done: 0, total: images.length, name: '' })
    try {
      const exporter = rootHandle ? new DirectWriteExporter(rootHandle) : new ZipExporter()
      await saveResults({
        exporter,
        images,
        getMasterBoxes,
        getThreshold: (path) => confidenceThresholds[path] ?? DEFAULT_CONFIDENCE_THRESHOLD,
        getRoi: (path) => roiByImage[path] ?? null,
        onProgress: (done, total, name) => setSaveProgress({ done, total, name }),
      })
      setSaveStatus(
        rootHandle
          ? `Saved results for ${images.length} images to results/.`
          : `Downloaded results.zip with ${images.length} images.`,
      )
    } catch (err) {
      setSaveStatus(`Error saving results: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setSaving(false)
      setSaveProgress(null)
    }
  }

  async function viewImage(relativePath: string) {
    setSelectedPath(relativePath)
    const result = results[relativePath]
    if (!result) return
    try {
      logDebug(`Decoding "${relativePath}" for viewing...`)
      const file = await result.entry.fileHandle.getFile()
      const { bitmap } = await decodeImageFile(file)
      logDebug(`Decoded "${relativePath}": ${bitmap.width}x${bitmap.height}`)
      setSelectedBitmap(bitmap)

      if (!editedBoxes[relativePath]) {
        setEditedBoxes((prev) => ({ ...prev, [relativePath]: detectionsToEditableBoxes(result.detections) }))
      }
    } catch (err) {
      logDebug(`ERROR viewing "${relativePath}": ${err instanceof Error ? (err.stack ?? err.message) : String(err)}`)
    }
  }

  useEffect(() => {
    if (!processing && selectedPath && results[selectedPath] && !selectedBitmap) {
      void viewImage(selectedPath)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [processing])

  const currentThreshold = selectedPath ? (confidenceThresholds[selectedPath] ?? DEFAULT_CONFIDENCE_THRESHOLD) : DEFAULT_CONFIDENCE_THRESHOLD
  const currentRoi = selectedPath ? (roiByImage[selectedPath] ?? null) : null
  const currentMasterBoxes = selectedPath ? getMasterBoxes(selectedPath) : []
  const currentFilteredBoxes = selectedPath ? getFinalBoxes(currentMasterBoxes, currentThreshold, currentRoi) : []

  const selectedImage = selectedPath ? images.find((img) => img.relativePath === selectedPath) : undefined
  const subfolderCount = selectedImage
    ? images
        .filter((img) => img.subfolder === selectedImage.subfolder)
        .reduce((sum, img) => sum + getFinalBoxesForImage(img.relativePath).length, 0)
    : 0
  const totalCount = images.reduce((sum, img) => sum + getFinalBoxesForImage(img.relativePath).length, 0)

  return (
    <div className="app">
      <header className="app-header">
        <h1>VarroDetector</h1>
        <span className="subtitle">Varroa mite counting, entirely in your browser</span>
      </header>

      <div className="card">
        <h2>1. Select photos</h2>
        <div className="toolbar">
          {fsaSupported ? (
            <button className="btn primary" type="button" disabled={processing} onClick={() => void loadFolder()}>
              Select Input Folder
            </button>
          ) : (
            <>
              <button className="btn primary" type="button" disabled={processing} onClick={() => void handleCaptureCamera()}>
                Take Photo
              </button>
              <button className="btn" type="button" disabled={processing} onClick={() => void handlePickLibrary()}>
                Choose Photos
              </button>
            </>
          )}
          <button
            className="btn"
            type="button"
            disabled={images.length === 0 || processing}
            onClick={() => void processAll()}
          >
            Process All ({images.length} images found)
          </button>
          <button
            className="btn success"
            type="button"
            disabled={images.length === 0 || processing || saving}
            onClick={() => void handleSaveResults()}
          >
            {rootHandle ? 'Save Results' : 'Download Results (.zip)'}
          </button>
        </div>

        {progress.total > 0 && (
          <div className="progress">
            Processing: {progress.done} / {progress.total}
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
            </div>
          </div>
        )}

        {saveProgress && (
          <div className="progress">
            Saving: {saveProgress.done} / {saveProgress.total} {saveProgress.name && `(${saveProgress.name})`}
            <div className="progress-track">
              <div
                className="progress-fill success"
                style={{ width: `${(saveProgress.done / Math.max(1, saveProgress.total)) * 100}%` }}
              />
            </div>
          </div>
        )}
        {saveStatus && <p className="status-text">{saveStatus}</p>}

        {images.length > 0 && (
          <details className="image-list-details" open={!isMobile}>
            <summary>
              {images.length} photo{images.length !== 1 ? 's' : ''} in session
              {selectedPath ? ` — viewing ${selectedPath}` : ''}
            </summary>
            <ul className="image-list">
              {images.map((img) => {
                const result = results[img.relativePath]
                const count = result ? getFinalBoxesForImage(img.relativePath).length : undefined
                return (
                  <li key={img.relativePath}>
                    <button
                      type="button"
                      className={`image-list-item${selectedPath === img.relativePath ? ' selected' : ''}`}
                      onClick={() => void viewImage(img.relativePath)}
                      disabled={!result}
                    >
                      {img.relativePath}
                      {result &&
                        (result.error ? ` — ERROR: ${result.error}` : ` — ${count} mites (${result.backend})`)}
                    </button>
                  </li>
                )
              })}
            </ul>
          </details>
        )}
      </div>

      {selectedBitmap && selectedPath && (
        <div className="card">
          <h2>2. Review: {selectedPath}</h2>
          <p className="hint-text">
            Mouse: drag empty area to add box, drag edge/corner to resize, drag body to move, right-click to delete,
            middle-drag to pan, wheel to zoom. Touch: 1-finger drag pans (or draws a box in Add Box mode), pinch to
            zoom, tap a box to select it and show a delete button.
          </p>

          <div className="viewer-controls">
            <div className="threshold-control">
              <label>
                Confidence threshold: {currentThreshold.toFixed(2)}
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.01}
                  value={currentThreshold}
                  onChange={(e) =>
                    setConfidenceThresholds((prev) => ({ ...prev, [selectedPath]: Number(e.target.value) }))
                  }
                />
              </label>
              <button
                className="btn"
                type="button"
                onClick={() =>
                  setConfidenceThresholds((prev) => {
                    const next = { ...prev }
                    for (const img of images) next[img.relativePath] = currentThreshold
                    return next
                  })
                }
              >
                Apply to all images
              </button>
            </div>

            <div className="toolbar">
              <button
                className="btn"
                type="button"
                onClick={() => setAddBoxMode((v) => !v)}
                title="On touch devices, a single-finger drag pans by default -- enable this to draw a box instead."
              >
                {addBoxMode ? 'Add Box mode: ON (tap to disable)' : 'Add Box mode (for touch)'}
              </button>
              <button className="btn" type="button" onClick={() => setRoiEditing((v) => !v)}>
                {roiEditing ? 'Editing ROI (click here to exit)' : 'Edit ROI'}
              </button>
              {currentRoi && (
                <button
                  className="btn"
                  type="button"
                  onClick={() => setRoiByImage((prev) => ({ ...prev, [selectedPath]: null }))}
                >
                  Clear ROI
                </button>
              )}
            </div>
          </div>

          <div className="stats-line">
            Current image: <strong>{currentFilteredBoxes.length}</strong> mites{currentRoi ? ' (in ROI)' : ''} —
            Subfolder: <strong>{subfolderCount}</strong> — Total: <strong>{totalCount}</strong>
          </div>

          <ImageViewer
            bitmap={selectedBitmap}
            boxes={currentFilteredBoxes}
            onBoxesChange={(newFiltered) =>
              setEditedBoxes((prev) => ({
                ...prev,
                [selectedPath]: reconcileFilteredEdit(currentMasterBoxes, currentFilteredBoxes, newFiltered),
              }))
            }
            roi={currentRoi}
            onRoiChange={(roi) => setRoiByImage((prev) => ({ ...prev, [selectedPath]: roi }))}
            roiEditing={roiEditing}
            addBoxMode={addBoxMode}
          />
        </div>
      )}

      <DebugPanel />
    </div>
  )
}

export default App
