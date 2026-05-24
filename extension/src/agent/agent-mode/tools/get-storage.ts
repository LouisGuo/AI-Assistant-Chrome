/**
 * get_storage — read cookies, localStorage, sessionStorage for the current
 * page.
 *
 * Read-only, auto-approved. Values longer than `maxValueChars` are
 * truncated to keep prompts tractable.
 */

import type { Tool } from '@/agent/tools/types'
import { sendGetCookies, sendGetPageStorage } from '@/services/message'

type StorageKind = 'cookies' | 'localStorage' | 'sessionStorage' | 'all'

interface Args {
  kinds?: StorageKind[]
  /** Substring filter on the key name (case-insensitive). Optional. */
  keyContains?: string
  /** Truncate any single value at this many chars. Default 200. */
  maxValueChars?: number
}

function truncate(v: string | null | undefined, max: number): string {
  if (v == null) return ''
  if (v.length <= max) return v
  return v.slice(0, max) + '…[truncated]'
}

export const getStorageTool: Tool<Args> = {
  name: 'get_storage',
  description:
    'Read browser-side state for the current page: cookies, localStorage, sessionStorage. ' +
    'Use this when the goal involves auth tokens, feature flags, or persisted UI state. ' +
    'Long values are truncated to save tokens (raise `maxValueChars` if needed).',
  parameters: {
    type: 'object',
    properties: {
      kinds: {
        type: 'array',
        items: { type: 'string', enum: ['cookies', 'localStorage', 'sessionStorage', 'all'] },
        description: 'Which kinds to read. Default ["all"].',
      },
      keyContains: { type: 'string' },
      maxValueChars: { type: 'integer', description: 'Truncate each value at this many chars. Default 200.' },
    },
    additionalProperties: false,
  },
  defaultRequireApproval: false,

  async execute(args) {
    const max = typeof args.maxValueChars === 'number' && args.maxValueChars > 0 ? args.maxValueChars : 200
    const filter = args.keyContains ? args.keyContains.toLowerCase() : ''
    const wanted = new Set<StorageKind>(args.kinds && args.kinds.length > 0 ? args.kinds : ['all'])
    const wantAll = wanted.has('all')

    const data: Record<string, unknown> = {}
    const errors: string[] = []

    if (wantAll || wanted.has('cookies')) {
      try {
        const res = await sendGetCookies()
        if (res?.success && res.cookies) {
          const list = res.cookies
            .filter(c => !filter || c.name.toLowerCase().includes(filter))
            .map(c => ({ name: c.name, value: truncate(c.value, max), domain: c.domain, path: c.path }))
          data.cookies = list
        } else if (!res?.success) {
          errors.push('cookies: ' + (res?.error || 'unknown error'))
        }
      } catch (e: any) {
        errors.push('cookies: ' + (e?.message || String(e)))
      }
    }

    if (wantAll || wanted.has('localStorage')) {
      try {
        const res = await sendGetPageStorage('local')
        if (res?.success && res.data) {
          const list = Object.entries(res.data)
            .filter(([k]) => !filter || k.toLowerCase().includes(filter))
            .map(([k, v]) => ({ key: k, value: truncate(v as string, max) }))
          data.localStorage = list
        } else if (!res?.success) {
          errors.push('localStorage: ' + (res?.error || 'unknown error'))
        }
      } catch (e: any) {
        errors.push('localStorage: ' + (e?.message || String(e)))
      }
    }

    if (wantAll || wanted.has('sessionStorage')) {
      try {
        const res = await sendGetPageStorage('session')
        if (res?.success && res.data) {
          const list = Object.entries(res.data)
            .filter(([k]) => !filter || k.toLowerCase().includes(filter))
            .map(([k, v]) => ({ key: k, value: truncate(v as string, max) }))
          data.sessionStorage = list
        } else if (!res?.success) {
          errors.push('sessionStorage: ' + (res?.error || 'unknown error'))
        }
      } catch (e: any) {
        errors.push('sessionStorage: ' + (e?.message || String(e)))
      }
    }

    const counts = Object.entries(data).map(([k, v]) => `${k}=${Array.isArray(v) ? v.length : 0}`).join(' ')
    return {
      ok: errors.length === 0,
      data: { ...data, ...(errors.length ? { errors } : {}) },
      preview: counts,
      ...(errors.length && Object.keys(data).length === 0 ? { error: errors.join('; ') } : {}),
    }
  },
}
