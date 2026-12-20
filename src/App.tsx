import { FormEvent, useEffect, useState } from 'react'
import { ArrowRight, Eye, EyeOff, ShieldCheck, Sparkles } from 'lucide-react'
import { supabase } from './supabaseClient'
import type { Session } from '@supabase/supabase-js'

type Mode = 'signin' | 'signup' | 'reset'

const logo = 'https://i.postimg.cc/dQGbM0DR/kiya-equb2.png'

function App() {
  const [mode, setMode] = useState<Mode>('signup')
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let mounted = true
    supabase.auth.getSession().then(({ data }) => {
      if (mounted) {
        setSession(data.session)
        setReady(true)
      }
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
    })
    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [])

  function switchMode(next: Mode) {
    setMode(next)
    setError('')
    setMessage('')
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setMessage('')
    setLoading(true)
    try {
      if (mode === 'signup') {
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(),
          password,
          options: { data: { full_name: fullName.trim() }, emailRedirectTo: window.location.origin },
        })
        if (authError) throw authError
        if (data.session) {
          setMessage('Your account is ready. Welcome to Kiya Equb.')
        } else {
          setMessage('Account created. Please check your email and confirm your address before signing in.')
          setMode('signin')
        }
      } else if (mode === 'signin') {
        const { error: authError } = await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password,
        })
        if (authError) throw authError
      } else {
        const { error: authError } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
          redirectTo: window.location.origin,
        })
        if (authError) throw authError
        setMessage('If an account exists for that email, a password reset link will be sent.')
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Something went wrong. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  async function signOut() {
    setLoading(true)
    const { error: authError } = await supabase.auth.signOut()
    setLoading(false)
    if (authError) setError(authError.message)
  }

  if (!ready) return <main className="auth-page"><div className="loading-mark">KIYA EQUb</div></main>

  if (session) {
    return (
      <main className="auth-page">
        <section className="account-card">
          <a className="brand" href="/"><img src={logo} alt="Kiya Equb logo"/><span>Kiya <b>Equb</b></span></a>
          <div className="success-mark"><ShieldCheck size={28}/></div>
          <p className="eyebrow">ACCOUNT VERIFIED</p>
          <h1>Welcome to <em>Kiya Equb.</em></h1>
          <p className="auth-description">You are signed in. Your member identity is securely connected to your account.</p>
          <div className="uid-box"><span>YOUR MEMBER UID</span><strong>{session.user.id}</strong></div>
          <p className="account-note">Keep this ID private. It identifies your Kiya Equb account.</p>
          <button className="primary-button" onClick={() => void signOut()} disabled={loading}>{loading ? 'Signing out…' : 'Sign out'} <ArrowRight size={17}/></button>
          {error && <p className="form-error" role="alert">{error}</p>}
        </section>
      </main>
    )
  }

  return (
    <main className="auth-page">
      <div className="auth-glow auth-glow-one"/><div className="auth-glow auth-glow-two"/>
      <header className="auth-header">
        <a className="brand" href="/"><img src={logo} alt="Kiya Equb official logo"/><span>Kiya <b>Equb</b></span></a>
        <a className="back-link" href="/">Back to homepage <ArrowRight size={15}/></a>
      </header>
      <div className="auth-layout">
        <section className="auth-story">
          <div className="eyebrow"><Sparkles size={14}/> COMMUNITY, MADE STRONGER</div>
          <h1>Build together.<br/><em>Move forward.</em></h1>
          <p>One account for your Equb circles, contributions and payout requests. Your community, connected in one place.</p>
          <div className="story-points"><span><ShieldCheck size={17}/> Personal member identity</span><span><ShieldCheck size={17}/> Clear contribution records</span><span><ShieldCheck size={17}/> Shared Equb rules</span></div>
        </section>
        <section className="auth-card">
          <div className="card-heading">
            <p className="eyebrow">{mode === 'signup' ? 'GET STARTED' : mode === 'signin' ? 'WELCOME BACK' : 'ACCOUNT RECOVERY'}</p>
            <h2>{mode === 'signup' ? 'Create your account' : mode === 'signin' ? 'Sign in to Kiya' : 'Reset your password'}</h2>
            <p>{mode === 'signup' ? 'Join your community with a secure member account.' : mode === 'signin' ? 'Enter your details to continue to your account.' : 'We will send a password reset link to your email.'}</p>
          </div>
          {mode !== 'reset' && <div className="mode-switch"><button className={mode === 'signup' ? 'active' : ''} onClick={() => switchMode('signup')} type="button">Create account</button><button className={mode === 'signin' ? 'active' : ''} onClick={() => switchMode('signin')} type="button">Sign in</button></div>}
          <form onSubmit={(event) => void handleSubmit(event)} className="auth-form">
            {mode === 'signup' && <label>Full name<input autoComplete="name" value={fullName} onChange={event => setFullName(event.target.value)} placeholder="Enter your full name" minLength={2} maxLength={100} required/></label>}
            <label>Email address<input type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com" required/></label>
            {mode !== 'reset' && <label>Password<div className="password-wrap"><input type={showPassword ? 'text' : 'password'} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} value={password} onChange={event => setPassword(event.target.value)} placeholder="At least 8 characters" minLength={8} required/><button type="button" className="show-password" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(value => !value)}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></div></label>}
            {mode === 'signin' && <button className="forgot-link" type="button" onClick={() => switchMode('reset')}>Forgot password?</button>}
            {error && <p className="form-error" role="alert">{error}</p>}
            {message && <p className="form-message" role="status">{message}</p>}
            <button className="primary-button" type="submit" disabled={loading}>{loading ? 'Please wait…' : mode === 'signup' ? 'Create account' : mode === 'signin' ? 'Sign in' : 'Send reset link'} <ArrowRight size={17}/></button>
          </form>
          {mode === 'reset' && <button className="back-to-signin" onClick={() => switchMode('signin')} type="button">Back to sign in</button>}
          <p className="legal-note"><ShieldCheck size={14}/> Your account is protected by Supabase authentication.</p>
        </section>
      </div>
      <footer className="auth-footer"><span>© 2026 Kiya Equb</span><span>Community is our strength.</span><span>ETB · Ethiopia</span></footer>
    </main>
  )
}

export default App
