import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { existsSync } from 'node:fs'

// Vercel compiles these .js imports to their TypeScript sources.
registerHooks({ resolve(specifier, context, nextResolve) {
  if (specifier.endsWith('.js') && context.parentURL?.includes('/api/')) {
    const candidate = new URL(specifier.slice(0, -3) + '.ts', context.parentURL)
    if (existsSync(candidate)) return nextResolve(candidate.href, context)
  }
  return nextResolve(specifier, context)
} })
const { default: recordsApi } = await import('../api/records.ts')
const { default: dataApi } = await import('../api/data.ts')
const { default: habitsApi } = await import('../api/habits.ts')
const { default: editApi } = await import('../api/habits/[id].ts')
const { default: exportApi } = await import('../api/export.ts')
const { default: profileApi } = await import('../api/profile.ts')
const { authErrorMessage } = await import('../src/authMessages.ts')
const { getFeedbackUrl, hasAuthRedirectError, isPasswordRecoveryLocation } = await import('../src/pilot.ts')
const { habitPayload, isValidDate, requireUser } = await import('../api/_shared.ts')

const originalFetch = globalThis.fetch
const names = ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_ANON_KEY', 'VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY']
const originalEnv = Object.fromEntries(names.map((name) => [name, process.env[name]]))
for (const name of names) delete process.env[name]
process.env.VITE_SUPABASE_URL = 'https://test-project.supabase.co'
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test_only'
after(() => {
  globalThis.fetch = originalFetch
  for (const [name, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[name]
    else process.env[name] = value
  }
})

const invoke = async (handler, { method = 'GET', token = 'token-a', body, query = {} } = {}) => {
  const response = { code: 200, value: null, headers: {}, setHeader(name, value) { this.headers[name] = value }, status(code) { this.code = code; return this }, json(value) { this.value = value }, end() {} }
  await handler({ method, headers: token ? { authorization: `Bearer ${token}` } : {}, body, query }, response)
  return response
}

test('API uses authenticated owner, unique upsert, persistent undo and active-record reads (mock transport)', async () => {
  const ownerA = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'
  const ownerB = 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb'
  const habitA = 'aaaaaaaa-aaaa-4aaa-aaaa-000000000001'
  const habitB = 'bbbbbbbb-bbbb-4bbb-bbbb-000000000001'
  const habits = [{ id: habitA, user_id: ownerA, name: '読書', frequency_type: 'daily', start_date: '2026-01-01' }, { id: habitB, user_id: ownerB, name: '他人の習慣' }]
  const rows = []
  const calls = []
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(input)
    const headers = new Headers(init.headers)
    assert.equal(headers.get('apikey'), 'sb_publishable_test_only')
    const token = headers.get('Authorization')?.replace('Bearer ', '')
    const owner = token === 'token-a' || token === 'token-a-relogin' ? ownerA : token === 'token-b' ? ownerB : null
    if (url.pathname === '/auth/v1/user') return Response.json(owner ? { id: owner, email: 'test@example.invalid' } : { error: 'invalid' }, { status: owner ? 200 : 401 })
    assert.ok(owner, 'DB request must carry a validated user JWT')
    const method = init.method ?? 'GET'
    const body = init.body ? JSON.parse(init.body) : null
    calls.push({ url, method, body, owner })
    const table = url.pathname.split('/').at(-1)
    const match = (row) => ['user_id', 'id', 'habit_id', 'date'].every((key) => !url.searchParams.has(key) || row[key] === url.searchParams.get(key).slice(3))
    if (table === 'users') {
      if (method === 'PATCH') {
        assert.equal(url.searchParams.get('id'), `eq.${owner}`)
        assert.equal(body.user_id, undefined)
        return Response.json([{ id: owner, name: 'テスト', daily_goal: 3, ...body }])
      }
      return Response.json([{ id: owner, name: 'テスト', daily_goal: 3 }])
    }
    const paginate = (found) => found.slice(Number(url.searchParams.get('offset') ?? 0), Number(url.searchParams.get('offset') ?? 0) + Number(url.searchParams.get('limit') ?? 1000))
    if (table === 'habits') {
      if (method === 'POST') {
        assert.equal(body.user_id, owner)
        const created = { ...body, id: 'new-habit', created_at: '2026-10-06T00:00:00Z' }
        habits.push(created)
        return Response.json([created])
      }
      assert.equal(url.searchParams.get('user_id'), `eq.${owner}`)
      const found = habits.filter(match)
      if (method === 'PATCH') found.forEach((row) => Object.assign(row, body))
      return Response.json(paginate(found))
    }
    assert.equal(table, 'habit_records')
    if (method === 'POST') {
      assert.equal(url.searchParams.get('on_conflict'), 'user_id,habit_id,date')
      assert.match(headers.get('Prefer'), /resolution=merge-duplicates/)
      assert.equal(body.user_id, owner)
      assert.ok(habits.some((habit) => habit.id === body.habit_id && habit.user_id === owner))
      let row = rows.find((row) => row.user_id === owner && row.habit_id === body.habit_id && row.date === body.date)
      if (!row) { row = { id: `record-${rows.length}`, created_at: '2026-10-06T00:00:00Z' }; rows.push(row) }
      Object.assign(row, body)
      return Response.json([{ ...row }])
    }
    assert.equal(url.searchParams.get('user_id'), `eq.${owner}`)
    const found = rows.filter(match)
    if (method === 'PATCH') found.forEach((row) => Object.assign(row, body))
    return Response.json(paginate(found.filter((row) => !url.searchParams.has('completed') || row.completed === true)))
  }

  assert.equal((await invoke(recordsApi, { method: 'POST', token: null, body: {} })).code, 401)
  assert.equal((await invoke(recordsApi, { method: 'POST', token: 'invalid', body: {} })).code, 401)
  assert.equal(calls.length, 0)
  const input = { habitId: habitA, completedDate: '2026-10-06', user_id: ownerB, note: 'メモを残す' }
  const saved = await invoke(recordsApi, { method: 'POST', body: input })
  assert.equal(saved.code, 200)
  assert.equal(saved.value.user_id, ownerA)
  await invoke(recordsApi, { method: 'POST', body: { habitId: habitA, completedDate: '2026-10-06' } })
  assert.equal(rows.length, 1)
  assert.equal(rows[0].memo, 'メモを残す')
  await invoke(recordsApi, { method: 'POST', body: { habitId: habitA, completedDate: '2026-10-05' } })
  assert.equal((await invoke(recordsApi, { method: 'DELETE', query: { habitId: habitA, date: '2026-10-06' } })).code, 204)
  assert.equal(rows.length, 2)
  assert.equal(rows.find((row) => row.date === '2026-10-06').completed, false)
  assert.equal((await invoke(dataApi)).value.records.length, 1)
  habits[0].access_token = 'never-export-this-token'
  rows[0].refresh_token = 'never-export-this-refresh-token'
  const exported = await invoke(exportApi)
  assert.equal(exported.code, 200)
  assert.equal(exported.headers['Cache-Control'], 'private, no-store')
  assert.equal(exported.value.version, 1)
  assert.equal(exported.value.habits.length, 1)
  assert.equal(exported.value.records.length, 2)
  assert.equal(exported.value.records.find((row) => row.completedDate === '2026-10-06').completed, false)
  assert.equal(exported.value.records.find((row) => row.completedDate === '2026-10-06').note, 'メモを残す')
  assert.doesNotMatch(JSON.stringify(exported.value), /never-export|access_token|refresh_token|password|他人の習慣/)
  assert.equal((await invoke(exportApi, { token: 'token-b' })).value.records.length, 0)
  assert.equal((await invoke(exportApi, { token: null })).code, 401)
  assert.equal((await invoke(exportApi, { method: 'DELETE' })).code, 405)
  const profile = await invoke(profileApi, { method: 'PATCH', body: { displayName: ' 新しい名前 ', dailyGoal: 7, user_id: ownerB } })
  assert.equal(profile.code, 200)
  assert.equal(profile.value.id, ownerA)
  assert.equal(profile.value.name, '新しい名前')
  assert.equal(profile.value.daily_goal, 7)
  for (const bad of [{ dailyGoal: null }, { dailyGoal: 1.5 }, { dailyGoal: 21 }, { dailyGoal: 0 }, { displayName: '' }, { displayName: '長'.repeat(21) }]) {
    assert.equal((await invoke(profileApi, { method: 'PATCH', body: bad })).code, 400)
  }
  await invoke(recordsApi, { method: 'POST', body: { habitId: habitA, completedDate: '2026-10-06' } })
  assert.equal(rows.length, 2)
  assert.equal((await invoke(dataApi, { token: 'token-a-relogin' })).value.records.length, 2)
  assert.equal((await invoke(dataApi, { token: 'token-b' })).value.records.length, 0)
  for (const method of ['POST', 'PATCH']) {
    assert.equal((await invoke(recordsApi, { method, body: { habitId: habitB, completedDate: '2026-10-06' } })).code, 404)
  }
  assert.equal((await invoke(recordsApi, { method: 'DELETE', query: { habitId: habitB, date: '2026-10-06' } })).code, 404)
  assert.equal((await invoke(recordsApi, { method: 'POST', body: { habitId: habitA, completedDate: '2026-02-30' } })).code, 400)
  const created = await invoke(habitsApi, { method: 'POST', body: { name: '新しい習慣', frequencyType: 'daily', startDate: '2026-10-06', user_id: ownerB } })
  assert.equal(created.value.user_id, ownerA)
  assert.equal((await invoke(editApi, { method: 'PATCH', query: { id: habitB }, body: { name: '改ざん' } })).code, 404)
  assert.equal(habits.find((row) => row.id === habitB).name, '他人の習慣')
  const weeklyEdit = await invoke(editApi, { method: 'PATCH', query: { id: habitA }, body: { frequencyType: 'weekly', targetPerWeek: 4 } })
  assert.equal(weeklyEdit.value.target_per_week, 4)
  const partial = await invoke(editApi, { method: 'PATCH', query: { id: habitA }, body: { targetPerWeek: 3 } })
  assert.equal(partial.value.target_per_week, 3)
  assert.equal((await invoke(editApi, { method: 'PATCH', query: { id: habitA }, body: { targetPerWeek: 8 } })).code, 400)
  const selectedEdit = await invoke(editApi, { method: 'PATCH', query: { id: habitA }, body: { frequencyType: 'selected_days', selectedDays: [7, 1, 1], endDate: '2026-12-31' } })
  assert.deepEqual(selectedEdit.value.selected_days, [1, 7])
  assert.equal(selectedEdit.value.target_per_week, null)
  const clearDate = await invoke(editApi, { method: 'PATCH', query: { id: habitA }, body: { frequencyType: 'daily', endDate: null, user_id: ownerB } })
  assert.equal(clearDate.value.end_date, null)
  assert.equal(clearDate.value.selected_days, null)
  assert.equal(clearDate.value.user_id, ownerA)
})

