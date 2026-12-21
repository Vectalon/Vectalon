'use client'

import { usePathname, useRouter } from 'next/navigation'
import { SquaresFour, GitBranch, ShieldCheck, Key, Flask, Users, ChartBar, Warning } from '@phosphor-icons/react'
import Link from 'next/link'
import { LogoutButton } from './components/LogoutButton'

const LINKS = [
  { href: '/admin', label: 'Overview', icon: SquaresFour },
  { href: '/admin/workflows', label: 'Workflows', icon: GitBranch },
  { href: '/admin/access', label: 'Operator access', icon: ShieldCheck },
  { href: '/admin/licenses', label: 'Licenses', icon: Key },
  { href: '/admin/trials', label: 'Trials', icon: Flask },
  { href: '/admin/customers', label: 'Customers', icon: Users },
  { href: '/admin/usage', label: 'Feature usage', icon: ChartBar },
  { href: '/admin/errors', label: 'Client errors', icon: Warning },
]

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const path = usePathname()
  return (
    <div className="operator">
      {path !== '/admin/login' && <nav aria-label="Operations">
        <select aria-label="Admin page" value={path} onChange={event=>router.push(event.target.value)}>
          {LINKS.map(({href,label})=><option key={href} value={href}>{label}</option>)}
        </select>
        {LINKS.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} aria-current={path===href ? 'page' : undefined}>
            <Icon size={19} aria-hidden />{label}
          </Link>
        ))}
        <LogoutButton />
      </nav>}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}
