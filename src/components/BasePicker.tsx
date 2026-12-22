import { useMemo, useState } from 'react'
import { BASE_POPULARITY_ENABLED } from '../popularityAvailability'
import {
  baseIconUrl, baseTradeUrl, BASE_CLASSES, BASE_GROUPS, POPULAR_SHARE, popularBases, wikiUrl, type BaseInfo,
} from '../bases'
import { BASE_RATINGS, MIN_SCORE, type Grade } from '../baseRating'
import { CURRENCIES } from '../defaults'
import { baseOffers } from '../exceptional'
import { keyOf, translateOr, type T } from '../i18n'
import { useI18n } from '../i18n-react'
import type { BaseRule, ExceptionalScan, UniqueInfo } from '../types'
import { GradeSelect, RatingBadge } from './RatingsPanel'
import { EnglishName } from './ItemName'
import { Icon } from './Icon'

export const toggle = <V,>(list: V[], value: V) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value])
const percent = (share: number) => `${(share * 100).toFixed(1)}%`
const describe = (base: BaseInfo, t: T) =>
  [t('rules.dropLevel', { n: base.drop }), ...(base.defence ?? '').split('').map((d) => t(keyOf('defence', d)))].join(', ')
/** Название класса на языке интерфейса; у нового класса, которого ещё нет в словаре, — имя из игры. */
export const classTitle = (t: T, name: string) => translateOr(t, 'class', name, name)

function BaseIcon({ name }: { name: string }) {
  const title = useI18n().name(name)
  const url = baseIconUrl(name)
  const [failed, setFailed] = useState(false)
  if (!url || failed) return <span className="base-icon"><Icon name="bases" size={23} /></span>
  return (
    <img
      className="base-icon"
      src={url}
      alt=""
      title={title}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  )
}

/** Данные о базах со стороны: популярность, опрос трейда и лига для ссылок. */
export interface BaseContext {
  shares: Record<string, number> | null
  scan: ExceptionalScan | null
  league: string | null
  /** Самый дорогой шансящийся уник каждой базы и его цена на языке интерфейса — повод поднять белую базу под шансинг. */
  uniques: Map<string, UniqueInfo>
  priceOf: (unique: UniqueInfo) => string
}

const allClasses = BASE_CLASSES.map((c) => c.name)
const PAGE_SIZE = 36

interface Props {
  rule: BaseRule
  context: BaseContext
  byBase: boolean
  onMode: (byBase: boolean) => void
  onClasses: (classes: string[]) => void
  onBases: (bases: string[]) => void
}

