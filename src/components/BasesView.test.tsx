// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { BASE_CLASSES, EMPTY_RULE } from '../bases'
import { DEFAULT_CONFIG } from '../defaults'
import { baseRuleBlock } from '../filter'
import { translator } from '../i18n'
import type { UpdateConfig } from '../store'
import type { BaseRule, Config } from '../types'
import { BasesView } from './BasesView'

const t = translator('en')
const find = <T extends HTMLElement = HTMLButtonElement>(selector: string) => document.querySelector<T>(selector)!
const click = async (selector: string) => act(() => find(selector).click())
const fill = async (selector: string, value: string) => act(() => {
  const input = find<HTMLInputElement>(selector)
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
})
const save = '.rule-editor footer .primary'
const items = '.scope-row input'
let root: Root
let config: Config
const render = () => root.render(<BasesView config={config} update={update} snapshot={null} />)
const update: UpdateConfig = (change) => {
  config = change(config)
  render()
}
const start = async (...baseRules: BaseRule[]) => {
  config = { ...DEFAULT_CONFIG, league: null, baseRules }
  await act(render)
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  // jsdom не открывает модальные окна и не прокручивает страницу.
  HTMLDialogElement.prototype.showModal = function () { this.open = true }
  HTMLDialogElement.prototype.close = function () { this.open = false }
  Element.prototype.scrollIntoView = vi.fn()
  document.body.innerHTML = '<div id="root"></div>'
  root = createRoot(find('#root'))
})

afterEach(async () => {
  await act(() => root.unmount())
  vi.unstubAllGlobals()
})

it('создаёт правило по названию конкретной базы, не включая весь класс при очистке', async () => {
  await start()
  await click('.create-rule')
  expect(find(save).disabled).toBe(true)
  await fill(items, 'heavy belt')
  await click('.base-card input')
  expect(find(save).disabled).toBe(false)
  await click('.base-card input')
  expect(find(save).disabled).toBe(true)
  expect(config.baseRules).toHaveLength(0)
  await click('.base-card input')
  await click(save)
  const [rule] = config.baseRules
  expect(rule).toMatchObject({ classes: ['Belts'], bases: ['Heavy Belt'], name: 'Show · Heavy Belt' })
  expect(baseRuleBlock(rule, 0, config.tiers)).toContain('BaseType == "Heavy Belt"')
  await click('.rule-edit')
  await click('.editor-meta .segments button:last-child')
  await click(save)
  expect(config.baseRules[0]).toMatchObject({ id: rule.id, name: 'Hide · Heavy Belt', action: 'hide' })
})

it('проверяет диапазон областей и сохраняет условия для целого класса только по команде', async () => {
  await start()
  await click('.create-rule')
  await fill(items, 'Bows')
  await click('.class-chips .chip')
  await click('.editor-nav button:nth-child(2)')
  await click('[data-rarity="Rare"]')
  await fill('.condition-grid input', '82')
  await fill('.condition-grid label:nth-child(5) input', '70')
  await fill('.condition-grid label:nth-child(6) input', '65')
  expect(find(save).disabled).toBe(true)
  expect(find('.editor-result').textContent).toContain(t('rules.invalidArea'))
  await fill('.condition-grid label:nth-child(6) input', '')
  await fill('.mods-field input', '"Merciless", Merciless, of the Sniper')
  expect(config.baseRules).toEqual([])
  await click(save)
  const [rule] = config.baseRules
  expect(rule).toMatchObject({ classes: ['Bows'], bases: [], rarities: ['Rare'], minItemLevel: 82,
    minAreaLevel: 70, maxAreaLevel: 0, mods: ['Merciless', 'of the Sniper'] })
  expect(baseRuleBlock(rule, 0, config.tiers)).toContain('Class == "Bows"')
})

it('отменяет правки и копирует правило трейда как независимое ручное правило', async () => {
  const original: BaseRule = { ...EMPTY_RULE, id: 'trade', name: 'Trade', classes: ['Boots'], source: 'trade' }
  const other: BaseRule = { ...EMPTY_RULE, id: 'other', name: 'Other', classes: ['Bows'] }
  await start(original, other)
  await fill('.rule-filter input', 'boots')
  expect(document.querySelectorAll('.rule')).toHaveLength(1)
  await click('.rule-summary')
  await fill('.rule-name', 'Discard')
  await click('.editor-nav button:last-child')
  await click('.style-options button:last-child')
  await click('.rule-editor footer button:nth-last-child(2)')
  expect(config.baseRules).toEqual([original, other])
  await click('.rule-copy')
  await fill('.rule-name', 'Mine')
  await click('.editor-nav button:nth-child(2)')
  await click('[data-rarity="Magic"]')
  await click(save)
  const [first, copy, last] = config.baseRules
  expect(first).toEqual(original)
  expect(last).toEqual(other)
  expect(copy).toMatchObject({ name: 'Mine', classes: ['Boots'], rarities: ['Magic'] })
  expect(copy.id).not.toBe(first.id)
  expect(copy.source).toBeUndefined()
})

