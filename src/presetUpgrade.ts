import { EMPTY_RULE, migrateBaseRule } from './bases'
import legacyTop from './data/top-bases-pre-1.0.json'
import { LANGUAGES, translator } from './i18n'
import { PRESET_VERSION, RULE_PRESETS } from './presets'
import type { BaseRule, Config } from './types'

// Снимок topBases из f0bbc80. Сравниваем уже после переименований и удаления старых баз.
const previousTop = migrateBaseRule({ ...EMPTY_RULE, id: '', name: '', bases: legacyTop }).bases
const addedClasses = new Set(['Daggers', 'One Hand Swords', 'Two Hand Swords', 'Traps'])
const same = (a: string[], b: string[]) => a.length === b.length && a.every((value) => b.includes(value))

/** Обновляем только узнаваемые списки старого набора. Свои выборки и списки из статистики остаются как были. */
export function presetUpgrade(config: Config): BaseRule[] | null {
  if ((config.presetVersion ?? 0) >= PRESET_VERSION || !config.baseRules.length) return null
  const rules = config.baseRules
  // Язык автора может отличаться от языка интерфейса того, кто открыл фильтр.
  const lang = LANGUAGES.find((id) => {
    const name = translator(id)('rule.restNormal')
    return rules.some((r) => r.name === name && !r.classes.some((c) => addedClasses.has(c)))
  })
  if (!lang) return null
  const t = translator(lang)
  const templates = RULE_PRESETS.flatMap((p) => p.make(null, t))
  const next = rules.map((rule) => {
    if (rule.source) return rule
    const match = templates.find((draft) => {
      if (draft.name !== rule.name || draft.action !== rule.action || !same(draft.rarities, rule.rarities)) return false
      if (draft.bases.length) return same(rule.bases, previousTop)
      if (rule.bases.length || !draft.classes.some((c) => addedClasses.has(c))) return false
      return same(rule.classes, draft.classes.filter((c) => !addedClasses.has(c)))
    })
    return match ? { ...rule, classes: match.classes, bases: match.bases } : rule
  })
  return next.some((r, i) => r !== rules[i]) ? next : null
}
