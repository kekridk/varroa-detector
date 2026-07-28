const EXCLUDED_DIR_NAMES = new Set(['results', 'processed_images'])
const SUPPORTED_EXTENSIONS = /\.(jpe?g|heic|heif)$/i

export function isSupportedImageName(name: string): boolean {
  return SUPPORTED_EXTENSIONS.test(name)
}

/**
 * Structural subset of FileSystemFileHandle -- satisfied by the real thing
 * on desktop (File System Access API) and by a trivial `File` wrapper on
 * mobile/other browsers that lack it (see FileInputImageSource).
 */
export interface FileAccessor {
  getFile(): Promise<File>
}

export interface ImageEntry {
  /** Path relative to the picked root folder, using '/' separators. */
  relativePath: string
  /** Immediate parent folder's relative path (used for subfolder stats grouping). */
  subfolder: string
  name: string
  fileHandle: FileAccessor
}

async function* walk(
  dirHandle: FileSystemDirectoryHandle,
  relativePath: string,
): AsyncGenerator<ImageEntry> {
  for await (const [name, handle] of dirHandle.entries()) {
    const entryPath = relativePath ? `${relativePath}/${name}` : name

    if (handle.kind === 'directory') {
      if (EXCLUDED_DIR_NAMES.has(name.toLowerCase())) continue
      yield* walk(handle, entryPath)
    } else if (handle.kind === 'file' && isSupportedImageName(name)) {
      yield {
        relativePath: entryPath,
        subfolder: relativePath,
        name,
        fileHandle: handle,
      }
    }
  }
}

export async function pickInputFolder(): Promise<FileSystemDirectoryHandle> {
  return window.showDirectoryPicker({ id: 'varrodetector-input', mode: 'readwrite' })
}

export async function collectImages(dirHandle: FileSystemDirectoryHandle): Promise<ImageEntry[]> {
  const entries: ImageEntry[] = []
  for await (const entry of walk(dirHandle, '')) {
    entries.push(entry)
  }
  entries.sort((a, b) => a.relativePath.localeCompare(b.relativePath))
  return entries
}

export function isFileSystemAccessSupported(): boolean {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window
}
