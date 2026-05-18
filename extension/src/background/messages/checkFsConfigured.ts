import type { PlasmoMessaging } from "@plasmohq/messaging"
import { getFsContext, invalidateFsCache } from "@/utils/fs-cache"
import { notifyFsConfigured, isFsConfigured } from "../badge-manager"

export type RequestBody = Record<string, never>

export type ResponseBody = {
  configured: boolean
  error?: string
}

const handler: PlasmoMessaging.MessageHandler<RequestBody, ResponseBody> = async (_req, res) => {
  try {
    invalidateFsCache()
    const { handle, granted } = await getFsContext()
    if (!handle) {
      res.send({ configured: false, error: 'NO_HANDLE' })
      return
    }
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
