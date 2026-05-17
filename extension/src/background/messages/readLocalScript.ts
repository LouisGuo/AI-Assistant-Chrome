import type { PlasmoMessaging } from "@plasmohq/messaging"
import { getFsContext } from "@/utils/fs-cache"
import { listScriptFiles, readFile } from "@/utils/script-fs"

export type RequestBody = {
  filename: string
}

export type ResponseBody = {
  content: string
  error?: string
}

const handler: PlasmoMessaging.MessageHandler<RequestBody, ResponseBody> = async (req, res) => {
  try {
    const { handle, granted } = await getFsContext()
    if (!handle) {
      res.send({ content: '', error: 'NO_HANDLE' })
      return
    }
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

    const { content } = await readFile(target.handle)
    res.send({ content })
  } catch (e: any) {
    res.send({ content: '', error: e.message })
  }
}

export default handler
