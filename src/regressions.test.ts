import { describe, expect, it } from 'vitest'
import { BASE_CLASSES, EMPTY_RULE, RULE_TEMPLATES } from './bases'
import { chancingRule } from './chancing'
import { CONFIG_VERSION, validConfig } from './configValidation'
import names from './data/names-ru.json'
import legacyTop from './data/top-bases-pre-1.0.json'
import { DEFAULT_CONFIG } from './defaults'
import { generateFilter } from './filter'
import { evaluate, parseFilter } from './filterEval'
import { translator } from './i18n'
import { testGear } from './lootSim'
import { completeMarket } from './marketHealth'
import { presetUpgrade } from './presetUpgrade'
import { applyLevel, insertRules, PRESET_VERSION, recombinatorRules, RULE_PRESETS } from './presets'
import { ruleConflicts } from './ruleConflicts'
import { normalizeConfig } from './store'
import { convertCurrency } from './tiering'
import type { Config, MarketSnapshot } from './types'

const t = translator('ru')
const market: MarketSnapshot = {
  league: 'Test', fetchedAt: new Date().toISOString(), rates: { exalted: 100, chaos: 10 }, items: [], failed: [],
}
const blocks = (config: Config, snapshot = market) => parseFilter(generateFilter(snapshot, config))
const strict = applyLevel(DEFAULT_CONFIG, RULE_PRESETS.find((p) => p.id === 'strict')!, null, t)
const bow = testGear('Fanatic Bow', 'Normal', true, '', 80, 20, 0)
const quality = { ...RULE_TEMPLATES.find((v) => v.title === 'template.quality')!.make(t), id: 'my-rule' }

describe('порядок правил в готовом фильтре', () => {
  it.each(RULE_PRESETS)('$id — новое правило раньше общих правил набора', (preset) => {
    const config = applyLevel(DEFAULT_CONFIG, preset, null, t)
    const baseRules = insertRules(config.baseRules, [quality])
    const result = evaluate(blocks({ ...config, baseRules }), bow, 80)
    expect(result.visible).toBe(true)
    expect(result.block?.comment).toBe('Bases / rule 1')
    expect(ruleConflicts([...config.baseRules, quality]).get(config.baseRules.length)).toMatchObject({
      kind: 'shadowed', all: expect.arrayContaining([config.baseRules.length - 1]),
    })
  })

  it('сохраняет приоритет трейда и шансинга, порядок добавляемой группы', () => {
    const trade = { ...quality, id: 'trade', source: 'trade' as const }
    const chance = { ...chancingRule(['Heavy Belt'], '10 div', t), id: 'chance' }
    const rules = [trade, chance, ...strict.baseRules]
    const added = recombinatorRules(t).map((rule, i) => ({ ...rule, id: String(i) }))
    expect(insertRules(rules, added)).toEqual([trade, chance, ...added, ...strict.baseRules])
    const saved = normalizeConfig({ baseRules: [trade, { ...chance, source: undefined }] })
    expect(insertRules(saved.baseRules, added)[1]).toMatchObject({ id: 'chance', source: 'chancing' })
  })

  it('учитывает свойство опознанных сапог и игнорирует его после снятия галочки', () => {
    const boots = BASE_CLASSES.find((c) => c.name === 'Boots')!.bases[0].name
    const item = testGear(boots, 'Rare', true, "Hellion's, of the Sniper", 82, 0, 0)
    const filter = blocks({ ...DEFAULT_CONFIG, baseRules: [{ ...recombinatorRules(t)[0], id: 'boots' }] })
    expect(evaluate(filter, item, 80).block?.comment).toBe('Bases / rule 1')
    expect(evaluate(filter, { ...item, identified: false }, 80).block?.comment).not.toBe('Bases / rule 1')
    expect(evaluate(filter, { ...item, mods: ['of the Sniper'] }, 80).block?.comment).not.toBe('Bases / rule 1')
  })

  it('не понижает оформление золота на границе 650', () => {
    const filter = blocks(DEFAULT_CONFIG)
    const gold = (stackSize: number, area: number) =>
      evaluate(filter, { ...bow, baseType: 'Gold', itemClass: 'Gold', stackSize }, area).block?.comment
    for (const n of [500, 649, 650, 1000, 1999, 2000]) expect(gold(n, 20)).toMatch(/^Gold \/ large/)
    expect(gold(650, 25)).toMatch(/^Gold \/ medium/)
  })

  it('отключение обычных плиток не затрагивает уникальные', () => {
    const normal = { name: 'Breach Tablet', icon: '', divine: 0.1, section: 'tablets' as const }
    const unique = { ...normal, section: 'uq-other' as const, divine: 10, uniques: [] }
    const filter = blocks({ ...DEFAULT_CONFIG, disabledSections: ['tablets'] }, { ...market, items: [normal, unique] })
    const tablet = { ...bow, baseType: normal.name, itemClass: 'Tablet' }
    expect(evaluate(filter, tablet, 80).block?.comment).toBe('Tablets / disabled')
    expect(evaluate(filter, { ...tablet, rarity: 'Unique' }, 80).block?.comment).toBe('Unique Misc / S')
  })
})