test('invalid real calendar dates are rejected', () => {
  assert.equal(isValidDate('2024-02-29'), true)
  assert.equal(isValidDate('2026-02-29'), false)
  assert.equal(isValidDate('2026-13-01'), false)
  assert.equal(isValidDate('2026-10-06T00:00:00Z'), false)
})

test('frequency payload matches DB constraints and local dates', () => {
  const base = { name: '読書', startDate: '2026-10-06' }
  assert.equal(habitPayload(base).frequency_type, 'daily')
  assert.equal(habitPayload({ ...base, frequencyType: 'weekly', targetPerWeek: 7 }).target_per_week, 7)
  assert.equal(habitPayload({ ...base, frequencyType: 'monthly', targetPerMonth: 31 }).target_per_month, 31)
  assert.deepEqual(habitPayload({ ...base, frequencyType: 'selected_days', selectedDays: [7, 1, 3, 1] }).selected_days, [1, 3, 7])
  assert.deepEqual(habitPayload({ ...base, frequencyType: 'selected_days', selectedDays: [1, 2, 3, 4, 5] }).selected_days, [1, 2, 3, 4, 5])
  for (const bad of [{ frequencyType: 'weekly', targetPerWeek: 0 }, { frequencyType: 'weekly', targetPerWeek: 8 }, { frequencyType: 'monthly', targetPerMonth: 32 }, { frequencyType: 'selected_days', selectedDays: [] }, { frequencyType: 'selected_days', selectedDays: [0] }, { frequencyType: 'selected_days', selectedDays: [8] }, { endDate: '2026-10-05' }, { startDate: '2026-02-30' }]) {
    assert.throws(() => habitPayload({ ...base, ...bad }))
  }
})

