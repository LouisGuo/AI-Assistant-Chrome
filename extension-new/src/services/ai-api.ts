import { SERVER_CONFIG, STORAGE_KEY } from '@/constants/config'
import { shouldRunScript } from '@/utils/match-pattern'

export function executeInMainWorld(code: string): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      chrome.runtime.sendMessage({ type: 'executeInMainWorld', code }, (response) => {
        if (chrome.runtime.lastError || !response || !response.success) {
          reject(
            new Error(
              chrome.runtime.lastError?.message ||
                (response && response.error) ||
                'Extension context invalidated, please reload the page'
            )
          )
          return
        }
        resolve()
      })
    } catch (e) {
      reject(new Error('Extension context invalidated, please reload the page'))
    }
  })
}

export async function callOpenCodeAPI(
  systemPrompt: string,
  userMessage: string,
  existingSessionId: string | null,
  onChunk: (text: string) => void,
  abortSignal?: AbortSignal
): Promise<{ content: string; sessionId: string }> {
  const combinedMessage = systemPrompt + '\n\n' + userMessage

  let sessionId = existingSessionId || null

  if (!sessionId) {
    const sessionResp = await fetch(SERVER_CONFIG.url + '/session', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: SERVER_CONFIG.authHeader,
        ...SERVER_CONFIG.commonHeaders,
      },
      body: JSON.stringify({ title: 'Prompt Monkey Session' }),
      signal: abortSignal,
    })
    const sessionData = await sessionResp.json()
    if (!sessionData || !sessionData.id) {
      throw new Error('创建会话失败: 未返回会话ID')
    }
    sessionId = sessionData.id
  }

  const msgResp = await fetch(
    SERVER_CONFIG.url + '/session/' + encodeURIComponent(sessionId) + '/prompt_async',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: SERVER_CONFIG.authHeader,
        ...SERVER_CONFIG.commonHeaders,
      },
      body: JSON.stringify({ parts: [{ type: 'text', text: combinedMessage }] }),
      signal: abortSignal,
    }
  )

  if (!msgResp.ok) {
    const errText = await msgResp.text()
    throw new Error('发送消息失败: ' + msgResp.status + ' - ' + errText)
  }

  let fullContent = ''
  const sseResp = await fetch(SERVER_CONFIG.url + '/event', {
    method: 'GET',
    headers: {
      Authorization: SERVER_CONFIG.authHeader,
      ...SERVER_CONFIG.commonHeaders,
    },
    signal: abortSignal,
  })

  if (!sseResp.ok) {
    throw new Error('SSE连接失败: ' + sseResp.status)
  }

  const reader = sseResp.body!.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let sseClosed = false

  while (true) {
    if (sseClosed) break
    const result = await reader.read()
    if (result.done) break

    buffer += decoder.decode(result.value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop()!

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim()
      if (!line || !line.startsWith('data: ')) continue
      try {
        const ev = JSON.parse(line.substring(6))
        const evSessionId = ev.properties && ev.properties.sessionID
        if (
          ev.type === 'message.part.delta' &&
          ev.properties &&
          ev.properties.delta &&
          evSessionId === sessionId
        ) {
          fullContent += ev.properties.delta
          onChunk(fullContent)
        }
        if (ev.type === 'session.idle' && evSessionId === sessionId) {
          sseClosed = true
          break
        }
      } catch (_e) {
        // ignore parse errors
      }
    }
  }

  try {
    reader.cancel()
  } catch (_e) {
    // ignore
  }

  return { content: fullContent, sessionId: sessionId }
}
