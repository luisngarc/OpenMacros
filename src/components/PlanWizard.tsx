import { useState } from 'react'
import { db } from '../db/client'
import { tdee, macrosFromPercent } from '../domain/nutrition'
import type { Locale, Units } from '../domain/types'
import { number, t } from '../i18n/strings'
import { LocalDialog } from './LocalDialog'

export default function PlanWizard({
  locale,
  units,
  date,
  close,
  done,
}: {
  locale: Locale
  units: Units
  date: string
  close: () => void
  done: () => void
}) {
  const [step, setStep] = useState(0),
    [offset, setOffset] = useState(0),
    [mass, setMass] = useState(''),
    [height, setHeight] = useState(''),
    [age, setAge] = useState('')
  const [sex, setSex] = useState<'female' | 'male'>('female'),
    [factor, setFactor] = useState('1.375'),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const imperial = units === 'imperial',
    kg = Number(mass) / (imperial ? 2.20462262 : 1),
    cm = Number(height) * (imperial ? 2.54 : 1)
  const kcal = Math.max(1200, Math.round((tdee(sex, kg, cm, Number(age), Number(factor)) + offset) / 10) * 10)
  const macros = macrosFromPercent(kcal, 30, 40, 30)
  const titles = ['goal', 'weight', 'activity', 'reviewPlan'] as const
  async function submit() {
    if (step < 3) {
      setStep(step + 1)
      return
    }
    if (busy) return
    setBusy(true)
    try {
      const base = await db.baseTargets(date)
      await db.startPlan(
        date,
        kg,
        {
          ...base,
          kcal_target: kcal,
          protein_g_target: Math.round(macros.protein_g),
          carbs_g_target: Math.round(macros.carbs_g),
          fat_g_target: Math.round(macros.fat_g),
        },
        offset,
      )
      done()
    } catch {
      setError(t(locale, 'invalidTargets'))
      setBusy(false)
    }
  }
  return (
    <LocalDialog
      title={t(locale, 'setupPlan')}
      locale={locale}
      close={() => {
        if (!busy) close()
      }}
    >
      <form
        className="mac-form plan-wizard"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <small>{step + 1} / 4</small>
        <h3 aria-live="polite">{t(locale, titles[step])}</h3>
        {step === 0 && (
          <>
            <p>{t(locale, 'setupContext')}</p>
            <div className="plan-options">
              {(['cut', 'maintain', 'gain'] as const).map((key, i) => (
                <button
                  type="button"
                  key={key}
                  aria-pressed={offset === [-250, 0, 250][i]}
                  onClick={() => setOffset([-250, 0, 250][i])}
                >
                  {t(locale, key)}
                </button>
              ))}
            </div>
          </>
        )}
        {step === 1 && (
          <>
            <label>
              {t(locale, 'weight')} ({imperial ? 'lb' : 'kg'})
              <input
                type="number"
                step="any"
                min={imperial ? 66 : 30}
                max={imperial ? 880 : 400}
                required
                value={mass}
                onChange={(e) => setMass(e.target.value)}
              />
            </label>
            <label>
              {t(locale, 'height')} ({imperial ? 'in' : 'cm'})
              <input
                type="number"
                step="any"
                min={imperial ? 39 : 100}
                max={imperial ? 98 : 250}
                required
                value={height}
                onChange={(e) => setHeight(e.target.value)}
              />
            </label>
          </>
        )}
        {step === 2 && (
          <>
            <label>
              {t(locale, 'ageYears')}
              <input
                type="number"
                min="18"
                max="120"
                required
                value={age}
                onChange={(e) => setAge(e.target.value)}
              />
            </label>
            <label>
              {t(locale, 'sexUsedInFormula')}
              <select value={sex} onChange={(e) => setSex(e.target.value as typeof sex)}>
                <option value="female">{t(locale, 'female')}</option>
                <option value="male">{t(locale, 'male')}</option>
              </select>
            </label>
            <label>
              {t(locale, 'activity')}
              <select value={factor} onChange={(e) => setFactor(e.target.value)}>
                {[1.2, 1.375, 1.55, 1.725].map((v, i) => (
                  <option value={v} key={v}>
                    {t(locale, (['sedentary', 'lightActivity', 'moderate', 'veryActive'] as const)[i])}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        {step === 3 && (
          <>
            <p>Mifflin–St Jeor · {date}</p>
            <strong>{number(kcal, locale)} kcal</strong>
            <dl className="plan-metrics">
              {(['protein', 'carbs', 'fat'] as const).map((k) => (
                <div key={k}>
                  <dt>{t(locale, k)}</dt>
                  <dd>{number(macros[(k + '_g') as keyof typeof macros], locale)} g</dd>
                </div>
              ))}
            </dl>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="button-row">
          {step > 0 && (
            <button className="button" type="button" disabled={busy} onClick={() => setStep(step - 1)}>
              {t(locale, 'back')}
            </button>
          )}
          <button className="button primary" disabled={busy}>
            {t(locale, step === 3 ? 'savePlan' : 'nextStep')}
          </button>
        </div>
      </form>
    </LocalDialog>
  )
}
