import type { MarketItem } from './types'

/** 1.0.0c: кеши рынка и сохранённые фильтры могут ещё содержать старые имена. */
export const FORGEMARK_RENAMES = {
  'Crimson Copper': 'Sanguar Resin',
  'Crimson Leather': 'Sanguar Thread',
  'Crimson Silver': 'Sanguar Oil',
} as const

const renames = Object.entries(FORGEMARK_RENAMES)
const canonicalNames = new Map(renames)

export function oldMarketName(name: string): string | undefined {
  return renames.find(([, canonical]) => canonical === name)?.[0]
}

export function migrateMarketPreferences<T>(entries: Record<string, T> | undefined): Record<string, T> {
  const result = { ...entries }
  for (const [oldName, newName] of renames) {
    if (!Object.hasOwn(result, oldName)) continue
    if (!Object.hasOwn(result, newName)) result[newName] = result[oldName]
    delete result[oldName]
  }
  return result
}

export function normalizeMarketItems(items: MarketItem[]): MarketItem[] {
  const result: MarketItem[] = []
  const forgemarkSlots = new Map<string, { index: number; canonical: boolean }>()
  for (const item of items) {
    if (!item.uniques && item.name === 'Omen of Abyssal Echoes') {
      result.push(item.section === 'abyss' ? item : { ...item, section: 'abyss' })
      continue
    }
    const name = !item.uniques ? canonicalNames.get(item.name) ?? item.name : item.name
    if (item.uniques || (!canonicalNames.has(item.name) && !oldMarketName(name))) {
      result.push(item)
      continue
    }

    const current = forgemarkSlots.get(name)
    const canonical = item.name === name
    const normalized: MarketItem = { ...item, name, section: 'forgemarks' }
    if (!current) {
      forgemarkSlots.set(name, { index: result.length, canonical })
      result.push(normalized)
      continue
    }
    const previous = result[current.index]
    // Новое имя выигрывает, кроме случая, когда цена есть только у старого.
    const preferNew = (item.divine !== null && previous.divine === null)
      || (canonical && !current.canonical && (item.divine !== null || previous.divine === null))
    if (preferNew) {
      result[current.index] = { ...normalized, icon: normalized.icon || previous.icon }
      current.canonical = canonical
    } else if (!previous.icon && normalized.icon) {
      result[current.index] = { ...previous, icon: normalized.icon }
    }
  }
  return result
}
