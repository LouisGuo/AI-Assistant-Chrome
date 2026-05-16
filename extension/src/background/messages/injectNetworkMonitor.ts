import type { PlasmoMessaging } from "@plasmohq/messaging"
import { injectNetworkMonitorScript } from "../script-executor"
import { addMonitoredTab } from "../network-listener"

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
  addMonitoredTab(tabId)
  const result = await injectNetworkMonitorScript(tabId)
  res.send(result)
}

export default handler
