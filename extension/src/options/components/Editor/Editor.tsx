import { useRef, useState, useEffect, useCallback } from 'react'
import { useAppState, type ScriptItem } from '../../store'
import { formatDate, downloadFile, nameToFilename } from '../../utils'
import { parseUserScriptMetadata } from '../../us-parser'
import { sendCheckFsConfigured } from '../../../services/message'
import CodeMirrorEditor from './CodeMirror'
import type { CodeMirrorHandle } from './CodeMirror'

const iconDownload = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`
const iconTrash = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>`
const iconSync = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>`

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