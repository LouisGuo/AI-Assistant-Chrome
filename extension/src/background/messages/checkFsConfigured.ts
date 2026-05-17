import type { PlasmoMessaging } from "@plasmohq/messaging"
import { loadSavedHandle, requestPermission } from "@/utils/script-fs"
import { notifyFsConfigured, isFsConfigured } from "../badge-manager"

export type RequestBody = Record<string, never>

export type ResponseBody = {
  configured: boolean
  error?: string
}

const handler: PlasmoMessaging.MessageHandler<RequestBody, ResponseBody> = async (_req, res) => {
  try {
    const handle = await loadSavedHandle()
    if (!handle) {
      res.send({ configured: false, error: 'NO_HANDLE' })
      return
    }
    const granted = await requestPermission(handle, 'readwrite')
    if (granted) {
      notifyFsConfigured()
    }
    res.send({ configured: granted })
  } catch (e: any) {
    res.send({ configured: false, error: e.message })
  }
}

export { notifyFsConfigured, isFsConfigured }
export default handler
