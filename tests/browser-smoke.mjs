// Isolated UI test with simulated Auth/DB responses. No real account or DB writes.
// Node 24; set PLAYWRIGHT_MODULE if Playwright is supplied by a bundled runtime.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readFile } from 'node:fs/promises'
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : 'playwright')
const testWidth = Number(process.env.TEST_VIEWPORT_WIDTH ?? 390)
assert.ok([320, 375, 390, 430].includes(testWidth), 'TEST_VIEWPORT_WIDTH must be 320, 375, 390 or 430')
const screenshotPath = (name) => join(tmpdir(), `habit-helper-${name}-${testWidth}.png`)
const browser = await chromium.launch({ channel: 'msedge', headless: true })
const context = await browser.newContext({ viewport: { width: testWidth, height: 844 }, timezoneId: 'Asia/Tokyo', reducedMotion: 'reduce' })
const page = await context.newPage()
await page.clock.install({ time: new Date('2026-10-06T12:00:00+09:00') })
const errors = []
const expectedErrors = []
page.on('pageerror', (error) => errors.push(error.message))
page.on('console', (message) => {
  if (message.type() !== 'error') return
  if ((message.text().includes('status of 503') && /\/api\/(data|profile|export)/.test(message.location().url)) || (message.text().includes('status of 400') && message.location().url.includes('/auth/v1/recover'))) expectedErrors.push(message.text())
  else errors.push(message.text())
})
// External fonts are outside this offline UI test; use the normal CSS fallback.
await page.route('https://fonts.googleapis.com/**', (route) => route.fulfill({ status: 200, contentType: 'text/css', body: '' }))
const ownerA = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'
const ownerB = 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb'
const user = (id) => ({ id, email: id === ownerA ? 'a@example.invalid' : 'b@example.invalid', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: { name: id === ownerA ? 'テストA' : 'テストB' }, created_at: '2026-01-01T00:00:00Z', email_confirmed_at: '2026-01-01T00:00:00Z' })
const session = (id) => ({ access_token: `${Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')}.${Buffer.from(JSON.stringify({ sub: id, exp: 2100000000, aud: 'authenticated' })).toString('base64url')}.test-signature`, token_type: 'bearer', refresh_token: `test-refresh-${id}`, expires_in: 3600, expires_at: 2100000000, user: user(id) })
const tokenOwner = (request) => {
  const token = request.headers().authorization?.replace('Bearer ', '')
  return token ? JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).sub : null
}
const habits = []
const records = []
const touchSizes = {}
const measureTouch = async (label, locator) => {
  const sizes = await locator.evaluateAll((elements) => elements.map((element) => {
    const bounds = element.getBoundingClientRect()
    return { width: bounds.width, height: bounds.height, fontSize: parseFloat(getComputedStyle(element).fontSize) }
  }))
  assert.ok(sizes.length > 0, `missing controls: ${label}`)
  touchSizes[label] = Object.fromEntries(['width', 'height', 'fontSize'].map((key) => [key, Math.round(Math.min(...sizes.map((size) => size[key])) * 10) / 10]))
}
let nextId = 1
let simulateFailure = false
let failProfileSave = false
let failRecoveryMail = false
let failExport = false
const profileWrites = []
const recoveryRequests = []
const passwordUpdates = []
const apiReads = []
const profiles = new Map([ownerA, ownerB].map((id) => [id, { name: user(id).user_metadata.name, daily_goal: 3, notifications_enabled: false, ai_reflection_enabled: true }]))
const appUrl = process.env.APP_URL ?? 'http://127.0.0.1:5175/'

