import { useAppState, type ScriptItem } from '../../store'
import { sortBy } from '../../utils'
import { sendCheckFsConfigured } from '../../../services/message'
import SidebarItem from './SidebarItem'
import SidebarFilter from './SidebarFilter'
import Dropdown from '../Dropdown'
import IconButton from '../IconButton'

const iconSettings = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="fill:none"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`
const iconPlus = `<svg viewBox="0 0 24 24"><path d="M12 0c.736 0 1.333.597 1.333 1.333v9.333h9.334a1.333 1.333 0 1 1 0 2.667h-9.334v9.334a1.333 1.333 0 1 1-2.666 0l-.001-9.334H1.333a1.333 1.333 0 1 1 0-2.666l9.333-.001V1.333A1.335 1.335 0 0 1 12 0z" fill-rule="evenodd"/></svg>`

interface SidebarProps {
  onNewItem: (type: 'js' | 'css') => void
  onOpenSettings: () => void
  style?: React.CSSProperties
}

export default function Sidebar({ onNewItem, onOpenSettings, style }: SidebarProps) {
  const { state, dispatch } = useAppState()
  const disabled = !state.stateFlags.has('ready')

  const list = sortBy(
    state.items.filter(a => a.visible !== false),
    state.settings.editor_list_sort
  )

  const handleToggle = async (e: React.MouseEvent, item: ScriptItem) => {
    e.preventDefault()
    e.stopPropagation()
    if (item.temp || !state.dirHandle) return
    const newDisabled = !item.disabled
    const newContent = newDisabled
      ? item.content.replace(/\/\/\s*@disabled\s+\S+\s*\n?/i, '')
      : item.content.includes('// @disabled')
        ? item.content.replace(/\/\/\s*@disabled\s+\S+/i, '// @disabled true')
        : item.content.replace(
            /(\/\/\s*==UserScript==\s*\n)/,
            '$1// @disabled true\n'
          )
    dispatch({
      type: 'UPDATE_ITEM',
      index: state.items.indexOf(item),
      item: { disabled: newDisabled, content: newContent },
    })
    const { writeFileContent } = await import('../../filesystem')
    await writeFileContent(state.dirHandle, item.filename, newContent)
    sendCheckFsConfigured().catch(() => {})
  }

  const handleActivate = (item: ScriptItem) => {
    const currentActiveIdx = state.items.findIndex(i => i.active)
    if (currentActiveIdx >= 0) {
      dispatch({ type: 'UPDATE_ITEM', index: currentActiveIdx, item: { active: false } })
    }
    const idx = state.items.indexOf(item)
    dispatch({ type: 'UPDATE_ITEM', index: idx, item: { active: true } })
  }

  const countVisible = list.length

  return (
    <div className={`sidebar${!state.settings.editor_list_descriptions ? ' sidebar--compact' : ''}`} style={style}>
      <div className="sidebar__header">
        <div className="sidebar__filter">
          <SidebarFilter disabled={disabled} />
        </div>
        <IconButton
          icon={iconSettings}
          onClick={onOpenSettings}
          title="Open settings"
          disabled={disabled}
        />
        <Dropdown icon={iconPlus} title="New item" disabled={disabled}>
          <li><button onClick={() => onNewItem('js')}>New JS</button></li>
          <li><button onClick={() => onNewItem('css')}>New CSS</button></li>
        </Dropdown>
      </div>
      <div className="sidebar__body">
        {list.map(item => (
          <SidebarItem
            key={item.filename + '-' + item.temp}
            data={item}
            onToggle={(e) => handleToggle(e, item)}
            onClick={() => handleActivate(item)}
          />
        ))}
      </div>
      <div className="sidebar__count">
        {countVisible} Item{countVisible !== 1 ? 's' : ''}
      </div>
    </div>
  )
}