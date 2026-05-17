import { truncate } from '../../utils'
import Tag from '../Tag'
import Toggle from '../Toggle'
import type { ScriptItem } from '../../store'

interface SidebarItemProps {
  data: ScriptItem
  onToggle: (e: React.MouseEvent) => void
  onClick: () => void
}

export default function SidebarItem({ data, onToggle, onClick }: SidebarItemProps) {
  const description = truncate(data.description, 120)
  const showTitle = data.description && data.description.length > 120

  return (
    <div
      className={`item${data.active ? ' active' : ''}${data.disabled ? ' disabled' : ''}${data.temp ? ' temp' : ''}`}
      data-filename={data.filename}
      data-type={data.type}
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick() } }}
    >
      <div className="item__header">
        <Tag type={data.type} />
        <div className="item__title">{data.name}</div>
        <Toggle checked={!data.disabled} onClick={onToggle} title={data.disabled ? 'Enable script' : 'Disable script'} />
      </div>
      {description && (
        <div className="item__description" title={showTitle ? data.description : undefined}>
          {description}
        </div>
      )}
    </div>
  )
}