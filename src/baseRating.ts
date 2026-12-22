import { BASE_CLASSES, classesOf, EMPTY_RULE, type BaseClass, type BaseInfo } from './bases'
import { GEAR_STYLES } from './gearStyles'
import type { T } from './i18n'
import type { BaseRule } from './types'

/** Баллы нужны только для сравнения заготовок. На рыночную цену и тир оформления они не влияют. */
export const GRADES = ['S', 'A', 'B', 'C'] as const
export type Grade = (typeof GRADES)[number]
export const MIN_SCORE = { S: 90, A: 80, B: 65, C: 0 } as const
export const DEFENCES = ['armour', 'evasion', 'energyShield', 'ward'] as const
type Stat = 'pdps' | (typeof DEFENCES)[number]

export interface BaseRating {
  grade: Grade
  score: number
  levelPoints: number
  statPoints: number | null
  implicitPoints: number
}

function metrics(base: BaseInfo): Stat[] {
  if (base.stats?.pdps) return ['pdps']
  return DEFENCES.filter((key) => (base.stats?.[key] ?? 0) > 0)
}

/** Гибридную броню сравниваем с таким же набором защит, нормируя каждую защиту отдельно. */
export function rateBases(classes: BaseClass[]): Map<string, BaseRating> {
  const result = new Map<string, BaseRating>()
  for (const c of classes) {
    if (c.group !== 'weapon' && c.group !== 'armour') continue
    const maxDrop = Math.max(1, ...c.bases.map((b) => b.drop))
    const peaks = new Map<string, number[]>()
    for (const base of c.bases) {
      const keys = metrics(base)
      const group = keys.join(',')
      const best = peaks.get(group)
      peaks.set(group, keys.map((k, i) => Math.max(best?.[i] ?? 0, base.stats![k]!)))
    }
    for (const base of c.bases) {
      const keys = metrics(base)
      const best = peaks.get(keys.join(','))!
      // У жезлов, скипетров, посохов и колчанов нет сопоставимого физического урона.
      // Для них явно отмечаем упрощённый расчёт. Не переносим его на пропавшие данные оружия.
      const limited = ['Wands', 'Sceptres', 'Staves', 'Quivers'].includes(c.name)
      if (!keys.length && !limited) continue
      const levelPoints = Math.round((keys.length ? 40 : 95) * base.drop / maxDrop)
      const statPoints = keys.length
        ? Math.round(55 * keys.reduce((sum, k, i) => sum + base.stats![k]! / best[i], 0) / keys.length)
        : null
      const implicitPoints = base.stats?.implicit ? 5 : 0
      const score = levelPoints + (statPoints ?? 0) + implicitPoints
      const grade = GRADES.find((grade) => score >= MIN_SCORE[grade])!
      result.set(base.name, { grade, score, levelPoints, statPoints, implicitPoints })
    }
  }
  return result
}

export const BASE_RATINGS = rateBases(BASE_CLASSES)

export function ratedBases(classes: string[], minGrade: Grade): string[] {
  return BASE_CLASSES.filter((c) => classes.includes(c.name)).flatMap((c) =>
    c.bases.filter((b) => (BASE_RATINGS.get(b.name)?.score ?? -1) >= MIN_SCORE[minGrade]).map((b) => b.name),
  )
}

/** Фиксируем выбор в обычном правиле, чтобы пересчёт каталога не изменял сохранённый фильтр. */
export function craftingRule(bases: string[], grade: Grade, t: T): Omit<BaseRule, 'id'> {
  return {
    ...EMPTY_RULE,
    name: t('rating.rule', { grade }),
    classes: classesOf(bases),
    bases,
    rarities: ['Normal', 'Magic'],
    minItemLevel: 82,
    excludeCorrupted: true,
    style: GEAR_STYLES.topBases,
  }
}
