import type { PlasmoMessaging } from "@plasmohq/messaging"
import { updateBadgeCount } from "../badge-manager"

export type RequestBody = {
  count: number
}

export type ResponseBody = {
  ok: boolean
}

const handler: PlasmoMessaging.MessageHandler<RequestBody, ResponseBody> = (req, res) => {
  const tabId = req.sender?.tab?.id
  if (tabId) {
    updateBadgeCount(tabId, req.body?.count || 0)
  }
  res.send({ ok: true })
}

export default handler
