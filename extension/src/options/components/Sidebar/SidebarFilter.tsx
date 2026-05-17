import { useState } from 'react'
import { useAppState, type SortOrder } from '../../store'
import Dropdown from '../Dropdown'

const iconSort = `<svg viewBox="0 0 24 16"><path d="M0 16h8v-2.667H0V16zM0 0v2.667h24V0H0zm0 9.333h16V6.667H0v2.666z"/></svg>`
const iconClear = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`

const sortOptions: { value: SortOrder; label: string }[] = [
  { value: 'nameAsc', label: 'Name A-Z' },
  { value: 'nameDesc', label: 'Name Z-A' },
  { value: 'lastModifiedAsc', label: 'Oldest first' },
  { value: 'lastModifiedDesc', label: 'Newest first' },
]

interface SidebarFilterProps {
  disabled?: boolean
}

export default function SidebarFilter({ disabled }: SidebarFilterProps) {
  const { state, dispatch } = useAppState()
  const [query, setQuery] = useState('')

  const handleQueryChange = (value: string) => {
    setQuery(value)
    const q = value.trim().toLowerCase()
    state.items.forEach((item, idx) => {
      const visible = item.filename.toLowerCase().includes(q)
      if (item.visible !== visible) {
        dispatch({ type: 'UPDATE_ITEM', index: idx, item: { visible } })
      }
    })
  }

  const handleSortChange = (order: SortOrder) => {
    dispatch({ type: 'UPDATE_SETTINGS', settings: { editor_list_sort: order } })
  }

  return (
    <div className="filter">
      <div className="filter-input-wrap">
        <Dropdown icon={iconSort} title="Sort order" disabled={disabled}>
          {sortOptions.map(opt => (
            <li key={opt.value}>
              <button
                className={state.settings.editor_list_sort === opt.value ? 'selected' : ''}
                onClick={() => handleSortChange(opt.value)}
              >
                {opt.label}{state.settings.editor_list_sort === opt.value ? ' *' : ''}
              </button>
            </li>
          ))}
        </Dropdown>
        <input
          type="text"
          placeholder="Search and filter here..."
          autoCapitalize="off"
          autoComplete="off"
          spellCheck={false}
          autoCorrect="off"
          value={query}
          onChange={(e) => handleQueryChange(e.target.value)}
          disabled={disabled}
        />
        {query && (
          <button
            className="filter-clear"
            onClick={() => handleQueryChange('')}
            disabled={disabled}
            title="Clear"
            dangerouslySetInnerHTML={{ __html: iconClear }}
          />
        )}
      </div>
    </div>
  )
}