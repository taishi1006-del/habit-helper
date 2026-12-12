import { ApiError, dbJson, mapHabit, mapRecord, requireUser, sendError, userFilter } from './_shared.js'

const PAGE_SIZE = 500
// Bound work on a serverless function; never silently return a partial export.
async function readAll(path: string, token: string) {
  const rows: Record<string, any>[] = []
  for (let page = 0; page < 100; page += 1) {
    const batch = await dbJson(`${path}&order=id.asc&limit=${PAGE_SIZE}&offset=${rows.length}`, {}, token) as Record<string, any>[]
    if (!Array.isArray(batch)) throw new ApiError(502, 'ダウンロード用データを取得できませんでした')
    if (batch.length === 0) return rows
    rows.push(...batch)
  }
  throw new ApiError(413, 'データ量が多いためダウンロードを完了できません。招待してくれた人に連絡してください。')
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'private, no-store')
  try {
    const user = await requireUser(req, res)
    if (req.method !== 'GET') return res.status(405).json({ error: 'Method Not Allowed' })
    const filter = userFilter(user.id)
    const [habits, records] = await Promise.all([
      readAll(`habits?select=*&${filter}`, user.accessToken),
      readAll(`habit_records?select=*&${filter}`, user.accessToken),
    ])
    // Map explicitly: no session, JWT, password, email or provider metadata.
    return res.status(200).json({
      version: 1,
      exportedAt: new Date().toISOString(),
      habits: habits.map(mapHabit),
      records: records.map((row) => ({ ...mapRecord(row), completed: row.completed === true })),
    })
  } catch (error) {
    return sendError(res, error)
  }
}
