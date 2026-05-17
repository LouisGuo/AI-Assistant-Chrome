import { useEffect } from 'react'
import { useAppState } from '../store'

export default function NotificationList() {
  const { state, dispatch } = useAppState()

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = []
    for (const n of state.notifications) {
      const timer = setTimeout(() => {
        dispatch({ type: 'REMOVE_NOTIFICATION', id: n.id })
      }, 5000)
      timers.push(timer)
    }
    return () => timers.forEach(t => clearTimeout(t))
  }, [state.notifications, dispatch])

  if (state.notifications.length === 0) return null

  return (
    <ul className="notification-list">
      {state.notifications.map(n => (
        <li key={n.id} className={`notification notification--${n.type}`}>
          <div className={`notification-progress notification-progress--${n.type}`} />
          <div className="notification-content">
            <span className={`notification-icon notification-icon--${n.type}`}>
              {n.type === 'info' && 'ℹ'}
              {n.type === 'warn' && '⚠'}
              {n.type === 'error' && '✕'}
            </span>
            <span className="notification-message">{n.message}</span>
            <button className="notification-close" onClick={() => dispatch({ type: 'REMOVE_NOTIFICATION', id: n.id })}>
              ✕
            </button>
          </div>
        </li>
      ))}
    </ul>
  )
}