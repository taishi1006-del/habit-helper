import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { requestPasswordReset, signIn, signUp } from '../api'
import type { AuthSession } from '../api'
import { DataInfoDialog } from './DataInfoDialog'

export function AuthView({ initialError, initialMessage, onAuthenticated }: { initialError: string; initialMessage: string; onAuthenticated: (session: AuthSession) => void }) {
  const [mode, setMode] = useState<'login' | 'signup' | 'forgot'>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(initialError)
  const [message, setMessage] = useState(initialMessage)
  const [submitting, setSubmitting] = useState(false)
  const [showDataInfo, setShowDataInfo] = useState(false)
  const pending = useRef(false)

  const changeMode = (next: typeof mode) => {
    setMode(next)
    setPassword('')
    setError('')
    setMessage('')
  }
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (pending.current) return
    pending.current = true
    setError('')
    setMessage('')
    setSubmitting(true)
    try {
      if (mode === 'forgot') {
        await requestPasswordReset(email)
        setMessage('登録済みのメールアドレスで送信可能な場合、再設定メールが届きます。迷惑メールも確認してください。')
        return
      }
      const result = mode === 'login' ? await signIn(email, password) : await signUp(email, password, name)
      if (result?.access_token) onAuthenticated(result)
      else setMessage('確認メールを送信しました。メール内のリンクを開いてからログインしてください。')
    } catch (error) {
      setError(error instanceof Error ? error.message : '認証に失敗しました')
    } finally { pending.current = false; setSubmitting(false) }
  }

  return <div className="auth-shell"><div className="auth-card">
    <div className="auth-brand"><span className="brand-mark">hh</span><strong>Habit Helper</strong></div>
    <span className="eyebrow">YOUR PRIVATE RHYTHM</span>
    <h1>{mode === 'login' ? 'おかえりなさい。' : mode === 'forgot' ? 'パスワードを再設定' : '習慣を始めよう。'}</h1>
    <p className="auth-card__description">{mode === 'forgot' ? '登録したメールアドレスを入力してください。メールのリンクから新しいパスワードを設定できます。' : 'ログインすると、習慣・達成記録・メモをあなたのアカウントだけに保存できます。'}</p>
    <form onSubmit={submit}>
      {mode === 'signup' && <label className="auth-field"><span>表示名</span><input type="text" value={name} maxLength={20} autoComplete="name" placeholder="例：さき" disabled={submitting} onChange={(event) => setName(event.target.value)} /></label>}
      <label className="auth-field"><span>メールアドレス</span><input type="email" required value={email} autoComplete="email" placeholder="you@example.com" disabled={submitting} onChange={(event) => setEmail(event.target.value)} /></label>
      {mode !== 'forgot' && <label className="auth-field"><span>パスワード</span><input type="password" required minLength={6} value={password} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder="6文字以上" disabled={submitting} onChange={(event) => setPassword(event.target.value)} /></label>}
      {error && <p className="auth-error" role="alert">{error}</p>}
      {message && <p className="auth-message" role="status">{message}</p>}
      <button className="button button--primary auth-submit" type="submit" disabled={submitting}>{submitting ? '処理中…' : mode === 'login' ? 'ログインする' : mode === 'forgot' ? '再設定メールを送信' : 'アカウントを作成'} <span aria-hidden="true">→</span></button>
    </form>
    {mode === 'login' && <button className="auth-switch" type="button" disabled={submitting} onClick={() => changeMode('forgot')}>パスワードを忘れた場合</button>}
    <button className="auth-switch" type="button" disabled={submitting} onClick={() => changeMode(mode === 'login' ? 'signup' : 'login')}>{mode === 'login' ? 'アカウントを作成する' : 'ログイン画面に戻る'}</button>
    <button className="auth-switch" type="button" onClick={() => setShowDataInfo(true)}>データについて</button>
    <p className="auth-footnote">データはアカウント単位で分離され、他のユーザーからは見えません。</p>
  </div>{showDataInfo && <DataInfoDialog onClose={() => setShowDataInfo(false)} />}</div>
}
