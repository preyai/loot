import { useEffect, useState } from 'react'
import { api, applySaved, discordUrl, type CatalogEntry, setActive, shareUrl, snapshotOf, useAccount, useActiveFilter, type FilterSummary } from '../account'
import { validConfig } from '../configValidation'
import { useI18n } from '../i18n-react'
import type { UpdateConfig } from '../store'
import type { Config } from '../types'
import { FilterCard, StatsLine } from './CatalogView'

/** Есть ли на сервере вход через Discord (заданы ли ключи приложения). */
function useProviders() {
  const [providers, setProviders] = useState({ discord: false })
  useEffect(() => {
    api.providers().then(setProviders, () => undefined)
  }, [])
  return providers
}

const AUTH_RESULTS = ['ok', 'denied', 'failed', 'limit', 'unavailable'] as const
type AuthResult = (typeof AUTH_RESULTS)[number]

/** Чем закончился вход через Discord: сервер возвращает на #/filters?auth=<итог>. Итог показываем один раз. */
function useAuthResult(): AuthResult | null {
  const [result] = useState(() => {
    const value = new URLSearchParams(location.hash.split('?')[1] ?? '').get('auth')
    return AUTH_RESULTS.find((r) => r === value) ?? null
  })
  useEffect(() => {
    if (result) history.replaceState(null, '', '#/filters')
  }, [result])
  return result
}

interface Props {
  config: Config
  update: UpdateConfig
}

/** Вход — только через Discord: учётная запись на сайте создаётся при первом входе. */
function SignIn({ discord }: { discord: boolean }) {
  const { t } = useI18n()
  return (
    <section className="panel account-form">
      <h2>{t('account.signIn')}</h2>
      <p className="note">{t('account.intro')}</p>
      {discord ? (
        <a className="button discord-button" href={discordUrl}>
          {t('account.discord')}
        </a>
      ) : (
        <p className="note">{t('account.auth.unavailable')}</p>
      )}
    </section>
  )
}

