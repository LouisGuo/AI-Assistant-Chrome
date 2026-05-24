/**
 * save_userscript — persist a UserScript to the user's local script
 * directory. Calling this tool TERMINATES the agent loop (when configured
 * as a terminalTool in presets.ts).
 *
 * Write tool, REQUIRES user approval by default.
 *
 * The filename is derived from the @name metadata in the script content
 * when the caller does not provide one explicitly (matching the behavior of
 * the existing manual save flow).
 */

import type { Tool } from '@/agent/tools/types'
import { sendSaveLocalScript } from '@/services/message'
import { extractScriptName } from '@/utils/script-helpers'

interface Args {
  /** Full UserScript source including the ==UserScript== metadata block. */
  content: string
  /** Optional filename. Auto-derived from `// @name ...` when omitted. */
  filename?: string
}

function sanitizeFilename(name: string): string {
  // Allow letters, digits, dots, dashes, underscores, parens and CJK. Strip path separators.
  return name.replace(/[\/\\:*?"<>|]/g, '_').trim()
}

export const saveUserscriptTool: Tool<Args> = {
  name: 'save_userscript',
  description:
    'Save the final UserScript to the user\'s local scripts directory. The script MUST include ' +
    'a complete ==UserScript== metadata block with @name, @match, @description. This is the ' +
    'TERMINAL step — the agent loop ends after a successful save. Requires user approval.',
  parameters: {
    type: 'object',
    properties: {
      content: { type: 'string', description: 'Full UserScript source with metadata block.' },
      filename: { type: 'string', description: 'Optional filename. Auto-derived from @name if omitted.' },
    },
    required: ['content'],
    additionalProperties: false,
  },
  defaultRequireApproval: true,

  async execute(args) {
    if (!args.content || typeof args.content !== 'string') {
      return { ok: false, error: '`content` is required.' }
    }

    // Basic sanity check: complete metadata block?
    if (!/==UserScript==/.test(args.content) || !/==\/UserScript==/.test(args.content)) {
      return {
        ok: false,
        error: 'Script is missing the ==UserScript== ... ==/UserScript== metadata block. Please include it.',
      }
    }
    if (!/\/\/\s*@name\s+/.test(args.content)) {
      return {
        ok: false,
        error: '`@name` is required inside the UserScript metadata block.',
      }
    }

    let filename = args.filename && args.filename.trim()
      ? sanitizeFilename(args.filename.trim())
      : extractScriptName(args.content)
    if (!filename.endsWith('.user.js')) filename = filename.replace(/\.js$/, '') + '.user.js'

    let res
    try {
      res = await sendSaveLocalScript(filename, args.content)
    } catch (e: any) {
      return { ok: false, error: `Save bridge failed: ${e?.message || e}` }
    }

    if (!res?.success) {
      let msg = res?.error || 'Unknown save failure'
      if (msg === 'NO_HANDLE') msg = 'Script directory not configured. Open options and select a folder first.'
      else if (msg === 'PERMISSION_DENIED') msg = 'Permission to write to the script directory was denied.'
      return { ok: false, error: msg }
    }

    return {
      ok: true,
      data: { filename, bytes: args.content.length },
      preview: `Saved ${filename} (${args.content.length} bytes)`,
    }
  },
}
