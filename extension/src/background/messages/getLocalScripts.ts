import type { PlasmoMessaging } from "@plasmohq/messaging"
import { getFsContext } from "@/utils/fs-cache"
import { listScriptFiles, readFile } from "@/utils/script-fs"
import { dedupRequest } from "@/utils/request-dedup"

export type RequestBody = Record<string, never>

export interface ScriptItem {
  name: string
  content: string
}

export type ResponseBody = {
  scripts: ScriptItem[]
  error?: string
}

async function loadAllScripts(): Promise<ResponseBody> {
  const { handle, granted } = await getFsContext()
  if (!handle) {
    return { scripts: [], error: 'NO_HANDLE' }
  }
  if (!granted) {
    return { scripts: [], error: 'PERMISSION_DENIED' }
  }

  const files = await listScriptFiles(handle)
  const scripts: ScriptItem[] = []

  for (const file of files) {
    try {
      const { content } = await readFile(file.handle)
      scripts.push({ name: file.name, content })
    } catch (_e) {
      // skip unreadable files
    }
  }

  return { scripts }
}

const handler: PlasmoMessaging.MessageHandler<RequestBody, ResponseBody> = async (_req, res) => {
  try {
    const result = await dedupRequest('getLocalScripts', loadAllScripts)
    res.send(result)
  } catch (e: any) {
    res.send({ scripts: [], error: e.message })
  }
}

export default handler
