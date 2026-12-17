import type { Metadata } from 'next'
import { Inter, JetBrains_Mono } from 'next/font/google'
import './globals.css'
import Link from 'next/link'
import { SiteNav } from '../components/SiteNav'
import { MobileMenu } from '../components/MobileMenu'
import { ThemeToggle } from '../components/ThemeToggle'
import './studio.css'

const inter = Inter({ subsets: ['latin'], variable: '--font-sans', display: 'swap', weight: ['400', '500', '600', '700'] })
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-mono', display: 'swap' })

export const metadata: Metadata = {
  icons: { icon: [{ url: '/assets/favicon-32.png', sizes: '32x32' }, { url: '/favicon.svg', type: 'image/svg+xml', sizes: 'any' }], apple: '/assets/apple-touch-icon.png' },
  title: 'Vectalon — AI-assisted development and code review',
  description:
    'Explore local React Native and Expo checks and the planned GitHub workflow for reviewing AI-assisted changes across repositories.',
}

const themeScript = `
  (function () {
    try {
      var t = localStorage.getItem('vectalon-theme');
      if (t !== 'light' && t !== 'dark') {
        t = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      }
      if (t === 'dark') document.documentElement.classList.add('dark');
    } catch (e) {}
  })();
`

const animWatchdog = `
  (function () {
    function init() {
      try {
        var els = document.querySelectorAll('.animate-fade-up');
        if (!els.length) return;
        var done = false;
        function freeze() {
          if (!done) { done = true; document.documentElement.classList.add('anim-frozen'); }
        }
        var maxDelay = 0;
        for (var i = 0; i < els.length; i++) {
          var d = parseFloat(window.getComputedStyle(els[i]).animationDelay) || 0;
          if (d > maxDelay) maxDelay = d;
        }
        function anyStillHidden() {
          for (var i = 0; i < els.length; i++) {
            if (parseFloat(window.getComputedStyle(els[i]).opacity) <= 0.05) return true;
          }
          return false;
        }
        function sample() {
          if (done) return;
          if (!anyStillHidden()) { done = true; return; }
          window.requestAnimationFrame(sample);
        }
        window.setTimeout(function () {
          if (anyStillHidden()) freeze();
        }, maxDelay * 1000 + 900);
        if (typeof window.requestAnimationFrame === 'function') {
          window.requestAnimationFrame(sample);
        }
      } catch (e) {}
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
  })();
`

const motionBudget = `
  (function () {
    if (!('IntersectionObserver' in window)) return;
    function init() {
      var els = document.querySelectorAll('.js-loop');
      if (!els.length) return;
      var io = new IntersectionObserver(function (entries) {
        for (var i = 0; i < entries.length; i++) {
          entries[i].target.style.animationPlayState = entries[i].isIntersecting ? 'running' : 'paused';
        }
      }, { threshold: 0 });
      for (var i = 0; i < els.length; i++) io.observe(els[i]);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
  })();
`

const revealObserver = `
  (function () {
    var io = null;
    function reveal(el) {
      el.classList.add('is-revealed');
      var delay = 0;
      try {
        delay = parseFloat(window.getComputedStyle(el).transitionDelay) || 0;
      } catch (e) {}
      window.setTimeout(function () {
        el.classList.remove('reveal');
        el.classList.remove('is-revealed');
      }, delay * 1000 + 600);
    }
    function isInViewport(el) {
      var r = el.getBoundingClientRect();
      return r.top < window.innerHeight + 100 && r.bottom > -100;
    }
    function observeNew() {
      if (!io) return;
      var els = document.querySelectorAll('.reveal:not(.is-revealed)');
      for (var i = 0; i < els.length; i++) {
        if (isInViewport(els[i])) {
          reveal(els[i]);
        } else {
          io.observe(els[i]);
        }
      }
    }
    function init() {
      try {
        if (!('IntersectionObserver' in window)) {
          var all = document.querySelectorAll('.reveal');
          for (var i = 0; i < all.length; i++) all[i].classList.add('is-revealed');
          return;
        }
        document.documentElement.classList.add('js-reveal');
        io = new IntersectionObserver(function (entries) {
          for (var i = 0; i < entries.length; i++) {
            if (entries[i].isIntersecting) {
              reveal(entries[i].target);
              io.unobserve(entries[i].target);
            }
          }
        }, { rootMargin: '0px 0px -8% 0px', threshold: 0.02 });
        observeNew();
        var mo = new MutationObserver(function () {
          observeNew();
        });
        mo.observe(document.body, { childList: true, subtree: true });
      } catch (e) {}
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
  })();
`

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <link href="https://api.fontshare.com/v2/css?f[]=satoshi@700,500,400&display=swap" rel="stylesheet" />
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script dangerouslySetInnerHTML={{ __html: animWatchdog }} />
        <script dangerouslySetInnerHTML={{ __html: motionBudget }} />
        <script dangerouslySetInnerHTML={{ __html: revealObserver }} />
      </head>
      <body className="flex min-h-screen flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-brand focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-on-brand"
        >
          Skip to content
        </a>
        <header className="mast">
          <div>
            <Link href="/" className="wordmark">
              <span aria-hidden="true" className="brand-symbol" />Vectalon
            </Link>
            <SiteNav />
            <div className="tools"><ThemeToggle /><MobileMenu /><Link className="btn-primary" href="/trial">Start trial</Link></div>
          </div>
        </header>
        <main id="main" className="flex-1">{children}</main>
        <footer className="sitemap">
          <div>
            <div><Link className="wordmark" href="/">Vectalon</Link><a href="mailto:support@vectalon.in">support@vectalon.in</a></div>
            {[
              ['Product', ['/demo', 'Workflow'], ['/sdk/react-native', 'React Native'], ['/pricing', 'Pricing'], ['/trial', 'Trial']],
              ['Developers', ['/docs', 'Documentation'], ['/agents', 'Commands'], ['/reports', 'Reports'], ['/changelog', 'Changelog']],
              ['Evidence', ['/benchmarks', 'Benchmarks'], ['/outcomes', 'Outcome ledger'], ['https://github.com/Vectalon/Vectalon', 'GitHub']],
              ['Planned SDKs', ['/sdk/ios', 'iOS'], ['/sdk/android', 'Android'], ['/sdk/flutter', 'Flutter']],
              ['Legal', ['/legal', 'Policy center'], ['/legal/privacy.html', 'Privacy'], ['/legal/terms.html', 'Terms'], ['/legal/refunds.html', 'Refunds']],
            ].map(([heading, ...links]) => (
              <div key={String(heading)}>
                <strong>{heading}</strong>
                {links.map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}
              </div>
            ))}
          </div>
        </footer>
      </body>
    </html>
  )
}
