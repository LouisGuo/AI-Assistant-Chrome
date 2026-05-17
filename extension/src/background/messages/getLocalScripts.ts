import type { PlasmoMessaging } from "@plasmohq/messaging"
import { loadSavedHandle, listScriptFiles, readFileContent, requestPermission } from "@/utils/script-fs"

export type RequestBody = Record<string, never>

export interface ScriptItem {
  name: string
  content: string
}

export type ResponseBody = {
  scripts: ScriptItem[]
  error?: string
}

const handler: PlasmoMessaging.MessageHandler<RequestBody, ResponseBody> = async (_req, res) => {
  try {
    const handle = await loadSavedHandle()
    if (!handle) {
      res.send({ scripts: [], error: 'NO_HANDLE' })
      return
    }

    const granted = await requestPermission(handle, 'readwrite')
    if (!granted) {
      res.send({ scripts: [], error: 'PERMISSION_DENIED' })
      return
    }

    const files = await listScriptFiles(handle)
    const scripts: ScriptItem[] = []

    for (const file of files) {
      try {
        const content = await readFileContent(file.handle)
        scripts.push({ name: file.name, content })
      } catch (_e) {
        // skip unreadable files
      }
    }

    res.send({ scripts })
  } catch (e: any) {
    res.send({ scripts: [], error: e.message })
  }
}

export default handler
