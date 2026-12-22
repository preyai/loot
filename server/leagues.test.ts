import { mkdtemp, rm } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'

const leagues = [{ id: 'temporary', name: 'Current' }, { id: 'permanent', name: 'Standard' }]
let dir: string
let market: typeof import('./market')
beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'loot-leagues-'))
  vi.stubEnv('DATA_DIR', dir)
  market = await import('./market')
})
afterAll(async () => {
  vi.unstubAllEnvs()
  await rm(dir, { recursive: true, force: true })
})

it('сохраняет порядок лиг и разделяет id экономики и имя лиги', () => {
  expect(market.parseLeagues(leagues)).toEqual(leagues)
})

it('отклоняет старый формат, неполные строки и дубликаты', () => {
  for (const invalid of [null, [], { economyLeagues: leagues }, [null], [leagues[0], { id: 'b' }],
    [{ id: ' ', name: 'A' }], [...leagues, { id: 'temporary', name: 'Other' }], [...leagues, { id: 'x', name: 'Standard' }]]) {
    expect(() => market.parseLeagues(invalid)).toThrow()
  }
})

it('перепроверяет ETag устаревшего списка и сохраняет последний корректный ответ при ошибке', async () => {
  const { writeData } = await import('./storage')
  await writeData('leagues-v2/all.json', { fetchedAt: new Date(0).toISOString(), etag: '"saved"', leagues })
  const request = vi.fn().mockResolvedValueOnce(Response.json([])).mockResolvedValueOnce(new Response(null, { status: 304 }))
  const now = vi.spyOn(Date, 'now').mockReturnValue(Date.now())
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.stubGlobal('fetch', request)
  try {
    expect(await market.getLeagues()).toEqual(leagues)
    await vi.waitFor(() => expect(warn).toHaveBeenCalledOnce())
    expect(await market.getLeagues()).toEqual(leagues)
    expect(request).toHaveBeenCalledOnce()
    now.mockReturnValue(Date.now() + 5 * 60_000)
    expect(await market.getLeagues()).toEqual(leagues)
    const { readData } = await import('./storage')
    await vi.waitFor(async () => {
      const data = await readData<{ fetchedAt: string }>('leagues-v2/all.json')
      expect(Date.parse(data!.fetchedAt)).toBeGreaterThan(0)
    })
    expect(request).toHaveBeenCalledTimes(2)
    expect(request).toHaveBeenLastCalledWith('https://poe.ninja/poe2/api/economy/leagues',
      expect.objectContaining({ headers: expect.objectContaining({ 'If-None-Match': '"saved"' }) }))
    expect(await market.getLeagues()).toEqual(leagues)
  } finally {
    now.mockRestore()
    warn.mockRestore()
    vi.unstubAllGlobals()
  }
})

it('не отправляет пользователей старого API на закрытый сервис билдов', async () => {
  const { handleApi } = await import('./api')
  const request = vi.fn()
  vi.stubGlobal('fetch', request)
  try {
    const req = { method: 'GET', url: '/api/popularity?league=Current', headers: {} } as IncomingMessage
    const res = { setHeader: vi.fn(), end: vi.fn() } as unknown as ServerResponse
    expect(await handleApi(req, res)).toBe(true)
    expect(res.statusCode).toBe(503)
    expect(request).not.toHaveBeenCalled()
  } finally {
    vi.unstubAllGlobals()
  }
})