it('открывает одиночный шаблон как черновик и позволяет отменить его по Esc', async () => {
  await start()
  await click('.rule-tools button:last-child')
  const template = [...document.querySelectorAll('button')].find((b) => b.textContent === t('template.jewellery'))!
  await act(() => template.click())
  expect(find<HTMLInputElement>('.rule-name').value).toBe(t('template.jewellery'))
  await act(() => { find('dialog').dispatchEvent(new Event('cancel', { cancelable: true })) })
  expect(document.querySelector('dialog')).toBeNull()
  expect(config.baseRules).toHaveLength(0)
})

it('показывает действие, конкретную базу, условия и состояние правила без редактора', async () => {
  await start({
    ...EMPTY_RULE, id: 'hide', name: 'Custom', action: 'hide', classes: ['Belts', 'Bows'],
    bases: ['Heavy Belt'], rarities: ['Rare'], minItemLevel: 82,
  })
  expect(find('.rule-action').textContent).toBe(t('rules.hides'))
  expect(find('.scope-names').textContent).toBe('Heavy Belt')
  expect(find('.rule-conditions').textContent).toBe('rare · item level 82+')
  expect(document.querySelector('button.rule-scope')).toBeNull()
  await click('.rule > header > input')
  expect(find('.rule--off .badge').textContent).toBe(t('rules.off'))
  expect(document.querySelector('dialog')).toBeNull()
})

const bows = BASE_CLASSES.find((c) => c.name === 'Bows')!.bases.map((b) => b.name)

it('раскрывает весь класс в списке и сохраняет переход в редактор по названию', async () => {
  const rule = { ...EMPTY_RULE, id: 'all', name: 'Custom', classes: ['Bows'] }
  await start(rule)
  expect(find('.rule-action').textContent).toBe(t('rules.shows'))
  expect(find('.scope-label').textContent).toBe(`All bases (${bows.length})`)
  expect(find('.scope-names').textContent).toBe('Bows')
  await fill('.rule-filter input', bows[3])
  expect(find('.scope-names mark').textContent).toBe(bows[3])
  await click('button.rule-scope')
  expect(find('.rule-scope').getAttribute('aria-expanded')).toBe('true')
  expect(document.querySelectorAll('.scope-list li')).toHaveLength(bows.length)
  expect(find('.scope-list li:first-child mark').textContent).toBe(bows[3])
  expect(document.querySelector('dialog')).toBeNull()
  await click('button.rule-scope')
  expect(document.querySelector('.scope-list')).toBeNull()
  expect(config.baseRules).toEqual([rule])
  await click('.rule-summary')
  expect(find<HTMLInputElement>('.rule-name').value).toBe(rule.name)
})

it('показывает примеры из разных групп, а при поиске выводит найденную базу первой', async () => {
  const boots = BASE_CLASSES.find((c) => c.name === 'Boots')!.bases[0].name
  const bases = [...bows.slice(0, 4), boots, 'Heavy Belt']
  await start({ ...EMPTY_RULE, id: 'some', name: 'Custom', classes: ['Bows', 'Boots', 'Belts'], bases: [...bases] })
  expect(find('.scope-names').textContent).toContain(boots)
  expect(find('.scope-names').textContent).toContain('Heavy Belt')
  expect(find('.scope-extra').textContent?.trim()).toBe('+3')
  await fill('.rule-filter input', bows[3])
  expect(find('.scope-names mark').textContent).toBe(bows[3])
  await click('button.rule-scope')
  expect(document.querySelectorAll('.scope-list h4')).toHaveLength(3)
  const displayed = [...document.querySelectorAll('.scope-list li')].map((li) => li.textContent)
  expect(displayed[0]).toBe(bows[3])
  expect(displayed.sort()).toEqual([...bases].sort())
  expect(config.baseRules[0].bases).toEqual(bases)
  expect(document.querySelector('dialog')).toBeNull()
})

it('учитывает выбранный класс при поиске по базе и сохраняет исходные номера', async () => {
  await start(
    { ...EMPTY_RULE, id: 'one', name: 'Custom', classes: ['Bows', 'Belts'], bases: ['Heavy Belt'] },
    { ...EMPTY_RULE, id: 'two', name: 'Other', classes: ['Bows', 'Belts'] },
  )
  const select = find<HTMLSelectElement>('.rule-filter select')
  await act(() => {
    select.value = 'Bows'
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })
  expect(document.querySelectorAll('.rule')).toHaveLength(1)
  expect(find('.rule > header > .count').textContent).toBe('№ 2')
  await fill('.rule-filter input', 'Heavy Belt')
  expect(document.querySelectorAll('.rule')).toHaveLength(0)
  await fill('.rule-filter input', bows[0])
  expect(find('.scope-names mark').textContent).toBe(bows[0])
})
