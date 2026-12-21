import { BASE_POPULARITY_ENABLED } from './popularityAvailability'
import { useEffect, useState } from 'react'
import { migrateBaseRule } from './bases'
import { markLegacyChancing } from './chancing'
import { validConfig } from './configValidation'
import { DEFAULT_CONFIG } from './defaults'
import { migrateMarketPreferences } from './marketItems'
import { completeMarket, MARKET_RETRY, MARKET_TTL, staleMarket } from './marketHealth'
import { detectLanguage, LANGUAGES } from './i18n'
import type { BasePopularity, Config, ExceptionalScan, League, MarketSnapshot, Threshold, ThresholdTier } from './types'

const CONFIG_KEY = 'loot-filter-editor:config'

/** Настройки для первого запуска: язык — по языку браузера. */
const freshConfig = (): Config => ({ ...DEFAULT_CONFIG, language: detectLanguage() })

/**
 * Настройки из сохранённых (в браузере, на сервере или по ссылке): поля, добавленные в новых версиях,
 * берутся из значений по умолчанию.
 */
export function normalizeConfig(stored: Partial<Config>): Config {
  if (!validConfig(stored)) throw new Error('Invalid filter configuration')
  return {
    ...DEFAULT_CONFIG,
    ...stored,
    language: LANGUAGES.find((lang) => lang === stored.language) ?? detectLanguage(),
    thresholds: thresholdsOf(stored),
    tiers: { ...DEFAULT_CONFIG.tiers, ...stored.tiers },
    visibility: { ...DEFAULT_CONFIG.visibility, ...stored.visibility },
    gear: { ...DEFAULT_CONFIG.gear, ...stored.gear },
    waystones: {
      ...DEFAULT_CONFIG.waystones,
      ...stored.waystones,
      styles: { ...DEFAULT_CONFIG.waystones.styles, ...stored.waystones?.styles },
    },
    gold: {
      ...DEFAULT_CONFIG.gold,
      ...stored.gold,
      sizes: { ...DEFAULT_CONFIG.gold.sizes, ...stored.gold?.sizes },
      styles: { ...DEFAULT_CONFIG.gold.styles, ...stored.gold?.styles },
    },
    ...migrateMarketPreferences(stored),
    sectionThresholds: { ...stored.sectionThresholds },
    baseRules: (stored.baseRules ?? []).map((r) => {
      const rule = migrateBaseRule(r)
      return stored.configVersion ? rule : markLegacyChancing(rule)
    }),
  }
}

/** Границы тиров: раньше это были числа в основной валюте — переводим в границы со своей валютой. */
function thresholdsOf(stored: Partial<Config>): Config['thresholds'] {
  const result = { ...DEFAULT_CONFIG.thresholds }
  for (const [tier, value] of Object.entries(stored.thresholds ?? {}) as [ThresholdTier, Threshold | number][]) {
    if (!(tier in result)) continue
    result[tier] = typeof value === 'number' ? { value, currency: stored.currency ?? 'exalted' } : value
  }
  return result
}

function loadConfig(): Config {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(CONFIG_KEY)
    const stored = JSON.parse(raw ?? 'null') as Partial<Config> | null
    return stored ? normalizeConfig(stored) : freshConfig()
  } catch {
    // Сохраняем исходную запись для восстановления, даже если её формат новее текущего.
    if (raw) {
      try {
        localStorage.setItem(CONFIG_KEY + ':backup', raw)
      } catch {
        // Недоступное или переполненное хранилище.
      }
    }
    return freshConfig()
  }
}

export type UpdateConfig = (change: (config: Config) => Config) => void

export function useConfig(): [Config, UpdateConfig] {
  const [config, setConfig] = useState(loadConfig)
  useEffect(() => {
    try {
      localStorage.setItem(CONFIG_KEY, JSON.stringify(config))
    } catch {
      // Хранилище недоступно — настройки проживут до закрытия вкладки.
    }
  }, [config])
  return [config, setConfig]
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, init)
  const body = (await res.json()) as T | { error: string }
  if (!res.ok) throw new Error((body as { error: string }).error ?? `Ошибка ${res.status}`)
  return body as T
}

export interface Popularity {
  data: BasePopularity | null
  loading: boolean
  error: string | null
}

