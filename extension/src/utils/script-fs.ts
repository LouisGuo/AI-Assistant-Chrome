const DB_NAME = 'PromptMonkeyFS'
const STORE_NAME = 'handles'
const HANDLE_KEY = 'directoryHandle'

let idbPromise: Promise<IDBDatabase> | null = null

function openIDB(): Promise<IDBDatabase> {
  if (!idbPromise) {
    idbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1)
      request.onupgradeneeded = () => {
        request.result.createObjectStore(STORE_NAME)
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
      request.onblocked = () => {
        console.warn('[script-fs] IndexedDB blocked, closing old connection')
        request.result?.close()
      }
    })
  }
  return idbPromise
}

export async function loadSavedHandle(): Promise<FileSystemDirectoryHandle | null> {
  try {
    const db = await openIDB()
    const tx = db.transaction(STORE_NAME, 'readonly')
    const request = tx.objectStore(STORE_NAME).get(HANDLE_KEY)
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result || null)
      request.onerror = () => reject(request.error)
    })
  } catch {
    return null
  }
}

export async function saveHandleToIDB(handle: FileSystemDirectoryHandle): Promise<void> {
  const db = await openIDB()
  const tx = db.transaction(STORE_NAME, 'readwrite')
  tx.objectStore(STORE_NAME).put(handle, HANDLE_KEY)
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

export async function selectDirectory(): Promise<FileSystemDirectoryHandle> {
  return window.showDirectoryPicker({ mode: 'readwrite' })
}

export async function checkPermission(
  handle: FileSystemDirectoryHandle,
  mode: 'read' | 'readwrite' = 'readwrite'
): Promise<PermissionState> {
  return handle.queryPermission({ mode })
}

export async function requestPermission(
  handle: FileSystemDirectoryHandle,
  mode: 'read' | 'readwrite' = 'readwrite'
): Promise<boolean> {
  const options = { mode }
  if ((await handle.queryPermission(options)) === 'granted') {
    return true
  }
  if ((await handle.requestPermission(options)) === 'granted') {
    return true
  }
  return false
}

export async function listScriptFiles(
  dirHandle: FileSystemDirectoryHandle
): Promise<Array<{ name: string; handle: FileSystemFileHandle }>> {
  const files: Array<{ name: string; handle: FileSystemFileHandle }> = []
  for await (const [name, handle] of dirHandle.entries()) {
    if (handle.kind === 'file' && (name.endsWith('.user.js') || name.endsWith('.user.css'))) {
      files.push({ name, handle: handle as FileSystemFileHandle })
    }
  }
  return files
}

export interface FileReadResult {
  content: string
  lastModified: number
}

export async function readFile(fileHandle: FileSystemFileHandle): Promise<FileReadResult> {
  const file = await fileHandle.getFile()
  return {
    content: await file.text(),
    lastModified: file.lastModified,
  }
}

export async function writeFileContent(
  dirHandle: FileSystemDirectoryHandle,
  filename: string,
  content: string
): Promise<void> {
  const fileHandle = await dirHandle.getFileHandle(filename, { create: true })
  const writable = await fileHandle.createWritable()
  await writable.write(content)
  await writable.close()
}

export async function deleteFile(
  dirHandle: FileSystemDirectoryHandle,
  filename: string
): Promise<void> {
  await dirHandle.removeEntry(filename)
}

export async function readFileContent(fileHandle: FileSystemFileHandle): Promise<string> {
  const { content } = await readFile(fileHandle)
  return content
}

export async function readFileLastModified(fileHandle: FileSystemFileHandle): Promise<number> {
  const { lastModified } = await readFile(fileHandle)
  return lastModified
}
