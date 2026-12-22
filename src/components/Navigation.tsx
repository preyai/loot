import { useEffect, useRef } from 'react'
import { keyOf, translateOr } from '../i18n'
import { useI18n } from '../i18n-react'
import { SECTIONS } from '../sections'
import type { Config } from '../types'
import { CommunityLink } from './Community'
import { Icon, type IconName } from './Icon'

interface Props {
  route: string
  config: Config
  counts: Map<string, number>
  activeName?: string
  close?: () => void
}

export function Navigation({ route, config, counts, activeName, close }: Props) {
  const { t } = useI18n()
  const link = (id: IconName, count?: string | number, off = false) => (
    <a href={`#/${id}`} aria-current={route === id ? 'page' : undefined} className={off ? 'off' : undefined} onClick={close}>
      <Icon name={id} />
      {t(keyOf('nav', id))}
      {!!count && <span className="count" title={String(count)}>{count}</span>}
    </a>
  )
  const group = (id: 'market' | 'uniques') => {
    const sections = SECTIONS.filter((s) => !!s.unique === (id === 'uniques'))
    return (
      <details open={sections.some((s) => s.id === route)}>
        <summary><Icon name={id} />{t(keyOf('nav', id))}<Icon name="down" size={15} /></summary>
        {sections.map((s) => (
          <a key={s.id} href={`#/${s.id}`} onClick={close} aria-current={route === s.id ? 'page' : undefined}
            className={config.disabledSections.includes(s.id) ? 'off' : undefined}>
            {translateOr(t, 'sectionShort', s.id, t(keyOf('section', s.id)))}
            <span className="count">{counts.get(s.id) ?? '—'}</span>
          </a>
        ))}
      </details>
    )
  }
  return (
    <aside className="sidebar">
      <div className="brand-row">
        <a className="brand" href="#/start" onClick={close}>
          <svg width="32" height="32" viewBox="0 0 32 32" fill="currentColor" aria-hidden="true">
            <path d="M1 4h30l-5.5 6h-19zM7 13h18l-5 5h-8zm6 8h6l-6 8z" />
          </svg>
          {t('app.brand')}
        </a>
        {close && <button className="menu-toggle" onClick={close} aria-label={t('filters.cancel')}><Icon name="close" /></button>}
      </div>
      <nav aria-label={t('nav.menu')}>
        {link('start')}
        {link('filters', activeName)}
        {link('catalog')}
        <div className="nav-group">{t('nav.filter')}</div>
        {link('styles')}
        {link('bases', config.baseRules.filter((r) => r.enabled).length)}
        {group('market')}
        {group('uniques')}
        {link('waystones', undefined, !config.waystones.enabled)}
        {link('gold', undefined, !config.gold.enabled)}
        {link('extras')}
        <div className="nav-group">{t('nav.tools')}</div>
        {link('preview')}
        {link('export')}
      </nav>
      <footer>
        <CommunityLink className="community-link--sidebar" />
        <p className="disclaimer">{t('app.disclaimer')}</p>
      </footer>
    </aside>
  )
}

export function MobileNavigation(props: Props & { close: () => void }) {
  const { t } = useI18n()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    const wide = window.matchMedia('(min-width: 961px)')
    const resize = () => { if (wide.matches) dialog.close() }
    wide.addEventListener('change', resize)
    return () => wide.removeEventListener('change', resize)
  }, [])
  return (
    <dialog ref={ref} className="drawer" aria-label={t('nav.menu')} onClose={props.close}
      onClick={(event) => { if (event.target === event.currentTarget) props.close() }}>
      <Navigation {...props} />
    </dialog>
  )
}
