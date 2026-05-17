import { useRef, useState, useEffect, useCallback } from 'react'
import { useAppState, type ScriptItem } from '../../store'
import { formatDate, downloadFile, nameToFilename } from '../../utils'
import { parseUserScriptMetadata } from '../../us-parser'
import { sendCheckFsConfigured } from '../../../services/message'
import CodeMirrorEditor from './CodeMirror'
import type { CodeMirrorHandle } from './CodeMirror'

const iconSync = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 24"><path d="M9 3.273V0L4.75 4.364 9 8.727V5.455c3.517 0 6.375 2.934 6.375 6.545a6.54 6.54 0 01-.744 3.055l1.551 1.592A8.821 8.821 0 0017.5 12c0-4.822-3.804-8.727-8.5-8.727zm0 15.272c-3.517 0-6.375-2.934-6.375-6.545 0-1.102.266-2.15.744-3.055L1.817 7.353A8.821 8.821 0 00.5 12c0 4.822 3.804 8.727 8.5 8.727V24l4.25-4.364L9 15.273v3.272z"/></svg>`
const iconDownload = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2.5 0 24 24"><path d="M19 8.47h-5.429V0H5.43v8.47H0l9.5 9.883L19 8.47zM0 21.177V24h19v-2.824H0z"/></svg>`
const iconTrash = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2.5 0 24 24"><path d="M7.125 0L5.937 1.2h-4.75C.532 1.2 0 1.738 0 2.4c0 .662.532 1.2 1.188 1.2h16.625C18.468 3.6 19 3.062 19 2.4c0-.662-.532-1.2-1.188-1.2h-4.75L11.876 0h-4.75zM1.187 6v15.6c0 1.32 1.07 2.4 2.375 2.4h11.876c1.306 0 2.374-1.08 2.374-2.4V6H1.188zm4.75 2.4c.656 0 1.188.538 1.188 1.2v10.8c0 .662-.532 1.2-1.188 1.2a1.194 1.194 0 01-1.187-1.2V9.6c0-.662.532-1.2 1.188-1.2zm7.125 0c.656 0 1.188.538 1.188 1.2v10.8c0 .662-.532 1.2-1.188 1.2a1.194 1.194 0 01-1.187-1.2V9.6c0-.662.532-1.2 1.188-1.2z"/></svg>`

import IconButton from '../IconButton'

interface EditorProps {
  onCodeChange: (changed: boolean) => void
  cmRef: React.RefObject<CodeMirrorHandle | null>
}

