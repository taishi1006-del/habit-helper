import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { updateRecoveredPassword } from '../api'

export function PasswordRecoveryView({ checking, ready, onComplete, onBack }: { checking: boolean; ready: boolean; onComplete: () => Promise<void>; onBack: () => Promise<void> }) {
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const pending = useRef(false)
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (pending.current || !ready) return
    setError('')
    if (password.length < 6) { setError('パスワードは6文字以上で入力してください'); return }
    if (password !== confirmation) { setError('2つのパスワードが一致していません'); return }
    pending.current = true
    setSubmitting(true)
    try {
      await updateRecoveredPassword(password)
      setPassword('')
      setConfirmation('')
      await onComplete()
    } catch (error) {
      setError(error instanceof Error ? error.message : 'パスワードを変更できませんでした。再設定メールをもう一度送信してください。')
    } finally { pending.current = false; setSubmitting(false) }
  }
  return <div className="auth-shell"><div className="auth-card">
    <div className="auth-brand"><span className="brand-mark">hh</span><strong>Habit Helper</strong></div>
    <h1>新しいパスワード</h1>
    {checking ? <p role="status">再設定リンクを確認しています…</p> : ready ? <>
      <p className="auth-card__description">新しいパスワードを入力してください。変更後はログインし直します。</p>
      <form onSubmit={submit}>
        <label className="auth-field"><span>新しいパスワード</span><input type="password" required minLength={6} autoComplete="new-password" value={password} disabled={submitting} onChange={(event) => setPassword(event.target.value)} /></label>
        <label className="auth-field"><span>新しいパスワード（確認）</span><input type="password" required minLength={6} autoComplete="new-password" value={confirmation} disabled={submitting} onChange={(event) => setConfirmation(event.target.value)} /></label>
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button type="submit" className="button button--primary auth-submit" disabled={submitting}>{submitting ? '変更中…' : 'パスワードを変更'}</button>
      </form>
    </> : <p className="auth-error" role="alert">リンクが無効または期限切れです。ログイン画面の「パスワードを忘れた場合」から、再設定メールをもう一度送信してください。</p>}
    <button type="button" className="auth-switch" disabled={submitting} onClick={() => { void onBack() }}>ログイン画面に戻る</button>
  </div></div>
}
