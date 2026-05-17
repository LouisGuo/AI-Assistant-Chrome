import type { PlasmoMessaging } from "@plasmohq/messaging"
import { getFsContext, invalidateFsCache } from "@/utils/fs-cache"
import { writeFileContent } from "@/utils/script-fs"

export type RequestBody = {
  filename: string
  content: string
}

export type ResponseBody = {
  success: boolean
  error?: string
}

const handler: PlasmoMessaging.MessageHandler<RequestBody, ResponseBody> = async (req, res) => {
  try {
    const { handle, granted } = await getFsContext()
    if (!handle) {
      res.send({ success: false, error: 'NO_HANDLE' })
      return
    }
    if (!granted) {
      res.send({ success: false, error: 'PERMISSION_DENIED' })
      return
    }

    await writeFileContent(handle, req.body!.filename, req.body!.content)
    invalidateFsCache()
    res.send({ success: true })
  } catch (e: any) {
    res.send({ success: false, error: e.message })
  }
}

export default handler
