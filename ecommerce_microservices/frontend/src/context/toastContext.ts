import { createContext } from 'react'

export type ToastTone = 'success' | 'error'
export const ToastContext = createContext<(text: string, tone?: ToastTone) => void>(() => undefined)
