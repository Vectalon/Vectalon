import { NextResponse } from 'next/server'

// The local workflow preview has no online checkout. Never sell an older SKU from a saved link.
export function GET() {
  return NextResponse.json({ ok: false, code: 'checkout-retired', licensing: '/pricing' }, { status: 410 })
}
