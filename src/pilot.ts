import type { Habit, HabitRecord } from './types'

export type ProfileSettings = { displayName: string; dailyGoal: number }
export type HabitExport = {
  version: 1
  exportedAt: string
  habits: Habit[]
  records: (HabitRecord & { completed: boolean })[]
}

export const getFeedbackUrl = (value?: string) => {
  if (!value?.trim()) return null
  try {
    const url = new URL(value.trim())
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null
  } catch {
    return null
  }
}

export const isPasswordRecoveryLocation = (location: { search: string; hash: string }) =>
  new URLSearchParams(location.search).get('recovery') === '1'
  || new URLSearchParams(location.hash.slice(1)).get('type') === 'recovery'

export const hasAuthRedirectError = (location: { hash: string }) => {
  const params = new URLSearchParams(location.hash.slice(1))
  return params.has('error') || params.has('error_code')
}

export const downloadHabitExport = (data: HabitExport, date: string) => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `habit-helper-${date}.json`
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
