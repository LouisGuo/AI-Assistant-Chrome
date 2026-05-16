import type { PlasmoMessaging } from "@plasmohq/messaging"
import { cleanupNetworkMonitorScript } from "../script-executor"
import { removeMonitoredTab } from "../network-listener"

export type RequestBody = void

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
  removeMonitoredTab(tabId)
  const result = await cleanupNetworkMonitorScript(tabId)
  res.send(result)
}

export default handler
