'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { NAV } from '../lib/nav'

export function MobileMenu() {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const pathname = usePathname()
  const router = useRouter()

  /** Navigate then close the menu. Using router.push() instead of
   *  relying on <Link> click handling avoids a race where setOpen(false)
   *  unmounts the menu DOM before Next.js client-side router completes
   *  the navigation (agents/reports pages would silently fail to load). */
  const navigate = useCallback((href: string) => {
    setOpen(false)
    router.push(href)
  }, [router])

  // Outside press closes. pointerdown (not mousedown) so touch devices fire
  // it immediately — on iOS a tap that ends in a scroll never produces a
  // mouse event, which would leave the menu stuck open.
  useEffect(() => {
    function onDocDown(e: PointerEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onDocDown)
    return () => document.removeEventListener('pointerdown', onDocDown)
  }, [])

  // Esc closes; route change closes.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])
  useEffect(() => {
    setOpen(false)
  }, [pathname])

  return (
    /* Same stretch-to-row rule as the desktop ProductsMenu: the wrapper
       fills the 48px header row so the trigger text centers with the
       surrounding controls, and the panel anchors flush to its bottom. */
    <div className="relative z-50 flex lg:hidden" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        aria-controls="mobile-nav"
        aria-haspopup="menu"
        className="seg hover:!text-brand [touch-action:manipulation]"
      >
        Menu
        <span aria-hidden className={`text-[10px] text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`}>▼</span>
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50">
        <div
          id="mobile-nav"
          role="menu"
          className="menu-pop w-72 rounded-[3px] border border-ink-700 bg-ink-800 p-1.5 shadow-2xl shadow-black/60"
        >
          {NAV.map(item => (
            <Link
              key={item.href}
              href={item.href}
              role="menuitem"
              onClick={(e) => { e.preventDefault(); navigate(item.href) }}
              className={`flex items-center justify-between rounded-[3px] px-2.5 py-2 transition hover:bg-ink-700/60 [touch-action:manipulation] ${
                pathname === item.href ? 'bg-brand/15 text-brand' : 'text-slate-50'
              }`}
            >
              {item.label}
            </Link>
          ))}
          <Link
            href="/demo"
            role="menuitem"
            onClick={(e) => { e.preventDefault(); navigate('/demo') }}
            className="mt-1.5 block bg-brand px-2.5 py-2 text-center text-[13px] font-semibold text-on-brand transition hover:bg-brand-strong [touch-action:manipulation]"
          >
            Configure workflow
          </Link>
        </div>
        </div>
      )}
    </div>
  )
}
