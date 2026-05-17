export type { RequestBody as UpdateBadgeRequest, ResponseBody as UpdateBadgeResponse } from "@/background/messages/updateBadge"
export type { RequestBody as ExecuteInMainWorldRequest, ResponseBody as ExecuteInMainWorldResponse } from "@/background/messages/executeInMainWorld"
export type { RequestBody as InjectNetworkMonitorRequest, ResponseBody as InjectNetworkMonitorResponse } from "@/background/messages/injectNetworkMonitor"
export type { RequestBody as RemoveNetworkMonitorRequest, ResponseBody as RemoveNetworkMonitorResponse } from "@/background/messages/removeNetworkMonitor"
export type { RequestBody as GetCookiesRequest, ResponseBody as GetCookiesResponse } from "@/background/messages/getCookies"
export type { RequestBody as GetPageStorageRequest, ResponseBody as GetPageStorageResponse } from "@/background/messages/getPageStorage"
export type { RequestBody as GetLocalScriptsRequest, ResponseBody as GetLocalScriptsResponse } from "@/background/messages/getLocalScripts"
export type { RequestBody as ReadLocalScriptRequest, ResponseBody as ReadLocalScriptResponse } from "@/background/messages/readLocalScript"
export type { RequestBody as CheckFsConfiguredRequest, ResponseBody as CheckFsConfiguredResponse } from "@/background/messages/checkFsConfigured"
export type { RequestBody as SaveLocalScriptRequest, ResponseBody as SaveLocalScriptResponse } from "@/background/messages/saveLocalScript"
export type { RequestBody as OpenOptionsPageRequest, ResponseBody as OpenOptionsPageResponse } from "@/background/messages/openOptionsPage"

export type BackgroundMessageName =
  | "updateBadge"
  | "executeInMainWorld"
  | "injectNetworkMonitor"
  | "removeNetworkMonitor"
  | "getCookies"
  | "getPageStorage"
  | "getLocalScripts"
  | "readLocalScript"
  | "checkFsConfigured"
  | "saveLocalScript"
  | "openOptionsPage"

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
