import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { ArrowRight, Orbit, Sparkles, X } from 'lucide-react'
import type { Language } from '../domain/world'
import { labels } from '../i18n'

export function IconButton({ label, children, className = '', ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & { label: string; children: ReactNode }) {
  return <button type="button" className={`icon-button ${className}`} aria-label={label} title={label} {...props}>{children}</button>
}

export function TextButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return <button type="button" className="text-button" onClick={onClick}>{children}<ArrowRight size={15} /></button>
}

export function ProgressBar({ value, label, color = 'mint' }: { value: number; label: string; color?: 'mint' | 'gold' | 'lilac' }) {
  return <div className={`progress-track ${color}`} role="progressbar" aria-label={label} aria-valuenow={Math.round(value)}
    aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${Math.min(100, Math.max(0, value))}%` }} /></div>
}

export function Logo() {
  return <span className="brand"><span className="brand-mark"><Orbit size={25} strokeWidth={1.75} /></span><span>Pocket Planet</span></span>
}

export function Mascot({ small = false }: { small?: boolean }) {
  return <span className={`mascot ${small ? 'mascot-small' : ''}`} aria-hidden="true">
    <span className="mascot-orbit" />
    <span className="mascot-antenna" />
    <span className="mascot-body"><i /><i /><b /></span>
    <Sparkles className="mascot-sparkle" size={14} strokeWidth={1.6} />
  </span>
}

export function Modal({ title, language, onClose, children, className = '' }:
  { title: string; language: Language; onClose: () => void; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  const content = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    dialog.showModal()
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const initial = content.current?.querySelector<HTMLElement>('[data-initial-focus]')
    initial?.focus()
    return () => {
      if (dialog.open) dialog.close()
      document.body.style.overflow = previous
    }
  }, [])
  return <dialog ref={ref} className={`dialog ${className}`} aria-label={title}
    onCancel={(event) => { event.preventDefault(); onClose() }}
    onClick={(event) => {
      if (event.target !== event.currentTarget) return
      const bounds = event.currentTarget.getBoundingClientRect()
      if (event.clientX < bounds.left || event.clientX > bounds.right ||
          event.clientY < bounds.top || event.clientY > bounds.bottom) onClose()
    }}>
    <header className="dialog-header"><h2>{title}</h2><IconButton label={labels(language).close} onClick={onClose}><X size={20} /></IconButton></header>
    <div ref={content} className="dialog-content">{children}</div>
  </dialog>
}

export function downloadUrl(url: string, file: string) {
  const link = document.createElement('a')
  link.href = url
  link.download = file
  link.click()
}
