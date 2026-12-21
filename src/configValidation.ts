import { RARITIES, TIER_IDS } from './types'

// Проверяем поля, которые читает редактор. Новые поля у старых фильтров могут отсутствовать.
type Check = (value: unknown) => boolean
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const str: Check = (v) => typeof v === 'string'
const num: Check = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0
const bool: Check = (v) => typeof v === 'boolean'
const oneOf = (...values: string[]): Check => (v) => typeof v === 'string' && values.includes(v)
const nullable = (check: Check): Check => (v) => v === null || check(v)
const list = (check: Check): Check => (v) => Array.isArray(v) && v.every(check)
const map = (check: Check): Check => (v) => object(v) && Object.values(v).every(check)
const shape = (fields: Record<string, Check>, partial = false): Check => (v) =>
  object(v) && Object.entries(fields).every(([key, check]) => (partial && v[key] === undefined) || check(v[key]))

const currency = oneOf('divine', 'chaos', 'exalted')
const tier = oneOf(...TIER_IDS)
const color = nullable(shape({ r: num, g: num, b: num, a: num }))
const style = shape({
  fontSize: num, text: color, border: color, background: color,
  sound: nullable((v) => shape({ id: num, volume: num })(v) && shape({ file: str }, true)(v)),
  effect: nullable(shape({ color: str, temp: bool })),
  icon: nullable(shape({ size: num, color: str, shape: str })),
})
const threshold = shape({ value: num, currency })
const visibility = { minTier: tier, minPrice: num, stacks: bool }
const ruleFields = shape({
  enabled: bool, action: oneOf('show', 'hide'), classes: list(str), bases: list(str), rarities: list(oneOf(...RARITIES)),
  minItemLevel: num, minQuality: num, minSockets: num, minUnidentifiedTier: num, minAreaLevel: num, maxAreaLevel: num,
  excludeCorrupted: bool, identified: bool, mods: list(str), minMods: num, tier, style, source: oneOf('chancing', 'trade'),
}, true)
const rule: Check = (v) => object(v) && str(v.id) && str(v.name) && ruleFields(v)

export const CONFIG_VERSION = 1
export const validConfig = shape({
  configVersion: (v) => v === CONFIG_VERSION,
  presetVersion: num, filterName: str, league: nullable(str), language: str, currency,
  level: oneOf('leveling', 'soft', 'balanced', 'strict'),
  thresholds: map((v) => num(v) || threshold(v)), tiers: map(style),
  overrides: map(oneOf(...TIER_IDS, 'hide')), itemStyles: map(style), itemStacks: map(num),
  disabledSections: list(str), baseRules: list(rule), visibility: shape(visibility, true),
  sectionVisibility: map(shape(visibility)),
  sectionThresholds: map(shape({ S: threshold, A: threshold, B: threshold, C: threshold, D: threshold })),
  sectionTiers: map(map(style)), gear: shape({ hideLowRarity: bool, areaLevel: num, plainHidden: bool }, true),
  waystones: shape({
    enabled: bool, minTier: num, styles: map(style), enchanted: nullable(style), corrupted: nullable(style), upgradeBorder: bool,
  }, true),
  gold: shape({ enabled: bool, sizes: map(num), styles: map(style), leveling: bool, hideSmall: bool }, true),
  extras: map(oneOf(...TIER_IDS, 'hide', 'off')), disabledExtras: list(str),
}, true)
