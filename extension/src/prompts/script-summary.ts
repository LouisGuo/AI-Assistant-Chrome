export function buildSummarizeUserMessage(scriptContent: string): string {
  return `请总结以下用户脚本的功能逻辑，用简洁的中文描述：\n\n\`\`\`javascript\n${scriptContent}\n\`\`\``
}
