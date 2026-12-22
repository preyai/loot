import type { Config, Currency, Rgba, TierId, TierStyle } from './types'
import { DEFAULT_GOLD } from './gold'
import { CONFIG_VERSION } from './configValidation'
import { DEFAULT_WAYSTONES } from './waystones'

/** title — имя предмета-валюты в игре (английское); на экране переводится как любое имя предмета. */
export const CURRENCIES: Record<Currency, { short: string; title: string }> = {
  exalted: { short: 'ex', title: 'Exalted Orb' },
  chaos: { short: 'c', title: 'Chaos Orb' },
  divine: { short: 'div', title: 'Divine Orb' },
}

export const EFFECT_COLORS = [
  'Red', 'Green', 'Blue', 'Brown', 'White', 'Yellow', 'Cyan', 'Grey', 'Orange', 'Pink', 'Purple',
]

export const ICON_SHAPES = [
  'Circle', 'Diamond', 'Hexagon', 'Square', 'Star', 'Triangle',
  'Cross', 'Moon', 'Raindrop', 'Kite', 'Pentagon', 'UpsideDownHouse',
]

export const FONT_SIZE = { min: 18, max: 45, base: 32 }
export const SOUND_IDS = Array.from({ length: 16 }, (_, i) => i + 1)
export const SOUND_VOLUME_MAX = 300

const rgba = (r: number, g: number, b: number, a = 255): Rgba => ({ r, g, b, a })

/**
 * Оформление тиров уников по умолчанию — как у уников в фильтре NeverSink (0.10.4):
 * S — t1, A — t2, B — t3, C — t4 (hideable). У NeverSink ниже t4 тиров нет: D — тот же t4 тише (без звука,
 * короткий луч), E — неприметно, только значок на миникарте.
 */
export const UNIQUE_TIERS: Record<TierId, TierStyle> = {
  S: {
    fontSize: 45,
    text: rgba(255, 0, 0),
    border: rgba(255, 0, 0),
    background: rgba(255, 255, 255),
    sound: { id: 6, volume: 300 },
    effect: { color: 'Red', temp: false },
    icon: { size: 0, color: 'Red', shape: 'Star' },
  },
  A: {
    fontSize: 45,
    text: rgba(255, 255, 255),
    border: rgba(255, 255, 255),
    background: rgba(188, 96, 37),
    sound: { id: 1, volume: 300 },
    effect: { color: 'Red', temp: false },
    icon: { size: 0, color: 'Yellow', shape: 'Star' },
  },
  B: {
    fontSize: 42,
    text: rgba(188, 96, 37),
    border: rgba(188, 96, 37),
    background: rgba(53, 13, 13),
    sound: { id: 3, volume: 300 },
    effect: { color: 'Brown', temp: false },
    icon: { size: 1, color: 'Brown', shape: 'Star' },
  },
  C: {
    fontSize: 40,
    text: rgba(188, 96, 37),
    border: null,
    background: null,
    sound: { id: 3, volume: 300 },
    effect: { color: 'Brown', temp: false },
    icon: { size: 2, color: 'Brown', shape: 'Star' },
  },
  D: {
    fontSize: 40,
    text: rgba(188, 96, 37),
    border: null,
    background: null,
    sound: null,
    effect: { color: 'Brown', temp: true },
    icon: { size: 2, color: 'Brown', shape: 'Star' },
  },
  E: {
    fontSize: 38,
    text: rgba(188, 96, 37),
    border: null,
    background: null,
    sound: null,
    effect: null,
    icon: { size: 2, color: 'Brown', shape: 'Star' },
  },
}

export const DEFAULT_CONFIG: Config = {
  configVersion: CONFIG_VERSION,
  filterName: 'ExileFilter',
  language: 'ru',
  league: null,
  currency: 'exalted',
  // У каждой границы своя валюта: тир «от 1 div» остаётся таким, как бы ни менялся курс экзальта.
  thresholds: {
    S: { value: 1, currency: 'divine' },
    A: { value: 3, currency: 'chaos' },
    B: { value: 1, currency: 'chaos' },
    C: { value: 5, currency: 'exalted' },
    D: { value: 1, currency: 'exalted' },
  },
  // Оформление и звуки тиров — как у валюты в фильтре NeverSink (тиры s, a, b, c, d, e).
  tiers: {
    S: {
      fontSize: 45,
      text: rgba(255, 0, 0),
      border: rgba(255, 0, 0),
      background: rgba(255, 255, 255),
      sound: { id: 6, volume: 300 },
      effect: { color: 'Red', temp: false },
      icon: { size: 0, color: 'Red', shape: 'Star' },
    },
    A: {
      fontSize: 45,
      text: rgba(255, 255, 255),
      border: rgba(255, 255, 255),
      background: rgba(245, 105, 90),
      sound: { id: 1, volume: 300 },
      effect: { color: 'Red', temp: false },
      icon: { size: 0, color: 'Red', shape: 'Circle' },
    },
    B: {
      fontSize: 42,
      text: rgba(0, 0, 0),
      border: rgba(0, 0, 0),
      background: rgba(245, 105, 90),
      sound: { id: 2, volume: 300 },
      effect: { color: 'Yellow', temp: false },
      icon: { size: 1, color: 'Yellow', shape: 'Circle' },
    },
    C: {
      fontSize: 42,
      text: rgba(0, 0, 0),
      border: rgba(0, 0, 0),
      background: rgba(245, 139, 87),
      sound: { id: 2, volume: 300 },
      effect: { color: 'White', temp: false },
      icon: { size: 1, color: 'Yellow', shape: 'Circle' },
    },
    D: {
      fontSize: 40,
      text: rgba(0, 0, 0),
      border: rgba(0, 0, 0),
      background: rgba(240, 180, 100),
      sound: { id: 2, volume: 300 },
      effect: { color: 'White', temp: false },
      icon: { size: 2, color: 'White', shape: 'Circle' },
    },
    E: {
      fontSize: 40,
      text: rgba(240, 207, 132),
      border: rgba(240, 207, 132),
      background: null,
      sound: null,
      effect: { color: 'White', temp: true },
      icon: { size: 2, color: 'Grey', shape: 'Circle' },
    },
  },
  overrides: {},
  itemStyles: {},
  itemStacks: {},
  disabledSections: [],
  baseRules: [],
  visibility: { minTier: 'E', minPrice: 0, stacks: true },
  sectionVisibility: {},
  sectionTiers: {},
  sectionThresholds: {},
  gear: { hideLowRarity: false, areaLevel: 65, plainHidden: true },
  waystones: DEFAULT_WAYSTONES,
  gold: DEFAULT_GOLD,
  extras: {},
  disabledExtras: [],
}
