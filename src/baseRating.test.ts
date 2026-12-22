import { describe, expect, it } from 'vitest'
import { BASE_RATINGS, craftingRule, GRADES, rateBases, ratedBases } from './baseRating'
import { BASE_CLASSES, GEAR_CLASSES, popularBases, popularRule, topBases } from './bases'
import v1Top from './data/top-bases-v1.json'
import { DEFAULT_CONFIG } from './defaults'
import { generateFilter } from './filter'
import { evaluate, parseFilter } from './filterEval'
import { LANGUAGES, translator } from './i18n'
import { testGear } from './lootSim'
import { presetUpgrade } from './presetUpgrade'
import { applyLevel, PRESET_VERSION, RECOMMENDED_BASES, RULE_PRESETS } from './presets'
import type { MarketSnapshot } from './types'

const t = translator('ru')
const market: MarketSnapshot = {
  league: 'Test', fetchedAt: new Date().toISOString(), rates: { exalted: 100, chaos: 10 }, items: [], failed: [],
}
const balanced = RULE_PRESETS.find((p) => p.id === 'balanced')!
const previous = topBases(GEAR_CLASSES)

describe('рейтинг заготовок', () => {
  it('сравнивает физический DPS внутри класса и учитывает собственное свойство один раз', () => {
    const ratings = rateBases([
      { name: 'Bows', group: 'weapon', bases: [
        { name: 'A', drop: 80, stats: { pdps: 100, implicit: true } },
        { name: 'B', drop: 40, stats: { pdps: 80 } },
        { name: 'C', drop: 80 },
      ] },
      { name: 'Spears', group: 'weapon', bases: [{ name: 'D', drop: 65, stats: { pdps: 200 } }] },
    ])
    expect(ratings.get('A')).toMatchObject({ score: 100, grade: 'S', implicitPoints: 5 })
    expect(ratings.get('B')).toMatchObject({ score: 64, grade: 'C', statPoints: 44 })
    expect(ratings.has('C')).toBe(false)
  })

  it('различает наборы защит и не складывает сырые значения брони, щита и Ward', () => {
    const ratings = rateBases([{ name: 'Boots', group: 'armour', bases: [
      { name: 'pure', drop: 80, stats: { armour: 500 } },
      { name: 'hybrid', drop: 80, stats: { armour: 100, energyShield: 10 } },
      { name: 'other', drop: 80, stats: { armour: 50, energyShield: 20 } },
      { name: 'ward', drop: 80, stats: { armour: 25, energyShield: 5, ward: 70 } },
    ] }])
    expect(ratings.get('hybrid')?.statPoints).toBe(41)
    expect(ratings.get('other')?.statPoints).toBe(41)
    expect(ratings.get('ward')?.statPoints).toBe(55)
  })

  it('контролирует диапазон баллов, неполные данные и охват каталога', () => {
    const gear = BASE_CLASSES.filter((c) => GEAR_CLASSES.includes(c.name)).flatMap((c) => c.bases)
    expect(gear.filter((b) => !BASE_RATINGS.has(b.name)).map((b) => b.name).sort()).toEqual(['Garment', 'Golden Visage'])
    expect(BASE_RATINGS.get('Dueling Wand')?.statPoints).toBeNull()
    expect(BASE_RATINGS.get('Fanatic Bow')).toMatchObject({ grade: 'S', levelPoints: 40, implicitPoints: 5 })
    expect(ratedBases(['Rings'], 'C')).toEqual([])
    for (const { score, grade } of BASE_RATINGS.values()) {
      expect(Number.isInteger(score) && score >= 0 && score <= 100).toBe(true)
      expect(GRADES).toContain(grade)
    }
  })

  it('порог оценки даёт обычное правило крафта для подходящих предметов 82+', () => {
    const bases = ratedBases(['Bows'], 'A')
    expect(bases).toEqual(expect.arrayContaining(ratedBases(['Bows'], 'S')))
    const rule = { ...craftingRule(bases, 'A', t), id: 'craft' }
    const filter = parseFilter(generateFilter(market, { ...DEFAULT_CONFIG, baseRules: [rule] }))
    const bow = testGear('Cavalry Bow', 'Magic', false, '', 82, 0, 0)
    const matches = (item: typeof bow) => evaluate(filter, item, 80).block?.comment === 'Bases / rule 1'
    expect(matches(bow)).toBe(true)
    expect(matches({ ...bow, itemLevel: 81 })).toBe(false)
    expect(matches({ ...bow, corrupted: true })).toBe(false)
    expect(matches({ ...bow, mirrored: true })).toBe(false)
    expect(matches({ ...bow, rarity: 'Rare' })).toBe(false)
  })
})

describe('стабильность пресетов', () => {
  it('отбрасывает неизвестные базы и некорректные доли', () => {
    const shares = { 'Fanatic Bow': Infinity, 'Gemini Bow': -1, 'Warbow': 1.1, 'Cavalry Bow': 0.03, unknown: 1 }
    expect(popularBases(GEAR_CLASSES, shares, 0.03)).toEqual(['Cavalry Bow'])
    expect(popularBases(GEAR_CLASSES, {}, 0)).toEqual([])
    expect(popularRule({}, t)).toBeNull()
    expect(popularRule({ 'Cavalry Bow': 0.02, unknown: 1 }, t)).toBeNull()
  })

  it('пустая и частичная статистика никогда не скрывают исходные заготовки в Balanced', () => {
    const samples: Array<Record<string, number> | null> = [null, {}, { 'Cavalry Bow': 0.05 }]
    for (const shares of samples) {
      const config = applyLevel(DEFAULT_CONFIG, balanced, shares, t)
      const filter = parseFilter(generateFilter(market, config))
      for (const rarity of ['Normal', 'Magic'] as const) {
        const visible = (base: string) => evaluate(filter, testGear(base, rarity, false, '', 82, 0, 0), 80).visible
        expect(previous.filter((name) => !visible(name))).toEqual([])
        expect(ratedBases(GEAR_CLASSES, 'S').filter((name) => !visible(name))).toEqual([])
        expect(visible('Cavalry Bow')).toBe(!!shares && Object.hasOwn(shares, 'Cavalry Bow'))
      }
    }
  })

  it.each(LANGUAGES)('распознаёт правила v1 на языке %s и не меняет ручную выборку', (lang) => {
    const author = translator(lang)
    const current = applyLevel(DEFAULT_CONFIG, balanced, null, author)
    const rules = current.baseRules.map((r) => r.name === author('rule.crafting')
      ? { ...r, name: author('legacy.rule.crafting'), bases: v1Top, minItemLevel: 83, enabled: false } : r)
    const index = rules.findIndex((r) => r.name === author('legacy.rule.crafting'))
    const custom = { ...rules[index], id: 'mine', bases: ['Cavalry Bow'] }
    const old = { ...current, presetVersion: 1, baseRules: [...rules, custom] }
    const next = presetUpgrade(old)!
    expect(next[index]).toEqual({ ...rules[index], name: author('rule.crafting'), bases: RECOMMENDED_BASES })
    expect(next.at(-1)).toBe(custom)
    expect(old.baseRules[index].bases).toEqual(v1Top)
    expect(presetUpgrade({ ...old, presetVersion: PRESET_VERSION })).toBeNull()
  })
})
