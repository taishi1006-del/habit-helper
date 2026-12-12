import { useEffect, useRef } from 'react'
import { getFeedbackUrl } from '../pilot'

export const feedbackUrl = getFeedbackUrl(import.meta.env.VITE_FEEDBACK_URL)

export function FeedbackLink() {
  return feedbackUrl ? <a className="button button--secondary button--small" href={feedbackUrl} target="_blank" rel="noopener noreferrer">フィードバックを送る（外部フォーム）</a> : null
}

export function DataInfoDialog({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => { if (element?.open) element.close() }
  }, [])

  return <dialog ref={dialog} className="data-dialog" aria-labelledby="data-info-title" onCancel={onClose}>
    <h2 id="data-info-title">データについて</h2>
    <dl>
      <dt>保存するもの・保存先</dt>
      <dd>メールアドレス、表示名、習慣、頻度・通知などの設定、達成記録、メモをSupabaseに保存します。習慣データはアプリのAPI（Vercel）を経由します。</dd>
      <dt>誰が見られるか</dt>
      <dd>ログインした本人のデータだけを表示・操作する仕組みです。他の一般利用者には公開されません。運営者は保守や削除対応のため管理画面から確認できる場合があります。</dd>
      <dt>端末内と外部サービス</dt>
      <dd>ログイン維持用の情報と通知の重複防止履歴を、このブラウザにも保存します。共用端末では利用後にログアウトしてください。外部フォントを読み込み、Vercel・Supabaseには標準の運用ログが残る場合があります。</dd>
      <dt>自動振り返り・利用状況</dt>
      <dd>自動振り返りはブラウザ内のルールに基づく集計です。生成AIではなく、外部AIに習慣やメモを送りません。操作イベントの解析や広告・第三者解析サービスは追加していません。</dd>
      <dt>持ち出しと削除</dt>
      <dd>設定の「習慣・記録をダウンロード」で、取り消し済みの記録・メモも含むJSONを保存できます。パスワードやアクセストークンは含みません。共有端末への保存やファイルの扱いに注意してください。</dd>
      <dd>「自分のデータをリセット」は習慣・達成記録・メモを削除しますが、メールアドレス・プロフィール・ログイン用アカウントは残ります。削除前に必要なデータをダウンロードしてください。</dd>
      <dd>アカウント全体の削除は現在、招待してくれた人への依頼が必要です。本人確認後に管理者が対応します。バックアップ・運用ログの削除時期は各サービスの保持設定に従います。</dd>
      <dt>問い合わせ・フィードバック</dt>
      <dd>{feedbackUrl ? <>外部フォームから連絡できます。送信内容はフォーム提供先にも保存されるため、その案内を確認してください。<br /><FeedbackLink /></> : '招待してくれた人に直接連絡してください。'} パスワード・確認メールのリンク・アクセストークンは送らないでください。</dd>
    </dl>
    <button type="button" className="button button--primary" onClick={onClose} autoFocus>閉じる</button>
  </dialog>
}
