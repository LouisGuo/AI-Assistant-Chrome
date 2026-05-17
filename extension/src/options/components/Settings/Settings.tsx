import { useState } from 'react'
import { useAppState, type Settings, type SortOrder } from '../../store'

const iconEdit = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>`

const sortOptions: { value: SortOrder; label: string }[] = [
  { value: 'nameAsc', label: 'Name A-Z' },
  { value: 'nameDesc', label: 'Name Z-A' },
  { value: 'lastModifiedAsc', label: 'Oldest first' },
  { value: 'lastModifiedDesc', label: 'Newest first' },
]

interface SettingsProps {
  closeHandler: () => void
  onSelectDirectory: () => void
  dirPath: string | null
}

export default function Settings({ closeHandler, onSelectDirectory, dirPath }: SettingsProps) {
  const { state, dispatch } = useAppState()
  const s = state.settings

  const updateSetting = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    dispatch({ type: 'UPDATE_SETTINGS', settings: { [key]: value } })
  }

  return (
    <div className="settings_box">
      <div className="section">
        <div className="section_header"><div className="name">Editor</div></div>
        {renderSelect('Sort order', 'editor_list_sort', s.editor_list_sort, sortOptions, 'How to sort scripts in the sidebar', updateSetting)}
        {renderToggle('Show descriptions', 'editor_list_descriptions', s.editor_list_descriptions, 'Display script descriptions in the sidebar', updateSetting)}
        {renderToggle('Auto-close brackets', 'editor_autoCloseBrackets', s.editor_autoCloseBrackets, 'Automatically close brackets when typing', updateSetting)}
        {renderToggle('JS lint', 'editor_javascriptLint', s.editor_javascriptLint, 'Enable JavaScript linting in the editor', updateSetting)}
        {renderToggle('Show whitespace', 'editor_showWhitespace', s.editor_showWhitespace, 'Display whitespace characters in the editor', updateSetting)}
        {renderSelect('Tab size', 'editor_tabSize', String(s.editor_tabSize), [
          { value: '2', label: '2' },
          { value: '4', label: '4' },
        ], 'Number of spaces per tab', updateSetting, Number)}
      </div>

      <div className="section">
        <div className="section_header"><div className="name">General</div></div>
        <div className="section_row">
          <div className="row_grid">
            <div className="name">Script folder</div>
            <div className="desc">Local directory for your scripts</div>
            <div className="action1">
              <button className="settings-btn" onClick={onSelectDirectory}>
                {dirPath ? 'Change folder' : 'Select folder'}
              </button>
            </div>
          </div>
          {dirPath && (
            <button className="link" title={dirPath} style={{ fontSize: '0.875rem', color: 'var(--color-blue)', background: 'none', border: 'none', cursor: 'pointer', textDecoration: 'underline', marginTop: '0.25rem' }}>
              {dirPath}
            </button>
          )}
        </div>
        {renderSelect('Theme mode', 'theme_mode', s.theme_mode, [
          { value: 'auto', label: 'Auto' },
          { value: 'light', label: 'Light' },
          { value: 'dark', label: 'Dark' },
        ], 'Choose the application theme', updateSetting)}
      </div>

      <div className="section">
        <div className="section_header"><div className="name">About</div></div>
        <div className="section_row">
          <article>
            <p>Prompt Monkey Script Manager</p>
            <p>
              Manage your userscripts with a local file system.
            </p>
          </article>
        </div>
      </div>
    </div>
  )
}

function renderToggle(
  label: string,
  key: string,
  value: boolean,
  desc: string,
  update: <K extends keyof Settings>(key: K, value: Settings[K]) => void
) {
  return (
    <div className="section_row">
      <div className="row_grid">
        <div className="name">{label}</div>
        <div className="desc">{desc}</div>
        <div className="action1">
          <button
            className="toggle"
            aria-pressed={value}
            aria-label="toggle"
            onClick={() => update(key as keyof Settings, !value)}
          >
            <span />
          </button>
        </div>
      </div>
    </div>
  )
}

function renderSelect(
  label: string,
  key: string,
  value: string,
  options: { value: string; label: string }[],
  desc: string,
  update: <K extends keyof Settings>(key: K, value: Settings[K]) => void,
  transform?: (v: string) => any
) {
  return (
    <div className="section_row">
      <div className="row_grid">
        <div className="name">{label}</div>
        <div className="desc">{desc}</div>
        <div className="action1">
          <select
            value={value}
            onChange={(e) => update(key as keyof Settings, transform ? transform(e.target.value) : e.target.value)}
          >
            {options.map(opt => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>
      </div>
    </div>
  )
}