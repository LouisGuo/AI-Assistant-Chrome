import { useEffect, useRef } from "react"
import { sendToBackground } from "@plasmohq/messaging"
import type { RequestBody as UpdateBadgeReq, ResponseBody as UpdateBadgeRes } from "@/background/messages/updateBadge"
import type { RequestBody as ExecuteReq, ResponseBody as ExecuteRes } from "@/background/messages/executeInMainWorld"
import type { RequestBody as InjectReq, ResponseBody as InjectRes } from "@/background/messages/injectNetworkMonitor"
import type { RequestBody as RemoveReq, ResponseBody as RemoveRes } from "@/background/messages/removeNetworkMonitor"
import type { RequestBody as GetCookiesReq, ResponseBody as GetCookiesRes } from "@/background/messages/getCookies"
import type { RequestBody as GetStorageReq, ResponseBody as GetStorageRes } from "@/background/messages/getPageStorage"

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

export function useMessageListener<T = any>(
  type: string,
  handler: (message: T) => void
) {
  const handlerRef = useRef(handler)
  handlerRef.current = handler

  useEffect(() => {
    const listener = (message: any) => {
      if (message.type === type) {
        handlerRef.current(message)
      }
    }
    chrome.runtime.onMessage.addListener(listener)
    return () => {
      chrome.runtime.onMessage.removeListener(listener)
    }
  }, [type])
}
