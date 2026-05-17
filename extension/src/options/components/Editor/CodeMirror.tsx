import { useRef, useEffect, forwardRef, useImperativeHandle } from 'react'
import CodeMirror from 'codemirror'
import 'codemirror/lib/codemirror.css'
import 'codemirror/mode/javascript/javascript'
import 'codemirror/mode/css/css'
import 'codemirror/addon/edit/closebrackets'
import 'codemirror/addon/edit/matchbrackets'
import 'codemirror/addon/selection/active-line'
import './codemirror.css'

interface CodeMirrorEditorProps {
  value: string
  mode: 'javascript' | 'css'
  onChange: (value: string) => void
  onSave: () => void
  tabSize: number
  autoCloseBrackets: boolean
  showWhitespace: boolean
}

export interface CodeMirrorHandle {
  getValue: () => string
  setValue: (value: string) => void
  clearHistory: () => void
  focus: () => void
  setMode: (mode: string) => void
  isClean: () => boolean
  markClean: () => void
}

const CodeMirrorEditor = forwardRef<CodeMirrorHandle, CodeMirrorEditorProps>(
  ({ value, mode, onChange, onSave, tabSize, autoCloseBrackets, showWhitespace }, ref) => {
    const containerRef = useRef<HTMLDivElement>(null)
    const cmRef = useRef<CodeMirror.Editor | null>(null)
    const isInternalChange = useRef(false)
    const onChangeRef = useRef(onChange)
    const onSaveRef = useRef(onSave)

    onChangeRef.current = onChange
    onSaveRef.current = onSave

    useEffect(() => {
      if (!containerRef.current || cmRef.current) return

      const cm = CodeMirror(containerRef.current, {
        value: '',
        mode: 'javascript',
        lineNumbers: true,
        matchBrackets: true,
        autoCloseBrackets: true,
        styleActiveLine: true,
        tabSize: 2,
        indentUnit: 2,
        lineWrapping: true,
        scrollbarStyle: 'native',
      })

      cm.on('change', () => {
        if (!isInternalChange.current) {
          onChangeRef.current(cm.getValue())
        }
      })

      cm.setOption('extraKeys', {
        'Cmd-S': () => onSaveRef.current(),
        'Ctrl-S': () => onSaveRef.current(),
      })

      cmRef.current = cm

      requestAnimationFrame(() => {
        cm.refresh()
      })
    }, [])

    useEffect(() => {
      const cm = cmRef.current
      if (!cm) return
      isInternalChange.current = true
      cm.setValue(value || '')
      isInternalChange.current = false
      cm.clearHistory()
      cm.markClean()
      cm.refresh()
    }, [value])

    useEffect(() => {
      cmRef.current?.setOption('mode', mode)
    }, [mode])

    useEffect(() => {
      cmRef.current?.setOption('tabSize', tabSize)
      cmRef.current?.setOption('indentUnit', tabSize)
    }, [tabSize])

    useEffect(() => {
      cmRef.current?.setOption('autoCloseBrackets', autoCloseBrackets)
    }, [autoCloseBrackets])

    useImperativeHandle(ref, () => ({
      getValue: () => cmRef.current?.getValue() || '',
      setValue: (v: string) => {
        if (!cmRef.current) return
        isInternalChange.current = true
        cmRef.current.setValue(v)
        isInternalChange.current = false
      },
      clearHistory: () => {
        cmRef.current?.clearHistory()
      },
      focus: () => {
        cmRef.current?.focus()
      },
      setMode: (m: string) => {
        cmRef.current?.setOption('mode', m)
      },
      isClean: () => {
        return cmRef.current?.isClean() ?? true
      },
      markClean: () => {
        cmRef.current?.markClean()
      },
    }))

    return <div ref={containerRef} className="codemirror-container" />
  }
)

CodeMirrorEditor.displayName = 'CodeMirrorEditor'

export default CodeMirrorEditor