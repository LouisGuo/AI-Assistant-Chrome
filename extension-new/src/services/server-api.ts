import { SERVER_CONFIG } from '@/constants/config'

export async function fetchScriptList(): Promise<any[]> {
  const resp = await fetch(SERVER_CONFIG.url + '/file?path=oword/', {
    method: 'GET',
    headers: {
      Authorization: SERVER_CONFIG.authHeader,
      ...SERVER_CONFIG.commonHeaders,
    },
  })
  if (!resp.ok) throw new Error('请求失败: ' + resp.status)
  const files = await resp.json()
  if (!files || files.length === 0) return []
  return files.filter((f: any) => f.type === 'file' && f.name.endsWith('.user.js'))
}

export async function fetchScriptContent(path: string): Promise<string> {
  const resp = await fetch(SERVER_CONFIG.url + '/file/content?path=' + encodeURIComponent(path), {
    method: 'GET',
    headers: {
      Authorization: SERVER_CONFIG.authHeader,
      ...SERVER_CONFIG.commonHeaders,
    },
  })
  if (!resp.ok) throw new Error('请求失败: ' + resp.status)
  let content = await resp.text()
  try {
    const parsed = JSON.parse(content)
    if (parsed.content) content = parsed.content
  } catch (_e) {
    // not JSON, use raw text
  }
  return content
}

export async function saveScriptToServer(sessionId: string, fileName: string): Promise<void> {
  const msgResp = await fetch(
    SERVER_CONFIG.url + '/session/' + encodeURIComponent(sessionId) + '/message',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: SERVER_CONFIG.authHeader,
        ...SERVER_CONFIG.commonHeaders,
      },
      body: JSON.stringify({
        parts: [
          {
            type: 'text',
            text:
              '请把本次的用户脚本保存到项目跟目录oword文件夹内，文件名' + fileName + '.user.js',
          },
        ],
      }),
    }
  )

  if (!msgResp.ok) {
    const errText = await msgResp.text()
    throw new Error('发送保存指令失败: ' + msgResp.status + ' - ' + errText)
  }
}
