export type { RequestBody as UpdateBadgeRequest, ResponseBody as UpdateBadgeResponse } from "@/background/messages/updateBadge"
export type { RequestBody as ExecuteInMainWorldRequest, ResponseBody as ExecuteInMainWorldResponse } from "@/background/messages/executeInMainWorld"
export type { RequestBody as InjectNetworkMonitorRequest, ResponseBody as InjectNetworkMonitorResponse } from "@/background/messages/injectNetworkMonitor"
export type { RequestBody as RemoveNetworkMonitorRequest, ResponseBody as RemoveNetworkMonitorResponse } from "@/background/messages/removeNetworkMonitor"
export type { RequestBody as GetCookiesRequest, ResponseBody as GetCookiesResponse } from "@/background/messages/getCookies"
export type { RequestBody as GetPageStorageRequest, ResponseBody as GetPageStorageResponse } from "@/background/messages/getPageStorage"

export type BackgroundMessageName =
  | "updateBadge"
  | "executeInMainWorld"
  | "injectNetworkMonitor"
  | "removeNetworkMonitor"
  | "getCookies"
  | "getPageStorage"

// Background → Content Script messages

export interface TogglePanelMessage {
  type: "togglePanel"
}

export interface AiNetUrlChangeMessage {
  type: "aiNetUrlChange"
  url: string
}

export interface AiNetWebRequestMessage {
  type: "aiNetWebRequest"
  phase: "req" | "res"
  data: any
}

export type ContentMessage =
  | TogglePanelMessage
  | AiNetUrlChangeMessage
  | AiNetWebRequestMessage
