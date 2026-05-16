import type { RefData } from '@/types/ref'
import { buildRefContextInfo } from './utils'
import { SCRIPT_CREATION_SYSTEM } from './script-system'

export { SCRIPT_CREATION_SYSTEM }

export function buildCreateUserMessage(params: {
  prompt: string
  pageUrl: string
  pageTitle: string
  refs: RefData[]
}): string {
  const { prompt, pageUrl, pageTitle, refs } = params
  const contextInfo = buildRefContextInfo(refs)

  return `请帮我生成一个用户脚本，功能需求如下：\n\n${prompt}\n\n## 当前页面信息：\n- URL: ${pageUrl}\n- 标题: ${pageTitle || '(无标题)'}\n${contextInfo}`
}