await page.route('**/auth/v1/**', async (route) => {
  const request = route.request()
  const path = new URL(request.url()).pathname
  if (path.endsWith('/signup')) return route.fulfill({ json: user(ownerA) })
  if (path.endsWith('/token')) {
    const input = request.postDataJSON()
    return route.fulfill({ json: session(input.email === 'b@example.invalid' ? ownerB : ownerA) })
  }
  if (path.endsWith('/recover')) {
    recoveryRequests.push({ body: request.postDataJSON(), redirect: new URL(request.url()).searchParams.get('redirect_to') })
    if (failRecoveryMail) return route.fulfill({ status: 400, json: { code: 'email_address_not_authorized', msg: 'Email address not authorized' } })
    return route.fulfill({ json: {} })
  }
  if (path.endsWith('/user')) {
    if (request.method() === 'PUT') passwordUpdates.push(request.postDataJSON())
    return route.fulfill({ json: user(tokenOwner(request) ?? ownerA) })
  }
  if (path.endsWith('/logout')) return route.fulfill({ status: 204 })
  return route.fulfill({ json: {} })
})
await page.route('**/api/**', async (route) => {
  const request = route.request()
  const url = new URL(request.url())
  const owner = tokenOwner(request)
  assert.ok([ownerA, ownerB].includes(owner))
  const method = request.method()
  const input = request.postData() ? request.postDataJSON() : null
  if (url.pathname === '/api/profile') {
    profileWrites.push({ owner, input })
    if (failProfileSave) return route.fulfill({ status: 503, json: { error: 'テスト用の設定保存エラー' } })
    const profile = profiles.get(owner)
    if ('displayName' in input) profile.name = input.displayName
    if ('dailyGoal' in input) profile.daily_goal = input.dailyGoal
    if ('aiReflectionEnabled' in input) profile.ai_reflection_enabled = input.aiReflectionEnabled
    return route.fulfill({ json: { id: owner, ...profile } })
  }
  if (url.pathname === '/api/export') {
    if (failExport) return route.fulfill({ status: 503, json: { error: 'テスト用のダウンロードエラー' } })
    return route.fulfill({ json: { version: 1, exportedAt: '2026-10-06T03:00:00Z', habits: habits.filter((row) => row.user_id === owner).map(({ user_id, ...row }) => row), records: records.filter((row) => row.user_id === owner).map((row) => ({ id: row.id, habitId: row.habit_id, completedDate: row.date, completed: row.completed, note: row.memo, createdAt: row.created_at })) } })
  }
  if (url.pathname === '/api/data') {
    if (method === 'DELETE') {
      for (let i = habits.length - 1; i >= 0; i--) if (habits[i].user_id === owner) habits.splice(i, 1)
      for (let i = records.length - 1; i >= 0; i--) if (records[i].user_id === owner) records.splice(i, 1)
      return route.fulfill({ status: 204 })
    }
    apiReads.push(owner)
    if (simulateFailure) return route.fulfill({ status: 503, json: { error: 'テスト用の通信エラー' } })
    const profile = profiles.get(owner)
    return route.fulfill({ json: { user: { id: owner, email: user(owner).email, name: profile.name }, preferences: { dailyGoal: profile.daily_goal, aiReflectionEnabled: profile.ai_reflection_enabled, notificationsEnabled: false }, habits: habits.filter((habit) => habit.user_id === owner).map((row) => ({ id: row.id, name: row.name, icon: row.icon, frequencyType: row.frequency_type, targetPerWeek: row.target_per_week, targetPerMonth: row.target_per_month, selectedDays: row.selectedDays ?? row.selected_days, startDate: row.start_date, endDate: row.end_date, createdAt: row.created_at, tone: 'mint' })), records: records.filter((row) => row.user_id === owner && row.completed).map((row) => ({ id: row.id, habitId: row.habit_id, completedDate: row.date, note: row.memo, amount: row.amount, createdAt: row.created_at })) } })
  }
  const dbHabit = (values) => ({ name: values.name, icon: values.icon, frequency_type: values.frequencyType, target_per_week: values.targetPerWeek, target_per_month: values.targetPerMonth, selected_days: values.selectedDays, start_date: values.startDate, end_date: values.endDate, tone: 'mint' })
  if (url.pathname === '/api/habits' && method === 'POST') {
    const row = { ...dbHabit(input), id: `habit-${nextId++}`, user_id: owner, created_at: '2026-10-06T03:00:00Z' }
    habits.push(row)
    return route.fulfill({ json: row })
  }
  if (url.pathname.startsWith('/api/habits/')) {
    const id = url.pathname.split('/').at(-1)
    const index = habits.findIndex((habit) => habit.id === id && habit.user_id === owner)
    assert.ok(index >= 0)
    if (method === 'DELETE') { habits.splice(index, 1); return route.fulfill({ status: 204 }) }
    Object.assign(habits[index], dbHabit(input))
    return route.fulfill({ json: habits[index] })
  }
  if (url.pathname === '/api/records') {
    const habitId = input?.habitId ?? url.searchParams.get('habitId')
    const date = input?.completedDate ?? url.searchParams.get('date')
    assert.ok(habits.some((habit) => habit.id === habitId && habit.user_id === owner))
    let row = records.find((record) => record.habit_id === habitId && record.date === date && record.user_id === owner)
    if (method === 'DELETE') { row.completed = false; return route.fulfill({ status: 204 }) }
    if (!row) { row = { id: `record-${nextId++}`, user_id: owner, habit_id: habitId, date, created_at: '2026-10-06T03:00:00Z' }; records.push(row) }
    row.completed = true
    if ('note' in input) row.memo = input.note
    return route.fulfill({ json: row })
  }
  return route.fulfill({ json: {} })
})

