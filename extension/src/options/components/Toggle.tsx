interface ToggleProps {
  checked: boolean
  disabled?: boolean
  title?: string
  onClick: (e: React.MouseEvent) => void
}

export default function Toggle({ checked, disabled, title, onClick }: ToggleProps) {
  return (
    <button
      className="toggle"
      aria-pressed={checked}
      aria-label="toggle"
      disabled={disabled}
      title={title}
      onClick={onClick}
    >
      <span />
    </button>
  )
}