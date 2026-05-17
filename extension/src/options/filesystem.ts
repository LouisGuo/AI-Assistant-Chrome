const DB_NAME = 'PromptMonkeyFS'
const STORE_NAME = 'handles'
const HANDLE_KEY = 'directoryHandle'

function openIDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE_NAME)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export async function selectDirectory(): Promise<FileSystemDirectoryHandle> {
  return window.showDirectoryPicker({ mode: 'readwrite' })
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

export async function readFileContent(fileHandle: FileSystemFileHandle): Promise<string> {
  const file = await fileHandle.getFile()
  return file.text()
}

export async function readFileLastModified(fileHandle: FileSystemFileHandle): Promise<number> {
  const file = await fileHandle.getFile()
  return file.lastModified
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

export async function getAllScripts(dirHandle: FileSystemDirectoryHandle) {
  const { parseUserScriptMetadata } = await import('./us-parser')
  const entries = await listScriptFiles(dirHandle)
  const scripts: import('./store').ScriptItem[] = []

  for (const entry of entries) {
    try {
      const content = await readFileContent(entry.handle)
      const lastModified = await readFileLastModified(entry.handle)
      const metadata = parseUserScriptMetadata(content)
      scripts.push({
        filename: entry.name,
        name: metadata.name || entry.name.replace(/\.(user\.)?(js|css)$/, ''),
        description: metadata.description || '',
        type: entry.name.endsWith('.css') ? 'css' : 'js',
        disabled: metadata.disabled,
        active: false,
        visible: true,
        temp: false,
        lastModified,
        content,
        canUpdate: !!metadata.downloadURL,
        remote: metadata.downloadURL || null,
        match: metadata.match || [],
      })
    } catch (e) {
      console.error(`Failed to read script ${entry.name}:`, e)
    }
  }

  return scripts
}