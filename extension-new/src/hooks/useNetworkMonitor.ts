import { useCallback, useRef } from 'react'
import { sendGetCookies, sendGetPageStorage } from '@/services/message'
import type { NetworkRequest } from '@/types/network'
import type { StorageData } from '@/types/storage'
import type { RefData } from '@/types/ref'

export function useNetworkMonitor(
  setCollectedNetworkRequests: (v: NetworkRequest[]) => void,
  setNetworkMonitorCleanup: (v: (() => NetworkRequest[]) | null) => void,
  addRef: (ref: RefData) => void,
  storageData: StorageData,
  showNotificationMsg: (msg: string) => void,
) {
  const collectedRequestsRef = useRef<NetworkRequest[]>([])
  const requestIdMapRef = useRef<Map<string, number>>(new Map())
  const perfDataMapRef = useRef<Map<string, { size: number; duration: number; resourceType: string }>>(new Map())

  const startNetworkMonitoring = useCallback(() => {
    const requestIdMap = new Map<string, number>()
    const requests: NetworkRequest[] = []
    const perfDataMap = new Map<string, { size: number; duration: number; resourceType: string }>()
    const monitorStartTime = Date.now()

    function matchRequestByUrl(url: string) {
      for (let i = requests.length - 1; i >= 0; i--) { if (requests[i].url === url) return i }
      return -1
    }

    function applyPerfData(url: string, size: number, duration: number, resourceType: string) {
      const idx = matchRequestByUrl(url)
      if (idx >= 0) {
        if (size > 0 && (!requests[idx].size || requests[idx].size === 0)) requests[idx].size = size
        if (duration > 0 && (!requests[idx].duration || requests[idx].duration === 0)) requests[idx].duration = duration
      } else {
        const existing = perfDataMap.get(url)
        if (!existing || size > existing.size) perfDataMap.set(url, { size, duration, resourceType: resourceType || 'Other' })
      }
    }

    const onMessage = (e: MessageEvent) => {
      if (!e.data || !e.data.__aiNet) return
      const type = e.data.__aiNet
      let detail: any = null
      try { detail = e.data.payload ? JSON.parse(e.data.payload) : null } catch (_e) { return }
      if (!detail) return
      if (type === 'req') {
        if (detail.timestamp && detail.timestamp < monitorStartTime) return
        requestIdMap.set(detail.id, requests.length)
        const pendingPerf = perfDataMap.get(detail.url)
        if (pendingPerf) { if (pendingPerf.size > 0) detail.size = pendingPerf.size; if (pendingPerf.duration > 0) detail.duration = pendingPerf.duration; perfDataMap.delete(detail.url) }
        requests.push(detail)
      } else if (type === 'res') {
        const idx = requestIdMap.get(detail.id)
        if (idx !== undefined && requests[idx]) { Object.assign(requests[idx], detail) }
      } else if (type === 'perf') {
        applyPerfData(detail.url, detail.size, detail.duration, detail.resourceType)
      }
    }

    const onChromeMessage = (message: any) => {
      if (message.type !== 'aiNetWebRequest') return
      const data = message.data; const phase = message.phase
      if (phase === 'req') {
        if (data.timestamp && data.timestamp < monitorStartTime) return
        const existingIdx = matchRequestByUrl(data.url)
        if (existingIdx >= 0) { requestIdMap.set(data.id, existingIdx); return }
        const pendingPerf = perfDataMap.get(data.url)
        if (pendingPerf) { if (pendingPerf.size > 0) data.size = pendingPerf.size; if (pendingPerf.duration > 0) data.duration = pendingPerf.duration; perfDataMap.delete(data.url) }
        requestIdMap.set(data.id, requests.length); requests.push(data)
      } else if (phase === 'res') {
        const idx = requestIdMap.get(data.id)
        if (idx !== undefined && requests[idx]) { if (data.size > 0 && (!requests[idx].size || requests[idx].size === 0)) requests[idx].size = data.size; if (data.duration > 0 && (!requests[idx].duration || requests[idx].duration === 0)) requests[idx].duration = data.duration; Object.assign(requests[idx], data) }
      }
    }

    window.addEventListener('message', onMessage)
    chrome.runtime.onMessage.addListener(onChromeMessage)
    try { chrome.runtime.sendMessage({ type: 'injectNetworkMonitor' }) } catch (_e) { /* ignore */ }

    const perfTimer = setTimeout(() => {
      perfDataMap.forEach((perf, url) => {
        const idx = matchRequestByUrl(url)
        if (idx >= 0) {
          if (perf.size > 0 && (!requests[idx].size || requests[idx].size === 0)) requests[idx].size = perf.size
          if (perf.duration > 0 && (!requests[idx].duration || requests[idx].duration === 0)) requests[idx].duration = perf.duration
        } else {
          requests.push({ id: 'perf_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6), type: 'resource', method: 'GET', url, reqHeaders: {}, reqBody: null, status: 200, resHeaders: {}, resBody: null, pending: false, timestamp: Date.now(), resourceType: perf.resourceType || 'Other', size: perf.size || 0, duration: perf.duration || 0 })
        }
      })
      perfDataMap.clear()
    }, 2000)

    const cleanup = (): NetworkRequest[] => {
      clearTimeout(perfTimer)
      window.removeEventListener('message', onMessage)
      chrome.runtime.onMessage.removeListener(onChromeMessage)
      try { chrome.runtime.sendMessage({ type: 'removeNetworkMonitor' }) } catch (_e) { /* ignore */ }
      requestIdMap.clear(); perfDataMap.clear()
      const result = [...requests]
      setCollectedNetworkRequests(result)
      return result
    }

    setNetworkMonitorCleanup(() => cleanup)
    collectedRequestsRef.current = requests
    requestIdMapRef.current = requestIdMap
    perfDataMapRef.current = perfDataMap
  }, [setCollectedNetworkRequests, setNetworkMonitorCleanup])

  const addNetworkRefToInput = useCallback((refName: string, selectedReqs: NetworkRequest[]) => {
    const networkContext = selectedReqs.map((req, idx) => {
      let info = `### 请求 ${idx + 1}: ${req.method} ${req.url}`
      info += `\n- Method: ${req.method}\n- URL: ${req.url}\n- Status: ${req.status || 'pending'}`
      if (req.reqHeaders && Object.keys(req.reqHeaders).length > 0) info += `\n- Request Headers: ${JSON.stringify(req.reqHeaders)}`
      if (req.reqBody) info += `\n- Request Body: ${req.reqBody}`
      if (req.resHeaders && Object.keys(req.resHeaders).length > 0) info += `\n- Response Headers: ${JSON.stringify(req.resHeaders)}`
      if (req.resBody) info += `\n- Response Body: ${req.resBody}`
      return info
    }).join('\n\n')
    let fullContent = networkContext
    if (storageData) {
      if (storageData.cookies && storageData.cookies.filter(c => c._included).length > 0) fullContent += '\n\n### Cookie\n' + storageData.cookies.filter(c => c._included).map(c => c.name + '=' + c.value).join('\n')
      if (storageData.localStorage && storageData.localStorage.filter(e => e._included).length > 0) fullContent += '\n\n### LocalStorage\n' + storageData.localStorage.filter(e => e._included).map(e => e.key + '=' + e.value).join('\n')
      if (storageData.sessionStorage && storageData.sessionStorage.filter(e => e._included).length > 0) fullContent += '\n\n### SessionStorage\n' + storageData.sessionStorage.filter(e => e._included).map(e => e.key + '=' + e.value).join('\n')
    }
    const refId = 'ai_net_ref_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8)
    addRef({ desc: refName + ' (' + selectedReqs.length + '个请求)', content: fullContent, selector: '', tab: 'network', meta: null, refId })
    showNotificationMsg('已添加网络请求引用: ' + refName)
  }, [addRef, storageData, showNotificationMsg])

  const loadStorageData = useCallback(async (): Promise<StorageData> => {
    const data: StorageData = { cookies: [], localStorage: [], sessionStorage: [] }
    try {
      const res = await sendGetCookies()
      if (res && res.success && res.cookies) data.cookies = res.cookies.map(c => ({ ...c, _included: !(c.value && c.value.length > 1000) }))
    } catch (_e) { /* ignore */ }
    try {
      const res = await sendGetPageStorage('local')
      if (res && res.success && res.data) data.localStorage = Object.entries(res.data).map(([k, v]) => ({ key: k, value: v, _included: !(v && v.length > 1000) }))
    } catch (_e) { /* ignore */ }
    try {
      const res = await sendGetPageStorage('session')
      if (res && res.success && res.data) data.sessionStorage = Object.entries(res.data).map(([k, v]) => ({ key: k, value: v, _included: !(v && v.length > 1000) }))
    } catch (_e) { /* ignore */ }
    return data
  }, [])

  return { startNetworkMonitoring, addNetworkRefToInput, loadStorageData }
}