test('missing environment, denied network, bad key, auth outage and RLS are distinct', async () => {
  const previousFetch = globalThis.fetch
  const configured = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
  try {
    delete process.env.VITE_SUPABASE_PUBLISHABLE_KEY
    const missing = await invoke(dataApi)
    assert.equal(missing.code, 500)
    assert.equal(missing.value.code, 'SUPABASE_ENV_MISSING')
    assert.match(missing.value.error, /VITE_SUPABASE_PUBLISHABLE_KEY/)
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY = configured
    globalThis.fetch = async () => { throw new TypeError('fetch failed', { cause: { code: 'EACCES', request: { authorization: 'sensitive-test-value' } } }) }
    const denied = await invoke(dataApi)
    assert.equal(denied.code, 502)
    assert.equal(denied.value.code, 'SUPABASE_NETWORK_DENIED')
    assert.match(denied.value.error, /EACCES/)
    assert.doesNotMatch(JSON.stringify(denied.value), /Vercel|sensitive-test-value|sb_publishable_test_only/)
    globalThis.fetch = async () => Response.json({ message: 'Invalid API key' }, { status: 401 })
    const badKey = await invoke(dataApi)
    assert.equal(badKey.code, 502)
    assert.equal(badKey.value.code, 'SUPABASE_KEY_INVALID')
    globalThis.fetch = async () => Response.json({ message: 'auth outage' }, { status: 503 })
    const unavailable = await invoke(dataApi)
    assert.equal(unavailable.code, 502)
    assert.equal(unavailable.value.code, 'SUPABASE_AUTH_ERROR')
    assert.match(unavailable.value.error, /HTTP 503/)
    globalThis.fetch = async (url) => String(url).endsWith('/auth/v1/user')
      ? Response.json({ id: 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa' })
      : Response.json({ code: '42501', message: 'permission denied for table users' }, { status: 403 })
    const rls = await invoke(dataApi)
    assert.equal(rls.code, 403)
    assert.equal(rls.value.code, 'SUPABASE_RLS_DENIED')
    assert.match(rls.value.error, /permission denied/)
  } finally {
    globalThis.fetch = previousFetch
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY = configured
  }
})

test('Supabase URL diagnostics separate normalization, URL parsing, and transport failure without secrets', async () => {
  const previousFetch = globalThis.fetch
  const previousError = console.error
  const previousUrl = process.env.SUPABASE_URL
  const previousKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
  const logs = []
  try {
    console.error = (...args) => logs.push(args)
    process.env.SUPABASE_URL = 'https://test-project.supabase.co'
    delete process.env.VITE_SUPABASE_PUBLISHABLE_KEY
    let missingKeyError
    try { await requireUser({ headers: { authorization: 'Bearer token-a' } }, {}) } catch (error) { missingKeyError = error }
    assert.equal(missingKeyError.code, 'SUPABASE_ENV_MISSING')
    assert.deepEqual(logs.at(-1)[1], {
      urlVariable: 'SUPABASE_URL',
      urlFormat: 'valid',
      keyVariable: null,
      keyPresent: false,
    })

    logs.length = 0
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY = previousKey
    process.env.SUPABASE_URL = '"https://test-project.supabase.co/"'
    globalThis.fetch = async (input) => {
      assert.equal(String(input), 'https://test-project.supabase.co/auth/v1/user')
      return Response.json({ id: 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa' })
    }
    const user = await requireUser({ headers: { authorization: 'Bearer token-a' } }, {})
    assert.equal(user.id, 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa')
    assert.equal(logs.length, 0)

    process.env.SUPABASE_URL = 'not a URL'
    const anonymous = await invoke(dataApi, { token: null })
    assert.equal(anonymous.code, 401)
    let invalidUrlError
    try { await requireUser({ headers: { authorization: 'Bearer token-a' } }, {}) } catch (error) { invalidUrlError = error }
    assert.equal(invalidUrlError.code, 'SUPABASE_URL_INVALID')
    assert.equal(logs.at(-1)[0], '[Supabase config]')
    assert.doesNotMatch(JSON.stringify(logs.at(-1)), /test-project|sb_publishable|Bearer|token-a/)

    process.env.SUPABASE_URL = 'https://test-project.supabase.co'
    globalThis.fetch = async () => { throw new TypeError('fetch failed', { cause: { code: 'ETIMEDOUT', request: { authorization: 'sensitive-test-value' } } }) }
    let networkError
    try { await requireUser({ headers: { authorization: 'Bearer token-a' } }, {}) } catch (error) { networkError = error }
    assert.equal(networkError.code, 'SUPABASE_NETWORK_ERROR')
    const connectionLog = logs.at(-1)
    assert.equal(connectionLog[0], '[Supabase connection]')
    assert.equal(connectionLog[1].stage, 'connect')
    assert.equal(connectionLog[1].errorCategory, 'timeout')
    assert.equal(connectionLog[1].urlFormat, 'valid')
    assert.equal(connectionLog[1].keyPresent, true)
    assert.doesNotMatch(JSON.stringify(connectionLog), /test-project|sb_publishable|Bearer|token-a|sensitive-test-value/)
  } finally {
    console.error = previousError
    globalThis.fetch = previousFetch
    if (previousUrl === undefined) delete process.env.SUPABASE_URL
    else process.env.SUPABASE_URL = previousUrl
    if (previousKey === undefined) delete process.env.VITE_SUPABASE_PUBLISHABLE_KEY
    else process.env.VITE_SUPABASE_PUBLISHABLE_KEY = previousKey
  }
})

test('feedback accepts only explicit HTTPS URLs without credentials', () => {
  for (const url of [undefined, '', 'not a URL', 'javascript:alert(1)', 'http://example.invalid', 'https://user:pass@example.invalid']) assert.equal(getFeedbackUrl(url), null)
  assert.equal(getFeedbackUrl(' https://example.invalid/form '), 'https://example.invalid/form')
})

test('recovery links and Japanese email errors do not disclose provider payloads', () => {
  assert.equal(isPasswordRecoveryLocation({ search: '?recovery=1', hash: '' }), true)
  assert.equal(isPasswordRecoveryLocation({ search: '', hash: '#type=recovery&access_token=do-not-display' }), true)
  assert.equal(isPasswordRecoveryLocation({ search: '', hash: '#type=signup' }), false)
  assert.equal(hasAuthRedirectError({ hash: '#error=access_denied&error_code=otp_expired' }), true)
  assert.match(authErrorMessage({ code: 'email_address_not_authorized' }), /SMTP/)
  assert.match(authErrorMessage({ message: 'Email address not authorized' }), /SMTP/)
  assert.match(authErrorMessage({ code: 'over_email_send_rate_limit', status: 429 }), /回数制限/)
  assert.match(authErrorMessage({ message: 'Error sending recovery email' }), /SMTP/)
  assert.match(authErrorMessage({ code: 'otp_expired' }), /期限切れ/)
  assert.match(authErrorMessage({ message: 'Failed to fetch', status: 0 }), /接続できません/)
  assert.doesNotMatch(authErrorMessage({ message: 'unknown error with sensitive-provider-payload' }), /sensitive-provider-payload/)
})

test('export paginates even when the Supabase response limit is below the requested size', async () => {
  const previousFetch = globalThis.fetch
  const offsets = []
  try {
    globalThis.fetch = async (input, init = {}) => {
      const url = new URL(input)
      if (url.pathname.endsWith('/user')) return Response.json({ id: 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa' })
      assert.equal(new Headers(init.headers).get('Authorization'), 'Bearer token-a')
      assert.equal(url.searchParams.get('user_id'), 'eq.aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa')
      if (url.pathname.endsWith('/habits')) return Response.json([])
      const offset = Number(url.searchParams.get('offset'))
      offsets.push(offset)
      // Simulate a smaller database row limit, without a real DB write.
      return Response.json(Array.from({ length: Math.min(2, 5 - offset) }, (_, index) => ({ id: String(offset + index), habit_id: 'habit-a', date: '2026-10-06', completed: true })))
    }
    const exported = await invoke(exportApi)
    assert.equal(exported.code, 200)
    assert.equal(exported.value.records.length, 5)
    assert.deepEqual(offsets, [0, 2, 4, 5])
  } finally { globalThis.fetch = previousFetch }
})

test('reset deletes only the authenticated owner habits once and relies on the existing cascade', async () => {
  const previousFetch = globalThis.fetch
  const calls = []
  let fail = false
  try {
    globalThis.fetch = async (input, init = {}) => {
      const url = new URL(input)
      if (url.pathname.endsWith('/user')) return Response.json({ id: 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa' })
      assert.equal(init.method, 'DELETE')
      assert.equal(url.pathname, '/rest/v1/habits')
      assert.equal(url.searchParams.get('user_id'), 'eq.aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa')
      assert.equal(new Headers(init.headers).get('Authorization'), 'Bearer token-a')
      calls.push(url.pathname)
      return new Response(null, { status: fail ? 503 : 204 })
    }
    assert.equal((await invoke(dataApi, { method: 'DELETE', body: { user_id: 'other-user' } })).code, 204)
    assert.deepEqual(calls, ['/rest/v1/habits'])
    fail = true
    assert.equal((await invoke(dataApi, { method: 'DELETE' })).code, 500)
    assert.equal(calls.length, 2)
  } finally { globalThis.fetch = previousFetch }
})
