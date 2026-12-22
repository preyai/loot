import { expect, it } from 'vitest'
import { craftStats } from './base-stats.mjs'

it('вычисляет физический урон в секунду по времени атаки в миллисекундах', () => {
  const properties = { physical_damage_min: 60, physical_damage_max: 100, attack_time: 600 }
  expect(craftStats({ properties, implicits: ['WeaponImplicit'] })).toEqual({ pdps: 133.3, implicit: true })
})

it('берёт середину диапазона каждой защиты и пропускает подсказки умений', () => {
  const properties = { energy_shield: { min: 45, max: 50 }, ward: { min: 40, max: 40 }, armour: { min: 10, max: 30 } }
  expect(craftStats({ properties, implicits: ['ShieldImplicitDisplay'] })).toEqual({ energyShield: 47.5, ward: 40, armour: 20 })
})

it('пропускает неполные и некорректные данные', () => {
  expect(craftStats({})).toBeUndefined()
  expect(craftStats({ properties: {
    attack_time: 0, physical_damage_min: 1, physical_damage_max: 5, evasion: { max: 7 }, armour: { min: 50, max: 42 },
  } })).toBeUndefined()
})
