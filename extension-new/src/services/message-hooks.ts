import { useEffect, useRef } from "react"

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
