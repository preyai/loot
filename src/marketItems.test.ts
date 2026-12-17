import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG } from './defaults'
import { generateFilter } from './filter'
import { FORGEMARK_RENAMES, normalizeMarketItems } from './marketItems'
import { normalizeConfig } from './store'
import { maxStack } from './tiering'
import type { MarketItem, MarketSnapshot } from './types'

const makeItem = (name: string, divine: number | null, section: MarketItem['section'] = 'forgemarks'): MarketItem => ({
  name, divine, section, icon: '',
})
const makeSnapshot = (items: MarketItem[]): MarketSnapshot => ({
  league: 'Conquerors of Wraeclast', fetchedAt: '2026-12-17T00:00:00Z', rates: { exalted: 200, chaos: 30 }, items, failed: [],
})

describe('patch 1.0.0c market names', () => {
  it.each(Object.entries(FORGEMARK_RENAMES))('emits %s only as %s even with stale market data', (old, name) => {
    const filter = generateFilter(makeSnapshot([makeItem(old, 1)]), DEFAULT_CONFIG)
    expect(filter).toContain(`"${name}"`)
    expect(filter).not.toContain(`"${old}"`)
    expect(maxStack(name)).toBe(20)
  })

  it('deduplicates old/new names, retains known prices, and prefers the new priced row', () => {
    const old = { ...makeItem('Crimson Copper', 1), icon: 'icon' }
    const empty = makeItem('Sanguar Resin', null)
    const priced = makeItem('Sanguar Resin', 2)
    for (const items of [[old, empty], [empty, old]]) {
      expect(normalizeMarketItems(items)).toEqual([{ ...old, name: 'Sanguar Resin' }])
    }
    for (const items of [[old, priced], [priced, old]]) {
      expect(normalizeMarketItems(items)).toEqual([{ ...priced, icon: 'icon' }])
    }
    expect(old.name).toBe('Crimson Copper')
  })

  it('migrates saved tiers, styles, and stack sizes; a new explicit setting wins', () => {
    const style = DEFAULT_CONFIG.tiers.A
    const config = normalizeConfig({
      language: 'en',
      overrides: { 'Crimson Copper': 'S', 'Sanguar Resin': 'hide' },
      itemStyles: { 'Crimson Leather': style },
      itemStacks: { 'Crimson Silver': 4 },
    })
    expect(config.overrides).toEqual({ 'Sanguar Resin': 'hide' })
    expect(config.itemStyles).toEqual({ 'Sanguar Thread': style })
    expect(config.itemStacks).toEqual({ 'Sanguar Oil': 4 })
  })

  it('moves the reroll omen from Ritual to Abyss without dropping its price or personal settings', () => {
    const omen = { ...makeItem('Omen of Abyssal Echoes', 2.85, 'ritual'), priceSource: 'poe2scout' as const }
    expect(normalizeMarketItems([omen])).toEqual([{ ...omen, section: 'abyss' }])
    const snapshot = makeSnapshot([omen])
    expect(generateFilter(snapshot, DEFAULT_CONFIG)).toMatch(/Show # Abyss \/ [A-E S]+\n\s+BaseType == "Omen of Abyssal Echoes"/)
    const custom = normalizeConfig({ language: 'en', overrides: { [omen.name]: 'hide' } })
    expect(generateFilter(snapshot, custom)).toMatch(/Hide # Abyss[^\n]*\n\s+BaseType == "Omen of Abyssal Echoes"/)
  })
})
