import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { ProfileSettings } from '../pilot'
import { DataInfoDialog, FeedbackLink, feedbackUrl } from './DataInfoDialog'

type SettingsViewProps = ProfileSettings & {
  email: string
  onSaveProfile: (values: ProfileSettings) => Promise<void>
  onExport: () => Promise<void>
  onReset: () => void
  onSignOut: () => void
  notificationsEnabled: boolean
  aiReflectionEnabled: boolean
  notificationPermission: 'default' | 'granted' | 'denied' | 'unsupported'
  onEnableNotifications: () => void
  onDisableNotifications: () => void
  onTestNotification: () => void
  onAiReflectionChange: (enabled: boolean) => void
}

export function SettingsView({ displayName, email, dailyGoal, onSaveProfile, onExport, onReset, onSignOut, notificationsEnabled, aiReflectionEnabled, notificationPermission, onEnableNotifications, onDisableNotifications, onTestNotification, onAiReflectionChange }: SettingsViewProps) {
  const [draftName, setDraftName] = useState(displayName)
  const [draftGoal, setDraftGoal] = useState(String(dailyGoal))
  const [saving, setSaving] = useState(false)
  const pending = useRef(false)
  const [saveError, setSaveError] = useState('')
  const [saveMessage, setSaveMessage] = useState('')
  const [showDataInfo, setShowDataInfo] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  const [exportMessage, setExportMessage] = useState('')
  const exportPending = useRef(false)
  const dirty = draftName.trim() !== displayName || draftGoal !== String(dailyGoal)

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (pending.current || !dirty) return
    setSaveError('')
    setSaveMessage('')
    const goal = Number(draftGoal)
    if (!draftName.trim() || draftName.trim().length > 20) { setSaveError('表示名は1〜20文字で入力してください'); return }
    if (!draftGoal.trim() || !Number.isInteger(goal) || goal < 1 || goal > 20) { setSaveError('1日の目標は1〜20の整数で入力してください'); return }
    pending.current = true
    setSaving(true)
    try {
      await onSaveProfile({ displayName: draftName.trim(), dailyGoal: goal })
      setDraftName(draftName.trim())
      setDraftGoal(String(goal))
      setSaveMessage('表示名と1日の目標を保存しました')
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : '保存できませんでした。入力内容は残っています。もう一度保存してください。')
    } finally {
      pending.current = false
      setSaving(false)
    }
  }

  const exportData = async () => {
    if (exportPending.current) return
    exportPending.current = true
    setExporting(true)
    setExportError('')
    setExportMessage('')
    try { await onExport(); setExportMessage('ダウンロードを開始しました。ダウンロード先を確認してください。') }
    catch (error) { setExportError(error instanceof Error ? error.message : 'ダウンロードできませんでした。再試行してください。') }
    finally { exportPending.current = false; setExporting(false) }
  }

  const notificationDescription = notificationPermission === 'unsupported'
    ? 'このブラウザは通知に対応していません。通知なしで通常利用できます。'
    : notificationPermission === 'denied'
      ? '通知はブロックされていますが、習慣の作成や記録はそのまま利用できます。'
      : notificationsEnabled ? 'アプリを開いている間、設定した時刻にお知らせします。' : '通知は任意です。許可しなくても通常利用できます。'

  return <div className="page-frame">
    <div className="page-heading"><span className="eyebrow">PREFERENCES</span><h1>設定</h1><p>Habit Helperをあなたのペースに合わせて整えます。</p></div>
    <div className="settings-card">
      <div className="settings-profile"><span className="profile-avatar profile-avatar--large">{displayName.slice(0, 1)}</span><div><strong>{displayName}さん</strong><span>{email}</span></div><span className="settings-status">クラウド保存</span></div>
      <form className="profile-settings-form" onSubmit={save}>
        <div className="settings-row settings-row--name"><div><label htmlFor="profile-name"><strong>表示名</strong></label><span>アプリに表示する名前です。</span></div><input id="profile-name" className="name-input" type="text" value={draftName} required maxLength={20} disabled={saving} onChange={(event) => { setDraftName(event.target.value); setSaveMessage('') }} /></div>
        <div className="settings-row settings-row--goal"><div><label htmlFor="profile-goal"><strong>今日のリズムの目標</strong></label><span>進捗リングに表示する、1日の目標習慣数です。</span></div><div className="goal-control"><input id="profile-goal" className="goal-input" type="number" min="1" max="20" step="1" required value={draftGoal} disabled={saving} onChange={(event) => { setDraftGoal(event.target.value); setSaveMessage('') }} /><span>習慣</span></div></div>
        <p className="settings-help">入力中は送信しません。変更後に「設定を保存」を押してください。</p>
        {saveError && <p className="settings-error" role="alert">保存できませんでした：{saveError} 入力内容を確認して再試行してください。</p>}
        {saveMessage && <p className="settings-message" role="status">{saveMessage}</p>}
        <div className="settings-save"><button className="button button--primary button--small" type="submit" disabled={saving || !dirty} aria-busy={saving}>{saving ? '保存中…' : '設定を保存'}</button></div>
      </form>
      <div className="settings-row"><div><strong>データについて</strong><span>保存先、公開範囲、削除方法を確認できます。</span></div><button type="button" className="button button--ghost button--small" onClick={() => setShowDataInfo(true)}>説明を開く</button></div>
      <div className="settings-row settings-row--notifications"><div><strong>習慣の通知（任意）</strong><span>{notificationDescription}</span></div><div className="notification-actions">{notificationsEnabled && notificationPermission === 'granted' ? <><button className="button button--ghost button--small" onClick={onDisableNotifications}>通知を停止</button><button className="button button--secondary button--small" onClick={onTestNotification}>テスト通知</button></> : <button className="button button--primary button--small" onClick={onEnableNotifications} disabled={notificationPermission === 'unsupported'}>通知を有効にする</button>}</div></div>
      <p className="notification-note">通知はアプリを開いている間だけ動作します。閉じた状態でのバックグラウンド通知や、スマホの完全なプッシュ通知には対応していません。端末の省電力設定などで遅れる場合があります。未完了なら1時間おきに最大3回再通知します。</p>
      <div className="settings-row settings-row--ai"><div><strong>自動振り返り</strong><span>ブラウザ内のルールで記録を集計します。生成AIではなく、外部AIにデータは送りません。</span></div><label className="switch-control"><input type="checkbox" checked={aiReflectionEnabled} onChange={(event) => onAiReflectionChange(event.target.checked)} /><span className="switch-control__track" aria-hidden="true"><span /></span><span className="sr-only">自動振り返りを有効にする</span></label></div>
      {feedbackUrl && <div className="settings-row settings-row--stack"><div><strong>フィードバック</strong><span>困ったことや使い心地を教えてください。送信は任意です。パスワードや確認リンクは送らないでください。</span></div><FeedbackLink /></div>}
      <div className="settings-row settings-row--stack"><div><strong>習慣・記録をダウンロード</strong><span>取り消した記録とメモも含めてJSONで持ち出します。データは削除されません。</span></div><button type="button" className="button button--secondary button--small" disabled={exporting} aria-busy={exporting} onClick={exportData}>{exporting ? '準備中…' : 'JSONをダウンロード'}</button></div>
      {exportError && <p className="settings-error" role="alert">{exportError}</p>}
      {exportMessage && <p className="settings-message" role="status">{exportMessage}</p>}
      <div className="settings-row"><div><strong>ログイン中のアカウント</strong><span>{email}</span></div><button className="button button--ghost button--small" onClick={onSignOut}>ログアウト</button></div>
      <div className="settings-row settings-row--stack"><div><strong>アカウント全体の削除</strong><span>現在は招待してくれた人へ依頼してください。下のリセットではアカウントは削除されません。</span></div><button type="button" className="text-button" onClick={() => setShowDataInfo(true)}>削除方法を確認</button></div>
      <div className="settings-danger"><p>リセットは習慣・達成記録・メモを削除します。メールアドレスとプロフィールは残ります。元に戻せないため、必要なら先にダウンロードしてください。</p><button className="reset-button" onClick={onReset}>自分のデータをリセット</button></div>
    </div>
    {showDataInfo && <DataInfoDialog onClose={() => setShowDataInfo(false)} />}
  </div>
}
