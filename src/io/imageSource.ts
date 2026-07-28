import type { ImageEntry } from './folder'
import { pickInputFolder, collectImages, isSupportedImageName } from './folder'

export interface ImageSource {
  pickImages(): Promise<ImageEntry[]>
}

/** Desktop: File System Access API folder picker + recursive walk. */
export class FileSystemAccessImageSource implements ImageSource {
  rootHandle: FileSystemDirectoryHandle | null = null

  async pickImages(): Promise<ImageEntry[]> {
    const dirHandle = await pickInputFolder()
    this.rootHandle = dirHandle
    return collectImages(dirHandle)
  }
}

function createFileInput(options: { multiple: boolean; capture?: 'environment' }): HTMLInputElement {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = 'image/jpeg,image/jpg,.heic,.heif'
  input.multiple = options.multiple
  if (options.capture) input.setAttribute('capture', options.capture)
  input.style.position = 'fixed'
  input.style.top = '-1000px'
  return input
}

function filesToEntries(files: File[]): ImageEntry[] {
  return files.filter((f) => isSupportedImageName(f.name)).map((file) => ({
    relativePath: file.name,
    subfolder: '',
    name: file.name,
    fileHandle: { getFile: async () => file },
  }))
}

function pickWithInput(input: HTMLInputElement): Promise<ImageEntry[]> {
  return new Promise((resolve) => {
    document.body.appendChild(input)
    input.addEventListener(
      'change',
      () => {
        const entries = filesToEntries(Array.from(input.files ?? []))
        document.body.removeChild(input)
        resolve(entries)
      },
      { once: true },
    )
    input.click()
  })
}

/**
 * Mobile / no-FSA-support fallback: no folder access, so this exposes two
 * distinct pickers (camera capture vs. gallery multi-select) rather than one
 * combined input -- browsers handle `capture` + `multiple` together
 * inconsistently, so keeping them separate is the reliable cross-platform
 * approach. Each call appends to the caller's image list rather than
 * replacing it, supporting "take a few more photos" sessions.
 */
export class FileInputImageSource implements ImageSource {
  async pickImages(): Promise<ImageEntry[]> {
    return this.pickFromLibrary()
  }

  async captureFromCamera(): Promise<ImageEntry[]> {
    return pickWithInput(createFileInput({ multiple: false, capture: 'environment' }))
  }

  async pickFromLibrary(): Promise<ImageEntry[]> {
    return pickWithInput(createFileInput({ multiple: true }))
  }
}
