import type { ImageEntry } from './folder'
import type { EditableBox } from '../canvas/types'
import type { Point } from '../canvas/geometry'
import type { ResultsExporter } from './exporter'
import { getFinalBoxes } from '../state/filtering'
import { decodeImageFile } from '../imaging/decode'
import { drawAnnotatedImage } from './annotate'
import { boxesToYoloText } from './yoloLabels'
import { toCsv } from './csv'
import { splitRelativePath } from './fsWrite'

export interface SaveResultsDeps {
  exporter: ResultsExporter
  images: ImageEntry[]
  getMasterBoxes: (relativePath: string) => EditableBox[]
  getThreshold: (relativePath: string) => number
  getRoi: (relativePath: string) => Point[] | null
  onProgress?: (done: number, total: number, currentName: string) => void
}

interface SubfolderStat {
  count: number
  imageNames: string[]
  thresholds: Set<number>
}

function joinDir(...parts: string[]): string {
  return parts.filter(Boolean).join('/')
}

/** Port of save_results(): writes results/{images,labels,all_information}, statistics CSVs, roi.txt, settings.txt. */
export async function saveResults({
  exporter,
  images,
  getMasterBoxes,
  getThreshold,
  getRoi,
  onProgress,
}: SaveResultsDeps): Promise<void> {
  const finalBoxesByPath = new Map<string, EditableBox[]>()
  const subfolderStats = new Map<string, SubfolderStat>()

  // Pass 1: compute final boxes + subfolder aggregates for every image up front,
  // so per-image CSV rows can reference consistent subfolder/total counts.
  for (const img of images) {
    const master = getMasterBoxes(img.relativePath)
    const threshold = getThreshold(img.relativePath)
    const roi = getRoi(img.relativePath)
    const finalBoxes = getFinalBoxes(master, threshold, roi)
    finalBoxesByPath.set(img.relativePath, finalBoxes)

    const subfolderKey = img.subfolder || 'root'
    const stat = subfolderStats.get(subfolderKey) ?? { count: 0, imageNames: [], thresholds: new Set() }
    stat.count += finalBoxes.length
    stat.imageNames.push(img.name)
    stat.thresholds.add(threshold)
    subfolderStats.set(subfolderKey, stat)
  }

  const totalCount = [...subfolderStats.values()].reduce((sum, s) => sum + s.count, 0)

  const csvRows: (string | number)[][] = []
  const roiTextParts: string[] = []

  // Pass 2: write per-image annotated JPEG + YOLO labels (filtered + all_information).
  let done = 0
  for (const img of images) {
    onProgress?.(done, images.length, img.relativePath)

    const finalBoxes = finalBoxesByPath.get(img.relativePath)!
    const threshold = getThreshold(img.relativePath)
    const roi = getRoi(img.relativePath)
    const { dir, base } = splitRelativePath(img.relativePath)

    const file = await img.fileHandle.getFile()
    const { bitmap, width, height } = await decodeImageFile(file)

    const annotatedCanvas = drawAnnotatedImage(bitmap, finalBoxes, roi)
    const annotatedBlob = await annotatedCanvas.convertToBlob({ type: 'image/jpeg', quality: 0.92 })
    await exporter.write(joinDir('images', dir), `${base}.jpg`, annotatedBlob)
    await exporter.write(joinDir('labels', dir), `${base}.txt`, boxesToYoloText(finalBoxes, width, height))

    const master = getMasterBoxes(img.relativePath)
    const allBoxes01 = master.filter((b) => b.score >= 0.1)
    await exporter.write(joinDir('all_information', dir), `${base}.txt`, boxesToYoloText(allBoxes01, width, height))

    const subfolderKey = img.subfolder || 'root'
    csvRows.push([
      img.relativePath,
      threshold.toFixed(2),
      finalBoxes.length,
      subfolderStats.get(subfolderKey)!.count,
      totalCount,
    ])

    if (roi && roi.length >= 3) {
      const lines = [`Image: ${img.relativePath}`, 'ROI Points:']
      roi.forEach((p, i) => lines.push(`  Point ${i + 1}: (${p.x.toFixed(2)}, ${p.y.toFixed(2)})`))
      roiTextParts.push(lines.join('\n') + '\n')
    }

    done++
    onProgress?.(done, images.length, img.relativePath)
  }

  await exporter.write(
    '',
    'statistics.csv',
    toCsv(['filename', 'threshold', 'varroa_count', 'subfolder_count', 'total_count'], csvRows),
  )

  const subfolderRows: (string | number)[][] = [...subfolderStats.entries()].map(([folderName, stat]) => {
    const thresholds = [...stat.thresholds]
    const thresholdStr = thresholds.length === 1 ? thresholds[0].toFixed(2) : 'Multiple'
    return [folderName, stat.count, thresholdStr, stat.imageNames.length, stat.imageNames.join(', ')]
  })
  await exporter.write(
    '',
    'statistics_subfolders.csv',
    toCsv(['folder_name', 'num_varroa_mites_folder', 'threshold', 'num_images', 'name_images'], subfolderRows),
  )

  if (roiTextParts.length > 0) {
    await exporter.write('', 'roi.txt', roiTextParts.join('\n'))
  }

  const settingsLines: string[] = []
  for (const img of images) {
    const threshold = getThreshold(img.relativePath)
    const roi = getRoi(img.relativePath)
    settingsLines.push(`[${img.relativePath}]`)
    settingsLines.push(`confidence_threshold=${threshold.toFixed(4)}`)
    settingsLines.push('string_detection=false')
    if (roi && roi.length >= 3) {
      settingsLines.push(`roi=${roi.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(';')}`)
    } else {
      settingsLines.push('roi=none')
    }
    settingsLines.push('')
  }
  await exporter.write('', 'settings.txt', settingsLines.join('\n'))

  await exporter.finalize()
}
