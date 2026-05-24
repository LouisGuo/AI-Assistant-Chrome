import { sendToBackground } from "@plasmohq/messaging"
import type { RequestBody as UpdateBadgeReq, ResponseBody as UpdateBadgeRes } from "@/background/messages/updateBadge"
import type { RequestBody as ExecuteReq, ResponseBody as ExecuteRes } from "@/background/messages/executeInMainWorld"
import type { RequestBody as EvaluateReq, ResponseBody as EvaluateRes } from "@/background/messages/evaluateInMainWorld"
import type { RequestBody as InjectReq, ResponseBody as InjectRes } from "@/background/messages/injectNetworkMonitor"
import type { RequestBody as RemoveReq, ResponseBody as RemoveRes } from "@/background/messages/removeNetworkMonitor"
import type { RequestBody as GetCookiesReq, ResponseBody as GetCookiesRes } from "@/background/messages/getCookies"
import type { RequestBody as GetStorageReq, ResponseBody as GetStorageRes } from "@/background/messages/getPageStorage"
import type { RequestBody as GetLocalScriptsReq, ResponseBody as GetLocalScriptsRes } from "@/background/messages/getLocalScripts"
import type { RequestBody as ReadLocalScriptReq, ResponseBody as ReadLocalScriptRes } from "@/background/messages/readLocalScript"
import type { RequestBody as CheckFsConfiguredReq, ResponseBody as CheckFsConfiguredRes } from "@/background/messages/checkFsConfigured"
import type { RequestBody as SaveLocalScriptReq, ResponseBody as SaveLocalScriptRes } from "@/background/messages/saveLocalScript"
import type { RequestBody as OpenOptionsPageReq, ResponseBody as OpenOptionsPageRes } from "@/background/messages/openOptionsPage"
import type { ContentMessage } from "@/types/message"

// ── Content → Background (via Plasmo messaging) ──────────────────────

export function sendExecuteInMainWorld(code: string): Promise<ExecuteRes> {
  return sendToBackground<ExecuteReq, ExecuteRes>({
    name: "executeInMainWorld",
    body: { code },
  })
}

export function sendEvaluateInMainWorld(code: string, timeoutMs?: number): Promise<EvaluateRes> {
  return sendToBackground<EvaluateReq, EvaluateRes>({
    name: "evaluateInMainWorld",
    body: { code, timeoutMs },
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

export function sendGetLocalScripts(): Promise<GetLocalScriptsRes> {
  return sendToBackground<GetLocalScriptsReq, GetLocalScriptsRes>({
    name: "getLocalScripts",
  })
}

export function sendReadLocalScript(filename: string): Promise<ReadLocalScriptRes> {
  return sendToBackground<ReadLocalScriptReq, ReadLocalScriptRes>({
    name: "readLocalScript",
    body: { filename },
  })
}

export function sendCheckFsConfigured(): Promise<CheckFsConfiguredRes> {
  return sendToBackground<CheckFsConfiguredReq, CheckFsConfiguredRes>({
    name: "checkFsConfigured",
  })
}

export function sendSaveLocalScript(filename: string, content: string): Promise<SaveLocalScriptRes> {
  return sendToBackground<SaveLocalScriptReq, SaveLocalScriptRes>({
    name: "saveLocalScript",
    body: { filename, content },
  })
}

export function sendOpenOptionsPage(): Promise<OpenOptionsPageRes> {
  return sendToBackground<OpenOptionsPageReq, OpenOptionsPageRes>({
    name: "openOptionsPage",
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