describe('обновление сохранённых фильтров', () => {
  it.each(['balanced', 'strict'])('%s — старые списки обновляются после подтверждения, ручные настройки остаются', (id) => {
    const preset = RULE_PRESETS.find((p) => p.id === id)!
    const fresh = applyLevel(DEFAULT_CONFIG, preset, null, t)
    const added = ['Daggers', 'One Hand Swords', 'Two Hand Swords', 'Traps']
    const rules = fresh.baseRules.map((rule) => ({
      ...rule,
      classes: rule.classes.filter((c) => !added.includes(c)),
      bases: rule.bases.includes('Chieftain Bow') ? legacyTop : rule.bases,
    }))
    const custom = { ...rules[0], id: 'custom', classes: ['Bows'], bases: ['Fanatic Bow'], enabled: false }
    const old = normalizeConfig({ language: 'en', baseRules: [custom, ...rules, quality] })
    const next = presetUpgrade(old)!
    expect(next[0]).toBe(old.baseRules[0])
    expect(next.at(-1)).toBe(old.baseRules.at(-1))
    expect(next.map((r) => r.id)).toEqual(old.baseRules.map((r) => r.id))
    expect(next.map((r) => r.style)).toEqual(old.baseRules.map((r) => r.style))
    const sample = testGear(id === 'balanced' ? 'Chieftain Bow' : 'Crescent Dagger', 'Normal', true, '', 82, 0, 0)
    const expected = evaluate(blocks(fresh), sample, 80).visible
    expect(evaluate(blocks(old), sample, 80).visible).not.toBe(expected)
    expect(evaluate(blocks({ ...old, baseRules: next }), sample, 80).visible).toBe(expected)
    expect(presetUpgrade({ ...old, presetVersion: PRESET_VERSION })).toBeNull()
    expect(presetUpgrade(fresh)).toBeNull()
  })

  it('пустое правило остаётся доступным, повреждённые настройки отклоняются', () => {
    const config = normalizeConfig({ baseRules: [{ ...EMPTY_RULE, id: 'blank', name: '' }] })
    expect(config.baseRules[0].enabled).toBe(true)
    expect(config.configVersion).toBe(CONFIG_VERSION)
    expect(validConfig(strict)).toBe(true)
    expect(validConfig({ configVersion: 999 })).toBe(false)
    expect(validConfig({ baseRules: [{ ...quality, mods: true }] })).toBe(false)
    expect(validConfig({ sectionThresholds: { currency: {} } })).toBe(false)
    expect(() => normalizeConfig(JSON.parse('{"baseRules":{}}'))).toThrow('Invalid filter')
  })

  it('новое имя главнее старого стиля и стопки', () => {
    const config = normalizeConfig({
      overrides: { 'Sanguar Resin': 'hide' }, itemStyles: { 'Crimson Copper': strict.tiers.A }, itemStacks: { 'Crimson Copper': 2 },
    })
    expect(config.itemStyles).toEqual({})
    expect(config.itemStacks).toEqual({})
    expect(config.overrides).toEqual({ 'Sanguar Resin': 'hide' })
    expect(names.items).toMatchObject({ 'Sanguar Resin': 'Алая медь', 'Sanguar Oil': 'Алое серебро', 'Sanguar Thread': 'Алая кожа' })
  })
})

it('не скрывает ценные вещи при потере курса, но сохраняет ручное скрытие', () => {
  const belt = { name: 'Heavy Belt', section: 'uq-accessories' as const, divine: 0.5, icon: '', uniques: [] }
  const sample = { ...bow, baseType: belt.name, itemClass: 'Belts', rarity: 'Unique' as const }
  const data = { ...market, rates: { exalted: 0, chaos: 0 }, items: [belt] }
  expect(completeMarket(data)).toBe(false)
  expect(convertCurrency(strict, 'divine', data.rates)).toBe(strict)
  expect(evaluate(blocks(strict, data), sample, 80).visible).toBe(true)
  const hidden = { ...strict, overrides: { 'unique:Heavy Belt': 'hide' as const } }
  expect(evaluate(blocks(hidden, data), sample, 80).visible).toBe(false)
})
