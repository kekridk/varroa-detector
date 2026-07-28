export async function getOrCreateSubdir(
  root: FileSystemDirectoryHandle,
  relativeDirPath: string,
): Promise<FileSystemDirectoryHandle> {
  if (!relativeDirPath) return root
  let dir = root
  for (const part of relativeDirPath.split('/')) {
    dir = await dir.getDirectoryHandle(part, { create: true })
  }
  return dir
}

export async function writeFile(
  dir: FileSystemDirectoryHandle,
  filename: string,
  contents: Blob | string,
): Promise<void> {
  const fileHandle = await dir.getFileHandle(filename, { create: true })
  const writable = await fileHandle.createWritable()
  await writable.write(contents)
  await writable.close()
}

/** Splits 'a/b/c.jpg' into { dir: 'a/b', base: 'c', ext: 'jpg' }. */
export function splitRelativePath(relativePath: string): { dir: string; base: string; ext: string } {
  const slashIdx = relativePath.lastIndexOf('/')
  const dir = slashIdx === -1 ? '' : relativePath.slice(0, slashIdx)
  const filename = slashIdx === -1 ? relativePath : relativePath.slice(slashIdx + 1)
  const dotIdx = filename.lastIndexOf('.')
  const base = dotIdx === -1 ? filename : filename.slice(0, dotIdx)
  const ext = dotIdx === -1 ? '' : filename.slice(dotIdx + 1)
  return { dir, base, ext }
}