export default function Editor({ onCodeChange, cmRef }: EditorProps) {
  const { state, dispatch } = useAppState()
  const [discardDisabled, setDiscardDisabled] = useState(true)
  const [saveDisabled, setSaveDisabled] = useState(true)
  const savedCodeRef = useRef<string | null>(null)

  const activeItem: ScriptItem | undefined = state.items.find(i => i.active)
  const disabled = !state.stateFlags.has('ready')

  useEffect(() => {
    if (activeItem) {
      savedCodeRef.current = activeItem.temp ? null : activeItem.content
      setDiscardDisabled(true)
      setSaveDisabled(activeItem.temp ? false : true)
      onCodeChange(false)
    }
  }, [activeItem?.filename])

  const handleChange = useCallback((value: string) => {
    if (!savedCodeRef.current && !activeItem?.temp) return
    const baseline = savedCodeRef.current ?? activeItem?.content ?? ''
    const changed = value !== baseline
    setDiscardDisabled(!changed)
    setSaveDisabled(!changed)
    onCodeChange(changed)
  }, [activeItem?.content, activeItem?.temp, onCodeChange])

  const handleSave = useCallback(async () => {
    if (!state.dirHandle || !activeItem) return
    if (!state.stateFlags.has('ready')) return

    const cmValue = cmRef.current?.getValue()
    if (cmValue === undefined) return
    if (!cmValue && !activeItem.temp) return

    dispatch({ type: 'ADD_STATE_FLAG', flag: 'saving' })

    try {
      const content = cmValue
      const newMetadata = parseUserScriptMetadata(content)
      const type = activeItem.type
      const oldFilename = activeItem.filename

      const newNameFromMeta = newMetadata.name
      const derivedFilename = newNameFromMeta ? nameToFilename(newNameFromMeta, type) : ''
      const newFilename = derivedFilename || oldFilename
      const renamed = newFilename !== oldFilename

      const { writeFileContent, deleteFile } = await import('../../filesystem')

      await writeFileContent(state.dirHandle, newFilename, content)

      if (renamed && !activeItem.temp) {
        await deleteFile(state.dirHandle, oldFilename)
      }

      const idx = state.items.indexOf(activeItem)
      dispatch({
        type: 'UPDATE_ITEM',
        index: idx,
        item: {
          content,
          filename: newFilename,
          name: newNameFromMeta || newFilename.replace(/\.(user\.)?(js|css)$/, ''),
          description: newMetadata.description || '',
          disabled: newMetadata.disabled,
          canUpdate: !!newMetadata.downloadURL,
          remote: newMetadata.downloadURL || null,
        },
      })

      savedCodeRef.current = content
      if (activeItem.temp) {
        dispatch({ type: 'UPDATE_ITEM', index: idx, item: { temp: false } })
      }
      setDiscardDisabled(true)
      setSaveDisabled(true)
      onCodeChange(false)

      dispatch({ type: 'ADD_NOTIFICATION', notification: { message: `Saved ${newFilename}`, type: 'info' } })
      sendCheckFsConfigured().catch(() => {})
    } catch (e: any) {
      dispatch({ type: 'ADD_NOTIFICATION', notification: { message: `Save failed: ${e.message}`, type: 'error' } })
    } finally {
      dispatch({ type: 'REMOVE_STATE_FLAG', flag: 'saving' })
    }
  }, [state.dirHandle, activeItem, state.items, state.stateFlags, cmRef, dispatch, onCodeChange])

  const handleDiscard = useCallback(() => {
    if (!cmRef.current || !savedCodeRef.current) return
    cmRef.current.setValue(savedCodeRef.current)
    cmRef.current.clearHistory()
    cmRef.current.markClean()
    setDiscardDisabled(true)
    setSaveDisabled(true)
    onCodeChange(false)
  }, [cmRef, onCodeChange])

  const handleDownload = useCallback(() => {
    if (!activeItem) return
    const content = cmRef.current?.getValue() || activeItem.content
    downloadFile(activeItem.filename, content)
  }, [activeItem, cmRef])

  const handleTrash = useCallback(async () => {
    if (!activeItem || !state.dirHandle) return
    if (!window.confirm('Are you sure you want to trash this file?')) return

    dispatch({ type: 'ADD_STATE_FLAG', flag: 'saving' })
    try {
      if (!activeItem.temp) {
        const { deleteFile } = await import('../../filesystem')
        await deleteFile(state.dirHandle, activeItem.filename)
      }
      const idx = state.items.indexOf(activeItem)
      dispatch({ type: 'REMOVE_ITEM', index: idx })
      dispatch({ type: 'ADD_NOTIFICATION', notification: { message: `Trashed ${activeItem.filename}`, type: 'info' } })
    } catch (e: any) {
      dispatch({ type: 'ADD_NOTIFICATION', notification: { message: `Delete failed: ${e.message}`, type: 'error' } })
    } finally {
      dispatch({ type: 'REMOVE_STATE_FLAG', flag: 'saving' })
    }
  }, [activeItem, state.dirHandle, state.items, dispatch])

  if (!activeItem) {
    return (
      <div className="editor">
        <div className="editor__empty">No Item Selected</div>
      </div>
    )
  }

  const type = activeItem.type
  const name = activeItem.name
  const lastModified = formatDate(activeItem.lastModified)
  const remote = activeItem.remote
  const temp = activeItem.temp

  let statusText: React.ReactNode
  if (state.stateFlags.has('saving')) {
    statusText = 'Saving...'
  } else if (temp) {
    statusText = 'Ready for code!'
  } else if (remote) {
    statusText = <>Code was <span className="info" title={remote}>remotely fetched</span>, check carefully before saving!</>
  } else {
    statusText = `Last modified: ${lastModified}`
  }

  return (
    <div className="editor">
      <div className="editor__header">
        <div className="editor__header__content">
          <div>
            <span className={`script__tag script__tag--${type}`}>{type.toUpperCase()}</span>
            <span className="editor__title">{name}</span>
          </div>
          <div className="editor__status">
            <div>{statusText}</div>
          </div>
        </div>
        <div className="editor__header__buttons">
          <IconButton icon={iconSync} onClick={() => {}} title="Check for updates" disabled={disabled || !activeItem.canUpdate} />
          <IconButton icon={iconDownload} onClick={handleDownload} title="Download file" disabled={disabled} />
          <IconButton icon={iconTrash} onClick={handleTrash} title="Trash file" disabled={disabled} />
        </div>
      </div>
      <div className="editor__code">
        <CodeMirrorEditor
          ref={cmRef}
          value={activeItem.content}
          mode={type === 'css' ? 'css' : 'javascript'}
          onChange={handleChange}
          onSave={handleSave}
          tabSize={state.settings.editor_tabSize}
          autoCloseBrackets={state.settings.editor_autoCloseBrackets}
          showWhitespace={state.settings.editor_showWhitespace}
        />
      </div>
      <div className="editor__footer">
        <button onClick={handleDiscard} disabled={disabled || discardDisabled}>Discard</button>
        <button onClick={handleSave} disabled={disabled || saveDisabled}>Save</button>
      </div>
    </div>
  )
}