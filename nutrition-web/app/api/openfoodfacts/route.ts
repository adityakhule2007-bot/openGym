import { NextRequest, NextResponse } from 'next/server'

const HOST = 'https://world.openfoodfacts.org'
const FIELDS = 'code,product_name,generic_name,brands,serving_size,serving_quantity,nutriments'
const HEADERS = {
  'User-Agent': 'openGym-Nutrition-Web/2.0 (personal fitness tracker)',
  Accept: 'application/json',
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const q = searchParams.get('q')?.trim()
  const barcode = searchParams.get('barcode')?.replace(/\D/g, '')

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 9000)

  try {
    if (barcode) {
      const url = `${HOST}/api/v2/product/${encodeURIComponent(barcode)}.json?fields=${FIELDS}`
      const res = await fetch(url, { headers: HEADERS, signal: controller.signal })
      if (!res.ok) {
        return NextResponse.json({ status: 0, product: null }, { status: 200 })
      }
      const data = await res.json()
      return NextResponse.json({ status: data.status ?? 0, product: data.product ?? null })
    }

    if (q && q.length >= 2) {
      const url = `${HOST}/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=20&fields=${FIELDS}`
      const res = await fetch(url, { headers: HEADERS, signal: controller.signal })
      if (!res.ok) {
        return NextResponse.json({ error: 'Upstream error' }, { status: 502 })
      }
      const data = await res.json()
      return NextResponse.json({ products: data.products || [] })
    }

    return NextResponse.json({ error: 'Provide q or barcode' }, { status: 400 })
  } catch {
    return NextResponse.json({ error: 'Open Food Facts unavailable' }, { status: 504 })
  } finally {
    clearTimeout(timer)
  }
}
