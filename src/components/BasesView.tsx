import { BASE_POPULARITY_ENABLED } from '../popularityAvailability'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  baseIconUrl,
  baseTradeUrl,
  BASE_CLASSES,
  BASE_GROUPS,
  describeRule,
  moveItem,
  POPULAR_SHARE,
  popularBases,
  popularRule,
  ruleStyle,
  RULE_TEMPLATES,
  wikiUrl,
  type BaseInfo,
} from '../bases'
import { uniquesByBase } from '../chancing'
import { BASE_RATINGS, ratedBases, type Grade } from '../baseRating'
import { CURRENCIES } from '../defaults'
import { baseOffers } from '../exceptional'
import { keyOf, translateOr, type T } from '../i18n'
import { useFocus } from '../focus'
import { useI18n } from '../i18n-react'
import { applyPreset, insertRules, recombinatorRules, RULE_PRESETS, type RulePreset } from '../presets'
import { useExceptionalScan, type UpdateConfig } from '../store'
import { ruleConflicts, type RuleConflict } from '../ruleConflicts'
import { usePresetInputs } from '../usePresetInputs'
import { formatPrice } from '../tiering'
import {
  RARITIES,
  TIER_IDS,
  type BaseRule,
  type Config,
  type ExceptionalScan,
  type MarketSnapshot,
  type TierId,
  type UniqueInfo,
} from '../types'
import { ExceptionalPanel } from './ExceptionalPanel'
import { GradeSelect, RatingBadge, RatingsPanel } from './RatingsPanel'
import { ItemLabel, RARITY_TEXT } from './ItemLabel'
import { StyleFields } from './StyleFields'
import { EnglishName } from './ItemName'
import { PresetIcon } from './PresetIcon'

const toggle = <V,>(list: V[], value: V) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value])
const percent = (share: number) => `${(share * 100).toFixed(1)}%`
const describe = (base: BaseInfo, t: T) =>
  [t('rules.dropLevel', { n: base.drop }), ...(base.defence ?? '').split('').map((d) => t(keyOf('defence', d)))].join(', ')
/** Название класса на языке интерфейса; у нового класса, которого ещё нет в словаре, — имя из игры. */
const classTitle = (t: T, name: string) => translateOr(t, 'class', name, name)

type Shares = Record<string, number>

/** Вкладка выбора баз со всеми классами сразу. */
const ALL_TAB = '*'

/** Значение в списке «в стиле тира», означающее своё оформление правила. */
const CUSTOM = 'custom'

function BaseIcon({ name }: { name: string }) {
  const title = useI18n().name(name)
  const url = baseIconUrl(name)
  // Пустое место того же размера держит сетку ровной, когда иконки нет или она не загрузилась.
  if (!url) return <span className="base-icon" />
  return (
    <img
      className="base-icon"
      src={url}
      alt=""
      title={title}
      loading="lazy"
      onError={(e) => (e.currentTarget.style.visibility = 'hidden')}
    />
  )
}

/** Данные о базах со стороны: популярность, опрос трейда и лига для ссылок. */
interface BaseContext {
  shares: Shares | null
  scan: ExceptionalScan | null
  league: string | null
  /** Самый дорогой шансящийся уник каждой базы и его цена на языке интерфейса — повод поднять белую базу под шансинг. */
  uniques: Map<string, UniqueInfo>
  priceOf: (unique: UniqueInfo) => string
}

