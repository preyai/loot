import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { useAccount, useActiveFilter } from './account'
import { MobileNavigation, Navigation } from './components/Navigation'
import { Icon } from './components/Icon'
import { ExtrasView } from './components/ExtrasView'
import { GoldView } from './components/GoldView'
import { downloadFilter, ExportView } from './components/ExportView'
import { StartView } from './components/StartView'
import { WaystonesView } from './components/WaystonesView'
import { CURRENCIES } from './defaults'
import { generateFilter } from './filter'
import { completeMarket, staleMarket, validRate } from './marketHealth'
import { presetUpgrade } from './presetUpgrade'
import { PRESET_VERSION } from './presets'
import { useFocus, useFocusScroll } from './focus'
import { useGameFolder } from './gameFolder'
import { keyOf, LANGUAGE_TITLES, LANGUAGES, type Lang } from './i18n'
import { I18nProvider, useI18n } from './i18n-react'
import { SECTIONS } from './sections'
import { useConfig, useMarket, type UpdateConfig } from './store'
import { convertCurrency, perDivine } from './tiering'
import type { Config, Currency } from './types'

const BasesView = lazy(() => import('./components/BasesView').then((m) => ({ default: m.BasesView })))
const CatalogView = lazy(() => import('./components/CatalogView').then((m) => ({ default: m.CatalogView })))
const FiltersView = lazy(() => import('./components/FiltersView').then((m) => ({ default: m.FiltersView })))
const PreviewView = lazy(() => import('./components/PreviewView').then((m) => ({ default: m.PreviewView })))
const SectionView = lazy(() => import('./components/SectionView').then((m) => ({ default: m.SectionView })))
const SharedView = lazy(() => import('./components/SharedView').then((m) => ({ default: m.SharedView })))
const StylesView = lazy(() => import('./components/StylesView').then((m) => ({ default: m.StylesView })))

const PAGES = ['start', 'filters', 'catalog', 'waystones', 'gold', 'extras', 'bases', 'preview', 'styles', 'export'] as const
type Route = (typeof SECTIONS)[number]['id'] | (typeof PAGES)[number] | 'shared'

/** Код из ссылки «поделиться»: #/shared/<код>. */
const sharedCode = () => /^#\/?shared\/([^?/]+)/.exec(location.hash)?.[1] ?? null

