import type { PlasmoMessaging } from "@plasmohq/messaging"
import { loadSavedHandle, listScriptFiles, readFileContent, requestPermission } from "@/utils/script-fs"

export type RequestBody = {
  filename: string
}

export type ResponseBody = {
  content: string
  error?: string
}

const handler: PlasmoMessaging.MessageHandler<RequestBody, ResponseBody> = async (req, res) => {
  try {
    const handle = await loadSavedHandle()
    if (!handle) {
      res.send({ content: '', error: 'NO_HANDLE' })
      return
    }

    const granted = await requestPermission(handle, 'readwrite')
    if (!granted) {
      res.send({ content: '', error: 'PERMISSION_DENIED' })
      return
    }

    const files = await listScriptFiles(handle)
    const target = files.find(f => f.name === req.body!.filename)
    if (!target) {
      res.send({ content: '', error: 'FILE_NOT_FOUND' })
      return
    }

    const content = await readFileContent(target.handle)
    res.send({ content })
  } catch (e: any) {
    res.send({ content: '', error: e.message })
  }
}

export default handler
