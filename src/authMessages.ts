// Do not display provider responses verbatim: they can contain account details.
export const authErrorMessage = (error: { message?: string; code?: string; status?: number }) => {
  const message = String(error.message ?? '').toLowerCase()
  const code = String(error.code ?? '').toLowerCase()
  if (message.includes('invalid login credentials') || code === 'invalid_credentials') return 'メールアドレスまたはパスワードが正しくありません'
  if (message.includes('email not confirmed') || code === 'email_not_confirmed') return '確認メールのリンクを開いてからログインしてください'
  if (message.includes('user already registered') || code === 'user_already_exists') return 'このメールアドレスはすでに登録されています。ログインしてください'
  if (code === 'email_address_not_authorized' || /email.*not (?:authorized|allowed)/.test(message)) return 'メール送信先が制限されています。招待してくれた人に、Supabaseのメール送信設定（SMTP）の確認を依頼してください。'
  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit' || message.includes('email rate limit exceeded') || error.status === 429) return 'メール送信や認証の回数制限に達しました。しばらく待ってから再試行してください。届かない場合は招待してくれた人に連絡してください。'
  if (message.includes('smtp') || /(?:sending|send).*(?:email|mail)/.test(message)) return 'メールを送信できませんでした。招待してくれた人に、Supabaseのメール送信設定（SMTP）を確認してもらってください。'
  if (['otp_expired', 'flow_state_expired', 'flow_state_not_found', 'session_not_found'].includes(code) || message.includes('session missing')) return 'リンクが無効または期限切れです。再設定メールをもう一度送信してください。'
  if (code === 'same_password') return '現在とは異なるパスワードを入力してください。'
  if (code === 'weak_password') return 'パスワードが安全性の条件を満たしていません。長さや文字の組み合わせを見直してください。'
  if (message.includes('password') && (message.includes('6') || message.includes('short'))) return 'パスワードは6文字以上で入力してください'
  if (message.includes('fetch') || message.includes('network') || error.status === 0) return 'Supabaseに接続できません。接続情報とネットワークを確認してください'
  return '認証処理に失敗しました。時間をおいて再試行し、続く場合は招待してくれた人に連絡してください。'
}
