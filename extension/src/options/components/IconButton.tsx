interface IconButtonProps {
  icon: string
  title?: string
  disabled?: boolean
  warnDot?: boolean
  onClick: (e: React.MouseEvent) => void
  className?: string
}

export default function IconButton({ icon, title, disabled, warnDot, onClick, className }: IconButtonProps) {
  return (
    <button
      className={`icon-button${className ? ` ${className}` : ''}${warnDot ? ' warn-dot' : ''}`}
      disabled={disabled}
      title={title}
      onClick={onClick}
      dangerouslySetInnerHTML={{ __html: icon }}
    />
  )
}