export function FiltersView({ config, update }: Props) {
  const { t, locale } = useI18n()
  const { me, logout } = useAccount()
  const providers = useProviders()
  const authResult = useAuthResult()
  const { active, dirty } = useActiveFilter(config)
  const [filters, setFilters] = useState<FilterSummary[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState<string | null>(null)
  // Окна prompt/confirm во встроенных браузерах (например, в VS Code) не работают — всё спрашиваем на странице.
  const [newName, setNewName] = useState<string | null>(null)
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null)
  const [confirming, setConfirming] = useState<{ id: string; action: 'open' | 'delete' | 'subscription' } | null>(null)
  // Публикация: форма описания открыта для этого фильтра.
  const [publishing, setPublishing] = useState<{ id: string; description: string } | null>(null)
  const [subs, setSubs] = useState<CatalogEntry[] | null>(null)

  const refresh = () =>
    Promise.all([api.list().then(setFilters), api.subscriptions().then(setSubs)]).catch((e: Error) => setError(e.message))
  useEffect(() => {
    if (me) void refresh()
  }, [me])

  // Любое действие с сервером: ошибка — в строку над списком, а не молча.
  const run = async (action: () => Promise<unknown>) => {
    setError(null)
    try {
      await action()
      await refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const when = (iso: string) => new Date(iso).toLocaleString(locale)

  const open = (id: string) =>
    run(async () => {
      setConfirming(null)
      const saved = await api.get(id)
      if (!validConfig(saved.config)) throw new Error(t('config.invalid'))
      const next = applySaved(config, saved.config)
      update(() => next)
      setActive({ id: saved.id, name: saved.name, saved: snapshotOf(next) })
    })

  const remove = (id: string) =>
    run(async () => {
      setConfirming(null)
      await api.remove(id)
      if (active?.id === id) setActive(null)
    })

  const saveAs = (name: string) =>
    run(async () => {
      const saved = await api.create(name, config)
      setActive({ id: saved.id, name: saved.name, saved: snapshotOf(config) })
      setNewName(null)
    })

  const publish = (id: string, description: string) =>
    run(async () => {
      await api.publish(id, description)
      setPublishing(null)
    })

  /** Подписка открывается всегда в последней версии автора; связи с «Сохранить» у неё нет. */
  const openSubscription = (entry: CatalogEntry) =>
    run(async () => {
      setConfirming(null)
      const shared = await api.shared(entry.shareCode!)
      if (!validConfig(shared.config)) throw new Error(t('config.invalid'))
      update((c) => applySaved(c, shared.config))
      setActive(null)
    })

  const rename = (id: string, name: string) =>
    run(async () => {
      const saved = await api.update(id, { name })
      if (active?.id === saved.id) setActive({ ...active, name: saved.name })
      setRenaming(null)
    })

  if (me === undefined) return <p className="note">{t('account.loading')}</p>

  return (
    <div>
      <header className="page-header">
        <h1>{t('nav.filters')}</h1>
        {me && (
          <div className="actions">
            <span>{t('account.signedAs', { login: me.login })}</span>
            {/* Имя в Discord могли сменить — показываем, под каким Discord вошли. */}
            {me.discord && me.discord !== me.login && <span className="count">{t('account.discordAs', { name: me.discord })}</span>}
            <button onClick={() => void logout()}>{t('account.signOut')}</button>
          </div>
        )}
      </header>
      {authResult && authResult !== 'ok' && (
        <p className="note note--error">
          {t(`account.auth.${authResult}` as 'account.auth.failed')}
        </p>
      )}

      {!me ? (
        <SignIn discord={providers.discord} />
      ) : (
        <>
          <section className="panel">
            <h2>{t('filters.current')}</h2>
            <p>
              {active ? <strong>{active.name}</strong> : <span className="count">{t('filters.unsaved')}</span>}
              {active && dirty && <span className="count"> · {t('filters.changed')}</span>}
            </p>
            <div className="actions">
              {active && newName === null && (
                <button
                  className="primary"
                  disabled={!dirty}
                  onClick={() =>
                    run(async () => {
                      const saved = await api.update(active.id, { config })
                      setActive({ id: saved.id, name: saved.name, saved: snapshotOf(config) })
                    })
                  }
                >
                  {t('filters.save')}
                </button>
              )}
              {newName === null && (
                <button className={active ? undefined : 'primary'} onClick={() => setNewName(active?.name ?? config.filterName)}>
                  {t('filters.saveAs')}
                </button>
              )}
            </div>
            {newName !== null && (
              <form
                className="name-form"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (newName.trim()) void saveAs(newName.trim())
                }}
              >
                <label className="check">
                  {t('filters.namePrompt')}
                  <input autoFocus value={newName} maxLength={60} onChange={(e) => setNewName(e.target.value)} />
                </label>
                <button className="primary" type="submit" disabled={!newName.trim()}>
                  {t('filters.save')}
                </button>
                <button type="button" onClick={() => setNewName(null)}>
                  {t('filters.cancel')}
                </button>
              </form>
            )}
            {error && <p className="note note--error">{t('account.error', { error })}</p>}
          </section>

          <section className="panel">
            <h2>{t('filters.list')}</h2>
            {filters?.length === 0 && <p className="note">{t('filters.empty')}</p>}
            <ul className="saved-filters">
              {filters?.map((filter) => (
                <li key={filter.id} className={active?.id === filter.id ? 'active' : undefined}>
                  <div className="saved-filter-head">
                    {renaming?.id === filter.id ? (
                      <form
                        className="name-form"
                        onSubmit={(e) => {
                          e.preventDefault()
                          const name = renaming.name.trim()
                          if (!name || name === filter.name) setRenaming(null)
                          else void rename(filter.id, name)
                        }}
                      >
                        <input
                          autoFocus
                          value={renaming.name}
                          maxLength={60}
                          onChange={(e) => setRenaming({ id: filter.id, name: e.target.value })}
                        />
                        <button className="primary" type="submit">
                          {t('filters.save')}
                        </button>
                        <button type="button" onClick={() => setRenaming(null)}>
                          {t('filters.cancel')}
                        </button>
                      </form>
                    ) : (
                      <strong>{filter.name}</strong>
                    )}
                    {active?.id === filter.id && <span className="badge">{t('filters.active')}</span>}
                    {filter.isPublic && <span className="badge badge--public">{t('filters.public')}</span>}
                    <span className="count">{t('filters.updated', { time: when(filter.updatedAt) })}</span>
                  </div>
                  {confirming?.id === filter.id ? (
                    <div className="actions confirm-row">
                      <span>
                        {confirming.action === 'open'
                          ? t('filters.openConfirm', { name: filter.name })
                          : t('filters.deleteConfirm', { name: filter.name })}
                      </span>
                      <button
                        className={confirming.action === 'delete' ? 'danger' : 'primary'}
                        onClick={() => (confirming.action === 'open' ? open(filter.id) : remove(filter.id))}
                      >
                        {t('filters.yes')}
                      </button>
                      <button onClick={() => setConfirming(null)}>{t('filters.cancel')}</button>
                    </div>
                  ) : (
                    <div className="actions">
                      <button
                        onClick={() =>
                          // Несохранённые изменения пропадут — сначала спросить.
                          active && dirty ? setConfirming({ id: filter.id, action: 'open' }) : void open(filter.id)
                        }
                      >
                        {t('filters.open')}
                      </button>
                      <button onClick={() => setRenaming({ id: filter.id, name: filter.name })}>{t('filters.rename')}</button>
                      {filter.shareCode ? (
                        <button onClick={() => run(() => api.unshare(filter.id))}>{t('filters.unshare')}</button>
                      ) : (
                        <button onClick={() => run(() => api.share(filter.id))}>{t('filters.share')}</button>
                      )}
                      <button onClick={() => setPublishing({ id: filter.id, description: filter.description })}>
                        {filter.isPublic ? t('filters.editDescription') : t('filters.publish')}
                      </button>
                      {filter.isPublic && <button onClick={() => run(() => api.unpublish(filter.id))}>{t('filters.unpublish')}</button>}
                      <button className="danger" onClick={() => setConfirming({ id: filter.id, action: 'delete' })}>
                        {t('filters.delete')}
                      </button>
                    </div>
                  )}
                  {filter.isPublic && filter.stats && <StatsLine stats={filter.stats} />}
                  {publishing?.id === filter.id && (
                    <form
                      className="publish-form"
                      onSubmit={(e) => {
                        e.preventDefault()
                        void publish(filter.id, publishing.description)
                      }}
                    >
                      <label>
                        {t('filters.description')}
                        <textarea
                          autoFocus
                          maxLength={300}
                          rows={2}
                          value={publishing.description}
                          onChange={(e) => setPublishing({ id: filter.id, description: e.target.value })}
                        />
                      </label>
                      <p className="note">{t('filters.publishNote')}</p>
                      <div className="actions">
                        <button className="primary" type="submit">
                          {filter.isPublic ? t('filters.save') : t('filters.publish')}
                        </button>
                        <button type="button" onClick={() => setPublishing(null)}>
                          {t('filters.cancel')}
                        </button>
                      </div>
                    </form>
                  )}
                  {filter.shareCode && (
                    <div className="share-link">
                      <span className="count">{t('filters.link')}</span>
                      <input readOnly value={shareUrl(filter.shareCode)} onFocus={(e) => e.currentTarget.select()} />
                      <button
                        onClick={async () => {
                          await navigator.clipboard.writeText(shareUrl(filter.shareCode!))
                          setCopied(filter.id)
                          setTimeout(() => setCopied(null), 2000)
                        }}
                      >
                        {copied === filter.id ? t('export.copied') : t('export.copy')}
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>

          <section className="panel">
            <h2>{t('subs.title')}</h2>
            <p className="note">{t('subs.note')}</p>
            {subs?.length === 0 && (
              <p className="note">
                {t('subs.empty')} <a href="#/catalog">{t('nav.catalog')}</a>
              </p>
            )}
            <ul className="catalog">
              {subs?.map((entry) => (
                <FilterCard key={entry.id} entry={entry} onChanged={() => void refresh()}>
                  {confirming?.id === entry.id && confirming.action === 'subscription' ? (
                    <span className="confirm-row">
                      <span>{t('filters.openConfirm', { name: entry.name })}</span>
                      <button className="primary" onClick={() => openSubscription(entry)}>
                        {t('filters.yes')}
                      </button>
                      <button onClick={() => setConfirming(null)}>{t('filters.cancel')}</button>
                    </span>
                  ) : (
                    <button
                      className="primary"
                      onClick={() => (active && dirty ? setConfirming({ id: entry.id, action: 'subscription' }) : void openSubscription(entry))}
                    >
                      {t('filters.open')}
                    </button>
                  )}
                </FilterCard>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  )
}
