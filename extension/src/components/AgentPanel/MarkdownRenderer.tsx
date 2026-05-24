import { useEffect, useRef } from 'react'
import { marked } from 'marked'
import DOMPurify from 'dompurify'
import { hljs } from '@/utils/highlight'

interface Props {
  text: string
  streaming?: boolean
}

const copyIcon =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>'
const checkIcon =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>'

const sanitizeConfig = {
  USE_PROFILES: { html: true },
  FORBID_TAGS: ['style' as const, 'script' as const],
  FORBID_ATTR: ['style' as const],
  ADD_ATTR: ['target' as const],
}

function createCopyButton(): HTMLButtonElement {
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.className = 'md-copy-btn'
  btn.setAttribute('aria-label', 'Copy')
  btn.innerHTML = copyIcon
  return btn
}

function decorateCodeBlocks(root: HTMLElement) {
  const blocks = Array.from(root.querySelectorAll('pre'))
  for (const pre of blocks) {
    // Wrap pre in a relative container if not already
    const parent = pre.parentElement
    if (!parent || !parent.classList.contains('md-code-wrapper')) {
      const wrapper = document.createElement('div')
      wrapper.className = 'md-code-wrapper'
      pre.parentNode?.insertBefore(wrapper, pre)
      wrapper.appendChild(pre)
    }
    const wrapper = pre.parentElement!
    if (!wrapper.querySelector('.md-copy-btn')) {
      const btn = createCopyButton()
      wrapper.appendChild(btn)
    }
  }
}

export default function MarkdownRenderer({ text, streaming }: Props) {
  const ref = useRef<HTMLDivElement>(null)

  const rawHtml = marked.parse(text || '', { async: false }) as string
  const cleanHtml = DOMPurify.sanitize(rawHtml, sanitizeConfig)

  useEffect(() => {
    const root = ref.current
    if (!root) return
    decorateCodeBlocks(root)

    // Syntax highlight code blocks <pre><code> only
    const codes = Array.from(root.querySelectorAll('pre code'))
    codes.forEach(code => {
      const el = code as HTMLElement
      if (!el.classList.contains('hljs')) el.classList.add('hljs')
      el.removeAttribute('data-highlighted')

      const hasLang = el.className.match(/language-(\w+)/)
      try {
        if (hasLang) {
          hljs.highlightElement(el)
        } else {
          // No language specified — auto-detect
          const result = hljs.highlightAuto(el.textContent || '')
          el.innerHTML = result.value
        }
      } catch {}
    })

    // Inline code <code> not inside <pre>: leave as plain text
    // (opencode style — no background, no token colors, just subtle color)
    const inlines = Array.from(root.querySelectorAll(':not(pre) > code'))
    inlines.forEach(code => {
      const el = code as HTMLElement
      el.classList.add('md-inline-code')
    })

    // Bind copy handlers
    const handlers = new Map<HTMLButtonElement, () => void>()
    const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('.md-copy-btn'))
    for (const btn of buttons) {
      const handleClick = async () => {
        const code = btn.closest('.md-code-wrapper')?.querySelector('code')
        const textToCopy = code?.textContent || ''
        let copied = false
        try {
          if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(textToCopy)
            copied = true
          }
        } catch {
          // fallback handled below
        }
        if (!copied) {
          const ta = document.createElement('textarea')
          ta.value = textToCopy
          ta.style.position = 'fixed'
          ta.style.opacity = '0'
          document.body.appendChild(ta)
          ta.select()
          copied = document.execCommand('copy')
          document.body.removeChild(ta)
        }
        if (copied) {
          btn.innerHTML = checkIcon
          btn.setAttribute('aria-label', 'Copied!')
          setTimeout(() => {
            btn.innerHTML = copyIcon
            btn.setAttribute('aria-label', 'Copy')
          }, 2000)
        }
      }
      btn.addEventListener('click', handleClick)
      handlers.set(btn, handleClick)
    }

    return () => {
      for (const [btn, handler] of handlers) {
        btn.removeEventListener('click', handler)
      }
    }
  }, [cleanHtml])

  return (
    <div
      ref={ref}
      className="markdown-body"
      data-streaming={streaming ? 'true' : 'false'}
      dangerouslySetInnerHTML={{ __html: cleanHtml }}
    />
  )
}
