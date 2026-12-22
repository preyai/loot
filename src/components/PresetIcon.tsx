import type { PresetId } from '../presets'

// Разные силуэты помогают различать уровни и без цветовых подсказок.
const symbols = {
  leveling: (
    <>
      <path fill="currentColor" fillOpacity=".12" d="M10 31C8 14 29 4 43 4c-4 4-2 10-7 15l-7 1 4 2-6 7-8 1 3 2q-6 6-12-1Z" />
      <path d="M5 43Q16 24 35 11M15 29l1-8m5 1 6-1m-4-1 1-6M11 35l-1 5" />
    </>
  ),
  soft: (
    <>
      <path fill="currentColor" fillOpacity=".12" d="M5 11Q16 10 24 4q8 6 19 7-1 22-19 33Q6 33 5 11Z" />
      <path d="M24 10q5 4 13 5-2 15-13 22Q13 30 11 15q8-1 13-5Zm0 1v25" />
      <path fill="currentColor" fillOpacity=".45" stroke="none" d="M24 10q5 4 13 5-2 15-13 22Z" />
    </>
  ),
  balanced: (
    <>
      <path fill="currentColor" fillOpacity=".15" d="M13 29 34 8l9-3-3 9-21 21Zm14-8L13 7 5 5l2 8 14 14m6 0 8 8 6-6-8-8" />
      <path d="M8 25l15 15M25 40l15-15M12 33l-7 7 3 3 7-7m21-3 7 7-3 3-7-7M38 10 17 31m-7-21 13 13m7 7 2 2" />
      <path d="m5 25 4-2m16 20 2-4m-4 4-2-4m22-14-4-2" />
    </>
  ),
  strict: (
    <>
      <path fill="currentColor" fillOpacity=".12" d="M10 17 6 5l11 6 7-9 7 9 11-6-4 12q5 5 2 14l-7 4-2 7H17l-2-7-7-4q-3-9 2-14Z" />
      <path d="M10 17q14-5 28 0M21 42v-4m6 4v-4m-5-5 2-4 2 4M23 10h2" />
      <path fill="currentColor" d="m13 22 7 3q-1 5-5 3-3-1-2-6Zm22 0-7 3q1 5 5 3 3-1 2-6Z" />
    </>
  ),
}

export function PresetIcon({ id }: { id: PresetId }) {
  return (
    <svg className="preset-icon" width="40" height="40" viewBox="0 0 48 48" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      {symbols[id]}
    </svg>
  )
}
