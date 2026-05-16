import type { PlasmoMessaging } from "@plasmohq/messaging"
import { executeScriptInMainWorldForStorage } from "../script-executor"

export type RequestBody = {
  storageType: "local" | "session"
}

export type ResponseBody = {
  success: boolean
  data: Record<string, string>
  error?: string
}

const handler: PlasmoMessaging.MessageHandler<RequestBody, ResponseBody> = async (req, res) => {
  const tabId = req.sender?.tab?.id
  if (!tabId) {
    res.send({ success: false, data: {}, error: "No tab ID" })
    return
  }
  try {
    const data = await executeScriptInMainWorldForStorage(tabId, req.body!.storageType)
    if (data && "__error" in data) {
      res.send({ success: false, data: {}, error: (data as any).__error })
    } else {
      res.send({ success: true, data: data as Record<string, string> })
    }
  } catch (e: any) {
    res.send({ success: false, data: {}, error: e.message })
  }
}

export default handler
