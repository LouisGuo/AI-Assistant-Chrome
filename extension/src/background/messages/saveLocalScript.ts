import type { PlasmoMessaging } from "@plasmohq/messaging"
import { loadSavedHandle, requestPermission, writeFileContent } from "@/utils/script-fs"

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
    const handle = await loadSavedHandle()
    if (!handle) {
      res.send({ success: false, error: 'NO_HANDLE' })
      return
    }

    const granted = await requestPermission(handle, 'readwrite')
    if (!granted) {
      res.send({ success: false, error: 'PERMISSION_DENIED' })
      return
    }

    await writeFileContent(handle, req.body!.filename, req.body!.content)
    res.send({ success: true })
  } catch (e: any) {
    res.send({ success: false, error: e.message })
  }
}

export default handler
