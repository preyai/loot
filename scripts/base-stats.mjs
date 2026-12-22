const validRange = (min, max) => Number.isFinite(min) && Number.isFinite(max) && min >= 0 && max > 0 && max >= min

/** Только свойства самой базы из RePoE. Случайные моды, качество и цены сюда не входят. */
export function craftStats(item) {
  const props = item.properties ?? {}
  const stats = {}
  if (Number.isFinite(props.attack_time) && props.attack_time > 0 && validRange(props.physical_damage_min, props.physical_damage_max)) {
    // Интервал между атаками — в миллисекундах.
    const average = (props.physical_damage_min + props.physical_damage_max) / 2
    stats.pdps = Math.round(average * 10000 / props.attack_time) / 10
  }
  for (const [key, field] of [['armour', 'armour'], ['evasion', 'evasion'], ['energy_shield', 'energyShield'], ['ward', 'ward']]) {
    const range = props[key]
    if (validRange(range?.min, range?.max)) stats[field] = (range.min + range.max) / 2
  }
  // Display-моды поясняют штатное умение класса (например, поднятие щита).
  if (item.implicits?.some((id) => !id.includes('ImplicitDisplay'))) stats.implicit = true
  return Object.keys(stats).length ? stats : undefined
}
