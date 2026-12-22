import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { BASE_CLASSES, classesOf, describeRule, ruleStyle } from '../bases'
import { keyOf } from '../i18n'
import { useI18n } from '../i18n-react'
import { RARITIES, TIER_IDS, type BaseRule, type Config, type TierId } from '../types'
import { BasePicker, classTitle, toggle, type BaseContext } from './BasePicker'
import { Icon } from './Icon'
import { ItemLabel, RARITY_TEXT } from './ItemLabel'
import { StyleFields } from './StyleFields'

/** Цвет текста образца, если правило его не задаёт: редкость правила; несколько или любая — самая высокая из них. */
export function rarityText(rule: BaseRule) {
  const order = ['Rare', 'Magic', 'Normal'] as const
  const rarity = order.find((r) => rule.rarities.length === 0 || rule.rarities.includes(r)) ?? 'Normal'
  return RARITY_TEXT[rarity]
}

interface Props {
  initial: BaseRule
  config: Config
  context: BaseContext
  onSave: (rule: BaseRule) => void
  onCancel: () => void
  onDelete?: () => void
}

const pages = [
  ['rules.items', 'bases'],
  ['rules.conditions', 'styles'],
  ['waystones.style', 'palette'],
] as const
const limits = {
  minItemLevel: 100, minQuality: 30, minSockets: 6, minUnidentifiedTier: 5, minAreaLevel: 100, maxAreaLevel: 100,
}
const parseMods = (text: string) => [...new Set(text.split(',').map((m) => m.replace(/"/g, '').trim()).filter(Boolean))]

/** Изменения попадают в конфигурацию только после сохранения. Пустой выбор баз не должен означать «весь класс». */
export function RuleEditor({ initial, config, context, onSave, onCancel, onDelete }: Props) {
  const { t, name } = useI18n()
  const ref = useRef<HTMLDialogElement>(null)
  const [page, setPage] = useState<typeof pages[number][0]>('rules.items')
  const [draft, setDraft] = useState(initial)
  const [byBase, setByBase] = useState(initial.bases.length > 0)
  const [modsText, setModsText] = useState(initial.mods.join(', '))
  const [custom, setCustom] = useState(initial.style)
  const set = <K extends keyof BaseRule>(key: K, value: BaseRule[K]) => setDraft((d) => ({ ...d, [key]: value }))
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])

  const bases = byBase ? draft.bases : []
  const classes = useMemo(() => byBase ? classesOf(draft.bases) : draft.classes, [byBase, draft.bases, draft.classes])
  const suggest = (r: BaseRule) => {
    const scope = r.bases.length === 1 ? name(r.bases[0]) : r.classes.length > 3
      ? t('desc.classes', { n: r.classes.length }) : r.classes.map((cls) => classTitle(t, cls)).join(', ')
    return scope ? [t(keyOf('rules', r.action)), scope].join(' · ') : t('template.emptyName')
  }
  const suggestion = suggest({ ...draft, bases, classes })
  // Автоматическое название следует за выбором, введённое пользователем оставляем без изменений.
  const autoName = draft.name === initial.name && initial.name === suggest(initial)
  const rule = { ...draft, bases, classes, name: autoName ? suggestion : draft.name.trim() || suggestion }
  const sample = bases[0] ?? BASE_CLASSES.find((c) => classes.includes(c.name))?.bases[0]?.name
  const invalidArea = rule.maxAreaLevel > 0 && rule.minAreaLevel > rule.maxAreaLevel
  const missing = byBase ? !bases.length : !classes.length
  const error = invalidArea ? t('rules.invalidArea') : missing ? t(byBase ? 'rules.pickBase' : 'rules.pickClass') : ''
  const anyRarity = !rule.rarities.length || rule.rarities.length === RARITIES.length
  const conditions = [
    !anyRarity, rule.minItemLevel, rule.minQuality, rule.minSockets, rule.minUnidentifiedTier,
    rule.minAreaLevel, rule.maxAreaLevel, rule.excludeCorrupted, rule.identified, rule.mods.length,
  ].filter(Boolean).length
  const minField = (key: keyof typeof limits, label: string, hint?: string) => (
    <label className="rule-field" title={hint}>
      {label}
      <input type="number" min={0} max={limits[key]} inputMode="numeric" placeholder={t('rules.unlimited')}
        value={draft[key] || ''} aria-invalid={invalidArea && (key === 'minAreaLevel' || key === 'maxAreaLevel')}
        onChange={(e) => set(key, Math.min(limits[key], Math.max(0, Math.round(Number(e.target.value)))))} />
    </label>
  )
  const changeStyle = (tier: string) => {
    const { style, ...rest } = draft
    if (tier === 'custom') {
      set('style', custom ?? structuredClone(config.tiers[draft.tier]))
    } else {
      if (style) setCustom(style)
      setDraft({ ...rest, tier: tier as TierId })
    }
  }
  const hidden = rule.action === 'hide'
  const summary = describeRule(rule, t)
  return (
    <dialog className="rule-editor" ref={ref} aria-labelledby="rule-title" onCancel={(e) => { e.preventDefault(); onCancel() }}>
      <div className="editor-top">
        <header>
          <h2 id="rule-title">{onDelete ? t('rules.editTitle') : t('template.emptyName')}</h2>
          {onDelete && <label className="check"><input type="checkbox" checked={draft.enabled}
            onChange={(e) => set('enabled', e.target.checked)} />{t('rules.enabled')}</label>}
          <button className="icon-btn" aria-label={t('unique.close')} onClick={onCancel}><Icon name="close" /></button>
        </header>
        <div className="editor-meta">
          <label className="rule-field">{t('rules.name')}
            <input className="rule-name" type="text" value={autoName ? '' : draft.name} placeholder={suggestion}
              onChange={(e) => set('name', e.target.value)} />
          </label>
          <div className="rule-field">
            {t('rules.action')}
            <div className="segments" role="group" aria-label={t('rules.action')}>
              {(['show', 'hide'] as const).map((action) => (
                <button key={action} aria-pressed={draft.action === action} onClick={() => set('action', action)}>
                  <Icon name={action === 'show' ? 'preview' : 'hide'} size={16} />{t(keyOf('rules', action))}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="editor-nav">
          {pages.map(([id, icon]) => (
            <button key={id} aria-pressed={page === id} onClick={() => setPage(id)}>
              <Icon name={icon} size={17} />{t(id)}
              {id === 'rules.conditions' && conditions > 0 && <span className="count">{conditions}</span>}
            </button>
          ))}
        </div>
      </div>
      <div className="editor-section" hidden={page !== 'rules.items'}>
        <BasePicker rule={draft} context={context} byBase={byBase} onMode={setByBase}
          onClasses={(value) => set('classes', value)} onBases={(value) => set('bases', value)} />
      </div>
      <div className="editor-section conditions" hidden={page !== 'rules.conditions'}>
        <h3>{t('preview.rarity')}</h3>
        <div className="class-chips rarities">
          <button className="chip" aria-pressed={anyRarity} onClick={() => set('rarities', [...RARITIES])}>{t('rules.any')}</button>
          {RARITIES.map((r) => (
            <button key={r} className="chip" data-rarity={r} aria-pressed={!anyRarity && rule.rarities.includes(r)}
              onClick={() => set('rarities', anyRarity ? [r] : toggle(rule.rarities, r))}>{t(keyOf('rarity', r))}</button>
          ))}
        </div>
        <div className="condition-grid">
          {minField('minItemLevel', t('rules.minItemLevel'))}
          {minField('minQuality', t('rules.minQuality') + ' (%)')}
          {minField('minSockets', t('rules.minSockets'))}
          {minField('minUnidentifiedTier', t('rules.minUnidentified'), t('rules.minUnidentifiedHint'))}
          {minField('minAreaLevel', t('rules.minArea'), t('rules.minAreaHint'))}
          {minField('maxAreaLevel', t('rules.maxArea'), t('rules.maxAreaHint'))}
        </div>
        <label className="check" title={t('rules.excludeCorruptedHint')}>
          <input type="checkbox" checked={rule.excludeCorrupted} onChange={(e) => set('excludeCorrupted', e.target.checked)} />
          {t('rules.excludeCorrupted')}
        </label>
        <details className="extra-conditions" open={initial.identified || !!initial.mods.length}>
          <summary>{t('rules.advanced')}</summary>
          <label className="check" title={t('rules.identifiedHint')}>
            <input type="checkbox" checked={rule.identified} onChange={(e) => set('identified', e.target.checked)} />
            {t('rules.identified')}
          </label>
          <div className="actions">
            <label className="rule-field mods-field">{t('rules.mods')}
              <input type="text" placeholder="Hellion's, of the Sniper" value={modsText} onChange={(e) => {
                const text = e.target.value
                const mods = parseMods(text)
                setModsText(text)
                setDraft({ ...draft, mods, minMods: Math.max(1, Math.min(mods.length, draft.minMods)) })
              }} />
            </label>
            {rule.mods.length > 1 && <label className="rule-field">
              {t('rules.minMods')}
              <input type="number" min={1} max={rule.mods.length} value={rule.minMods}
                onChange={(e) => set('minMods', Math.min(rule.mods.length, Math.max(1, Math.round(Number(e.target.value)))))} />
            </label>}
          </div>
          <p className="note">{t('rules.modsHint')}</p>
          {rule.mods.length > 0 && !rule.identified && <p className="note note--error">{t('rules.modsNeedIdentified')}</p>}
        </details>
      </div>
      <div className="editor-section" hidden={page !== 'waystones.style'}>
        {hidden && config.gear.plainHidden ? <p className="note">{t('rules.plainHiddenNote')}</p> : (
          <>
            <div className="class-chips style-options">
              {TIER_IDS.map((id) => (
                <button key={id} aria-pressed={!rule.style && rule.tier === id} onClick={() => changeStyle(id)}>
                  <ItemLabel name={t('tier.label', { tier: id })} style={config.tiers[id]} />
                </button>
              ))}
              <button aria-pressed={!!rule.style} onClick={() => !rule.style && changeStyle('custom')}>{t('rules.customStyle')}</button>
            </div>
            {page === 'waystones.style' && rule.style &&
              <StyleFields id={rule.id} style={rule.style} optionalText onChange={(style) => set('style', style)} />}
          </>
        )}
      </div>
      <footer>
        <div className="editor-result" aria-live="polite">
          {sample && !error && <div className="ground">
            <ItemLabel name={name(sample)} style={hidden ? null : ruleStyle(rule, config.tiers)} fallbackText={rarityText(rule)} />
          </div>}
          <span className={invalidArea ? 'note--error' : ''} title={error || summary}>{error || summary}</span>
        </div>
        <div className="actions">
          {onDelete && <button className="icon-btn danger" title={t('rules.delete')} aria-label={t('rules.delete')}
            onClick={() => confirm(t('rules.deleteConfirm', { name: initial.name })) && onDelete()}><Icon name="trash" /></button>}
          <button onClick={onCancel}>{t('filters.cancel')}</button>
          <button className="primary" disabled={!!error} onClick={() => onSave(rule)}>
            <Icon name="check" size={16} />{onDelete ? t('filters.save') : t('rules.new')}
          </button>
        </div>
      </footer>
    </dialog>
  )
}