function readRoute(): Route {
  if (sharedCode()) return 'shared'
  // После «?» — переход к строке страницы (focus.ts), к маршруту он не относится.
  const id = location.hash.replace(/^#\/?/, '').split('?')[0]
  // Без адреса открываем быструю настройку фильтра.
  if (!id) return 'start'
  const known = SECTIONS.some((s) => s.id === id) || (PAGES as readonly string[]).includes(id)
  return known ? (id as Route) : SECTIONS[0].id
}

function useRoute(): Route {
  const [route, setRoute] = useState(readRoute)
  useEffect(() => {
    const onChange = () => setRoute(readRoute())
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return route
}

export function App() {
  const [config, update] = useConfig()
  return (
    <I18nProvider lang={config.language}>
      <Shell config={config} update={update} />
    </I18nProvider>
  )
}

function Shell({ config, update }: { config: Config; update: UpdateConfig }) {
  const { t, locale, name } = useI18n()
  const market = useMarket(config.league, (league) => update((c) => ({ ...c, league })))
  const route = useRoute()
  const gameFolder = useGameFolder()
  const { me } = useAccount()
  const { active, dirty } = useActiveFilter(config)
  useFocusScroll(useFocus(), route)
  const { snapshot } = market
  const upgrade = useMemo(() => presetUpgrade(config), [config])

  const counts = useMemo(() => {
    const map = new Map<string, number>()
    for (const item of snapshot?.items ?? []) map.set(item.section, (map.get(item.section) ?? 0) + 1)
    return map
  }, [snapshot])

  const section = SECTIONS.find((s) => s.id === route)
  const [menu, setMenu] = useState(false)
  const navigation = { route, config, counts, activeName: active && dirty ? active.name + ' •' : active?.name }
  const prices = snapshot && t('top.pricesAt', {
    source: (snapshot.sources ?? ['poe.ninja']).join(' + '),
    time: new Date(snapshot.fetchedAt).toLocaleString(locale),
  })
  useEffect(() => {
    if (!location.hash.includes('?focus=') && window.scrollY) window.scrollTo(0, 0)
    setMenu(false)
  }, [route])

  return (
    <div className="layout">
      <Navigation {...navigation} />
      {menu && <MobileNavigation {...navigation} close={() => setMenu(false)} />}

      <div className="content">
        <header className="topbar">
          <button className="menu-toggle" onClick={() => setMenu(true)} aria-label={t('nav.menu')} aria-expanded={menu}>
            <Icon name="menu" size={21} />
          </button>
          <label className="league-select" title={t('top.league')}>
            <Icon name="flag" />
            <span className="sr-only">{t('top.league')}</span>
            <select
              value={config.league ?? ''}
              disabled={market.leagues.length === 0}
              onChange={(e) => update((c) => ({ ...c, league: e.target.value }))}
            >
              {/* Сохранённая лига могла закончиться и пропасть из списка. */}
              {config.league && !market.leagues.some((l) => l.name === config.league) && <option>{config.league}</option>}
              {market.leagues.map((l) => (
                <option key={l.name}>{l.name}</option>
              ))}
            </select>
          </label>
          <label className="currency-select" title={t('top.currency')}>
            <Icon name="gold" />
            <span className="sr-only">{t('top.currency')}</span>
            <select
              value={config.currency}
              disabled={!snapshot || !validRate(perDivine(config.currency, snapshot.rates))}
              title={t('top.currencyHint')}
              onChange={(e) => snapshot && update((c) => convertCurrency(c, e.target.value as Currency, snapshot.rates))}
            >
              {(Object.keys(CURRENCIES) as Currency[]).map((id) => (
                // Без курса пересчитать пороги в эту валюту нельзя.
                <option key={id} value={id} disabled={!snapshot || !(perDivine(id, snapshot.rates) > 0)}>
                  {name(CURRENCIES[id].title)}
                </option>
              ))}
            </select>
          </label>
          <div className="top-spacer" />
          <span className={snapshot && completeMarket(snapshot) && !staleMarket(snapshot) ? 'status current' : 'status'} title={prices ?? undefined}>
            {market.loading ? t('top.loading') : snapshot && t('top.updated', {
              time: new Date(snapshot.fetchedAt).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }),
            })}
          </span>
          <label className="language-select" title={t('top.language')}>
            <Icon name="globe" />
            <span className="sr-only">{t('top.language')}</span>
            <span aria-hidden="true">{config.language.toUpperCase()}</span>
            <Icon name="down" size={14} />
            <select value={config.language} onChange={(e) => update((c) => ({ ...c, language: e.target.value as Lang }))}>
              {LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {LANGUAGE_TITLES[lang]}
                </option>
              ))}
            </select>
          </label>
          <a className="account-chip" href="#/filters" title={t('nav.filters')} aria-label={me?.login ?? t('account.signIn')}>
            <Icon name="account" />
            <span>{me ? me.login : me === null ? t('account.signIn') : '…'}</span>
          </a>
          {route !== 'start' && route !== 'export' && (gameFolder.supported && gameFolder.folder ? (
            <button
              className="primary"
              disabled={!snapshot}
              title={gameFolder.status?.kind === 'saved' ? t('export.saved', { file: gameFolder.status.file, time: gameFolder.status.at.toLocaleTimeString(locale) }) : undefined}
              onClick={() => snapshot && gameFolder.save(generateFilter(snapshot, config), config.filterName)}
            >
              <Icon name="download" />
              {gameFolder.status?.kind === 'saved' ? `✓ ${t('export.save')}` : t('export.save')}
            </button>
          ) : (
            <button className="primary" disabled={!snapshot} onClick={() => snapshot && downloadFilter(generateFilter(snapshot, config), config.filterName)}>
              <Icon name="download" />
              {t('top.download')}
            </button>
          ))}
        </header>

        <main>
          {market.error && (
            <p className="note note--error">
              {t('error.load', { error: market.error })} <button onClick={market.retry}>{t('action.retry')}</button>
            </p>
          )}
          {!snapshot && market.loading && <p className="note">{t('top.loading')}</p>}
          {snapshot && (!completeMarket(snapshot) || staleMarket(snapshot)) && (
            <p className="note note--error" role="status">
              {t('market.incomplete')} {snapshot.failed.map((id) => t(keyOf('section', id))).join(', ')}{' '}
              <button disabled={market.loading} onClick={market.retry}>{t('action.retry')}</button>
            </p>
          )}
          {upgrade && (
            <section className="panel">
              <details>
                <summary>{t('rules.upgrade')}</summary>
                <ul>
                  {upgrade.map((rule, i) => {
                    const before = config.baseRules[i]
                    if (rule === before) return null
                    const diff = (a: typeof rule, b: typeof rule) => a.bases.length
                      ? a.bases.filter((v) => !b.bases.includes(v)).map(name)
                      : a.classes.filter((v) => !b.classes.includes(v)).map((v) => t(keyOf('class', v)))
                    const removed = diff(before, rule)
                    return <li key={rule.id}>{rule.name} · + {diff(rule, before).join(', ')}{removed.length > 0 && ` · − ${removed.join(', ')}`}</li>
                  })}
                </ul>
              </details>
              <div className="actions">
                <button onClick={() => update((c) => ({ ...c, baseRules: upgrade, presetVersion: PRESET_VERSION }))}>{t('rules.apply')}</button>
                <button onClick={() => update((c) => ({ ...c, presetVersion: PRESET_VERSION }))}>{t('rules.keep')}</button>
              </div>
            </section>
          )}
          <Suspense fallback={<p className="note">{t('account.loading')}</p>}>
            {route === 'start' && <StartView config={config} update={update} snapshot={snapshot} gameFolder={gameFolder} />}
            {route === 'filters' && <FiltersView config={config} update={update} />}
            {route === 'shared' && <SharedView code={sharedCode()!} update={update} />}
            {route === 'catalog' && <CatalogView />}
            {route === 'waystones' && <WaystonesView config={config} update={update} />}
            {route === 'gold' && <GoldView config={config} update={update} />}
            {route === 'extras' && <ExtrasView config={config} update={update} />}
            {route === 'bases' && <BasesView config={config} update={update} snapshot={snapshot} />}
            {route === 'styles' && <StylesView config={config} update={update} snapshot={snapshot} />}
            {snapshot && route === 'export' && <ExportView snapshot={snapshot} config={config} update={update} gameFolder={gameFolder} />}
            {snapshot && route === 'preview' && <PreviewView snapshot={snapshot} config={config} />}
            {snapshot && section && <SectionView key={section.id} section={section} snapshot={snapshot} config={config} update={update} />}
          </Suspense>
        </main>
      </div>
    </div>
  )
}
