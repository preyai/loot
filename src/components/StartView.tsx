import { useState } from 'react'
import { generateFilter } from '../filter'
import { filterFileName, GAME_FOLDER_NAME, type GameFolder } from '../gameFolder'
import { keyOf } from '../i18n'
import { useI18n } from '../i18n-react'
import { applyLevel, insertRules, MARKET_LEVELS, RULE_PRESETS, type RulePreset } from '../presets'
import type { UpdateConfig } from '../store'
import type { Config, MarketSnapshot } from '../types'
import { usePresetInputs } from '../usePresetInputs'
import { downloadFilter, FilterName, FolderSettings, SaveStatus } from './ExportView'
import { Icon } from './Icon'
import { PresetIcon } from './PresetIcon'

interface Props {
  config: Config
  update: UpdateConfig
  snapshot: MarketSnapshot | null
  gameFolder: GameFolder
}

export function StartView({ config, update, snapshot, gameFolder }: Props) {
  const { t, name: itemName } = useI18n()
  const { shares, chancing, ready } = usePresetInputs(config, snapshot)
  const [pending, setPending] = useState<RulePreset | null>(null)
  const [compare, setCompare] = useState(false)
  const ownRules = config.baseRules.filter((rule) => rule.source !== 'trade').length
  const name = filterFileName(config.filterName).replace(/\.filter$/, '')
  const directSave = gameFolder.supported && !!gameFolder.folder

  const choose = (preset: RulePreset) => {
    setPending(null)
    update((c) => applyLevel(c, preset, shares, t, chancing))
  }

  return (
    <div className="start">
      <header className="start-banner">
        <span>Path of Exile 2</span>
        <h1>{t('start.title')}</h1>
        <p>{t('start.intro')}</p>
      </header>

      <section className="start-level" aria-labelledby="strictness">
        <div className="level-head">
          <h2 id="strictness">{t('start.step1')}</h2>
          <button className="compare" aria-expanded={compare} aria-controls="preset-list" onClick={() => setCompare(!compare)}>
            <Icon name="compare" size={16} />{t('start.compare')}
          </button>
        </div>
        {compare && <p className="note">{t('start.step1Note')}</p>}
        <div className="presets" id="preset-list">
          {RULE_PRESETS.map((preset) => {
            const chosen = config.level === preset.id
            return (
              <article key={preset.id} className="preset" data-level={preset.id}>
                <button className="level-choice" aria-pressed={chosen} disabled={!ready || chosen}
                  onClick={() => {
                    setCompare(false)
                    if (ownRules > 0) setPending(preset)
                    else choose(preset)
                  }}>
                  <PresetIcon id={preset.id} />
                  <span className="choice-mark">{chosen && <Icon name="check" size={13} />}</span>
                  <strong>{t(keyOf('preset', `${preset.id}.title`))}</strong>
                  <span>{t(keyOf('start.brief', preset.id))}</span>
                </button>
                {compare && (
                  <div className="comparison">
                    <strong>{t(keyOf('start.market', MARKET_LEVELS[preset.id].minTier))}</strong>
                    <ul>{t(keyOf('preset', `${preset.id}.details`)).split('|').map((line) => <li key={line}>{line}</li>)}</ul>
                  </div>
                )}
              </article>
            )
          })}
        </div>
        {pending && (
          <div className="confirm-row" role="alert">
            <strong>{t(keyOf('preset', `${pending.id}.title`))}</strong>
            <span>{t('start.replace', { n: ownRules })}</span>
            <button disabled={!ready} onClick={() => choose(pending)}>{t('rules.apply')}</button>
            <button autoFocus onClick={() => setPending(null)}>{t('filters.cancel')}</button>
          </div>
        )}
        {config.level && ready && chancing && !config.baseRules.some((rule) => rule.source === 'chancing') && (
          <details className="chancing">
            <summary>{chancing.name} (+{chancing.bases.length})</summary>
            <p>{chancing.bases.map(itemName).join(', ')}</p>
            <button onClick={() => {
              const rule = { ...chancing, id: crypto.randomUUID() }
              update((c) => ({ ...c, baseRules: insertRules(c.baseRules, [rule]) }))
            }}>{t('rules.add')}</button>
          </details>
        )}
      </section>

      <section className="start-output">
        <div className="save-row">
          <FilterName config={config} update={update} />
          <div className="actions">
            <a className="button" href="#/preview"><Icon name="preview" />{t('nav.preview')}</a>
            {directSave && (
              <button className="primary" disabled={!snapshot || !!pending}
                onClick={() => snapshot && gameFolder.save(generateFilter(snapshot, config), config.filterName)}>
                <Icon name="download" />{t('export.save')}
              </button>
            )}
            <button className={directSave ? undefined : 'primary'} disabled={!snapshot || !!pending}
              onClick={() => snapshot && downloadFilter(generateFilter(snapshot, config), config.filterName)}>
              {!directSave && <Icon name="download" />}{t('top.download')}
            </button>
          </div>
        </div>
        {name !== config.filterName && <p className="note">{t('export.nameHint', { file: name + '.filter' })}</p>}
        <SaveStatus status={gameFolder.status} />
        <details className="installation" open={directSave && gameFolder.folder !== GAME_FOLDER_NAME || undefined}>
          <summary>
            <Icon name="help" />{t('start.install')}
            {directSave && <span className="count">{gameFolder.folder}</span>}
            <Icon name="down" />
          </summary>
          <ol className="note steps">
            {!directSave && <li>{t('export.step1')} <code>{t('export.folder')}</code>.</li>}
            <li>{t('export.step2', { name })}</li>
            <li>{t('start.refresh')}</li>
          </ol>
          <FolderSettings gameFolder={gameFolder} />
        </details>
      </section>
    </div>
  )
}
