import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { expect, it, vi } from 'vitest'
import { DEFAULT_CONFIG } from '../src/defaults'
import { generateFilter } from '../src/filter'
import { translator } from '../src/i18n'
import { completeMarket, MARKET_RETRY } from '../src/marketHealth'
import { applyLevel, RULE_PRESETS } from '../src/presets'

it('переживает отказ обмена при доступных униках и восстанавливает курсы до истечения трёх часов', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'loot-market-'))
  vi.stubEnv('DATA_DIR', dir)
  const now = vi.spyOn(Date, 'now').mockReturnValue(Date.now())
  let offline = true
  const request = vi.fn(async (url: string) => {
    if (url.endsWith('/economy/leagues')) return Response.json([{ id: 'Test / id', name: 'Test' }])
    if (url.includes('poe2scout')) return Response.json([])
    if (url.includes('trade2')) return Response.json({ result: [] })
    if (url.includes('/stash/')) {
      const belt = { baseType: 'Heavy Belt', name: 'Headhunter', icon: 'icon', listingCount: 6, primaryValue: 0.5 }
      return Response.json({ lines: url.endsWith('UniqueAccessories') ? [belt] : [] })
    }
    if (offline) return new Response('', { status: 503 })
    return Response.json({ core: { rates: { exalted: 100, chaos: 10 } }, items: [], lines: [] })
  })
  vi.stubGlobal('fetch', request)
  try {
    const { getSnapshot } = await import('./market')
    const { readData } = await import('./storage')
    const strict = applyLevel(DEFAULT_CONFIG, RULE_PRESETS.find((p) => p.id === 'strict')!, null, translator('en'))
    const partial = await getSnapshot('Test')
    expect(partial.failed).toContain('currency')
    expect(completeMarket(partial)).toBe(false)
    expect(await readData('market-v2/Test.json')).toBeNull()
    expect(generateFilter(partial, strict)).toContain('Show # Unique Accessories / C')
    offline = false
    now.mockReturnValue(Date.now() + MARKET_RETRY)
    const recovered = await getSnapshot('Test', true)
    expect(completeMarket(recovered)).toBe(true)
    expect(generateFilter(recovered, strict)).toContain('Show # Unique Accessories / A')
    expect(await readData('market-v2/Test.json')).toEqual(recovered)
    const urls = request.mock.calls.map(([url]) => url)
    const overviews = urls.filter((url) => url.includes('/overview?'))
    expect(overviews.length).toBeGreaterThan(0)
    expect(overviews.every((url) => new URL(url).searchParams.get('league') === 'Test / id')).toBe(true)
    expect(urls.filter((url) => url.endsWith('/economy/leagues'))).toHaveLength(1)
  } finally {
    now.mockRestore()
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    await rm(dir, { recursive: true, force: true })
  }
})
