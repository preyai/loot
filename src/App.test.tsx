// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { App } from './App'
import { ratedBases } from './baseRating'
import { RatingsPanel } from './components/RatingsPanel'
import { PreviewView } from './components/PreviewView'
import { DEFAULT_CONFIG } from './defaults'
import { translator } from './i18n'
import { applyLevel, recombinatorRules, RULE_PRESETS } from './presets'
import type { Config, MarketSnapshot } from './types'

const KEY = 'loot-filter-editor:config'
// В jsdom нет прокрутки. Отслеживаем её вызов после перемещения предмета между тирами.
const scrollIntoView = vi.fn()
Element.prototype.scrollIntoView = scrollIntoView
const t = translator('en')
const leagues = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }]
const market = (league: string) => ({
  league, fetchedAt: new Date().toISOString(), rates: { exalted: 100, chaos: 10 }, failed: [],
  items: [{ name: 'Heavy Belt', section: 'uq-accessories', icon: '', divine: 36, uniques: [{ name: 'Headhunter', divine: 36 }] }],
})
const failed = () => Response.json({ error: 'Unavailable' }, { status: 502 })
const saved = (): Config => JSON.parse(localStorage.getItem(KEY)!)
const select = async (target: HTMLSelectElement, value: string) => {
  await act(async () => {
    target.value = value
    target.dispatchEvent(new Event('change', { bubbles: true }))
  })
}
const button = (selector: string) => document.querySelector<HTMLButtonElement>(selector)!
let root: Root
beforeEach(() => {
  scrollIntoView.mockClear()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  document.body.innerHTML = '<div id="root"></div>'
  root = createRoot(document.getElementById('root')!)
  localStorage.setItem(KEY, JSON.stringify({ language: 'en' }))
})

afterEach(async () => {
  await act(async () => root.unmount())
  localStorage.clear()
  history.replaceState(null, '', '/')
  vi.unstubAllGlobals()
})

it('повторяет загрузку лиг, ждёт цены и сохраняет правило шансинга при выборе Strict', async () => {
  let tries = 0
  let finish!: (response: Response) => void
  const pending = new Promise<Response>((resolve) => { finish = resolve })
  vi.stubGlobal('fetch', async (url: string) => {
    if (url === '/api/leagues') return ++tries === 1 ? failed() : Response.json(leagues)
    if (url === '/api/market?league=A') return pending
    return Response.json(null)
  })
  await act(async () => root.render(<App />))
  expect(button('.save-row .primary').disabled).toBe(true)
  await act(async () => button('.note--error button').click())
  expect(tries).toBe(2)
  expect(saved().league).toBe('A')
  const strict = button('.preset:last-child button')
  expect(strict.disabled).toBe(true)
  await act(async () => finish(Response.json(market('A'))))
  expect(strict.disabled).toBe(false)
  await act(async () => strict.click())
  expect(saved().level).toBe('strict')
  expect(saved().baseRules[0]).toMatchObject({ source: 'chancing', bases: ['Heavy Belt'] })
})

it('не даёт скачать старые цены после смены лиги и восстанавливает экспорт после повтора', async () => {
  let attempts = 0
  vi.stubGlobal('fetch', async (url: string) => {
    if (url === '/api/leagues') return Response.json(leagues)
    if (url === '/api/market?league=A') return Response.json(market('A'))
    if (url.startsWith('/api/market?league=B')) return ++attempts === 1 ? failed() : Response.json(market('B'))
    return Response.json(null)
  })
  await act(async () => root.render(<App />))
  const start = button('.save-row .primary')
  expect(start.disabled).toBe(false)
  await act(async () => {
    history.replaceState(null, '', '#/gold')
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  })
  const download = button('.topbar .primary')
  expect(download.disabled).toBe(false)
  await select(document.querySelector('.topbar select')!, 'B')
  expect(saved().league).toBe('B')
  expect(download.disabled).toBe(true)
  await act(async () => {
    history.replaceState(null, '', '#/start')
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  })
  expect(button('.save-row .primary').disabled).toBe(true)
  await act(async () => {
    history.replaceState(null, '', '#/export')
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  })
  expect(document.querySelector('.filter-text')).toBeNull()
  await act(async () => button('.note--error button').click())
  expect(button('.page-header .primary').disabled).toBe(false)
  expect(document.querySelector('.filter-text')?.textContent).toContain('# League: B')
})

it('позволяет добавить пропущенный шансинг к сохранённому пресету без замены других правил', async () => {
  const old = applyLevel({ ...DEFAULT_CONFIG, language: 'en' }, RULE_PRESETS[3], null, t)
  localStorage.setItem(KEY, JSON.stringify(old))
  vi.stubGlobal('fetch', async (url: string) => {
    if (url === '/api/leagues') return Response.json(leagues)
    if (url.includes('/api/market')) return Response.json(market('A'))
    return Response.json(null)
  })
  await act(async () => root.render(<App />))
  const original = saved().baseRules
  expect(document.querySelector('.chancing')?.textContent).toContain('Heavy Belt')
  expect(original.some((r) => r.source === 'chancing')).toBe(false)
  await act(async () => button('.chancing button').click())
  expect(saved().baseRules[0].source).toBe('chancing')
  expect(saved().baseRules.slice(1)).toEqual(original)
  expect(document.querySelector('.chancing')).toBeNull()
})

