import { useEffect, useMemo, useRef, useState } from 'react'
import { BASE_POPULARITY_ENABLED } from '../popularityAvailability'
import { BASE_CLASSES, describeConditions, EMPTY_RULE, moveItem, POPULAR_SHARE, popularRule, ruleStyle, RULE_TEMPLATES } from '../bases'
import { uniquesByBase } from '../chancing'
import { keyOf } from '../i18n'
import { useFocus } from '../focus'
import { useI18n } from '../i18n-react'
import { applyPreset, insertRules, recombinatorRules, RULE_PRESETS, type RulePreset } from '../presets'
import { useExceptionalScan, type UpdateConfig } from '../store'
import { ruleConflicts, type RuleConflict } from '../ruleConflicts'
import { usePresetInputs } from '../usePresetInputs'
import { formatPrice } from '../tiering'
import type { BaseRule, Config, MarketSnapshot } from '../types'
import { ExceptionalPanel } from './ExceptionalPanel'
import { RatingsPanel } from './RatingsPanel'
import { ItemLabel } from './ItemLabel'
import { PresetIcon } from './PresetIcon'
import { Icon } from './Icon'
import type { BaseContext } from './BasePicker'
import { rarityText, RuleEditor } from './RuleEditor'
import { RuleScope, ruleGroups, scopeSearch } from './RuleScope'

