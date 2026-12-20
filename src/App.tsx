import { FormEvent, useEffect, useState } from 'react'
import { ArrowRight, Eye, EyeOff, ShieldCheck, Sparkles } from 'lucide-react'
import { supabase } from './supabaseClient'
import type { Session } from '@supabase/supabase-js'

type Mode = 'signin' | 'signup' | 'reset'
const logo = 'https://i.postimg.cc/dQGbM0DR/kiya-equb2.png'

function translateAuthError(message: string) {
  const value = message.toLowerCase()
  if (value.includes('invalid login credentials')) return 'ኢሜይሉ ወይም የይለፍ ቃሉ ትክክል አይደለም። እንደገና ይሞክሩ።'
  if (value.includes('email not confirmed')) return 'እባክዎ በኢሜይልዎ የተላከውን የማረጋገጫ ሊንክ ይጫኑ።'
  if (value.includes('user already registered')) return 'ይህ ኢሜይል አስቀድሞ ተመዝግቧል። ወደ መለያዎ ይግቡ።'
  if (value.includes('password should be at least')) return 'የይለፍ ቃሉ ቢያንስ 8 ቁምፊዎች መሆን አለበት።'
  if (value.includes('rate limit') || value.includes('too many requests')) return 'ብዙ ጊዜ ሞክረዋል። እባክዎ ጥቂት ጊዜ ይጠብቁና እንደገና ይሞክሩ።'
  if (value.includes('network') || value.includes('fetch')) return 'የኢንተርኔት ግንኙነትዎን ያረጋግጡና እንደገና ይሞክሩ።'
  return 'ሂደቱ አልተሳካም። እባክዎ መረጃዎን ያረጋግጡና እንደገና ይሞክሩ።'
}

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
          setMessage('መለያዎ ተፈጥሯል። ወደ ኪያ እቁብ እንኳን በደህና መጡ።')
        } else {
          setMessage('ምዝገባዎ ተሳክቷል። እባክዎ ኢሜይልዎን ከፍተው የማረጋገጫ ሊንኩን ይጫኑ፤ ከዚያ ይግቡ።')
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
        setMessage('የመለያ መረጃዎን ለማደስ የሚያስችል ሊንክ በኢሜይልዎ ይላካል። ኢሜይሉን ያረጋግጡ።')
      }
    } catch (caught) {
      setError(caught instanceof Error ? translateAuthError(caught.message) : 'ስህተት ተፈጥሯል። እባክዎ እንደገና ይሞክሩ።')
    } finally {
      setLoading(false)
    }
  }

  async function signOut() {
    setLoading(true)
    const { error: authError } = await supabase.auth.signOut()
    setLoading(false)
    if (authError) setError(translateAuthError(authError.message))
  }

  if (!ready) return <main className="auth-page"><div className="loading-mark">ኪያ እቁብ</div></main>

  if (session) {
    return (
      <main className="auth-page">
        <section className="account-card">
          <a className="brand" href="/"><img src={logo} alt="የኪያ እቁብ አርማ"/><span>ኪያ <b>እቁብ</b></span></a>
          <div className="success-mark"><ShieldCheck size={28}/></div>
          <p className="eyebrow">መለያዎ ተረጋግጧል</p>
          <h1>ወደ <em>ኪያ እቁብ</em> እንኳን በደህና መጡ።</h1>
          <p className="auth-description">ወደ መለያዎ ገብተዋል። የአባልነት መለያዎ ከመለያዎ ጋር በደህና ተያይዟል።</p>
          <div className="uid-box"><span>የአባልነት መለያ ቁጥር</span><strong>{session.user.id}</strong></div>
          <p className="account-note">ይህንን መለያ ቁጥር በጥንቃቄ ይጠብቁ። የኪያ እቁብ መለያዎን ይለያል።</p>
          <button className="primary-button" onClick={() => void signOut()} disabled={loading}>{loading ? 'እየወጡ ነው…' : 'ውጣ'} <ArrowRight size={17}/></button>
          {error && <p className="form-error" role="alert">{error}</p>}
        </section>
      </main>
    )
  }

  return (
    <main className="auth-page">
      <div className="auth-glow auth-glow-one"/><div className="auth-glow auth-glow-two"/>
      <header className="auth-header">
        <a className="brand" href="/"><img src={logo} alt="የኪያ እቁብ አርማ"/><span>ኪያ <b>እቁብ</b></span></a>
        <a className="back-link" href="/">ወደ መነሻ ገጽ <ArrowRight size={15}/></a>
      </header>
      <div className="auth-layout">
        <section className="auth-story">
          <div className="eyebrow"><Sparkles size={14}/> በአንድነት እንጠናከራለን</div>
          <h1>በጋራ እንገንባ።<br/><em>ወደፊት እንራመድ።</em></h1>
          <p>ለእቁብ ቡድኖችዎ፣ ለመዋጮዎችዎ እና ለክፍያ ጥያቄዎችዎ አንድ የአባልነት መለያ። ማህበረሰብዎን በአንድ ቦታ ያገናኙ።</p>
          <div className="story-points"><span><ShieldCheck size={17}/> የግል የአባልነት መለያ</span><span><ShieldCheck size={17}/> ግልጽ የመዋጮ መዝገቦች</span><span><ShieldCheck size={17}/> የጋራ የእቁብ ደንቦች</span></div>
        </section>
        <section className="auth-card">
          <div className="card-heading">
            <p className="eyebrow">{mode === 'signup' ? 'ይጀምሩ' : mode === 'signin' ? 'እንኳን ተመለሱ' : 'የመለያ መልሶ ማግኛ'}</p>
            <h2>{mode === 'signup' ? 'አዲስ መለያ ይፍጠሩ' : mode === 'signin' ? 'ወደ ኪያ እቁብ ይግቡ' : 'የይለፍ ቃልዎን ይቀይሩ'}</h2>
            <p>{mode === 'signup' ? 'በደህንነት የተጠበቀ የአባልነት መለያ በመፍጠር ይቀላቀሉን።' : mode === 'signin' ? 'ወደ መለያዎ ለመግባት መረጃዎን ያስገቡ።' : 'የይለፍ ቃልዎን ለመቀየር ሊንክ ወደ ኢሜይልዎ እንልካለን።'}</p>
          </div>
          {mode !== 'reset' && <div className="mode-switch"><button className={mode === 'signup' ? 'active' : ''} onClick={() => switchMode('signup')} type="button">መመዝገቢያ</button><button className={mode === 'signin' ? 'active' : ''} onClick={() => switchMode('signin')} type="button">መግቢያ</button></div>}
          <form onSubmit={(event) => void handleSubmit(event)} className="auth-form">
            {mode === 'signup' && <label>ሙሉ ስም<input autoComplete="name" value={fullName} onChange={event => setFullName(event.target.value)} placeholder="ሙሉ ስምዎን ያስገቡ" minLength={2} maxLength={100} required/></label>}
            <label>ኢሜይል አድራሻ<input type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com" required/></label>
            {mode !== 'reset' && <label>የይለፍ ቃል<div className="password-wrap"><input type={showPassword ? 'text' : 'password'} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} value={password} onChange={event => setPassword(event.target.value)} placeholder="ቢያንስ 8 ቁምፊዎች" minLength={8} required/><button type="button" className="show-password" aria-label={showPassword ? 'የይለፍ ቃሉን ደብቅ' : 'የይለፍ ቃሉን አሳይ'} onClick={() => setShowPassword(value => !value)}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></div></label>}
            {mode === 'signin' && <button className="forgot-link" type="button" onClick={() => switchMode('reset')}>የይለፍ ቃልዎን ረሱ?</button>}
            {error && <p className="form-error" role="alert">{error}</p>}
            {message && <p className="form-message" role="status">{message}</p>}
            <button className="primary-button" type="submit" disabled={loading}>{loading ? 'እባክዎ ይጠብቁ…' : mode === 'signup' ? 'መለያ ይፍጠሩ' : mode === 'signin' ? 'ይግቡ' : 'የማስተካከያ ሊንክ ላክ'} <ArrowRight size={17}/></button>
          </form>
          {mode === 'reset' && <button className="back-to-signin" onClick={() => switchMode('signin')} type="button">ወደ መግቢያ ተመለስ</button>}
          <p className="legal-note"><ShieldCheck size={14}/> መለያዎ በSupabase የደህንነት ስርዓት ይጠበቃል።</p>
        </section>
      </div>
      <footer className="auth-footer"><span>© 2026 ኪያ እቁብ</span><span>አንድነት ጥንካሬያችን ነው።</span><span>ብር · ኢትዮጵያ</span></footer>
    </main>
  )
}

export default App
