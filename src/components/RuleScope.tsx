import { useId, useState } from 'react'
import { BASE_CLASSES, BASE_GROUPS } from '../bases'
import { keyOf, type T } from '../i18n'
import { useI18n, type I18n } from '../i18n-react'
import type { BaseRule } from '../types'
import { classTitle } from './BasePicker'
import { Icon } from './Icon'

const byClass = new Map(BASE_CLASSES.map((c) => [c.name, c.bases.map((b) => b.name)]))
const byBase = new Map(BASE_CLASSES.flatMap((c) => c.bases.map((b) => [b.name, c.name] as const)))
const groupOf = new Map(BASE_CLASSES.map((c) => [c.name, c.group]))
const previewSize = 3

/** Для BaseType учитываем только перечисленные базы. Для Class берём весь класс из текущего справочника. */
export function ruleGroups(rule: BaseRule) {
  const groups = new Map<string, string[]>()
  if (!rule.bases.length) {
    for (const cls of rule.classes) groups.set(cls, byClass.get(cls) ?? [])
  } else {
    for (const id of rule.bases) {
      const cls = byBase.get(id) ?? ''
      const list = groups.get(cls)
      if (list) list.push(id)
      else groups.set(cls, [id])
    }
  }
  return groups
}

export function scopeSearch(needle: string, cls: string | null, { t, name }: I18n) {
  const includes = (s: string) => s.toLowerCase().includes(needle)
  const bases = new Set<string>()
  const classes = new Set<string>()
  if (!needle && cls) classes.add(cls)
  if (needle) {
    for (const [id, items] of byClass) {
      if (cls && id !== cls) continue
      if (includes(id) || includes(classTitle(t, id))) classes.add(id)
      for (const item of items) {
        if (includes(item) || includes(name(item))) bases.add(item)
      }
    }
  }
  return {
    classes, bases,
    matches(rule: BaseRule, groups = ruleGroups(rule)) {
      if (cls && !groups.has(cls)) return false
      if (!needle || includes(rule.name)) return true
      for (const [id, items] of groups) {
        if (classes.has(id) || items.some((item) => bases.has(item))) return true
      }
      return false
    },
  }
}

// В большой выборке сначала даём примеры из разных групп, затем из разных классов.
function sampleBases(entries: [string, string[]][], hits: string[], classes: Set<string>) {
  const all = entries.flatMap(([, items]) => items)
  if (all.length <= previewSize) return all
  const preferred = entries.flatMap(([id, items]) => classes.has(id) ? items : [])
  const firstInGroup = BASE_GROUPS.flatMap((group) => {
    const entry = entries.find(([id]) => groupOf.get(id) === group)
    return entry ? [entry[1][0]] : []
  })
  const firstInClass = entries.map(([, items]) => items[0])
  return [...new Set([...hits, ...preferred, ...firstInGroup, ...firstInClass, ...all])].slice(0, previewSize)
}

// Когда выбрана вся группа классов, «Оружие, Броня» точнее нескольких случайных примеров.
function classNames(ids: string[], t: T, searching: boolean) {
  if (ids.length === BASE_CLASSES.length) return [t('rules.tabAll')]
  if (ids.length <= previewSize || searching) return ids.map((id) => classTitle(t, id))
  return BASE_GROUPS.flatMap((group) => {
    const groupClasses = BASE_CLASSES.filter((c) => c.group === group)
    const covered = groupClasses.filter((c) => ids.includes(c.name))
    return covered.length === groupClasses.length ? [t(keyOf('baseGroup', group))] : covered.map((c) => classTitle(t, c.name))
  })
}

type Props = {
  groups: ReturnType<typeof ruleGroups>
  explicit: boolean
  search: ReturnType<typeof scopeSearch>
}

export function RuleScope({ groups, explicit, search }: Props) {
  const { t, name, english } = useI18n()
  const [open, setOpen] = useState(false)
  const listId = useId()
  if (!groups.size) return <span className="rule-scope note--error">{t('desc.noClasses')}</span>
  const entries = [...groups]
  const count = entries.reduce((sum, [, items]) => sum + items.length, 0)
  const label = t('rules.baseList', { n: count })
  // Сначала показываем совпадения с поиском, не меняя состав или порядок правил в фильтре.
  const rank = ([id, items]: [string, string[]]) =>
    search.bases.size && items.some((item) => search.bases.has(item)) ? 2 : Number(search.classes.has(id))
  if (search.classes.size || search.bases.size) entries.sort((a, b) => rank(b) - rank(a))
  const hits = search.bases.size ? entries.flatMap(([, items]) => items.filter((id) => search.bases.has(id))) : []
  const classes = explicit ? [] : classNames(entries.map(([id]) => id), t, search.classes.size > 0)
  const samples = explicit ? sampleBases(entries, hits, search.classes) : []
  const extra = explicit ? count - samples.length : classes.length - previewSize
  const expandable = !explicit || extra > 0
  const matchesFirst = (items: string[]) => search.bases.size
    ? [...items].sort((a, b) => Number(search.bases.has(b)) - Number(search.bases.has(a))) : items
  const baseName = (id: string) => search.bases.has(id) ? <mark>{name(id)}</mark> : name(id)
  const preview = (
    <>
      <span className="scope-label">{t(explicit ? 'rules.bases' : 'rules.allBases')}{expandable && ` (${count})`}</span>
      <span className="scope-names">
        {explicit ? samples.map((id, i) => <span key={id}>{i > 0 && ', '}{baseName(id)}</span>)
          : classes.slice(0, previewSize).join(', ')}
        {extra > 0 && <span className="scope-extra"> +{extra}</span>}
        {!explicit && hits.length > 0 && <mark>{name(hits[0])}</mark>}
      </span>
      {expandable && <Icon name={open ? 'up' : 'down'} size={15} />}
    </>
  )
  if (!expandable) return <div className="rule-scope">{preview}</div>
  return (
    <>
      <button className="rule-scope" aria-expanded={open} aria-controls={open ? listId : undefined} title={open ? t('rules.collapse') : label}
        onClick={() => setOpen(!open)}>{preview}</button>
      {open && (
        <div className="scope-list" id={listId} role="region" aria-label={label} tabIndex={0}>
          {entries.map(([cls, items]) => (
            <div key={cls}>
              <h4>{classTitle(t, cls)} <span className="count">{items.length}</span></h4>
              <ul>
                {matchesFirst(items).map((id) => (
                  <li key={id} title={english(id) ?? undefined}>{baseName(id)}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </>
  )
}
