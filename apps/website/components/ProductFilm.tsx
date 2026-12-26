'use client'

import Link from 'next/link'
import { useRef } from 'react'

export function ProductFilm() {
  const player = useRef<HTMLVideoElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  function play() {
    const video = player.current
    if (!video || !dialog.current) return
    dialog.current.showModal()
    if (video.ended) video.currentTime = 0
    // Keep native controls available when a browser requires a second gesture.
    void video.play().catch(() => video.focus())
  }

  return <section id="film" className="film" aria-label="Product demo">
    <button className="film-cover" onClick={play} aria-haspopup="dialog" aria-label="Play the 60-second demo, When a green check goes stale">
      <svg className="film-art" viewBox="0 0 640 360" aria-hidden="true">
        <defs>
          <pattern id="film-dots" width="16" height="16" patternUnits="userSpaceOnUse">
            <circle cx="8" cy="8" r="1" fill="#b7ceff" opacity=".35"/>
          </pattern>
        </defs>
        <rect width="640" height="360" fill="url(#film-dots)"/>
        <g fill="none" strokeWidth="2">
          <path stroke="#91acff" d="M-5 94H141C212 94 195 180 269 180H651M-5 266H141C212 266 195 180 269 180M-5 180H269"/>
          <path stroke="#ecf2ff" strokeWidth="3" className="signal" d="M-5 94H141C212 94 195 180 269 180H651M-5 266H141C212 266 195 180 269 180M-5 180H269"/>
          <circle cx="320" cy="180" r="77" stroke="#afc7ff" opacity=".45"/>
          <circle cx="320" cy="180" r="102" stroke="#afc7ff" opacity=".21"/>
          <g fill="#2045d4" stroke="#edf2ff" strokeWidth="3">
            <circle cx="101" cy="94" r="7"/><circle cx="145" cy="180" r="7"/><circle cx="82" cy="266" r="7"/>
          </g>
          <circle cx="518" cy="180" r="22" fill="#90f2cf" stroke="none"/>
          <path d="m508 180 7 7 13-15" stroke="#083e43" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>
        </g>
        <path transform="translate(28,23)" d="M3 5 16 28 29 5H19L13 16" fill="none" stroke="white" strokeWidth="4" strokeLinejoin="round"/>
      </svg>
      <span className="film-duration">01:00</span>
      <span className="film-play"><svg width="40%" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M5 3.7a1.4 1.4 0 0 1 2.1-1.2l14 8.3a1.4 1.4 0 0 1 0 2.4l-14 8.3A1.4 1.4 0 0 1 5 20.3z"/></svg></span>
      <span className="film-title">When a green check goes stale</span>
    </button>
    <div className="film-links">
      <button onClick={play}>Watch demo</button>
      <Link href="/benchmarks#logs">Inspect the test logs ↗</Link>
    </div>
    <dialog ref={dialog} aria-label="Vectalon product demo" onClose={()=>player.current?.pause()}
      onClick={event=>{if(event.target===event.currentTarget) dialog.current?.close()}}>
      <div className="film-screen">
        <div><strong>When a green check goes stale</strong>
          <button onClick={()=>dialog.current?.close()} aria-label="Close video"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="m5 5 14 14M5 19 19 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg></button>
        </div>
        <video ref={player} controls playsInline preload="none" width="1920" height="1080" poster="/demo/vectalon.jpg" aria-label="Vectalon demo with on-screen text and instrumental music">
          <source src="/demo/vectalon.mp4" type="video/mp4"/>
          <track kind="captions" src="/demo/vectalon.vtt" srcLang="en" label="English"/>
        </video>
        <div><a href="/demo/vectalon.mp4" download="Vectalon-demo.mp4">Download MP4</a><Link href="/benchmarks#logs">Inspect PR #83 →</Link></div>
      </div>
    </dialog>
  </section>
}
