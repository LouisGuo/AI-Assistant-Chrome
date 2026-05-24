/**
 * Plasmo message handler that proxies evaluateInMainWorld() — runs arbitrary
 * JS in the page's main world and returns its (JSON-serializable) result.
 *
 * Used by the Agent Mode `run_script` tool. Distinct from `executeInMainWorld`
 * which is fire-and-forget (no return value).
 */

import type { PlasmoMessaging } from "@plasmohq/messaging"
import { evaluateInMainWorld } from "../script-executor"

export type RequestBody = {
  code: string
  timeoutMs?: number
}

export type ResponseBody = {
  success: boolean
  result?: unknown
  error?: string
}

const handler: PlasmoMessaging.MessageHandler<RequestBody, ResponseBody> = async (req, res) => {
  const tabId = req.sender?.tab?.id
  if (!tabId) {
    res.send({ success: false, error: "No tab ID" })
    return
  }
  const code = req.body?.code || ''
  const timeoutMs = typeof req.body?.timeoutMs === 'number' ? req.body.timeoutMs : undefined
  const result = await evaluateInMainWorld(tabId, code, timeoutMs)
  res.send(result)
}

export default handler
