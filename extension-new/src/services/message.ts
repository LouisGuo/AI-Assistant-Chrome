import { sendToBackground } from "@plasmohq/messaging"
import type { RequestBody as UpdateBadgeReq, ResponseBody as UpdateBadgeRes } from "@/background/messages/updateBadge"
import type { RequestBody as ExecuteReq, ResponseBody as ExecuteRes } from "@/background/messages/executeInMainWorld"
import type { RequestBody as InjectReq, ResponseBody as InjectRes } from "@/background/messages/injectNetworkMonitor"
import type { RequestBody as RemoveReq, ResponseBody as RemoveRes } from "@/background/messages/removeNetworkMonitor"
import type { RequestBody as GetCookiesReq, ResponseBody as GetCookiesRes } from "@/background/messages/getCookies"
import type { RequestBody as GetStorageReq, ResponseBody as GetStorageRes } from "@/background/messages/getPageStorage"
import type { ContentMessage } from "@/types/message"

// ── Content → Background (via Plasmo messaging) ──────────────────────

export function sendExecuteInMainWorld(code: string): Promise<ExecuteRes> {
  return sendToBackground<ExecuteReq, ExecuteRes>({
    name: "executeInMainWorld",
    body: { code },
  })
}

export function sendInjectNetworkMonitor(): Promise<InjectRes> {
  return sendToBackground<InjectReq, InjectRes>({
    name: "injectNetworkMonitor",
  })
}

export function sendRemoveNetworkMonitor(): Promise<RemoveRes> {
  return sendToBackground<RemoveReq, RemoveRes>({
    name: "removeNetworkMonitor",
  })
}

export function sendUpdateBadge(count: number): Promise<UpdateBadgeRes> {
  return sendToBackground<UpdateBadgeReq, UpdateBadgeRes>({
    name: "updateBadge",
    body: { count },
  })
}

export function sendGetCookies(): Promise<GetCookiesRes> {
  return sendToBackground<GetCookiesReq, GetCookiesRes>({
    name: "getCookies",
  })
}

export function sendGetPageStorage(
  storageType: "local" | "session"
): Promise<GetStorageRes> {
  return sendToBackground<GetStorageReq, GetStorageRes>({
    name: "getPageStorage",
    body: { storageType },
  })
}

// ── Background → Content (typed chrome.tabs.sendMessage wrapper) ─────

export function sendToTab<T extends ContentMessage>(tabId: number, message: T): void {
  chrome.tabs.sendMessage(tabId, message).catch(() => {})
}

// ── Content Script listener (non-React, for plain TS content scripts) ─

export function onContentMessage<T extends ContentMessage>(
  type: T["type"],
  handler: (message: T) => void
): () => void {
  const listener = (message: any) => {
    if (message.type === type) handler(message as T)
  }
  chrome.runtime.onMessage.addListener(listener)
  return () => chrome.runtime.onMessage.removeListener(listener)
}
