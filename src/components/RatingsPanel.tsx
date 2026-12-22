import { useMemo, useState } from 'react'
import { BASE_RATINGS, craftingRule, DEFENCES, GRADES, MIN_SCORE, ratedBases, type Grade } from '../baseRating'
import { BASE_BY_NAME, GEAR_CLASSES, type BaseInfo } from '../bases'
import { keyOf, type T } from '../i18n'
import { useI18n } from '../i18n-react'
import type { BaseRule } from '../types'

const defences = { armour: 'defence.a', evasion: 'defence.e', energyShield: 'defence.s', ward: 'rating.ward' } as const

function properties(base: BaseInfo, t: T) {
  const stats = base.stats
  if (stats?.pdps) return `${stats.pdps} pDPS`
  return DEFENCES.filter((k) => stats?.[k]).map((k) => `${stats![k]} ${t(defences[k])}`).join(' · ') || t('rating.limited')
}

export function RatingBadge({ base }: { base: BaseInfo }) {
  const { t } = useI18n()
  const rating = BASE_RATINGS.get(base.name)
  if (!rating) return null
  const { grade, score, implicitPoints } = rating
  const label = [t('rating.title'), properties(base, t), implicitPoints && t('rating.implicit')].filter(Boolean).join(' · ')
  return (
    <span className="rating-badge" data-grade={grade} title={label}>
      <strong>{grade}</strong> {score}/100
    </span>
  )
}

export function GradeSelect({ grade, onChange }: { grade: Grade; onChange: (grade: Grade) => void }) {
  const { t } = useI18n()
  return (
    <label className="check">
      {t('rating.min')}
      <select value={grade} onChange={(e) => onChange(e.target.value as Grade)}>
        {GRADES.map((g) => <option key={g} value={g}>{g} · ≥ {MIN_SCORE[g]}</option>)}
      </select>
    </label>
  )
}

export function RatingsPanel({ onAdd }: { onAdd: (rule: Omit<BaseRule, 'id'>) => void }) {
  const { t, name } = useI18n()
  const [grade, setGrade] = useState<Grade>('S')
  const [itemClass, setItemClass] = useState('')
  const [open, setOpen] = useState(false)
  const bases = useMemo(() => ratedBases(itemClass ? [itemClass] : GEAR_CLASSES, grade)
    .sort((a, b) => BASE_RATINGS.get(b)!.score - BASE_RATINGS.get(a)!.score), [itemClass, grade])
  return (
    <section className="panel ratings">
      <h2>{t('rating.title')}</h2>
      <p className="note">{t('rating.note')}</p>
      <div className="actions">
        <select aria-label={t('rules.filterLabel')} value={itemClass} onChange={(e) => setItemClass(e.target.value)}>
          <option value="">{t('rules.tabAll')}</option>
          {GEAR_CLASSES.map((c) => <option key={c} value={c}>{t(keyOf('class', c))}</option>)}
        </select>
        <GradeSelect grade={grade} onChange={setGrade} />
        <button disabled={!bases.length} onClick={() => onAdd(craftingRule(bases, grade, t))}>
          {t('rating.add', { n: bases.length })}
        </button>
      </div>
      <details onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary>{t('rating.show', { n: bases.length })}</summary>
        <p className="note">{t('rating.guide')}</p>
        {open && bases.length > 0 && (
          <div className="ratings-scroll">
            <table>
              <thead>
                <tr>
                  <th>{t('rules.sampleItem')}</th>
                  <th>{t('rating.title')}</th>
                  <th>{t('rating.level')}</th>
                  <th>{t('rating.power')}</th>
                  <th>{t('rating.implicit')}</th>
                </tr>
              </thead>
              <tbody>
                {bases.map((id) => {
                  const base = BASE_BY_NAME.get(id)!
                  const rating = BASE_RATINGS.get(id)!
                  return (
                    <tr key={id}>
                      <th scope="row">{name(id)}{name(id) !== id && <small>{id}</small>}</th>
                      <td><RatingBadge base={base} /></td>
                      <td>{base.drop} <b>+{rating.levelPoints}</b></td>
                      <td>{properties(base, t)} {rating.statPoints !== null && <b>+{rating.statPoints}</b>}</td>
                      <td>{rating.implicitPoints ? `+${rating.implicitPoints}` : '—'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </details>
    </section>
  )
}
