'use client'

import { useEffect, useState } from 'react'

export type HeroVariant = 'a' | 'b'

const STORAGE_KEY = 'vectalon-hero-ab'
const COOKIE_NAME = 'vectalon_ab'

export default function HeroHeadline() {
  const [variant, setVariant] = useState<HeroVariant>('b')

  useEffect(() => {
    let v = localStorage.getItem(STORAGE_KEY) as HeroVariant | ''
    if (v !== 'a' && v !== 'b') {
      v = Math.random() < 0.5 ? 'a' : 'b'
      try {
        localStorage.setItem(STORAGE_KEY, v)
      } catch {
        // Private mode / storage denied — the in-memory bucket still works.
      }
    }
    try {
      document.cookie = `${COOKIE_NAME}=${v}; path=/; max-age=31536000; samesite=lax`
    } catch {
      // Cookie denied — the data attribute below still carries the bucket.
    }
    document.documentElement.setAttribute('data-ab-bucket', v)
    setVariant(v)
  }, [])

  return (
    <>
      <h1
        className="max-w-3xl animate-fade-up font-display text-[2rem] font-bold leading-[1.08] text-slate-50 sm:text-5xl lg:text-[3.4rem]"
        style={{ animationDelay: '60ms' }}
        data-ab-bucket={variant}
      >
        {variant === 'b'
          ? 'Start with your React Native app.'
          : 'Bring project context to your coding agent.'}
        <span className="caret" />
      </h1>
      <p
        className="mt-5 max-w-xl animate-fade-up text-sm leading-relaxed text-slate-400 sm:text-base"
        style={{ animationDelay: '120ms' }}
        data-ab-bucket={variant}
      >
        {variant === 'b'
          ? 'Connect your agent through MCP, run local checks and review the results. Model workflows are experimental.'
          : 'Project intelligence and deterministic checks run locally; AI workflows use the provider you configure.'}
      </p>
    </>
  )
}
