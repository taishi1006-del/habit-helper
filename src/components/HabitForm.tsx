import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { GoalUnit, Habit, HabitRecord, FrequencyType } from '../types'
import { getSuggestedReminderTime, todayISO } from '../utils'

type HabitFormProps = {
  initialHabit?: Habit
  records: HabitRecord[]
  onSubmit: (habit: Omit<Habit, 'id' | 'createdAt'>) => void
  onCancel: () => void
  submitting?: boolean
}

const icons = [
  '💧', '🏃', '📖', '🧘', '✍️', '🧹', '🌱', '🎧',
  '🍎', '🥗', '☕', '🛏️', '🚶', '🚲', '🏋️', '⚽',
  '🎵', '🎨', '💻', '🧠', '🧼', '🦷', '🧴', '🌞',
]
const dayLabels = ['月', '火', '水', '木', '金', '土', '日']
const goalUnits: GoalUnit[] = ['回', '分', '杯', '個']

export function HabitForm({ initialHabit, records, onSubmit, onCancel, submitting = false }: HabitFormProps) {
  const [name, setName] = useState(initialHabit?.name ?? '')
  const [icon, setIcon] = useState(initialHabit?.icon ?? '💧')
  const [frequencyType, setFrequencyType] = useState<FrequencyType>(initialHabit?.frequencyType ?? 'daily')
  const [targetPerWeek, setTargetPerWeek] = useState(initialHabit?.targetPerWeek ?? 3)
  const [targetPerMonth, setTargetPerMonth] = useState(initialHabit?.targetPerMonth ?? 10)
  const [targetValue, setTargetValue] = useState(initialHabit?.targetValue ?? 1)
  const [targetUnit, setTargetUnit] = useState<GoalUnit>(initialHabit?.targetUnit ?? '回')
  const [selectedDays, setSelectedDays] = useState<number[]>(initialHabit?.selectedDays ?? [1, 3, 5])
  const [reminderEnabled, setReminderEnabled] = useState(initialHabit?.reminderEnabled ?? true)
  const [reminderTime, setReminderTime] = useState(initialHabit?.reminderTime ?? '20:00')
  const [smartReminder, setSmartReminder] = useState(initialHabit?.smartReminder ?? false)
  const [startDate, setStartDate] = useState(initialHabit?.startDate ?? todayISO())
  const [endDate, setEndDate] = useState(initialHabit?.endDate ?? '')
  const [showAdvanced, setShowAdvanced] = useState(Boolean(initialHabit))
  const [error, setError] = useState('')

  useEffect(() => {
    setName(initialHabit?.name ?? '')
    setIcon(initialHabit?.icon ?? '💧')
    setFrequencyType(initialHabit?.frequencyType ?? 'daily')
    setTargetPerWeek(initialHabit?.targetPerWeek ?? 3)
    setTargetPerMonth(initialHabit?.targetPerMonth ?? 10)
    setTargetValue(initialHabit?.targetValue ?? 1)
    setTargetUnit(initialHabit?.targetUnit ?? '回')
    setSelectedDays(initialHabit?.selectedDays ?? [1, 3, 5])
    setReminderEnabled(initialHabit?.reminderEnabled ?? true)
    setReminderTime(initialHabit?.reminderTime ?? '20:00')
    setSmartReminder(initialHabit?.smartReminder ?? false)
    setStartDate(initialHabit?.startDate ?? todayISO())
    setEndDate(initialHabit?.endDate ?? '')
    setShowAdvanced(Boolean(initialHabit))
  }, [initialHabit])

  const toggleDay = (day: number) => {
    setSelectedDays((days) => days.includes(day) ? days.filter((item) => item !== day) : [...days, day].sort())
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitting) return
    if (!name.trim()) {
      setError('習慣名を入力してください')
      return
    }
    if (frequencyType === 'selected_days' && selectedDays.length === 0) {
      setError('曜日を1つ以上選択してください')
      return
    }
    if (endDate && endDate < startDate) {
      setError('終了日は開始日以降にしてください')
      return
    }
    if (frequencyType === 'weekly' && (!Number.isInteger(targetPerWeek) || targetPerWeek < 1 || targetPerWeek > 7)) { setError('週の目標は1〜7回で指定してください'); return }
    if (frequencyType === 'monthly' && (!Number.isInteger(targetPerMonth) || targetPerMonth < 1 || targetPerMonth > 31)) { setError('月の目標は1〜31回で指定してください'); return }
    if (!startDate) { setError('開始日を入力してください'); return }
    setError('')
    onSubmit({
      name: name.trim(),
      icon,
      frequencyType,
      targetPerWeek: frequencyType === 'weekly' ? targetPerWeek : undefined,
      targetPerMonth: frequencyType === 'monthly' ? targetPerMonth : undefined,
      targetValue: showAdvanced && targetValue > 0 ? targetValue : undefined,
      targetUnit: showAdvanced ? targetUnit : undefined,
      selectedDays: frequencyType === 'selected_days' ? selectedDays : undefined,
      reminderEnabled,
      reminderTime,
      smartReminder,
      startDate,
      endDate: endDate || undefined,
      tone: initialHabit?.tone ?? 'mint',
    })
  }

  const suggestedReminderTime = initialHabit ? getSuggestedReminderTime(initialHabit.id, records) : null

  return (
    <form className="habit-form" onSubmit={submit}>
      <div className="form-section">
        <label className="form-label" htmlFor="habit-name">どんな習慣？</label>
        <input
          id="habit-name"
          className="text-input text-input--large"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="例：朝に水を飲む"
          maxLength={80}
          autoFocus
        />
      </div>

      <div className="form-section">
        <span className="form-label">頻度</span>
        <div className="frequency-options">
          <button type="button" className={frequencyType === 'daily' ? 'is-selected' : ''} onClick={() => setFrequencyType('daily')}>
            <strong>毎日</strong><span>リズムを作りたい</span>
          </button>
          <button type="button" className={frequencyType === 'weekly' ? 'is-selected' : ''} onClick={() => setFrequencyType('weekly')}>
            <strong>週に何回か</strong><span>無理なく続けたい</span>
          </button>
          <button type="button" className={frequencyType === 'monthly' ? 'is-selected' : ''} onClick={() => setFrequencyType('monthly')}>
            <strong>月に何回か</strong><span>月の目標で続けたい</span>
          </button>
          <button type="button" className={frequencyType === 'selected_days' && selectedDays.join(',') === '1,2,3,4,5' ? 'is-selected' : ''} onClick={() => { setFrequencyType('selected_days'); setSelectedDays([1, 2, 3, 4, 5]) }}>
            <strong>平日のみ</strong><span>月〜金で続けたい</span>
          </button>
          <button type="button" className={frequencyType === 'selected_days' && selectedDays.join(',') !== '1,2,3,4,5' ? 'is-selected' : ''} onClick={() => setFrequencyType('selected_days')}>
            <strong>曜日を選ぶ</strong><span>予定に合わせたい</span>
          </button>
        </div>
      </div>

      {frequencyType === 'weekly' && (
        <div className="form-section form-section--inline">
          <label className="form-label" htmlFor="target-per-week">週の目標</label>
          <select id="target-per-week" className="select-input" value={targetPerWeek} onChange={(event) => setTargetPerWeek(Number(event.target.value))}>
            {[1, 2, 3, 4, 5, 6, 7].map((count) => <option key={count} value={count}>週{count}回</option>)}
          </select>
        </div>
      )}

      {frequencyType === 'monthly' && (
        <div className="form-section form-section--inline">
          <label className="form-label" htmlFor="target-per-month">月の目標</label>
          <select id="target-per-month" className="select-input" value={targetPerMonth} onChange={(event) => setTargetPerMonth(Number(event.target.value))}>
            {Array.from({ length: 31 }, (_, index) => index + 1).map((count) => <option key={count} value={count}>月{count}回</option>)}
          </select>
        </div>
      )}

      {frequencyType === 'selected_days' && (
        <div className="form-section">
          <span className="form-label">曜日を選択</span>
          <div className="day-picker">
            {dayLabels.map((label, index) => {
              const day = index + 1
              return <button type="button" key={label} aria-pressed={selectedDays.includes(day)} className={selectedDays.includes(day) ? 'is-selected' : ''} onClick={() => toggleDay(day)}>{label}</button>
            })}
          </div>
        </div>
      )}

      {frequencyType === 'weekly' && <p className="form-hint">月曜〜日曜の達成日を数えます。週目標に達するまで今日の習慣に表示されます。</p>}
      {frequencyType === 'monthly' && <p className="form-hint">月初〜月末の達成日を数えます。月目標に達するまで今日の習慣に表示されます。</p>}
      <button type="button" className="form-advanced-toggle" onClick={() => setShowAdvanced((value) => !value)}>{showAdvanced ? '詳細設定を閉じる' : '詳細設定（アイコン・目標・通知）'} <span aria-hidden="true">{showAdvanced ? '⌃' : '⌄'}</span></button>

      {showAdvanced && <div className="habit-form__advanced">
      <div className="form-section">
        <span className="form-label">アイコンを選ぶ</span>
        <div className="icon-picker">
          {icons.map((item) => <button key={item} type="button" className={icon === item ? 'is-selected' : ''} onClick={() => setIcon(item)} aria-label={`${item}を選択`}>{item}</button>)}
        </div>
      </div>

      <div className="form-section form-section--inline">
        <label className="form-label" htmlFor="target-value">1日の達成基準</label>
        <div className="goal-input-group">
          <input id="target-value" className="goal-input" type="number" min="1" max="999" value={targetValue} onChange={(event) => setTargetValue(Number(event.target.value))} />
          <select className="select-input" value={targetUnit} onChange={(event) => setTargetUnit(event.target.value as GoalUnit)} aria-label="達成基準の単位">
            {goalUnits.map((unit) => <option key={unit} value={unit}>{unit}</option>)}
          </select>
        </div>
      </div>

      <div className="form-section form-section--inline">
        <label className="form-label" htmlFor="start-date">開始日</label>
        <input id="start-date" type="date" className="date-input" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
      </div>

      <div className="form-section form-section--inline">
        <label className="form-label" htmlFor="end-date">終了日（任意）</label>
        <input id="end-date" type="date" className="date-input" value={endDate} min={startDate} onChange={(event) => setEndDate(event.target.value)} />
      </div>

      <div className="form-section reminder-form-section">
        <div className="reminder-toggle-row">
          <div>
            <span className="form-label">習慣のリマインダー</span>
            <span className="form-hint">アプリを開いている間だけ、設定時刻にお知らせします（任意）。</span>
          </div>
          <label className="switch-control">
            <input type="checkbox" checked={reminderEnabled} onChange={(event) => setReminderEnabled(event.target.checked)} />
            <span className="switch-control__track" aria-hidden="true"><span /></span>
            <span className="sr-only">この習慣の通知を受け取る</span>
          </label>
        </div>
        <div className="reminder-time-row">
          <label className="form-label" htmlFor="reminder-time">通知時刻</label>
          <input id="reminder-time" type="time" className="time-input" value={reminderTime} disabled={!reminderEnabled} onChange={(event) => setReminderTime(event.target.value)} />
        </div>
        <label className="smart-reminder-row"><input type="checkbox" checked={smartReminder} disabled={!reminderEnabled} onChange={(event) => setSmartReminder(event.target.checked)} /><span><strong>スマート通知</strong><small>最近よく達成する時間帯を参考に通知します。</small></span></label>
        {suggestedReminderTime && <button type="button" className="suggested-time-button" onClick={() => setReminderTime(suggestedReminderTime)}>最近は {suggestedReminderTime} 頃に達成しています。通知時刻に設定</button>}
        <p className="form-hint">通知を使う場合だけ、設定画面で許可してください。閉じた状態のバックグラウンド通知には対応していません。通知なしでも記録できます。</p>
      </div>
      </div>}

      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="form-actions">
        <button type="button" className="button button--ghost" disabled={submitting} onClick={onCancel}>キャンセル</button>
        <button type="submit" className="button button--primary" disabled={submitting}>{submitting ? '保存中…' : initialHabit ? '変更を保存' : '習慣を作成'} <span aria-hidden="true">→</span></button>
      </div>
    </form>
  )
}
