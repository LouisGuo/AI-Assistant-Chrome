/**
 * Lightweight tool registry helpers.
 *
 * Not a singleton — callers compose their own tool list (e.g. agent-mode
 * picks a specific set). These helpers just provide a convenient lookup
 * and validation surface.
 */

import type { ToolSchema } from '@/agent/providers/types'
import type { Tool } from './types'
import { toToolSchema } from './types'

export class ToolRegistry {
  private map = new Map<string, Tool>()

  constructor(tools: Tool[] = []) {
    for (const t of tools) this.register(t)
  }

  register(tool: Tool): void {
    if (this.map.has(tool.name)) {
      throw new Error(`Duplicate tool registration: ${tool.name}`)
    }
    this.map.set(tool.name, tool)
  }

  has(name: string): boolean {
    return this.map.has(name)
  }

  get(name: string): Tool | undefined {
    return this.map.get(name)
  }

  list(): Tool[] {
    return [...this.map.values()]
  }

  /** Produce the array of ToolSchema to pass to the provider. */
  toSchemaArray(): ToolSchema[] {
    return this.list().map(toToolSchema)
  }
}
