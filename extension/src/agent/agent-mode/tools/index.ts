/**
 * Agent Mode tool roster. Read-only tools auto-approved, write tools gated
 * by user approval. `save_userscript` is configured as the loop's terminal
 * tool in presets.ts.
 */

import type { Tool } from '@/agent/tools/types'

import { pageSnapshotTool } from './page-snapshot'
import { queryElementTool } from './query-element'
import { readTextTool } from './read-text'
import { grepInPageTool } from './grep-in-page'
import { listNetworkTool } from './list-network'
import { getStorageTool } from './get-storage'
import { clickElementTool } from './click-element'
import { fillInputTool } from './fill-input'
import { runScriptTool } from './run-script'
import { askUserTool } from './ask-user'
import { saveUserscriptTool } from './save-userscript'

export const agentModeTools: Tool[] = [
  // read-only (auto-approved)
  pageSnapshotTool,
  queryElementTool,
  readTextTool,
  grepInPageTool,
  listNetworkTool,
  getStorageTool,
  // write (requires approval)
  clickElementTool,
  fillInputTool,
  runScriptTool,
  // control
  askUserTool,
  saveUserscriptTool,
]

export const AGENT_MODE_TERMINAL_TOOLS = ['save_userscript']

/** Names of read-only tools — informational, mirrors defaultRequireApproval=false. */
export const AGENT_MODE_AUTO_APPROVED_TOOLS = [
  pageSnapshotTool.name,
  queryElementTool.name,
  readTextTool.name,
  grepInPageTool.name,
  listNetworkTool.name,
  getStorageTool.name,
]

export {
  pageSnapshotTool,
  queryElementTool,
  readTextTool,
  grepInPageTool,
  listNetworkTool,
  getStorageTool,
  clickElementTool,
  fillInputTool,
  runScriptTool,
  askUserTool,
  saveUserscriptTool,
}
