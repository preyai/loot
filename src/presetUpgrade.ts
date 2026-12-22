import { EMPTY_RULE, migrateBaseRule } from './bases'
import legacyTop from './data/top-bases-pre-1.0.json'
import v1Top from './data/top-bases-v1.json'
import { LANGUAGES, translator, type T } from './i18n'
import { PRESET_VERSION, RECOMMENDED_BASES, RULE_PRESETS } from './presets'
import type { BaseRule, Config } from './types'

// Снимки topBases из f0bbc80 и 333132d. Новый каталог может изменить состав старших баз.
const migrateList = (bases: string[]) => migrateBaseRule({ ...EMPTY_RULE, id: '', name: '', bases }).bases
const previousTop = migrateList(legacyTop)
const firstReleaseTop = migrateList(v1Top)
const oldLabels = ['rule.quality27', 'rule.quality21Good', 'rule.rareTier', 'rule.crafting', 'rule.rare82'] as const
const addedClasses = new Set(['Daggers', 'One Hand Swords', 'Two Hand Swords', 'Traps'])
const same = (a: string[], b: string[]) => a.length === b.length && a.every((value) => b.includes(value))

/** Обновляем только узнаваемые списки старого набора. Свои выборки и списки из статистики остаются как были. */
export function presetUpgrade(config: Config): BaseRule[] | null {
  if ((config.presetVersion ?? 0) >= PRESET_VERSION || !config.baseRules.length) return null
  const rules = config.baseRules
  // Язык автора может отличаться от языка интерфейса того, кто открыл фильтр.
  const lang = LANGUAGES.find((id) => {
    const name = translator(id)('rule.restNormal')
    return rules.some((r) => r.name === name)
  })
  if (!lang) return null
  const t = translator(lang)
  const legacy: T = (key, params) => {
    const old = oldLabels.find((id) => id === key)
    return old ? t(`legacy.${old}`, params) : t(key, params)
  }
  const beforeRelease = !config.presetVersion &&
    rules.some((r) => r.name === t('rule.restNormal') && !r.classes.some((c) => addedClasses.has(c)))
  const templates = RULE_PRESETS.flatMap((p) => {
    const old = p.make(null, legacy)
    return p.make(null, t).map((draft, i) => ({ draft, oldName: old[i].name }))
  })
  const next = rules.map((rule) => {
    if (rule.source) return rule
    const match = templates.find(({ draft, oldName }) => {
      if (draft.name !== rule.name && oldName !== rule.name) return false
      if (draft.action !== rule.action || !same(draft.rarities, rule.rarities)) return false
      if (draft.bases.length) {
        return same(draft.bases, RECOMMENDED_BASES) && same(rule.bases, beforeRelease ? previousTop : firstReleaseTop)
      }
      if (!beforeRelease) return false
      if (rule.bases.length || !draft.classes.some((c) => addedClasses.has(c))) return false
      return same(rule.classes, draft.classes.filter((c) => !addedClasses.has(c)))
    })?.draft
    return match ? { ...rule, name: match.name, classes: match.classes, bases: match.bases } : rule
  })
  return next.some((r, i) => r !== rules[i]) ? next : null
}
