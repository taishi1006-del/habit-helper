import { ApiError, dbJson, readJson, requireUser, sendError } from './_shared.js'

export default async function handler(req: any, res: any) {
  try {
    const user = await requireUser(req, res)
    if (req.method !== 'PATCH') return res.status(405).json({ error: 'Method Not Allowed' })
    const body = await readJson(req)
    const updates: Record<string, unknown> = {}
    if ('displayName' in body) {
      if (typeof body.displayName !== 'string' || !body.displayName.trim() || body.displayName.trim().length > 20) throw new ApiError(400, '表示名は1〜20文字で入力してください')
      updates.name = body.displayName.trim()
    }
    if ('dailyGoal' in body) {
      if (typeof body.dailyGoal !== 'number' || !Number.isInteger(body.dailyGoal) || body.dailyGoal < 1 || body.dailyGoal > 20) throw new ApiError(400, '1日の目標は1〜20の整数で入力してください')
      updates.daily_goal = body.dailyGoal
    }
    if (typeof body.notificationsEnabled === 'boolean') updates.notifications_enabled = body.notificationsEnabled
    if (typeof body.aiReflectionEnabled === 'boolean') updates.ai_reflection_enabled = body.aiReflectionEnabled
    if (!Object.keys(updates).length) return res.status(400).json({ error: '更新内容がありません' })
    const rows = await dbJson(`users?id=eq.${encodeURIComponent(user.id)}&select=id,name,email,daily_goal,notifications_enabled,ai_reflection_enabled`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(updates) }, user.accessToken) as Record<string, any>[]
    if (!rows[0]) throw new ApiError(404, 'プロフィールが見つかりません。再ログインしてください')
    return res.status(200).json(rows[0])
  } catch (error) {
    return sendError(res, error)
  }
}