const login = async (email = 'a@example.invalid') => {
  await page.getByLabel('メールアドレス', { exact: true }).fill(email)
  await page.getByLabel('パスワード', { exact: true }).fill('Test-password-only-123!')
  await page.getByRole('button', { name: 'ログインする' }).click()
  await page.getByRole('heading', { name: '今日の習慣', exact: true }).waitFor()
}
const nav = (label) => page.locator('.bottom-navigation').getByRole('button', { name: label, exact: true })
const create = async (name, frequency, count) => {
  await nav('追加').click()
  await page.getByLabel('どんな習慣？').fill(name)
  await noOverflow(testWidth)
  await measureTouch('habitNameInput', page.getByLabel('どんな習慣？'))
  if (frequency) await page.getByRole('button', { name: frequency }).click()
  if (count && frequency === '週に何回か') await page.getByLabel('週の目標', { exact: true }).selectOption(String(count))
  if (count && frequency === '月に何回か') await page.getByLabel('月の目標', { exact: true }).selectOption(String(count))
  if (frequency === '週に何回か' || frequency === '月に何回か') {
    await page.getByRole('button', { name: '詳細設定（アイコン・目標・通知）' }).click()
    await page.getByLabel('開始日', { exact: true }).fill('2026-01-01')
  }
  await page.getByRole('button', { name: '習慣を作成', exact: false }).click()
  await page.getByRole('heading', { name: '今日の習慣', exact: true }).waitFor()
  return habits.at(-1)
}
const card = (name) => page.locator('.today-section .habit-card').filter({ has: page.getByText(name, { exact: true }) })
const noOverflow = async (width) => {
  await page.setViewportSize({ width, height: 844 })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, `horizontal overflow at ${width}px`)
}

