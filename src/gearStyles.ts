import type { Rgba, TierStyle } from './types'

/**
 * Оформление правил экипировки в наборах и шаблонах: тёмные фоны, светлые надписи и цветовые группы.
 * Намеренно не совпадает с тирами валюты: на земле сразу видно, что это вещь, а не сфера.
 * Текст задаётся явно: в фильтре у правила один цвет, поэтому для «редких» он жёлтый, для «магических» синий и т. д.
 */
const rgba = (r: number, g: number, b: number, a = 255): Rgba => ({ r, g, b, a })

const RARE_TEXT = rgba(255, 255, 119)
const MAGIC_TEXT = rgba(174, 206, 255)
const NORMAL_TEXT = rgba(200, 200, 200)
const TEAL = rgba(180, 246, 232)
const DARK = rgba(25, 28, 38)
const CRAFT_TEXT = rgba(222, 243, 255)
const CRAFT_ACCENT = rgba(107, 182, 232)
const CRAFT_BACKGROUND = rgba(19, 38, 55)

const style = (fields: Partial<TierStyle> & Pick<TierStyle, 'text'>): TierStyle => ({
  fontSize: 40,
  border: null,
  background: null,
  sound: null,
  effect: null,
  icon: null,
  ...fields,
})

export const GEAR_STYLES = {
  /** Опознанные вещи со свойством под рекомбинатор (exotics_identifiedmod). */
  recombinator: style({
    fontSize: 42,
    text: TEAL,
    border: rgba(195, 141, 238),
    background: rgba(49, 28, 70),
    sound: { id: 3, volume: 300 },
    effect: { color: 'Blue', temp: false },
    icon: { size: 0, color: 'Blue', shape: 'Diamond' },
  }),
  /** Лучшие исключительные: 3+ гнезда, качество 27%+ (exotics_artifacthigh). */
  exceptionalTop: style({
    fontSize: 42,
    text: rgba(255, 227, 181),
    border: rgba(239, 159, 78),
    background: rgba(69, 37, 24),
    sound: { id: 3, volume: 300 },
    effect: { color: 'Orange', temp: false },
    icon: { size: 0, color: 'Orange', shape: 'Pentagon' },
  }),
  /** Исключительные и редкие с высокой ступенью свойств (exotics_btier). */
  exceptional: style({
    fontSize: 42,
    text: TEAL,
    border: rgba(86, 204, 176),
    background: rgba(17, 54, 51),
    sound: { id: 3, volume: 300 },
    effect: { color: 'Blue', temp: false },
    icon: { size: 0, color: 'Blue', shape: 'Diamond' },
  }),
  /** Ступень свойств пониже (exotics_ctier). */
  notable: style({
    text: TEAL,
    background: rgba(23, 45, 54),
    sound: { id: 3, volume: 300 },
    effect: { color: 'Blue', temp: false },
    icon: { size: 1, color: 'Blue', shape: 'Diamond' },
  }),
  /** Белые базы под шансинг дорогих уников (itemproperty_achancing). */
  chancing: style({
    fontSize: 45,
    text: rgba(225, 251, 188),
    border: rgba(133, 195, 94),
    background: rgba(34, 55, 27),
    sound: { id: 1, volume: 300 },
    effect: { color: 'Red', temp: false },
    icon: { size: 0, color: 'Red', shape: 'Diamond' },
  }),
  /** Редкая бижутерия (gear_jewellery1). */
  jewellery: style({
    fontSize: 42,
    text: RARE_TEXT,
    background: rgba(54, 40, 23),
    effect: { color: 'Yellow', temp: false },
    icon: { size: 1, color: 'White', shape: 'Diamond' },
  }),
  /** Редкая бижутерия с высокой ступенью свойств (gear_tieredjewellery). */
  jewelleryTiered: style({
    fontSize: 42,
    text: rgba(255, 242, 188),
    border: rgba(221, 175, 83),
    background: rgba(54, 40, 23),
    sound: { id: 2, volume: 300 },
    effect: { color: 'Yellow', temp: false },
    icon: { size: 1, color: 'Yellow', shape: 'Diamond' },
  }),
  /** Заготовки под крафт: белые и синие на хороших базах (itemproperty_becocraft). */
  crafting: style({
    text: CRAFT_TEXT,
    border: CRAFT_ACCENT,
    background: CRAFT_BACKGROUND,
    sound: { id: 3, volume: 300 },
    effect: { color: 'Blue', temp: true },
    icon: { size: 1, color: 'Blue', shape: 'Diamond' },
  }),
  /** Отдельные шаблоны 82+: без луча и звука. */
  topBases: style({ text: CRAFT_TEXT, border: CRAFT_ACCENT, background: CRAFT_BACKGROUND }),
  /** Редкие на хороших базах — крупно, без шума (gear_highlightedsize). */
  rare: style({ text: RARE_TEXT, background: DARK }),
  /** Флаконы и обереги в картах (toplevelflasks, hight1charms). */
  flasks: style({ text: rgba(231, 245, 235), border: rgba(126, 179, 147), background: rgba(22, 49, 39) }),
  /** Флаконы и обереги на прокачке (earlymappinglifemana). */
  flasksLeveling: style({ text: NORMAL_TEXT, border: rgba(100, 128, 113), background: rgba(22, 49, 39) }),
  /** Редкие самоцветы (gear_jewelrare). */
  jewelsRare: style({
    fontSize: 42,
    text: rgba(255, 237, 177),
    border: rgba(226, 187, 98),
    background: rgba(54, 40, 23),
    sound: { id: 2, volume: 300 },
    effect: { color: 'Yellow', temp: false },
    icon: { size: 1, color: 'Yellow', shape: 'Diamond' },
  }),
  /** Обычные и магические самоцветы (gear_jewelmagic). */
  jewelsMagic: style({
    fontSize: 42,
    text: MAGIC_TEXT,
    border: rgba(141, 152, 238),
    background: rgba(37, 38, 73),
    sound: { id: 2, volume: 300 },
    effect: { color: 'Blue', temp: false },
    icon: { size: 1, color: 'Blue', shape: 'Diamond' },
  }),
  /** Магические вещи, которые стоит поднять на прокачке (gear_highlightdrop2). */
  magicPick: style({ fontSize: 42, text: MAGIC_TEXT, background: rgba(37, 38, 73) }),
  /** Обычная и магическая бижутерия на прокачке (gear_highlightdrop3). */
  jewelleryPick: style({ text: NORMAL_TEXT, background: rgba(37, 38, 73) }),
  /** Вещи на разбор: с качеством или гнёздами (itemproperty_salvagelvl1). */
  salvage: style({ text: NORMAL_TEXT, border: rgba(119, 130, 149), background: rgba(30, 34, 43, 230) }),
  /** Для правил скрытия: под Alt мелко и без фона, как у NeverSink (SetFontSize 18), в цвете редкости. */
  hiddenRare: style({ fontSize: 18, text: RARE_TEXT, border: rgba(0, 0, 0, 0), background: rgba(20, 20, 0, 0) }),
  hiddenNormal: style({ fontSize: 18, text: NORMAL_TEXT, border: rgba(0, 0, 0, 0), background: rgba(20, 20, 0, 0) }),
}