/** Классы и конкретные базы — два разных условия в фильтре. Выбор в соседнем режиме остаётся в черновике. */
export function BasePicker({ rule, context, byBase, onMode, onClasses, onBases }: Props) {
  const { t, lang, name } = useI18n()
  const { shares, scan, league, uniques, priceOf } = context
  const offers = useMemo(() => (scan ? baseOffers(scan) : null), [scan])
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState('')
  const [onlySelected, setOnlySelected] = useState(false)
  const [limit, setLimit] = useState(PAGE_SIZE)
  const [minDrop, setMinDrop] = useState(65)
  const [minShare, setMinShare] = useState(POPULAR_SHARE * 100)
  const [grade, setGrade] = useState<Grade>('S')
  const [pinned] = useState(() => new Set(rule.bases))
  const selected = useMemo(() => new Set(rule.bases), [rule.bases])
  const needle = query.trim().toLowerCase()
  const matches = (id: string, label: string) => !needle || id.toLowerCase().includes(needle) || label.toLowerCase().includes(needle)
  const visibleClasses = BASE_CLASSES.filter((c) => matches(c.name, classTitle(t, c.name)))
  const filter = scope === '*' ? rule.classes : scope ? [scope] : allClasses
  const sorted = useMemo(() => BASE_CLASSES.flatMap((c) =>
    c.bases.map((base) => ({ base, cls: c.name }))).sort(({ base: a }, { base: b }) =>
      Number(pinned.has(b.name)) - Number(pinned.has(a.name))
      || (BASE_RATINGS.get(b.name)?.score ?? -1) - (BASE_RATINGS.get(a.name)?.score ?? -1)
      || (shares?.[b.name] ?? 0) - (shares?.[a.name] ?? 0)), [shares, pinned])
  const results = !byBase && !needle ? [] : sorted.filter(({ base, cls }) =>
    (!byBase || (filter.includes(cls) && (!onlySelected || selected.has(base.name)))) && matches(base.name, name(base.name)))
  const popular = new Set(shares ? popularBases(filter, shares, minShare / 100) : [])
  const found = results.map(({ base }) => base.name)
  const byGrade = found.filter((b) => (BASE_RATINGS.get(b)?.score ?? -1) >= MIN_SCORE[grade])
  const dropped = results.filter(({ base }) => base.drop >= minDrop).map(({ base }) => base.name)
  const byPopularity = found.filter((b) => popular.has(b))
  // Массовое выделение дополняет выбор, в том числе при поиске по нескольким классам.
  const include = (bases: string[]) => onBases([...new Set([...rule.bases, ...bases])])
  const switchMode = (next: boolean, fromSearch = false) => {
    if (next === byBase) return
    if (!fromSearch) setQuery('')
    setScope(next && rule.classes.length && !fromSearch && !rule.bases.length ? '*' : '')
    setOnlySelected(false)
    setLimit(PAGE_SIZE)
    onMode(next)
  }

  return (
    <div className="base-picker">
      <div className="scope-row">
        <div className="segments">
          <button aria-pressed={!byBase} onClick={() => switchMode(false)}>{t('rules.byClass')}</button>
          <button aria-pressed={byBase} onClick={() => switchMode(true)}>{t('rules.byBase')}</button>
        </div>
        <input type="search" placeholder={byBase ? t('rules.searchBase') : t('rules.findItem')}
          aria-label={byBase ? t('rules.searchBase') : t('rules.findItem')} value={query}
          onChange={(e) => { setQuery(e.target.value); setLimit(PAGE_SIZE) }} />
      </div>
      {!byBase && (
        <div className="class-groups">
          {BASE_GROUPS.map((group) => {
            const names = visibleClasses.filter((c) => c.group === group).map((c) => c.name)
            if (!names.length) return null
            const all = names.every((cls) => rule.classes.includes(cls))
            return (
              <div key={group} className="class-group">
                <button className="chip-group" aria-pressed={all} title={all ? t('rules.clearAll') : t('rules.selectAll')}
                  onClick={() => onClasses(all ? rule.classes.filter((cls) => !names.includes(cls)) : [...new Set([...rule.classes, ...names])])}>
                  <span>{t(keyOf('baseGroup', group))}</span>
                  <span className="group-toggle">{all ? t('rules.clearAll') : t('rules.selectAll')}</span>
                </button>
                <div className="class-chips">
                  {names.map((cls) => (
                    <button className="chip" key={cls} aria-pressed={rule.classes.includes(cls)}
                      onClick={() => onClasses(toggle(rule.classes, cls))}>{classTitle(t, cls)}</button>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      )}
      {byBase && (
        <>
          <div className="base-filters actions">
            <select aria-label={t('rules.classes')} value={scope} onChange={(e) => { setScope(e.target.value); setLimit(PAGE_SIZE) }}>
              <option value="">{t('rules.tabAll')}</option>
              {rule.classes.length > 0 && <option value="*">{t('rules.selectedClasses')} ({rule.classes.length})</option>}
              {BASE_CLASSES.map((c) => <option key={c.name} value={c.name}>{classTitle(t, c.name)}</option>)}
            </select>
            <button className="chip" aria-pressed={onlySelected} disabled={!selected.size} onClick={() => {
              setOnlySelected(!onlySelected)
              setQuery('')
              setScope('')
              setLimit(PAGE_SIZE)
            }}>{t('rules.selected')} · {selected.size}</button>
            <button className="link-button" disabled={!selected.size} onClick={() => { onBases([]); setOnlySelected(false) }}>
              {t('rules.clearAll')}
            </button>
          </div>
          {!onlySelected && <details className="quick-pick">
            <summary>{t('rules.bulk')}</summary>
            <div className="actions">
              <button disabled={!found.length} onClick={() => include(found)}>{t('rules.pickResults', { n: found.length })}</button>
              <label className="check">{t('rules.minDrop')}
                <input type="number" min={1} max={100} value={minDrop || ''} onChange={(e) => setMinDrop(Number(e.target.value))} />
              </label>
              <button disabled={!dropped.length || minDrop < 1} onClick={() => include(dropped)}>{t('rules.pickByDrop')} ({dropped.length})</button>
            </div>
            <div className="actions">
              <GradeSelect grade={grade} onChange={setGrade} />
              <button disabled={!byGrade.length} onClick={() => include(byGrade)}>{t('rating.select', { n: byGrade.length })}</button>
            </div>
            {BASE_POPULARITY_ENABLED && (
              <div className="actions">
                <label className="check">{t('rules.minShare')}
                  <input type="number" min={0} max={100} step="any" disabled={!shares} value={minShare}
                    onChange={(e) => setMinShare(Number(e.target.value))} /> %
                </label>
                <button disabled={!byPopularity.length} onClick={() => include(byPopularity)}>{t('rules.pickPopular')}</button>
              </div>
            )}
          </details>}
        </>
      )}
      {!byBase && results.length > 0 && <h3>{t('rules.byBase')}</h3>}
      {!results.length && (byBase || !visibleClasses.length) && <p className="note">{t('items.notFound')}</p>}
      <div className="base-results">
        {results.slice(0, limit).map(({ base: b, cls }) => (
          <label key={b.name} className="base-card">
            <input type="checkbox" checked={byBase && selected.has(b.name)} onChange={() => {
              if (!byBase) switchMode(true, true)
              if (byBase && selected.size === 1 && selected.has(b.name)) setOnlySelected(false)
              if (byBase) onBases(toggle(rule.bases, b.name))
              else include([b.name])
            }} />
            <BaseIcon name={b.name} />
            <span className="base-info">
              <span className="base-card-name">{name(b.name)}</span>
              <EnglishName name={b.name} />
              <span className="count">{classTitle(t, cls)} · {describe(b, t)}</span>
              <RatingBadge base={b} />
              {shares?.[b.name] !== undefined && <span className="share">{t('rules.worn', { share: percent(shares[b.name]) })}</span>}
              {uniques.has(b.name) && (
                // Цена — плашкой в рамке и в одну строку: длинное название уника сокращается, цена видна целиком.
                <span className="price-chip price-chip--unique" title={`${name(uniques.get(b.name)!.name)}: ${priceOf(uniques.get(b.name)!)}. ${t('rules.uniqueHint')}`}>
                  <span className="price-chip-name">{name(uniques.get(b.name)!.name)}</span>
                  <span className="price-chip-value">{priceOf(uniques.get(b.name)!)}</span>
                </span>
              )}
              {scan &&
                offers?.get(b.name)?.map((offer) => (
                  <span key={offer.kind} className="price-chip" title={`${t('rules.offerHint')} ${t('rules.sellers', { n: offer.sellers })}`}>
                    <span className="price-chip-name">{t(keyOf('exceptional', offer.kind))}</span>
                    <span className="price-chip-value">{`${scan.minExalted}+ ${CURRENCIES.exalted.short}`}</span>
                  </span>
                ))}
            </span>
            <span className="base-card-links">
              <a href={wikiUrl(b.name, lang)} target="_blank" rel="noreferrer">
                poe2db
              </a>
              {league && (
                <a href={baseTradeUrl(b.name, league, rule)} target="_blank" rel="noreferrer" title={t('rules.tradeHint')}>
                  {t('rules.trade')}
                </a>
              )}
            </span>
          </label>
        ))}
      </div>
      {results.length > limit && <button className="load-bases" onClick={() => setLimit(limit + PAGE_SIZE)}>{t('rules.more')}</button>}
    </div>
  )
}
