import { useState, useRef, useEffect, type ReactNode } from 'react'

interface DropdownProps {
  icon: string
  title?: string
  disabled?: boolean
  children: ReactNode
}

export default function Dropdown({ icon, title, disabled, children }: DropdownProps) {
  const [isOpen, setIsOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setIsOpen(false)
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside)
      return () => document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [isOpen])

  return (
    <div className={`dropdown${isOpen ? ' active' : ''}`} ref={ref}>
      <button
        className="icon-button"
        disabled={disabled}
        title={title}
        onClick={() => setIsOpen(!isOpen)}
        dangerouslySetInnerHTML={{ __html: icon }}
      />
      <ul className="dropdown-menu">
        {children}
      </ul>
    </div>
  )
}