interface CardProps {
  groups: ReturnType<typeof ruleGroups>
  search: ReturnType<typeof scopeSearch>
  rule: BaseRule
  index: number
  total: number
  config: Config
  onEdit: () => void
  onCopy: () => void
  onToggle: () => void
  onMove: (delta: number) => void
  drag: DragState
  /** Конфликт с правилом выше (ruleConflicts.ts). */
  conflict?: RuleConflict
  /** Показать правило по номеру в списке (переход к мешающему правилу). */
  onShow: (index: number) => void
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

function RuleCard({ rule, groups, search, index, total, config, onEdit, onCopy, onToggle, onMove, drag, conflict, onShow }: CardProps) {
  const { t } = useI18n()
  const show = rule.action === 'show'
  const active = rule.enabled && rule.classes.length > 0
  const cardRef = useRef<HTMLElement>(null)
  const dropSide = drag.target?.id === rule.id && drag.dragging !== rule.id ? (drag.target.after ? 'after' : 'before') : null

  return (
    <section
      ref={cardRef}
      data-focus={rule.id}
      className={['panel rule', !active && 'rule--off', drag.dragging === rule.id && 'rule--dragging', dropSide && `rule--drop-${dropSide}`]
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
          onChange={onToggle}
        />
        <div className="rule-heading">
          <span className="rule-action" data-action={rule.action}>
            <Icon name={show ? 'preview' : 'hide'} size={15} />
            {t(show ? 'rules.shows' : 'rules.hides')}
          </span>
          <div className="rule-title">
            <button className="rule-summary" onClick={onEdit} aria-haspopup="dialog">{rule.name}</button>
            {!rule.enabled && <span className="badge">{t('rules.off')}</span>}
            {rule.source === 'trade' && <span className="badge">{t('rules.fromTrade')}</span>}
          </div>
        </div>
        <RuleScope groups={groups} explicit={rule.bases.length > 0} search={search} />
        <span className="rule-conditions">{describeConditions(rule, t).join(' · ')}</span>
        {show && (
          <div className="ground">
            <ItemLabel name={rule.style ? t('rules.customLabel') : t('tier.label', { tier: rule.tier })}
              style={ruleStyle(rule, config.tiers)} fallbackText={rarityText(rule)} />
          </div>
        )}
        <div className="actions">
          <button className="rule-edit" onClick={onEdit} aria-haspopup="dialog">
            <Icon name="edit" size={15} />{t('rules.edit')}
          </button>
          <button className="icon-btn rule-copy" title={t('rules.duplicate')} aria-label={t('rules.duplicate')} onClick={onCopy}>
            <Icon name="copy" size={16} />
          </button>
          <button className="icon-btn" disabled={index === 0} title={t('rules.up')} aria-label={t('rules.up')} onClick={() => onMove(-1)}>
            <Icon name="up" size={16} />
          </button>
          <button className="icon-btn" disabled={index === total - 1} title={t('rules.down')} aria-label={t('rules.down')} onClick={() => onMove(1)}>
            <Icon name="down" size={16} />
          </button>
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
    </section>
  )
}

interface Props {
  config: Config
  update: UpdateConfig
  /** null, пока цены не загружены. */
  snapshot: MarketSnapshot | null
}

const TOOLS = ['rules.presets', 'rating.title', 'exceptional.title', 'rules.templates'] as const
type Tool = (typeof TOOLS)[number]

export function BasesView({ config, update, snapshot }: Props) {
  const i18n = useI18n()
  const { t, locale } = i18n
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
  const recombinator = useMemo(() => recombinatorRules(t), [t])
  const [tool, setTool] = useState<Tool | null>(config.baseRules.length ? null : 'rules.presets')
  const setRules = (change: (rules: BaseRule[]) => BaseRule[]) => update((c) => ({ ...c, baseRules: change(c.baseRules) }))
  // Фильтр списка по классу: только правила, которые касаются вещей этого класса, — в порядке, в каком их проверит игра.
  const [classFilter, setClassFilter] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [editor, setEditor] = useState<{ initial: BaseRule; editing: boolean } | null>(null)
  const [reveal, setReveal] = useState<string | null>(null)
  const focus = useFocus()
  useEffect(() => {
    const initial = config.baseRules.find((r) => r.id === focus)
    if (initial) setEditor({ initial, editing: true })
  }, [focus])
  useEffect(() => {
    if (!reveal) return
    const card = document.querySelector<HTMLElement>(`[data-focus="${CSS.escape(reveal)}"]`)
    card?.scrollIntoView({ block: 'nearest' })
    card?.classList.add('is-focused')
    const timer = setTimeout(() => setReveal(null), 2000)
    return () => { clearTimeout(timer); card?.classList.remove('is-focused') }
  }, [reveal])

  const resetFilters = () => { setClassFilter(null); setQuery('') }
  const addRule = (draft: Omit<BaseRule, 'id'>) =>
    setEditor({ initial: { ...draft, id: crypto.randomUUID() }, editing: false })
  const copy = ({ source: _source, ...rule }: BaseRule) =>
    addRule({ ...rule, enabled: true, name: t('rules.copyName', { name: rule.name }) })
  const needle = query.trim().toLowerCase()
  const search = useMemo(() => scopeSearch(needle, classFilter, i18n), [needle, classFilter, i18n])
  const { matches } = search
  const insert = (added: BaseRule[]) => {
    setRules((rules) => insertRules(rules, added))
    setTool(null)
    if (!matches(added[0])) resetFilters()
    setReveal(added[0].id)
  }
  const save = (next: BaseRule) => {
    if (editor?.editing) {
      setRules((rules) => rules.map((r) => r.id === next.id ? next : r))
      if (!matches(next)) resetFilters()
      setReveal(next.id)
    } else insert([next])
    setEditor(null)
  }

  const choosePreset = (preset: RulePreset) => {
    // Правила из опроса трейда набор не трогает — они остаются первыми.
    const count = config.baseRules.filter((r) => r.source !== 'trade').length
    const title = t(keyOf('preset', `${preset.id}.title`))
    if (count > 0 && !confirm(t('rules.presetConfirm', { title, n: count }))) return
    setTool(null)
    resetFilters()
    update((c) => applyPreset(c, preset, shares, t, chancing))
  }

  const conflicts = useMemo(() => ruleConflicts(config.baseRules), [config.baseRules])
  const rows = useMemo(() => config.baseRules.map((rule, index) => ({ rule, index, groups: ruleGroups(rule) })), [config.baseRules])
  const shownRules = rows.filter(({ rule, groups }) => matches(rule, groups))
  /** К правилу по номеру: если фильтр его прячет — фильтр снимается. */
  const showRule = (index: number) => {
    const target = config.baseRules[index]
    if (!target) return
    if (!matches(target)) resetFilters()
    setReveal(target.id)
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
    <div className="base-rules">
      <header className="page-header">
        <h1>{t('nav.bases')}</h1>
        <div className="actions">
          <button className="primary create-rule" aria-haspopup="dialog"
            onClick={() => addRule({ ...EMPTY_RULE, name: '', classes: classFilter ? [classFilter] : [] })}>
            <Icon name="plus" />{t('rules.new')}
          </button>
        </div>
      </header>
      <p className="note">{t('rules.note')}</p>

      <div className="actions rule-tools">
        {TOOLS.map((id) => (
          <button key={id} aria-expanded={tool === id} onClick={() => setTool(tool === id ? null : id)}>
            {t(id)}<Icon name="down" size={14} />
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
      {tool === 'rules.templates' && (
        <section className="panel">
          <h2>{t('rules.templates')}</h2>
          <div className="actions">
            {BASE_POPULARITY_ENABLED && (
              <button disabled={!popular} onClick={() => popular && addRule(popular)}>
                {t('template.popular')}
              </button>
            )}
            <button disabled={!ready || !chancing} onClick={() => chancing && addRule(chancing)}>
              {t('template.chancing')}
            </button>
            <button title={t('template.recombinatorHint')} onClick={() => {
              if (confirm(t('template.recombinatorHint'))) insert(recombinator.map((rule) => ({ ...rule, id: crypto.randomUUID() })))
            }}>
              {t('template.recombinator')} (+{recombinator.length})
            </button>
            {RULE_TEMPLATES.filter((template) => template.title !== 'template.empty').map((template) => (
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
          <input type="search" aria-label={t('rules.find')} placeholder={t('rules.find')} value={query} onChange={(e) => setQuery(e.target.value)} />
          <label className="check">
            <span className="sr-only">{t('rules.filterLabel')}</span>
            <select value={classFilter ?? ''} onChange={(e) => setClassFilter(e.target.value || null)}>
              <option value="">{t('rules.filterAll', { n: config.baseRules.length })}</option>
              {BASE_CLASSES.map(({ name: className }) => {
                const n = rows.filter(({ groups }) => groups.has(className)).length
                return <option key={className} value={className}>{t(keyOf('class', className))} ({n})</option>
              })}
            </select>
          </label>
          {conflicts.size > 0 && <span className="rule-filter-warn" title={t('rules.conflictHint')}>⚠ {conflicts.size}</span>}
        </div>
      )}
      {classFilter && <p className="note">{t('rules.filterNote', { cls: t(keyOf('class', classFilter)) })}</p>}
      {classFilter && !needle && shownRules.length === 0 && <p className="note">{t('rules.filterEmpty', { section: t('rules.rest') })}</p>}

      {needle && !shownRules.length && <p className="note">{t('items.notFound')}</p>}
      {shownRules.map(({ rule, groups, index }) => (
        <RuleCard
          key={rule.id}
          rule={rule}
          groups={groups}
          search={search}
          index={index}
          total={config.baseRules.length}
          config={config}
          onEdit={() => setEditor({ initial: rule, editing: true })}
          onCopy={() => copy(rule)}
          onToggle={() => setRules((rules) => rules.map((r) => r.id === rule.id ? { ...r, enabled: !r.enabled } : r))}
          onMove={(delta) => move(index, delta)}
          drag={drag}
          conflict={conflicts.get(index)}
          onShow={showRule}
        />
      ))}
      {editor && (
        <RuleEditor key={editor.initial.id} initial={editor.initial} config={config} context={context}
          onCancel={() => setEditor(null)} onSave={save}
          onDelete={editor.editing ? () => {
            if (config.baseRules.length === 1) resetFilters()
            setRules((rules) => rules.filter((r) => r.id !== editor.initial.id))
            setEditor(null)
          } : undefined} />
      )}

      {config.baseRules.length > 0 && (
        <div className="actions rules-actions">
          <button className="danger" onClick={() => {
            if (!confirm(t('rules.deleteAllConfirm', { n: config.baseRules.length }))) return
            resetFilters()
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
