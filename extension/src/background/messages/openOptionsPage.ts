import type { PlasmoMessaging } from "@plasmohq/messaging"

export type RequestBody = Record<string, never>

export type ResponseBody = {
  ok: boolean
}

const handler: PlasmoMessaging.MessageHandler<RequestBody, ResponseBody> = (_req, res) => {
  chrome.runtime.openOptionsPage()
  res.send({ ok: true })
}

export default handler