try {
  await page.goto(appUrl)
  await page.getByRole('button', { name: 'ログインする', exact: true }).waitFor()
  await noOverflow(testWidth)
  await measureTouch('loginInputs', page.locator('.auth-field input'))
  await measureTouch('loginSubmit', page.locator('.auth-submit'))
  await page.getByRole('button', { name: 'パスワードを忘れた場合', exact: true }).click()
  await page.getByLabel('メールアドレス', { exact: true }).fill('a@example.invalid')
  failRecoveryMail = true
  await page.getByRole('button', { name: '再設定メールを送信', exact: false }).click()
  await page.getByRole('alert').filter({ hasText: 'SMTP' }).waitFor()
  failRecoveryMail = false
  await page.getByRole('button', { name: '再設定メールを送信', exact: false }).click()
  await page.getByRole('status').filter({ hasText: '送信可能な場合' }).waitFor()
  assert.equal(recoveryRequests.length, 2)
  assert.equal(recoveryRequests[1].redirect, new URL('/?recovery=1', appUrl).href)
  assert.equal(recoveryRequests[1].body.email, 'a@example.invalid')
  await page.getByRole('button', { name: 'ログイン画面に戻る', exact: true }).click()
  await page.getByRole('button', { name: 'アカウントを作成する', exact: true }).click()
  await page.getByLabel('表示名', { exact: true }).fill('テストA')
  await page.getByLabel('メールアドレス', { exact: true }).fill('a@example.invalid')
  await page.getByLabel('パスワード', { exact: true }).fill('Test-password-only-123!')
  await page.getByRole('button', { name: 'アカウントを作成', exact: false }).first().click()
  await page.getByText('確認メールを送信しました。メール内のリンクを開いてからログインしてください。', { exact: true }).waitFor()
  await page.getByRole('button', { name: 'ログイン画面に戻る' }).click()
  await login()
  await page.getByText('今日の習慣はまだありません', { exact: true }).waitFor()
  await page.getByRole('region', { name: '初めての使い方' }).waitFor()
  assert.match(await page.locator('.getting-started').innerText(), /メモは任意/)
  const daily = await create('読書')
  await card('読書').waitFor()
  await card('読書').getByRole('button', { name: '読書：未達成、完了にする', exact: true }).click()
  await card('読書').getByRole('button', { name: '読書：達成済み、取り消す', exact: true }).waitFor()
  assert.equal(records.filter((record) => record.habit_id === daily.id).length, 1)
  await page.reload()
  await card('読書').getByRole('button', { name: '読書：達成済み、取り消す', exact: true }).waitFor()
  await card('読書').getByRole('button', { name: '読書：達成済み、取り消す', exact: true }).click()
  await card('読書').getByRole('button', { name: '読書：未達成、完了にする', exact: true }).waitFor()
  await card('読書').getByRole('button', { name: '読書：未達成、完了にする', exact: true }).click()
  await card('読書').getByRole('button', { name: '読書：達成済み、取り消す', exact: true }).waitFor()
  assert.equal(records.filter((record) => record.habit_id === daily.id).length, 1)
  const weekly = await create('週の習慣', '週に何回か', 2)
  const monthly = await create('月の習慣', '月に何回か', 2)
  await create('平日の習慣', '平日のみ')
  const selected = await create('月水金', '曜日を選ぶ')
  assert.deepEqual(selected.selected_days, [1, 3, 5])
  assert.equal(await card('月水金').count(), 0)
  assert.equal(await card('平日の習慣').count(), 1)
  assert.equal(await card('週の習慣').count(), 1)
  assert.equal(await card('月の習慣').count(), 1)
  records.push(...['2026-09-21', '2026-09-23', '2026-09-28', '2026-10-02'].map((date) => ({ id: `record-${nextId++}`, user_id: ownerA, habit_id: weekly.id, date, completed: true, created_at: `${date}T03:00:00Z` })))
  records.push(...['2026-10-01', '2026-10-02'].map((date) => ({ id: `record-${nextId++}`, user_id: ownerA, habit_id: monthly.id, date, completed: true, created_at: `${date}T03:00:00Z` })))
  await page.reload()
  await card('週の習慣').getByText('🔥 2週連続', { exact: true }).waitFor()
  assert.equal(await card('月の習慣').count(), 0)
  for (const width of [320, 360, 375, 390, 430, 768, 1280]) await noOverflow(width)
  await page.setViewportSize({ width: testWidth, height: 844 })
  const height = await card('読書').locator('.complete-button').evaluate((element) => element.getBoundingClientRect().height)
  assert.ok(height >= 44)
  await measureTouch('completion', card('読書').locator('.complete-button'))
  await measureTouch('editDelete', card('読書').locator('.habit-card__manage-button'))
  await page.screenshot({ path: screenshotPath('mobile'), fullPage: true })
  await card('読書').getByRole('button', { name: '読書の詳細を見る', exact: true }).click()
  await page.getByRole('button', { name: 'メモを追加', exact: true }).click()
  await page.locator('.note-dialog__input').fill('テストのメモ')
  await page.getByRole('button', { name: 'メモを保存', exact: true }).click()
  await page.locator('.note-list').getByText('テストのメモ', { exact: true }).waitFor()
  await page.getByRole('button', { name: '編集する', exact: false }).click()
  await page.getByLabel('どんな習慣？').fill('読書を編集')
  await page.getByRole('button', { name: '月に何回か' }).click()
  await page.getByLabel('月の目標', { exact: true }).selectOption('31')
  await page.getByRole('button', { name: '変更を保存' }).click()
  await page.getByRole('heading', { name: '読書を編集', exact: true }).waitFor()
  for (const width of [320, 375, 390, 430]) await noOverflow(width)
  await page.setViewportSize({ width: testWidth, height: 844 })
  assert.equal(habits.find((habit) => habit.id === daily.id).target_per_month, 31)
  await nav('設定').click()
  await noOverflow(testWidth)
  await measureTouch('profileInputs', page.locator('.settings-card .name-input, .settings-card .goal-input'))
  assert.equal(await page.getByText('AIによる振り返り', { exact: true }).count(), 0)
  await page.getByText('自動振り返り', { exact: true }).waitFor()
  const writesBefore = profileWrites.length
  await page.getByLabel('表示名', { exact: true }).fill('新しい表示名')
  await page.getByLabel('今日のリズムの目標', { exact: true }).fill('12')
  assert.equal(profileWrites.length, writesBefore, 'typing must not send profile requests')
  await page.getByRole('button', { name: '設定を保存', exact: true }).click()
  await page.getByRole('status').filter({ hasText: '表示名と1日の目標を保存しました' }).waitFor()
  assert.equal(profileWrites.length, writesBefore + 1)
  assert.deepEqual(profileWrites.at(-1).input, { displayName: '新しい表示名', dailyGoal: 12 })
  await page.getByLabel('表示名', { exact: true }).fill('失敗後に再試行')
  failProfileSave = true
  await page.getByRole('button', { name: '設定を保存', exact: true }).click()
  await page.getByRole('alert').filter({ hasText: 'テスト用の設定保存エラー' }).waitFor()
  assert.equal(await page.getByLabel('表示名', { exact: true }).inputValue(), '失敗後に再試行')
  assert.equal(profiles.get(ownerA).name, '新しい表示名')
  failProfileSave = false
  await page.getByRole('button', { name: '設定を保存', exact: true }).click()
  await page.getByRole('status').filter({ hasText: '表示名と1日の目標を保存しました' }).waitFor()
  await page.getByRole('checkbox', { name: '自動振り返りを有効にする', exact: true }).uncheck()
  await nav('統計').click()
  assert.equal(await page.getByRole('heading', { name: '自動振り返り', exact: true }).count(), 0)
  await nav('設定').click()
  await page.getByRole('checkbox', { name: '自動振り返りを有効にする', exact: true }).check()
  await nav('統計').click()
  await page.getByRole('heading', { name: '自動振り返り', exact: true }).waitFor()
  await nav('設定').click()
  const formLink = page.locator('.settings-card').getByRole('link', { name: 'フィードバックを送る（外部フォーム）', exact: true })
  assert.equal(await formLink.count(), process.env.EXPECTED_FEEDBACK_URL ? 1 : 0)
  if (process.env.EXPECTED_FEEDBACK_URL) {
    assert.equal(await formLink.getAttribute('href'), process.env.EXPECTED_FEEDBACK_URL)
    assert.equal(await formLink.getAttribute('rel'), 'noopener noreferrer')
    assert.equal(await formLink.getAttribute('target'), '_blank')
  }
  await page.getByRole('button', { name: '説明を開く', exact: true }).click()
  await page.getByRole('dialog', { name: 'データについて' }).waitFor()
  assert.match(await page.getByRole('dialog').innerText(), /メールアドレス.*表示名/s)
  await page.keyboard.press('Escape')
  assert.equal(await page.getByRole('dialog').count(), 0)
  records.push({ id: `record-${nextId++}`, user_id: ownerA, habit_id: daily.id, date: '2026-10-03', completed: false, memo: '取り消し済みのメモ', created_at: '2026-10-03T03:00:00Z' })
  failExport = true
  await page.getByRole('button', { name: 'JSONをダウンロード', exact: true }).click()
  await page.getByRole('alert').filter({ hasText: 'テスト用のダウンロードエラー' }).waitFor()
  failExport = false
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'JSONをダウンロード', exact: true }).click()])
  const exported = JSON.parse(await readFile(await download.path(), 'utf8'))
  assert.equal(exported.version, 1)
  assert.ok(exported.records.some((row) => row.completed === false && row.note === '取り消し済みのメモ'))
  assert.doesNotMatch(JSON.stringify(exported), /access_token|refresh_token|password|b@example.invalid/)
  for (const width of [320, 360, 390, 768]) await noOverflow(width)
  await page.setViewportSize({ width: testWidth, height: 844 })
  await page.screenshot({ path: screenshotPath('settings'), fullPage: true })
  await page.getByRole('button', { name: 'ログアウト', exact: true }).click()
  await page.getByRole('button', { name: 'ログインする' }).waitFor()
  assert.equal(await page.locator('.habit-card').count(), 0)
  await login()
  await card('読書を編集').getByRole('button', { name: '読書を編集：達成済み、取り消す', exact: true }).waitFor()
  await nav('設定').click()
  await page.getByRole('button', { name: 'ログアウト', exact: true }).click()
  await page.getByRole('button', { name: 'ログインする' }).waitFor()
  await login('b@example.invalid')
  await page.getByText('今日の習慣はまだありません', { exact: true }).waitFor()
  assert.equal(await page.locator('.habit-card').count(), 0)
  await nav('設定').click()
  await page.getByRole('button', { name: 'ログアウト', exact: true }).click()
  await page.getByRole('button', { name: 'ログインする' }).waitFor()
  await login()
  simulateFailure = true
  await page.reload()
  await page.getByRole('heading', { name: 'データを読み込めません' }).waitFor()
  assert.equal(await page.locator('.habit-card').count(), 0)
  simulateFailure = false
  await page.getByRole('button', { name: '再読み込み', exact: true }).click()
  await card('読書を編集').waitFor()
  await page.clock.fastForward(12 * 60 * 60 * 1000 + 60000)
  await card('月水金').waitFor()
  await card('週の習慣').getByRole('button', { name: '週の習慣：未達成、完了にする', exact: true }).click()
  await card('週の習慣').getByRole('button', { name: '週の習慣：達成済み、取り消す', exact: true }).waitFor()
  assert.equal(records.filter((record) => record.habit_id === weekly.id).at(-1).date, '2026-10-07')
  page.once('dialog', (dialog) => dialog.accept())
  await card('読書を編集').getByRole('button', { name: '読書を編集を削除', exact: true }).click()
  await page.waitForFunction(() => !document.querySelector('.today-section')?.textContent.includes('読書を編集'))
  assert.equal(habits.some((habit) => habit.id === daily.id), false)
  await nav('設定').click()
  await page.getByLabel('表示名', { exact: true }).waitFor()
  assert.equal(await page.getByLabel('表示名', { exact: true }).inputValue(), '失敗後に再試行')
  assert.equal(await page.getByLabel('今日のリズムの目標', { exact: true }).inputValue(), '12')
  habits.push({ id: 'keep-b', user_id: ownerB, name: 'Bの習慣', frequency_type: 'daily', start_date: '2026-01-01' })
  page.once('dialog', (dialog) => dialog.dismiss())
  await page.getByRole('button', { name: '自分のデータをリセット', exact: true }).click()
  assert.ok(habits.some((row) => row.user_id === ownerA))
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: '自分のデータをリセット', exact: true }).click()
  await page.getByText('今日の習慣はまだありません', { exact: true }).waitFor()
  assert.equal(habits.filter((row) => row.user_id === ownerA).length, 0)
  assert.equal(records.filter((row) => row.user_id === ownerA).length, 0)
  assert.ok(habits.some((row) => row.user_id === ownerB))
  const readsBeforeRecovery = apiReads.length
  const recovery = new URL('/?recovery=1', appUrl)
  recovery.hash = new URLSearchParams({ access_token: session(ownerA).access_token, refresh_token: 'test-recovery-refresh', expires_in: '3600', expires_at: '2100000000', token_type: 'bearer', type: 'recovery' }).toString()
  await page.goto(recovery.href)
  await page.getByLabel('新しいパスワード', { exact: true }).waitFor()
  assert.equal(apiReads.length, readsBeforeRecovery, 'recovery route must not load personal habit data')
  // Refresh after SDK consumed the token hash; the recovery marker keeps the form.
  await page.reload()
  await page.getByLabel('新しいパスワード', { exact: true }).waitFor()
  assert.equal(apiReads.length, readsBeforeRecovery)
  await page.getByLabel('新しいパスワード', { exact: true }).fill('New-password-test-only-123!')
  await page.getByLabel('新しいパスワード（確認）', { exact: true }).fill('Different-password-123!')
  await page.getByRole('button', { name: 'パスワードを変更', exact: true }).click()
  await page.getByRole('alert').filter({ hasText: '一致していません' }).waitFor()
  assert.equal(passwordUpdates.length, 0)
  await page.getByLabel('新しいパスワード（確認）', { exact: true }).fill('New-password-test-only-123!')
  await page.getByRole('button', { name: 'パスワードを変更', exact: true }).click()
  await page.getByRole('status').filter({ hasText: '新しいパスワードでログインしてください' }).waitFor()
  assert.equal(passwordUpdates.length, 1)
  assert.equal(passwordUpdates[0].password, 'New-password-test-only-123!')
  assert.equal(new URL(page.url()).searchParams.has('recovery'), false)
  assert.equal(new URL(page.url()).hash, '')
  assert.equal(await page.evaluate(() => localStorage.getItem('habit-helper-auth-session-v1')), null)
  await login()
  await nav('設定').click()
  await page.getByRole('button', { name: 'ログアウト', exact: true }).click()
  await page.getByRole('button', { name: 'ログインする' }).waitFor()
  await page.goto(new URL('/?recovery=1#error=access_denied&error_code=otp_expired', appUrl).href)
  await page.getByRole('alert').filter({ hasText: 'リンクが無効または期限切れ' }).waitFor()
  assert.equal(await page.getByLabel('新しいパスワード', { exact: true }).count(), 0)
  for (const width of [320, 390, 768]) await noOverflow(width)
  assert.deepEqual(errors, [])
  assert.ok(expectedErrors.length > 0, 'intentional 503 failure was exercised')
  console.log(JSON.stringify({ kind: 'control dimensions in CSS pixels', operationViewport: testWidth, touchSizes }))
  console.log(JSON.stringify({ result: 'PASS', kind: 'mocked Auth/DB UI', operationViewport: testWidth, verified: ['signup confirmation UI', 'login', 'habit create/edit/delete', 'frequency controls', 'completion/undo', 'refresh persistence', 'streak labels', 'memo', 'logout/relogin', 'account switch', 'data-error retry', 'midnight date rollover', '320-1280px no overflow', '44px touch target', 'profile save once not per keystroke', 'profile failure preserves input and retry', 'automatic reflection toggle', 'data dialog', 'JSON download including undone memo and failure retry', 'optional feedback link', 'reset cancellation and owner isolation', 'recovery email and SMTP error', 'recovery route refresh without data access', 'password update mismatch and success', 'expired recovery link', 'no unexpected console errors'], expectedErrors: expectedErrors.length, screenshot: screenshotPath('settings') }))
} catch (error) {
  await page.screenshot({ path: screenshotPath('test-failure'), fullPage: true }).catch(() => {})
  console.error(JSON.stringify({ simulatedUiAtFailure: (await page.locator('body').innerText().catch(() => '')).slice(0, 2200), recoveryRequestCount: recoveryRequests.length, profileRequestCount: profileWrites.length }))
  throw error
} finally {
  await browser.close()
}
