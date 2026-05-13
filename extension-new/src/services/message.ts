import { useEffect, useRef } from 'react'
import type { BackgroundMessage } from '@/types/message'

type BackgroundMessageType = BackgroundMessage['type']

export function sendMessage<T = any>(
  type: BackgroundMessageType,
  data?: Record<string, any>
): Promise<T> {
  return new Promise((resolve, reject) => {
    try {
      chrome.runtime.sendMessage({ type, ...data }, (response) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message))
          return
        }
        resolve(response as T)
      })
    } catch (e) {
      reject(e)
    }
  })
}

export function sendExecuteInMainWorld(code: string): Promise<void> {
  return sendMessage('executeInMainWorld', { code })
}

export function sendInjectNetworkMonitor(): Promise<{ success: boolean; error?: string }> {
  return sendMessage('injectNetworkMonitor')
}

export function sendRemoveNetworkMonitor(): Promise<{ success: boolean; error?: string }> {
  return sendMessage('removeNetworkMonitor')
}

export function sendUpdateBadge(count: number): Promise<void> {
  return sendMessage('updateBadge', { count })
}

export function sendGetCookies(): Promise<{
  success: boolean
  cookies: Array<{ name: string; value: string; domain: string; path: string }>
  error?: string
}> {
  return sendMessage('getCookies')
}

export function sendGetPageStorage(
  storageType: 'local' | 'session'
): Promise<{ success: boolean; data: Record<string, string>; error?: string }> {
  return sendMessage('getPageStorage', { storageType })
}

export function useMessageListener<T = any>(
  type: string,
  handler: (message: T) => void,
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
