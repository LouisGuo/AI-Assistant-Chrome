import type { ReactNode } from 'react'

interface ModalWrapperProps {
  children: ReactNode
  closeHandler: () => void
}

export default function ModalWrapper({ children, closeHandler }: ModalWrapperProps) {
  return (
    <div className="modal-overlay" onClick={closeHandler}>
      <div className="modal-scroll">
        <div className="modal" onClick={e => e.stopPropagation()}>
          <div className="modal-close">
            <button className="icon-button" onClick={closeHandler} title="Close">
              ✕
            </button>
          </div>
          {children}
        </div>
      </div>
    </div>
  )
}