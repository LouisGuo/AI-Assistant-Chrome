export {
  loadSavedHandle,
  saveHandleToIDB,
  selectDirectory,
  checkPermission,
  requestPermission,
  listScriptFiles,
  readFile,
  writeFileContent,
  deleteFile,
} from '../utils/script-fs'

import { listScriptFiles, readFile } from '../utils/script-fs'
import { parseUserScriptMetadata } from './us-parser'
import type { ScriptItem } from './store'

export async function getAllScripts(dirHandle: FileSystemDirectoryHandle): Promise<ScriptItem[]> {
  const entries = await listScriptFiles(dirHandle)
  const scripts: ScriptItem[] = []

  for (const entry of entries) {
    try {
      const { content, lastModified } = await readFile(entry.handle)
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
