/**
 * run_script — execute an arbitrary JS snippet in the page's MAIN world and
 * return whatever it evaluates to (must be JSON-serializable).
 *
 * Write tool, REQUIRES user approval by default.
 *
 * The snippet runs as the body of an AsyncFunction, so the model may use
 * `await` and a trailing `return <expr>`. A hard timeout protects against
 * accidental infinite loops.
 */

import type { Tool } from '@/agent/tools/types'
import { sendEvaluateInMainWorld } from '@/services/message'

interface Args {
  code: string
  /** Hard timeout in ms (max 30000). Default 10000. */
  timeoutMs?: number
}

const MAX_TIMEOUT_MS = 30_000
const DEFAULT_TIMEOUT_MS = 10_000

export const runScriptTool: Tool<Args> = {
  name: 'run_script',
  description:
    'Run an arbitrary JavaScript snippet in the page\'s MAIN world and return its result. ' +
    'The code is wrapped in an async function — use `await` freely and `return <expr>` to send a value back. ' +
    'Result must be JSON-serializable. Use this for exploration that no other tool covers ' +
    '(reading framework state, computing aggregates, checking element coordinates). Requires approval.',
  parameters: {
    type: 'object',
    properties: {
      code: {
        type: 'string',
        description: 'JS body (no surrounding function). Use `await` for async; end with `return <value>`.',
      },
      timeoutMs: {
        type: 'integer',
        description: `Hard timeout in ms. Default ${DEFAULT_TIMEOUT_MS}, max ${MAX_TIMEOUT_MS}.`,
      },
    },
    required: ['code'],
    additionalProperties: false,
  },
  defaultRequireApproval: true,

  async execute(args) {
    if (!args.code || typeof args.code !== 'string') {
      return { ok: false, error: '`code` is required.' }
    }
    const timeoutMs = Math.max(
      100,
      Math.min(MAX_TIMEOUT_MS, typeof args.timeoutMs === 'number' ? args.timeoutMs : DEFAULT_TIMEOUT_MS),
    )

    let res
    try {
      res = await sendEvaluateInMainWorld(args.code, timeoutMs)
    } catch (e: any) {
      return { ok: false, error: `Bridge error: ${e?.message || e}` }
    }

    if (!res?.success) {
      return { ok: false, error: res?.error || 'Unknown evaluation failure' }
    }

    let previewVal = ''
    try {
      const s = JSON.stringify(res.result)
      previewVal = s.length > 80 ? s.slice(0, 77) + '…' : s
    } catch {
      previewVal = String(res.result)
    }

    return {
      ok: true,
      data: { result: res.result },
      preview: `→ ${previewVal}`,
    }
  },
}
