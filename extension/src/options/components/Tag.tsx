import type { CSSProperties } from 'react'

interface TagProps {
  type: 'js' | 'css'
}

export default function Tag({ type }: TagProps) {
  const label = type === 'js' ? 'JS' : 'CSS'
  return <div className={`script__tag script__tag--${type}`}>{label}</div>
}