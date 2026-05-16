import type { PlasmoMessaging } from "@plasmohq/messaging"
import { executeInMainWorld } from "../script-executor"

export type RequestBody = {
  code: string
}

export type ResponseBody = {
  success: boolean
  error?: string
}

const handler: PlasmoMessaging.MessageHandler<RequestBody, ResponseBody> = async (req, res) => {
  const tabId = req.sender?.tab?.id
  if (!tabId) {
    res.send({ success: false, error: "No tab ID" })
    return
  }
  const result = await executeInMainWorld(tabId, req.body!.code)
  res.send(result)
}

export default handler
