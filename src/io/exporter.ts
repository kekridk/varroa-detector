import JSZip from 'jszip'
import { getOrCreateSubdir, writeFile } from './fsWrite'

export interface ResultsExporter {
  /** relativeDir is relative to the results root, e.g. "images/subfolder" or "" for the root. */
  write(relativeDir: string, filename: string, contents: Blob | string): Promise<void>
  /** Called once after all writes; flushes to disk/download as needed. */
  finalize(): Promise<void>
}

/** Desktop: writes directly into `<root>/results/...` via the File System Access API. */
export class DirectWriteExporter implements ResultsExporter {
  private root: FileSystemDirectoryHandle

  constructor(root: FileSystemDirectoryHandle) {
    this.root = root
  }

  async write(relativeDir: string, filename: string, contents: Blob | string): Promise<void> {
    const fullDir = relativeDir ? `results/${relativeDir}` : 'results'
    const dir = await getOrCreateSubdir(this.root, fullDir)
    await writeFile(dir, filename, contents)
  }

  async finalize(): Promise<void> {}
}

/** Mobile / no-FSA fallback: bundles everything into one downloadable results.zip. */
export class ZipExporter implements ResultsExporter {
  private zip = new JSZip()

  async write(relativeDir: string, filename: string, contents: Blob | string): Promise<void> {
    const path = relativeDir ? `results/${relativeDir}/${filename}` : `results/${filename}`
    this.zip.file(path, contents)
  }

  async finalize(): Promise<void> {
    const blob = await this.zip.generateAsync({ type: 'blob' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'results.zip'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }
}
