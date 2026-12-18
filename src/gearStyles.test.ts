import { describe, expect, it } from 'vitest'
import { RULE_TEMPLATES } from './bases'
import { GEAR_STYLES } from './gearStyles'
import type { Rgba } from './types'

function luminance({ r, g, b }: Rgba) {
  return [r, g, b].map((c) => c / 255)
    .map((c) => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0)
}

describe('default base rule palette', () => {
  it('keeps loot text legible on its opaque background', () => {
    for (const [name, style] of Object.entries(GEAR_STYLES)) {
      if (!style.text || !style.background || style.background.a !== 255) continue
      const a = luminance(style.text)
      const b = luminance(style.background)
      expect((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), name).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('gives the top-base template its own style without changing what it matches', () => {
    const rule = RULE_TEMPLATES.find((template) => template.title === 'template.top')!.make((key) => key)
    expect(rule).toMatchObject({
      action: 'show', minItemLevel: 82, rarities: ['Normal', 'Magic'], style: GEAR_STYLES.topBases,
    })
    expect(rule.bases).toContain('Khanda')
    expect(rule.style?.sound).toBeNull()
  })
})

