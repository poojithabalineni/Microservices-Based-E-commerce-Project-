import { useCallback, useState, type ReactNode } from 'react'
import { CircleCheck, CircleX, X } from 'lucide-react'
import { ToastContext, type ToastTone } from '../context/toastContext'

interface ToastMessage {
  id: number
  text: string
  tone: ToastTone
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [messages, setMessages] = useState<ToastMessage[]>([])
  const showToast = useCallback((text: string, tone: ToastTone = 'success') => {
    const id = Date.now() + Math.random()
    setMessages((current) => [...current, { id, text, tone }])
    window.setTimeout(() => setMessages((current) => current.filter((item) => item.id !== id)), 3600)
  }, [])

  return (
    <ToastContext.Provider value={showToast}>
      {children}
      <div className="toast-stack" aria-live="polite">
        {messages.map((message) => (
          <div className={`toast toast-${message.tone}`} key={message.id} role="status">
            {message.tone === 'success' ? <CircleCheck size={18} /> : <CircleX size={18} />}
            <span>{message.text}</span>
            <button
              aria-label="Dismiss notification"
              onClick={() => setMessages((current) => current.filter((item) => item.id !== message.id))}
            >
              <X size={16} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}