it('позволяет сравнить режимы и требует подтверждения замены текущих правил', async () => {
  vi.stubGlobal('fetch', async (url: string) => {
    if (url === '/api/leagues') return Response.json(leagues)
    if (url.includes('/api/market')) return Response.json(market('A'))
    return Response.json(null)
  })
  await act(async () => root.render(<App />))
  expect(document.querySelectorAll('button.primary')).toHaveLength(1)
  expect(document.querySelector('.comparison')).toBeNull()
  await act(async () => button('.compare').click())
  expect(document.querySelectorAll('.comparison')).toHaveLength(4)
  await act(async () => button('[data-level=balanced] button').click())
  const previous = saved()
  expect(previous.level).toBe('balanced')
  expect(button('[data-level=balanced] button').getAttribute('aria-pressed')).toBe('true')
  await act(async () => button('[data-level=strict] button').click())
  expect(button('.save-row .primary').disabled).toBe(true)
  await act(async () => button('.confirm-row button:last-child').click())
  expect(saved()).toEqual(previous)
  await act(async () => button('[data-level=strict] button').click())
  await act(async () => button('.confirm-row button').click())
  expect(saved().level).toBe('strict')
  expect(button('.save-row .primary').disabled).toBe(false)
})

it('раскрывает группу по ссылке и прокручивает к предмету после смены тира', async () => {
  vi.stubGlobal('fetch', async (url: string) => {
    if (url === '/api/leagues') return Response.json(leagues)
    if (url.includes('/api/market')) return Response.json(market('A'))
    return Response.json(null)
  })
  await act(async () => root.render(<App />))
  expect(document.querySelector('nav details[open]')).toBeNull()
  await act(async () => {
    history.replaceState(null, '', '#/uq-accessories')
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  })
  await act(async () => vi.dynamicImportSettled())
  expect(document.querySelector('nav details[open] [aria-current=page]')?.getAttribute('href')).toBe('#/uq-accessories')
  expect(document.querySelector('nav details:not([open]) a[href="#/currency"]')).toBeTruthy()
  const picker = document.querySelector<HTMLSelectElement>('.tier-picker select')!
  await select(picker, 'hide')
  expect(Object.values(saved().overrides)).toEqual(['hide'])
  await vi.waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(1))
  expect(scrollIntoView.mock.contexts[0]).toBe(document.querySelector('[data-tier=hide] .item'))
  await select(document.querySelector('.tier-picker select')!, '')
  expect(saved().overrides).toEqual({})
  await vi.waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(2))
  expect(scrollIntoView.mock.contexts[1]).toBe(document.querySelector('[data-tier=S] .item'))
})

it('предупреждает о неполных ценах, не даёт применить пресет без данных об униках', async () => {
  vi.stubGlobal('fetch', async (url: string) => {
    if (url === '/api/leagues') return Response.json(leagues)
    if (url.includes('/api/market')) return Response.json({ ...market('A'), failed: ['uq-other'] })
    return Response.json(null)
  })
  await act(async () => root.render(<App />))
  expect(document.querySelector('[role=status]')?.textContent).toContain(t('market.incomplete'))
  expect(button('.preset button').disabled).toBe(true)
})

it('не заменяет рабочий фильтр повреждённой конфигурацией по ссылке', async () => {
  history.replaceState(null, '', '#/shared/example')
  localStorage.setItem(KEY, JSON.stringify({ language: 'en', filterName: 'Mine' }))
  vi.stubGlobal('fetch', async (url: string) => {
    if (url === '/api/leagues') return Response.json(leagues)
    if (url.includes('/api/market')) return Response.json(market('A'))
    if (url === '/api/shared/example') return Response.json({ shareCode: 'example', config: { baseRules: {} } })
    return Response.json(null)
  })
  await act(async () => root.render(<App />))
  await act(async () => vi.dynamicImportSettled())
  expect(document.querySelector('main')?.textContent).toContain(t('config.invalid'))
  expect(saved().filterName).toBe('Mine')
})

it('показывает расчёт и добавляет только выбранные базы без обращения к сети', async () => {
  const add = vi.fn()
  const request = vi.fn()
  vi.stubGlobal('fetch', request)
  await act(async () => root.render(<RatingsPanel onAdd={add} />))
  const [category, grade] = document.querySelectorAll<HTMLSelectElement>('.ratings select')
  await select(category, 'Bows')
  await select(grade, 'A')
  const details = document.querySelector<HTMLDetailsElement>('.ratings details')!
  await act(async () => {
    details.open = true
    details.dispatchEvent(new Event('toggle'))
  })
  expect(details.querySelectorAll('tbody tr')).toHaveLength(ratedBases(['Bows'], 'A').length)
  expect(details.textContent).toContain('Cavalry Bow')
  expect(details.textContent).toContain('pDPS')
  await act(async () => button('.ratings button').click())
  expect(add).toHaveBeenCalledWith(expect.objectContaining({
    classes: ['Bows'], bases: expect.arrayContaining(['Fanatic Bow', 'Cavalry Bow']), minItemLevel: 82,
  }))
  expect(request).not.toHaveBeenCalled()
})

it('проверяет введённое свойство в предпросмотре и обновляет результат при снятии опознания', async () => {
  const snapshot: MarketSnapshot = { ...market('A'), items: [] }
  const config = { ...DEFAULT_CONFIG, baseRules: [{ ...recombinatorRules(t)[0], id: 'boots' }] }
  await act(async () => root.render(<PreviewView config={config} snapshot={snapshot} />))
  const toggle = (label: string) => [...document.querySelectorAll('label')].find((l) => l.textContent === label)!.querySelector('input')!
  await act(async () => toggle(t('preview.manual')).click())
  const boots = document.querySelector<HTMLOptionElement>('optgroup[label="Boots"] option')!
  await select(document.querySelector('.preview-controls select')!, boots.value)
  await act(async () => {
    const input = document.querySelector<HTMLInputElement>('.mods-field input')!
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, "Hellion's")
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(button('.preview-item').title).toContain('Bases / rule 1')
  await act(async () => toggle(t('preview.identified')).click())
  expect(button('.preview-item').title).not.toContain('Bases / rule 1')
})