function BasePicker({ rule, context, onChange }: { rule: BaseRule; context: BaseContext; onChange: (bases: string[]) => void }) {
  const { t, lang, name } = useI18n()
  const { shares, scan, league, uniques, priceOf } = context
  const offers = useMemo(() => (scan ? baseOffers(scan) : null), [scan])
  const [query, setQuery] = useState('')
  const [minDrop, setMinDrop] = useState(65)
  const [minShare, setMinShare] = useState(POPULAR_SHARE * 100)
  const [grade, setGrade] = useState<Grade>('S')
  const graded = useMemo(() => ratedBases(rule.classes, grade), [rule.classes, grade])
  const dropped = useMemo(() => BASE_CLASSES.filter((c) => rule.classes.includes(c.name))
    .flatMap((c) => c.bases.filter((b) => b.drop >= minDrop).map((b) => b.name)), [rule.classes, minDrop])
  const popular = useMemo(() => shares ? popularBases(rule.classes, shares, minShare / 100) : [], [rule.classes, shares, minShare])
  // Выбранные на момент открытия списка — наверх. Берём снимок, а не текущий выбор:
  // иначе карточка уезжала бы из-под курсора при каждом клике.
  const [pinned] = useState(() => new Set(rule.bases))
  const classes = useMemo(
    () =>
      BASE_CLASSES.filter((c) => rule.classes.includes(c.name)).map((c) => ({
        ...c,
        // Закреплённые базы остаются сверху, затем сортируем по рейтингу крафта.
        bases: [...c.bases].sort(
          (a, b) => Number(pinned.has(b.name)) - Number(pinned.has(a.name))
            || (BASE_RATINGS.get(b.name)?.score ?? -1) - (BASE_RATINGS.get(a.name)?.score ?? -1)
            || (shares?.[b.name] ?? 0) - (shares?.[a.name] ?? 0),
        ),
      })),
    [rule.classes, shares, pinned],
  )
  const needle = query.trim().toLowerCase()
  const matches = (base: BaseInfo) => base.name.toLowerCase().includes(needle) || name(base.name).toLowerCase().includes(needle)
  const visible = (c: (typeof classes)[number]) => (needle ? c.bases.filter(matches) : c.bases)

  // Классы — вкладками, чтобы не листать сотни карточек. Начинаем с первого класса; ALL_TAB — всё одним списком.
  const [tab, setTab] = useState<string>(() => rule.classes[0] ?? ALL_TAB)
  // Класс могли убрать из правила, пока была открыта его вкладка.
  const active = tab === ALL_TAB || classes.some((c) => c.name === tab) ? tab : (classes[0]?.name ?? ALL_TAB)
  const shown = active === ALL_TAB ? classes : classes.filter((c) => c.name === active)

  // Пустой список в правиле значит «любая база выбранных классов» — на экране это все карточки отмеченными.
  const all = useMemo(() => classes.flatMap((c) => c.bases.map((b) => b.name)), [classes])
  const selected = useMemo(() => new Set(rule.bases.length ? rule.bases : all), [rule.bases, all])
  const toggleBase = (base: string) => {
    const next = all.filter((b) => (b === base ? !selected.has(b) : selected.has(b)))
    // Правило без единой базы ничего бы не находило, поэтому последнюю снять нельзя.
    if (next.length === 0) return
    onChange(next.length === all.length ? [] : next)
  }

  return (
    <div className="base-picker">
      <div className="actions">
        <input
          type="search"
          placeholder={t('rules.searchBase')}
          aria-label={t('rules.searchBase')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <label className="check">
          {t('rules.minDrop')}
          <input type="number" min={1} max={100} value={minDrop} onChange={(e) => setMinDrop(Number(e.target.value))} />
        </label>
        <button disabled={!dropped.length} onClick={() => onChange(dropped)}>
          {t('rules.pickByDrop')}
        </button>
        {classes.some((c) => c.group === 'weapon' || c.group === 'armour') && (
          <>
            <GradeSelect grade={grade} onChange={setGrade} />
            <button disabled={!graded.length} onClick={() => onChange(graded)}>{t('rating.select', { n: graded.length })}</button>
          </>
        )}
        {BASE_POPULARITY_ENABLED && (
          <>
            <label className="check">
              {t('rules.minShare')}
              <input
                type="number"
                min={0}
                max={100}
                step="any"
                disabled={!shares}
                value={minShare}
                onChange={(e) => setMinShare(Number(e.target.value))}
              />
              %
            </label>
            <button disabled={!popular.length} onClick={() => onChange(popular)}>
              {t('rules.pickPopular')}
            </button>
          </>
        )}
        <button disabled={rule.bases.length === 0} onClick={() => onChange([])}>
          {t('rules.allBases')}
        </button>
      </div>
      {classes.length > 1 && (
        <div className="base-tabs" role="tablist" aria-label={t('rules.tabsLabel')}>
          {[{ name: ALL_TAB, bases: all.map((b) => ({ name: b })) }, ...classes].map((c) => {
            const total = c.bases.length
            const picked = c.bases.filter((b) => selected.has(b.name)).length
            const found = needle ? (c.name === ALL_TAB ? classes.flatMap(visible).length : visible(c as (typeof classes)[number]).length) : null
            return (
              <button
                key={c.name}
                role="tab"
                aria-selected={active === c.name}
                className={active === c.name ? 'active' : found === 0 ? 'empty' : undefined}
                onClick={() => setTab(c.name)}
              >
                {c.name === ALL_TAB ? t('rules.tabAll') : classTitle(t, c.name)}
                {/* При поиске — сколько найдено, иначе — сколько выбрано из всех. */}
                <span className="count">{found !== null ? found : `${picked}/${total}`}</span>
              </button>
            )
          })}
        </div>
      )}
      {needle && shown.every((c) => visible(c).length === 0) && <p className="note">{t('items.notFound')}</p>}
      {shown.map((c) => {
        const bases = visible(c)
        if (bases.length === 0) return null
        return (
          <fieldset key={c.name}>
            {/* На вкладке одного класса его название уже написано на вкладке. */}
            {shown.length > 1 && <legend>{classTitle(t, c.name)}</legend>}
            {bases.map((b) => (
              <label key={b.name} className="base-card">
                <input type="checkbox" checked={selected.has(b.name)} onChange={() => toggleBase(b.name)} />
                <BaseIcon name={b.name} />
                <RatingBadge base={b} />
                <span className="base-card-name">{name(b.name)}</span>
                <EnglishName name={b.name} />
                <span className="count">{describe(b, t)}</span>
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
                {/* Ссылка внутри label не переключает галочку: браузер отдаёт клик самой ссылке. */}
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
          </fieldset>
        )
      })}
    </div>
  )
}

interface CardProps {
  rule: BaseRule
  index: number
  total: number
  config: Config
  context: BaseContext
  onChange: (rule: BaseRule) => void
  onMove: (delta: number) => void
  onDelete: () => void
  drag: DragState
  /** Конфликт с правилом выше (ruleConflicts.ts). */
  conflict?: RuleConflict
  /** Показать правило по номеру в списке (переход к мешающему правилу). */
  onShow: (index: number) => void
  /** Правило только что добавлено — показать его. */
  justAdded: boolean
  onShown: () => void
}

/** Перетаскивание правил: что тащим, куда собираемся бросить и как об этом сообщить списку. */
interface DragState {
  /** id правила, которое сейчас тащат; null — ничего не тащат. */
  dragging: string | null
  /** Место вставки: перед каким правилом или после какого. */
  target: { id: string; after: boolean } | null
  start: (id: string) => void
  over: (id: string, after: boolean) => void
  drop: () => void
  end: () => void
}

function RuleCard({ rule, index, total, config, context, onChange, onMove, onDelete, drag, conflict, onShow, justAdded, onShown }: CardProps) {
  const { t, name } = useI18n()
  const cardRef = useRef<HTMLElement>(null)
  const dropSide = drag.target?.id === rule.id && drag.dragging !== rule.id ? (drag.target.after ? 'after' : 'before') : null
  // Свёрнутое правило читается одной строкой; пустое сразу открыто — его всё равно надо заполнять.
  const [open, setOpen] = useState(rule.classes.length === 0)
  // Переход к правилу из предпросмотра: карточку сразу раскрываем.
  const focus = useFocus()
  useEffect(() => {
    if (focus === rule.id) setOpen(true)
  }, [focus, rule.id])
  // Новое правило сразу на виду: раскрыто, страница прокручена к нему, карточка ненадолго подсвечена.
  useEffect(() => {
    if (!justAdded) return
    setOpen(true)
    const card = cardRef.current
    requestAnimationFrame(() => {
      card?.scrollIntoView({ block: 'start', behavior: 'smooth' })
      card?.classList.add('is-focused')
    })
    const timer = setTimeout(() => card?.classList.remove('is-focused'), 2500)
    onShown()
    return () => clearTimeout(timer)
  }, [justAdded])
  // Список баз длинный — рисуем его, только пока он раскрыт.
  const [pickerOpen, setPickerOpen] = useState(false)
  const [classesOpen, setClassesOpen] = useState(!rule.classes.length)
  const [styleOpen, setStyleOpen] = useState(false)
  const set = <K extends keyof BaseRule>(key: K, value: BaseRule[K]) => onChange({ ...rule, [key]: value })

  const setClasses = (classes: string[]) => {
    // Базы снятых классов не должны остаться в правиле незаметно для пользователя.
    const allowed = new Set(BASE_CLASSES.filter((c) => classes.includes(c.name)).flatMap((c) => c.bases.map((b) => b.name)))
    onChange({ ...rule, classes, bases: rule.bases.filter((b) => allowed.has(b)) })
  }

  // Что правило охватывает на деле: названные базы либо все базы выбранных классов, популярные — первыми.
  const covered = useMemo(() => {
    if (rule.bases.length) return rule.bases
    const all = BASE_CLASSES.filter((c) => rule.classes.includes(c.name)).flatMap((c) => c.bases.map((b) => b.name))
    const shares = context.shares
    return shares ? all.sort((a, b) => (shares[b] ?? 0) - (shares[a] ?? 0)) : all
  }, [rule.bases, rule.classes, context.shares])

  const minField = (
    key: 'minItemLevel' | 'minQuality' | 'minSockets' | 'minUnidentifiedTier' | 'minAreaLevel' | 'maxAreaLevel',
    label: string,
    max: number,
    hint?: string,
  ) => (
    <label className="check" title={hint}>
      {label}
      <input
        type="number"
        min={0}
        max={max}
        value={rule[key]}
        onChange={(e) => set(key, Math.max(0, Math.round(Number(e.target.value))))}
      />
    </label>
  )

  return (
    <section
      ref={cardRef}
      data-focus={rule.id}
      className={['panel rule', !rule.enabled && 'rule--off', drag.dragging === rule.id && 'rule--dragging', dropSide && `rule--drop-${dropSide}`]
        .filter(Boolean)
        .join(' ')}
      onDragOver={(e) => {
        if (!drag.dragging) return
        // Без этого браузер не разрешит бросить сюда.
        e.preventDefault()
        const box = e.currentTarget.getBoundingClientRect()
        // Верхняя половина карточки — вставить перед ней, нижняя — после.
        drag.over(rule.id, e.clientY > box.top + box.height / 2)
      }}
      onDrop={(e) => {
        e.preventDefault()
        drag.drop()
      }}
    >
      <header>
        {/* Тащить можно только за ручку: иначе перетаскивание мешало бы выделять текст и двигать ползунки. */}
        <span
          className="rule-grip"
          draggable
          title={t('rules.drag')}
          aria-hidden="true"
          onDragStart={(e) => {
            e.dataTransfer.effectAllowed = 'move'
            // Firefox не начнёт перетаскивание без данных.
            e.dataTransfer.setData('text/plain', rule.name)
            if (cardRef.current) e.dataTransfer.setDragImage(cardRef.current, 16, 16)
            drag.start(rule.id)
          }}
          onDragEnd={drag.end}
        >
          ⠿
        </span>
        <span className="count">№ {index + 1}</span>
        <input
          type="checkbox"
          aria-label={t('rules.enabledFor', { name: rule.name })}
          title={t('rules.enabled')}
          checked={rule.enabled}
          onChange={(e) => set('enabled', e.target.checked)}
        />
        {open ? (
          <input
            className="rule-name"
            type="text"
            aria-label={t('rules.name')}
            value={rule.name}
            onChange={(e) => set('name', e.target.value)}
          />
        ) : (
          <div className="rule-summary">
            <strong>
              {rule.name} {rule.source === 'trade' && <span className="badge">{t('rules.fromTrade')}</span>}
            </strong>
            <span className="count">{describeRule(rule, t)}</span>
          </div>
        )}
        {!open &&
          (rule.action === 'show' ? (
            <div className="ground">
              <ItemLabel name={rule.style ? t('rules.customLabel') : t('tier.label', { tier: rule.tier })} style={ruleStyle(rule, config.tiers)} fallbackText={rarityText(rule)} />
            </div>
          ) : (
            <span className="badge">{t('rules.hideBadge')}</span>
          ))}
        <div className="actions">
          <button aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? t('rules.collapse') : t('rules.edit')}
          </button>
          <button disabled={index === 0} title={t('rules.up')} onClick={() => onMove(-1)}>
            ↑
          </button>
          <button disabled={index === total - 1} title={t('rules.down')} onClick={() => onMove(1)}>
            ↓
          </button>
          {open && <button className="danger" onClick={() => confirm(t('rules.deleteConfirm', { name: rule.name })) && onDelete()}>{t('rules.delete')}</button>}
        </div>
      </header>
      {conflict && (
        <p className="rule-warning" title={t('rules.conflictHint')}>
          ⚠ {conflict.kind === 'shadowed' ? t('rules.conflictShadowed') : t('rules.conflictHidden')}{' '}
          {(conflict.kind === 'shadowed' && conflict.all ? conflict.all : [conflict.by]).map((by) => (
            <button key={by} className="link-button" onClick={() => onShow(by)}>
              {t('rules.conflictRule', { n: by + 1, name: config.baseRules[by]?.name ?? '' })}
            </button>
          ))}
          <button onClick={() => onMove(conflict.by - index)}>↑ {t('rules.up')} (№ {conflict.by + 1})</button>
        </p>
      )}

      {open && (
        <>
          <div className="rule-row">
            <select aria-label={t('rules.action')} value={rule.action} onChange={(e) => set('action', e.target.value as BaseRule['action'])}>
              <option value="show">{t('rules.show')}</option>
              <option value="hide">{t('rules.hide')}</option>
            </select>
            {rule.action === 'show' && (
              <>
                <label className="check">
                  {t('rules.inTier')}
                  <select
                    value={rule.style ? CUSTOM : rule.tier}
                    onChange={(e) => {
                      const { style: _own, ...rest } = rule
                      // Своё оформление начинается с копии стиля текущего тира: править проще, чем собирать с нуля.
                      if (e.target.value === CUSTOM) {
                        setStyleOpen(true)
                        onChange({ ...rule, style: structuredClone(config.tiers[rule.tier]) })
                      } else onChange({ ...rest, tier: e.target.value as TierId })
                    }}
                  >
                    {TIER_IDS.map((tier) => (
                      <option key={tier} value={tier}>
                        {t(keyOf('tier', tier))}
                      </option>
                    ))}
                    <option value={CUSTOM}>{t('rules.customStyle')}</option>
                  </select>
                </label>
                <div className="ground">
                  <ItemLabel name={covered[0] ? name(covered[0]) : t('rules.sampleItem')} style={ruleStyle(rule, config.tiers)} fallbackText={rarityText(rule)} />
                </div>
              </>
            )}
          </div>

          {rule.action === 'show' && rule.style && (
            <details className="rule-style" open={styleOpen} onToggle={(e) => setStyleOpen(e.currentTarget.open)}>
              <summary>{t('rules.customStyle')}</summary>
              <StyleFields id={rule.id} style={rule.style} optionalText onChange={(style) => onChange({ ...rule, style })} />
            </details>
          )}

          <div className="rule-row">
            {RARITIES.map((r) => (
              <label key={r} className="check">
                <input type="checkbox" checked={rule.rarities.includes(r)} onChange={() => set('rarities', toggle(rule.rarities, r))} />
                {t(keyOf('rarity', r))}
              </label>
            ))}
            {minField('minItemLevel', t('rules.minItemLevel'), 100)}
            {minField('minQuality', t('rules.minQuality'), 30)}
            {minField('minSockets', t('rules.minSockets'), 6)}
          </div>

          <div className="rule-row">
            {minField('minUnidentifiedTier', t('rules.minUnidentified'), 5, t('rules.minUnidentifiedHint'))}
            {minField('minAreaLevel', t('rules.minArea'), 100, t('rules.minAreaHint'))}
            {minField('maxAreaLevel', t('rules.maxArea'), 100, t('rules.maxAreaHint'))}
            <label className="check" title={t('rules.excludeCorruptedHint')}>
              <input type="checkbox" checked={rule.excludeCorrupted} onChange={(e) => set('excludeCorrupted', e.target.checked)} />
              {t('rules.excludeCorrupted')}
            </label>
          </div>

          <div className="rule-row">
            <label className="check" title={t('rules.identifiedHint')}>
              <input type="checkbox" checked={rule.identified} onChange={(e) => set('identified', e.target.checked)} />
              {t('rules.identified')}
            </label>
            <label className="check mods-field" title={t('rules.modsHint')}>
              {t('rules.mods')}
              <ModsInput value={rule.mods} onChange={(mods) => onChange({ ...rule, mods, minMods: Math.max(1, Math.min(mods.length, rule.minMods)) })} />
            </label>
            {rule.mods.length > 1 && (
              <label className="check">
                {t('rules.minMods')}
                <input
                  type="number"
                  min={1}
                  max={rule.mods.length}
                  value={rule.minMods}
                  onChange={(e) => set('minMods', Math.min(rule.mods.length, Math.max(1, Math.round(Number(e.target.value)) || 1)))}
                />
              </label>
            )}
          </div>
          {rule.mods.length > 0 && !rule.identified && <p className="note">{t('rules.modsNeedIdentified')}</p>}

          <details className="rule-classes" open={classesOpen} onToggle={(e) => setClassesOpen(e.currentTarget.open)}>
            <summary>
              {t('rules.classes')} ({rule.classes.length})
              {!classesOpen && rule.classes.length <= 3 && <span className="count">{rule.classes.map((c) => classTitle(t, c)).join(', ')}</span>}
            </summary>
            {BASE_GROUPS.map((group) => {
              const names = BASE_CLASSES.filter((c) => c.group === group).map((c) => c.name)
              const allSelected = names.every((n) => rule.classes.includes(n))
              return (
                <div key={group} className="rule-row chips">
                  <button
                    className="chip-group"
                    title={allSelected ? t('rules.clearAll') : t('rules.selectAll')}
                    onClick={() =>
                      setClasses(allSelected ? rule.classes.filter((c) => !names.includes(c)) : [...new Set([...rule.classes, ...names])])
                    }
                  >
                    {t(keyOf('baseGroup', group))}
                  </button>
                  {names.map((className) => (
                    <button
                      key={className}
                      className="chip"
                      aria-pressed={rule.classes.includes(className)}
                      onClick={() => setClasses(toggle(rule.classes, className))}
                    >
                      {classTitle(t, className)}
                    </button>
                  ))}
                </div>
              )
            })}
          </details>

          {rule.classes.length === 0 ? (
            <p className="note note--error">{t('rules.noClasses')}</p>
          ) : (
            <details open={pickerOpen} onToggle={(e) => setPickerOpen(e.currentTarget.open)}>
              <summary>
                {rule.bases.length === 0
                  ? t('rules.basesAny', { n: covered.length })
                  : t('rules.basesChosen', { n: rule.bases.length, total: BASE_CLASSES.filter((c) => rule.classes.includes(c.name)).reduce((n, c) => n + c.bases.length, 0) })}
              </summary>
              {pickerOpen && <BasePicker rule={rule} context={context} onChange={(bases) => set('bases', bases)} />}
            </details>
          )}
        </>
      )}
    </section>
  )
}

interface Props {
  config: Config
  update: UpdateConfig
  /** null, пока цены не загружены. */
  snapshot: MarketSnapshot | null
}

/**
 * Свойства по названию через запятую. Набранный текст хранится, пока его правят, и разбирается при уходе из поля:
 * иначе запятая в конце сразу пропадала бы. Кавычки убираются — в фильтре ими обрамлено каждое название.
 */
function ModsInput({ value, onChange }: { value: string[]; onChange: (mods: string[]) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    if (draft !== null) onChange([...new Set(draft.split(',').map((m) => m.replace(/"/g, '').trim()).filter(Boolean))])
    setDraft(null)
  }
  return (
    <input
      type="text"
      placeholder="Hellion's, of the Sniper"
      value={draft ?? value.join(', ')}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={(e) => e.key === 'Enter' && commit()}
      onBlur={commit}
    />
  )
}

/** Касается ли правило вещей этого класса: класс выбран, а если выбраны базы — хоть одна из этого класса. */
function touchesClass(rule: BaseRule, className: string): boolean {
  if (!rule.classes.includes(className)) return false
  if (!rule.bases.length) return true
  const bases = new Set(BASE_CLASSES.find((c) => c.name === className)?.bases.map((base) => base.name) ?? [])
  return rule.bases.some((base) => bases.has(base))
}

/** Цвет текста образца, если правило его не задаёт: редкость правила; несколько или любая — самая высокая из них. */
function rarityText(rule: BaseRule) {
  const order = ['Rare', 'Magic', 'Normal'] as const
  const rarity = order.find((r) => rule.rarities.length === 0 || rule.rarities.includes(r)) ?? 'Normal'
  return RARITY_TEXT[rarity]
}

const TOOLS = ['rules.presets', 'rating.title', 'exceptional.title', 'rules.add'] as const
type Tool = (typeof TOOLS)[number]

export function BasesView({ config, update, snapshot }: Props) {
  const { t, locale } = useI18n()
  const rates = snapshot?.rates ?? null
  const { popularity, shares, chancing, ready } = usePresetInputs(config, snapshot)
  const popular = BASE_POPULARITY_ENABLED && shares ? popularRule(shares, t) : null
  const exceptional = useExceptionalScan(config.league)
  const uniques = useMemo(() => uniquesByBase(snapshot?.items ?? []), [snapshot])
  const context: BaseContext = {
    shares,
    scan: exceptional.scan,
    league: config.league,
    uniques,
    priceOf: (unique) => (rates ? formatPrice(unique.divine, rates, config.currency, t) : ''),
  }

  const [compare, setCompare] = useState(false)
  const [tool, setTool] = useState<Tool | null>(config.baseRules.length ? null : 'rules.presets')
  const setRules = (change: (rules: BaseRule[]) => BaseRule[]) => update((c) => ({ ...c, baseRules: change(c.baseRules) }))
  // Фильтр списка по классу: только правила, которые касаются вещей этого класса, — в порядке, в каком их проверит игра.
  const [classFilter, setClassFilter] = useState<string | null>(null)
  // Только что добавленное правило: карточка раскрывается, к ней прокручивается страница.
  const [added, setAdded] = useState<string | null>(null)
  /** Показать первое добавленное правило, сняв мешающий фильтр класса. */
  const addRules = (drafts: Omit<BaseRule, 'id'>[]) => {
    if (!drafts.length) return
    const rules = drafts.map((draft) => ({ ...draft, id: crypto.randomUUID() }))
    setRules((list) => insertRules(list, rules))
    if (classFilter && !touchesClass(rules[0], classFilter)) setClassFilter(null)
    setTool(null)
    setAdded(rules[0].id)
  }
  const addRule = (rule: Omit<BaseRule, 'id'>) => addRules([rule])

  const choosePreset = (preset: RulePreset) => {
    // Правила из опроса трейда набор не трогает — они остаются первыми.
    const count = config.baseRules.filter((r) => r.source !== 'trade').length
    const title = t(keyOf('preset', `${preset.id}.title`))
    if (count > 0 && !confirm(t('rules.presetConfirm', { title, n: count }))) return
    setTool(null)
    setClassFilter(null)
    update((c) => applyPreset(c, preset, shares, t, chancing))
  }

  const conflicts = useMemo(() => ruleConflicts(config.baseRules), [config.baseRules])
  const shownRules = config.baseRules
    .map((rule, index) => ({ rule, index }))
    .filter(({ rule }) => classFilter === null || touchesClass(rule, classFilter))
  /** К правилу по номеру: если фильтр его прячет — фильтр снимается. */
  const showRule = (index: number) => {
    const target = config.baseRules[index]
    if (!target) return
    if (classFilter && !touchesClass(target, classFilter)) setClassFilter(null)
    requestAnimationFrame(() =>
      document.querySelector(`[data-focus="${CSS.escape(target.id)}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }),
    )
  }

  const move = (index: number, delta: number) =>
    setRules((rules) => moveItem(rules, rules[index].id, rules[index + delta].id, delta > 0))

  const [dragging, setDragging] = useState<string | null>(null)
  const [target, setTarget] = useState<DragState['target']>(null)
  const endDrag = () => {
    setDragging(null)
    setTarget(null)
  }
  const drag: DragState = {
    dragging,
    target,
    start: setDragging,
    // dragover приходит десятки раз в секунду — обновляем состояние, только когда место вставки изменилось.
    over: (id, after) => setTarget((current) => (current?.id === id && current.after === after ? current : { id, after })),
    drop: () => {
      if (dragging && target) setRules((rules) => moveItem(rules, dragging, target.id, target.after))
      endDrag()
    },
    end: endDrag,
  }

  return (
    <div>
      <header className="page-header">
        <h1>{t('nav.bases')}</h1>
      </header>
      <p className="note">{t('rules.note')}</p>

      <div className="actions rule-tools">
        {TOOLS.map((id) => (
          <button key={id} aria-expanded={tool === id} onClick={() => setTool(tool === id ? null : id)}>
            {t(id)}
          </button>
        ))}
      </div>
      {tool === 'rules.presets' && (
        <section className="panel">
          <div className="level-head">
            <h2>{t('rules.presets')}</h2>
            <button className="compare" aria-expanded={compare} onClick={() => setCompare(!compare)}>{t('start.compare')}</button>
          </div>
          <p className="note">
            {t('rules.presetsNote')}
            {BASE_POPULARITY_ENABLED && !shares && !popularity.loading && ` ${t('rules.noPopularity')}`}
          </p>
          <div className="presets">
            {RULE_PRESETS.map((preset) => (
              <article key={preset.id} className="preset" data-level={preset.id}>
                <PresetIcon id={preset.id} />
                <h3>{t(keyOf('preset', `${preset.id}.title`))}</h3>
                <p>{t(keyOf('preset', `${preset.id}.summary`))}</p>
                {compare && (
                  <ul>
                    {t(keyOf('preset', `${preset.id}.details`)).split('|').map((line) => <li key={line}>{line}</li>)}
                  </ul>
                )}
                <button disabled={!ready} onClick={() => choosePreset(preset)}>
                  {t('rules.apply')}
                </button>
              </article>
            ))}
          </div>
          {BASE_POPULARITY_ENABLED && <p className="note">{t('rules.presetsFrozen')}</p>}
        </section>
      )}
      <div hidden={tool !== 'rating.title'}>
        <RatingsPanel onAdd={addRule} />
      </div>
      {tool === 'exceptional.title' && (
        <ExceptionalPanel config={config} update={update} rates={rates} scan={exceptional.scan} loading={exceptional.loading} />
      )}
      {tool === 'rules.add' && (
        <section className="panel">
          <h2>{t('rules.add')}</h2>
          <div className="actions">
            {BASE_POPULARITY_ENABLED && (
              <button disabled={!popular} onClick={() => popular && addRule(popular)}>
                {t('template.popular')}
              </button>
            )}
            <button disabled={!ready || !chancing} onClick={() => chancing && addRule(chancing)}>
              {t('template.chancing')}
            </button>
            <button title={t('template.recombinatorHint')} onClick={() => addRules(recombinatorRules(t))}>
              {t('template.recombinator')}
            </button>
            {RULE_TEMPLATES.map((template) => (
              <button key={template.title} onClick={() => addRule(template.make(t))}>
                {t(template.title)}
              </button>
            ))}
          </div>
          {BASE_POPULARITY_ENABLED && <p className="note">
            {popularity.loading && t('rules.popularityLoading')}
            {popularity.error && <span className="note--error">{t('rules.popularityError', { error: popularity.error })}</span>}
            {popularity.data &&
              t('rules.popularityNote', { n: popularity.data.characters.toLocaleString(locale), share: POPULAR_SHARE * 100 })}
          </p>}
        </section>
      )}

      {config.baseRules.length > 0 && (
        <div className="actions rule-filter">
          <label className="check">
            {t('rules.filterLabel')}
            <select value={classFilter ?? ''} onChange={(e) => setClassFilter(e.target.value || null)}>
              <option value="">{t('rules.filterAll', { n: config.baseRules.length })}</option>
              {BASE_CLASSES.map(({ name: className }) => {
                const n = config.baseRules.filter((rule) => touchesClass(rule, className)).length
                return <option key={className} value={className}>{t(keyOf('class', className))} ({n})</option>
              })}
            </select>
          </label>
          {conflicts.size > 0 && <span className="rule-filter-warn" title={t('rules.conflictHint')}>⚠ {conflicts.size}</span>}
        </div>
      )}
      {classFilter && <p className="note">{t('rules.filterNote', { cls: t(keyOf('class', classFilter)) })}</p>}
      {classFilter && shownRules.length === 0 && <p className="note">{t('rules.filterEmpty', { section: t('rules.rest') })}</p>}

      {shownRules.map(({ rule, index }) => (
        <RuleCard
          key={rule.id}
          rule={rule}
          index={index}
          total={config.baseRules.length}
          config={config}
          context={context}
          onChange={(next) => setRules((rules) => rules.map((r) => (r.id === next.id ? next : r)))}
          onMove={(delta) => move(index, delta)}
          onDelete={() => setRules((rules) => rules.filter((r) => r.id !== rule.id))}
          drag={drag}
          conflict={conflicts.get(index)}
          onShow={showRule}
          justAdded={added === rule.id}
          onShown={() => setAdded(null)}
        />
      ))}

      {config.baseRules.length > 0 && (
        <div className="actions rules-actions">
          <button className="danger" onClick={() => {
            if (!confirm(t('rules.deleteAllConfirm', { n: config.baseRules.length }))) return
            setClassFilter(null)
            setRules(() => [])
          }}>{t('rules.deleteAll', { n: config.baseRules.length })}</button>
        </div>
      )}

      <section className="panel" data-focus="rest">
        <h2>{t('rules.rest')}</h2>
        <label className="check">
          <input
            type="checkbox"
            checked={config.gear.hideLowRarity}
            onChange={(e) => update((c) => ({ ...c, gear: { ...c.gear, hideLowRarity: e.target.checked } }))}
          />
          {t('rules.restHide')}
          <input
            type="number"
            min={1}
            max={100}
            aria-label={t('rules.areaLevel')}
            disabled={!config.gear.hideLowRarity}
            value={config.gear.areaLevel}
            onChange={(e) => update((c) => ({ ...c, gear: { ...c.gear, areaLevel: Number(e.target.value) } }))}
          />
        </label>
        <p className="note">{t('rules.restNote')}</p>
        <label className="check">
          <input
            type="checkbox"
            checked={config.gear.plainHidden}
            onChange={(e) => update((c) => ({ ...c, gear: { ...c.gear, plainHidden: e.target.checked } }))}
          />
          {t('rules.plainHidden')}
        </label>
        <p className="note">{t('rules.plainHiddenNote')}</p>
      </section>
    </div>
  )
}
