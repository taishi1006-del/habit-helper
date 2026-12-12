import { createClient } from '@supabase/supabase-js'
import { hasAuthRedirectError, isPasswordRecoveryLocation } from './pilot'

// Capture before the SDK consumes/clears the callback hash.
export const initialPasswordRecovery = isPasswordRecoveryLocation(window.location)
export const initialAuthRedirectError = hasAuthRedirectError(window.location)

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()

export const supabaseConfigError = !url || !publishableKey
  ? 'Supabase接続設定がありません。VITE_SUPABASE_URLとVITE_SUPABASE_PUBLISHABLE_KEYを設定してください'
  : ''

export const supabase = url && publishableKey
  ? createClient(url, publishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null
