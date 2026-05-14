import type { RefData } from '@/types/ref'
import { buildRefContextInfo } from './utils'

export const SCRIPT_MODIFY_SYSTEM = `用户对之前生成的脚本有了新的修改想法，请根据用户的新需求和提供的上下文信息（页面DOM元素、网络请求等），对当前脚本进行修改，输出完整的新脚本。注意：不要主动保存脚本到本地，把脚本内容完整展示即可。`

export function buildModifyUserMessage(params: {
  prompt: string
  pageUrl: string
  pageTitle: string
  refs: RefData[]
}): string {
  const { prompt, pageUrl, pageTitle, refs } = params
  const contextInfo = buildRefContextInfo(refs)

  return `用户提出了以下新的修改需求，请对之前的脚本进行调整：\n\n${prompt}\n\n## 当前页面信息：\n- URL: ${pageUrl}\n- 标题: ${pageTitle || '(无标题)'}\n${contextInfo}`
}