export function usePopularity(league: string | null): Popularity {
  const [state, setState] = useState<Popularity>({ data: null, loading: false, error: null })
  useEffect(() => {
    if (!BASE_POPULARITY_ENABLED || !league) return
    let stale = false
    setState({ data: null, loading: true, error: null })
    api<BasePopularity>(`/api/popularity?league=${encodeURIComponent(league)}`)
      .then((data) => !stale && setState({ data, loading: false, error: null }))
      .catch((e: Error) => !stale && setState({ data: null, loading: false, error: e.message }))
    return () => {
      stale = true
    }
  }, [league])
  return state.data && state.data.league !== league ? { data: null, loading: true, error: null } : state
}

/** Последний сохранённый на сервере опрос трейда для лиги; null — опроса ещё не было. */
export function useExceptionalScan(league: string | null) {
  const [state, setState] = useState<{ scan: ExceptionalScan | null; loading: boolean }>({ scan: null, loading: false })
  useEffect(() => {
    if (!league) return
    let stale = false
    setState({ scan: null, loading: true })
    api<ExceptionalScan | null>(`/api/exceptional?league=${encodeURIComponent(league)}`).then(
      (scan) => !stale && setState({ scan, loading: false }),
      () => !stale && setState({ scan: null, loading: false }),
    )
    return () => {
      stale = true
    }
  }, [league])
  return state.scan && state.scan.league !== league ? { scan: null, loading: true } : state
}

export interface Market {
  leagues: League[]
  snapshot: MarketSnapshot | null
  loading: boolean
  error: string | null
  /** Повторить загрузку после ошибки. */
  retry: () => void
}

export function availableLeague(league: string | null, leagues: League[]): string | null {
  return leagues.some(({ name }) => name === league) ? league : leagues[0]?.name ?? null
}

export function useMarket(league: string | null, onDefaultLeague: (name: string) => void): Market {
  const [leagues, setLeagues] = useState<League[]>([])
  const [snapshot, setSnapshot] = useState<MarketSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [leagueAttempt, setLeagueAttempt] = useState(0)

  // При сбое списка лиг повторяем именно этот запрос, даже если лига ещё не выбрана.
  useEffect(() => {
    let stale = false
    setLoading(true)
    setError(null)
    api<League[]>('/api/leagues')
      .then((list) => {
        if (stale) return
        if (!list.length) throw new Error('No leagues available')
        setLeagues(list)
        const selected = availableLeague(league, list)
        if (selected && selected !== league) onDefaultLeague(selected)
      })
      .catch((e: Error) => {
        if (stale) return
        setError(e.message)
        setLoading(false)
      })
    return () => { stale = true }
  }, [leagueAttempt])

  useEffect(() => {
    if (!league || !leagues.some(({ name }) => name === league)) return
    // Ответ на устаревший запрос (лигу успели сменить) не должен перетереть свежий.
    let stale = false
    setLoading(true)
    setError(null)
    const wait = attempt > 0 ? '&wait=1' : ''
    api<MarketSnapshot>(`/api/market?league=${encodeURIComponent(league)}${wait}`)
      .then((s) => {
        if (stale) return
        if (s.league !== league) throw new Error('Unexpected market league')
        setSnapshot(s)
      })
      .catch((e: Error) => !stale && setError(e.message))
      .finally(() => !stale && setLoading(false))
    return () => {
      stale = true
    }
  }, [league, attempt, leagues])

  // Открытая вкладка тоже должна получить исправленные цены после восстановления источника.
  useEffect(() => {
    if (!snapshot || snapshot.league !== league || loading) return
    const delay = error || !completeMarket(snapshot) || staleMarket(snapshot)
      ? MARKET_RETRY
      : Date.parse(snapshot.fetchedAt) + MARKET_TTL - Date.now() + 1
    const timer = setTimeout(() => setAttempt((n) => n + 1), delay)
    return () => clearTimeout(timer)
  }, [snapshot, league, loading, error])

  return {
    leagues,
    // Проверяем при рендере: до запуска эффекта старый снимок уже нельзя экспортировать.
    snapshot: snapshot?.league === league ? snapshot : null,
    loading,
    error,
    retry: () => leagues.length ? setAttempt((n) => n + 1) : setLeagueAttempt((n) => n + 1),
  }
}
