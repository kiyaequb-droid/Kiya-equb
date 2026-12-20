import { FormEvent, useEffect, useState } from 'react'
import { ArrowRight, ArrowDownToLine, ArrowUpFromLine, Eye, EyeOff, ShieldCheck, Sparkles, MailCheck, Users, Clock3, LayoutDashboard, History as HistoryIcon, UserRound } from 'lucide-react'
import { supabase } from './supabaseClient'
import type { Session } from '@supabase/supabase-js'

type Mode = 'signin' | 'signup' | 'reset'
const logo = 'https://i.postimg.cc/dQGbM0DR/kiya-equb2.png'

function translateAuthError(message: string) {
  const value = message.toLowerCase()
  if (value.includes('invalid login credentials')) return 'ኢሜይሉ ወይም የይለፍ ቃሉ ትክክል አይደለም። እንደገና ይሞክሩ።'
  if (value.includes('email not confirmed')) return 'እባክዎ ኢሜይልዎን በስድስት አሃዝ ኮድ ያረጋግጡ።'
  if (value.includes('user already registered')) return 'ይህ ኢሜይል አስቀድሞ ተመዝግቧል። ወደ መለያዎ ይግቡ።'
  if (value.includes('password should be at least')) return 'የይለፍ ቃሉ ቢያንስ 8 ቁምፊዎች መሆን አለበት።'
  if (value.includes('token') || value.includes('otp') || value.includes('expired')) return 'የማረጋገጫ ኮዱ ትክክል አይደለም ወይም ጊዜው አልፎበታል። እንደገና ይሞክሩ።'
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
  const [otp, setOtp] = useState('')
  const [verificationPending, setVerificationPending] = useState(false)
  const [memberCode, setMemberCode] = useState('')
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

  useEffect(() => {
    let mounted = true
    async function loadMemberCode() {
      if (!session) {
        setMemberCode('')
        return
      }
      const { data, error: profileError } = await supabase
        .from('profiles')
        .select('member_code')
        .eq('id', session.user.id)
        .single()
      if (mounted && !profileError && data?.member_code) setMemberCode(data.member_code)
    }
    void loadMemberCode()
    return () => { mounted = false }
  }, [session])

  function switchMode(next: Mode) {
    setMode(next)
    setVerificationPending(false)
    setOtp('')
    setError('')
    setMessage('')
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setMessage('')
    setLoading(true)
    try {
      const cleanEmail = email.trim().toLowerCase()
      if (verificationPending) {
        const { error: verifyError } = await supabase.auth.verifyOtp({
          email: cleanEmail,
          token: otp.trim(),
          type: 'signup',
        })
        if (verifyError) throw verifyError
        setVerificationPending(false)
        setOtp('')
        setMessage('ኢሜይልዎ ተረጋግጧል። ወደ ኪያ እቁብ እንኳን በደህና መጡ!')
      } else if (mode === 'signup') {
        const { data, error: authError } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: { data: { full_name: fullName.trim() } },
        })
        if (authError) throw authError
        if (data.session) {
          setMessage('መለያዎ ተፈጥሯል። ወደ ኪያ እቁብ እንኳን በደህና መጡ።')
        } else {
          setVerificationPending(true)
          setMessage('የስድስት አሃዝ ማረጋገጫ ኮድ ወደ ኢሜይልዎ ልከናል። ኢሜይልዎን ያረጋግጡና ኮዱን ከታች ያስገቡ።')
        }
      } else if (mode === 'signin') {
        const { error: authError } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        })
        if (authError) throw authError
      } else {
        const { error: authError } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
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

  async function resendCode() {
    setLoading(true)
    setError('')
    setMessage('')
    const { error: resendError } = await supabase.auth.resend({
      type: 'signup',
      email: email.trim().toLowerCase(),
    })
    setLoading(false)
    if (resendError) setError(translateAuthError(resendError.message))
    else setMessage('አዲስ የማረጋገጫ ኮድ ወደ ኢሜይልዎ ተልኳል።')
  }

  async function signOut() {
    setLoading(true)
    const { error: authError } = await supabase.auth.signOut()
    setLoading(false)
    if (authError) setError(translateAuthError(authError.message))
  }

  if (!ready) return <main className="auth-page"><div className="loading-mark">ኪያ እቁብ</div></main>

  if (session) {
    const displayName = String(session.user.user_metadata?.full_name || 'የኪያ አባል')
    return (
      <main className="dashboard-page">
        <header className="dashboard-header">
          <a className="dashboard-brand" href="/"><img src={logo} alt="የኪያ እቁብ አርማ"/><span>ኪያ <b>እቁብ</b></span></a>
          <div className="dashboard-header-right">
            <span className="secure-label"><ShieldCheck size={14}/> ደህንነቱ የተጠበቀ</span>
            <button className="dashboard-avatar" type="button" aria-label="መለያ">{displayName.trim().slice(0,1)}</button>
            <button className="dashboard-signout" onClick={() => void signOut()} disabled={loading}>ውጣ</button>
          </div>
        </header>

        <div className="dashboard-shell">
          <section className="welcome-row">
            <div><p className="dashboard-kicker">የአባል መነሻ ገጽ</p><h1>ሰላም፣ {displayName}</h1><p className="welcome-subtitle">የእቁብ እንቅስቃሴዎን እዚህ ይከታተሉ።</p></div>
            <div className="member-chip"><span>የአባልነት ቁጥር</span><strong>{memberCode || 'እየተጫነ…'}</strong></div>
          </section>

          <section className="balance-card" aria-label="የሂሳብ ማጠቃለያ">
            <div className="balance-card-top"><span>ጠቅላላ ቀሪ ሂሳብ</span><span className="balance-card-mark">KIYA <i>EQUB</i></span></div>
            <div className="balance-amount">0.00 <small>ብር</small></div>
            <div className="balance-card-bottom"><span>የአባል መለያ</span><strong>{memberCode || '— — — —'}</strong><span className="mastercard-mark" aria-hidden="true"><i/><b/></span></div>
            <p className="balance-note">የቀሪ ሂሳብ መረጃ ከክፍያ ስርዓቱ ጋር ሲገናኝ ይዘምናል።</p>
          </section>

          <section className="dashboard-section">
            <div className="section-heading"><div><h2>ፈጣን አገልግሎቶች</h2><p>የአባልነት አገልግሎቶችዎ</p></div></div>
            <div className="quick-actions">
              <button className="quick-action" type="button" disabled><span className="quick-icon"><ArrowDownToLine size={17}/></span><span>ገንዘብ አስገባ</span><small>በቅርቡ</small></button>
              <button className="quick-action" type="button" disabled><span className="quick-icon"><ArrowUpFromLine size={17}/></span><span>ገንዘብ አውጣ</span><small>በቅርቡ</small></button>
              <button className="quick-action" type="button" disabled><span className="quick-icon"><Users size={17}/></span><span>እቁቦቼ</span><small>በቅርቡ</small></button>
            </div>
          </section>

          <section className="dashboard-section">
            <div className="section-heading"><div><h2>የእቁብ ቡድኖች</h2><p>የተቀላቀሉባቸውን ቡድኖች እዚህ ያያሉ።</p></div><span className="quiet-count">0 ቡድኖች</span></div>
            <div className="empty-panel"><span className="empty-icon"><Users size={19}/></span><div><strong>ገና የእቁብ ቡድን አልተገናኘም</strong><p>የእቁብ ቡድን ሲቀላቀሉ ዝርዝሩ እዚህ ይታያል።</p></div></div>
          </section>

          <section className="dashboard-section activity-section">
            <div className="section-heading"><div><h2>የቅርብ ጊዜ እንቅስቃሴ</h2><p>የመዋጮና የክፍያ መዝገቦች</p></div><Clock3 size={17}/></div>
            <div className="empty-activity">እስካሁን የተመዘገበ እንቅስቃሴ የለም።</div>
          </section>
          {error && <p className="form-error" role="alert">{error}</p>}
        </div>
        <nav className="bottom-nav" aria-label="ዋና ምናሌ"><a className="selected" href="/"><LayoutDashboard size={17}/><span>መነሻ</span></a><button type="button" disabled><Users size={17}/><span>እቁብ</span></button><button type="button" disabled><HistoryIcon size={17}/><span>እንቅስቃሴ</span></button><button type="button" disabled><UserRound size={17}/><span>መለያ</span></button></nav>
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
            <p className="eyebrow">{verificationPending ? 'የኢሜይል ማረጋገጫ' : mode === 'signup' ? 'ይጀምሩ' : mode === 'signin' ? 'እንኳን ተመለሱ' : 'የመለያ መልሶ ማግኛ'}</p>
            <h2>{verificationPending ? 'ኢሜይልዎን ያረጋግጡ' : mode === 'signup' ? 'አዲስ መለያ ይፍጠሩ' : mode === 'signin' ? 'ወደ ኪያ እቁብ ይግቡ' : 'የይለፍ ቃልዎን ይቀይሩ'}</h2>
            <p>{verificationPending ? 'ወደ ኢሜይልዎ የተላከውን ስድስት አሃዝ ኮድ ከታች ያስገቡ።' : mode === 'signup' ? 'በደህንነት የተጠበቀ የአባልነት መለያ በመፍጠር ይቀላቀሉን።' : mode === 'signin' ? 'ወደ መለያዎ ለመግባት መረጃዎን ያስገቡ።' : 'የይለፍ ቃልዎን ለመቀየር ሊንክ ወደ ኢሜይልዎ እንልካለን።'}</p>
          </div>
          {!verificationPending && mode !== 'reset' && <div className="mode-switch"><button className={mode === 'signup' ? 'active' : ''} onClick={() => switchMode('signup')} type="button">መመዝገቢያ</button><button className={mode === 'signin' ? 'active' : ''} onClick={() => switchMode('signin')} type="button">መግቢያ</button></div>}
          <form onSubmit={(event) => void handleSubmit(event)} className="auth-form">
            {verificationPending ? <>
              <div className="verification-email"><MailCheck size={19}/><span>{email}</span></div>
              <label>የማረጋገጫ ኮድ<input className="otp-input" inputMode="numeric" autoComplete="one-time-code" value={otp} onChange={event => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="000000" pattern="[0-9]{6}" minLength={6} maxLength={6} required/></label>
            </> : <>
              {mode === 'signup' && <label>ሙሉ ስም<input autoComplete="name" value={fullName} onChange={event => setFullName(event.target.value)} placeholder="ሙሉ ስምዎን ያስገቡ" minLength={2} maxLength={100} required/></label>}
              <label>ኢሜይል አድራሻ<input type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com" required/></label>
              {mode !== 'reset' && <label>የይለፍ ቃል<div className="password-wrap"><input type={showPassword ? 'text' : 'password'} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} value={password} onChange={event => setPassword(event.target.value)} placeholder="ቢያንስ 8 ቁምፊዎች" minLength={8} required/><button type="button" className="show-password" aria-label={showPassword ? 'የይለፍ ቃሉን ደብቅ' : 'የይለፍ ቃሉን አሳይ'} onClick={() => setShowPassword(value => !value)}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></div></label>}
              {mode === 'signin' && <button className="forgot-link" type="button" onClick={() => switchMode('reset')}>የይለፍ ቃልዎን ረሱ?</button>}
            </>}
            {error && <p className="form-error" role="alert">{error}</p>}
            {message && <p className="form-message" role="status">{message}</p>}
            <button className="primary-button" type="submit" disabled={loading}>{loading ? 'እባክዎ ይጠብቁ…' : verificationPending ? 'ኮዱን አረጋግጥ' : mode === 'signup' ? 'መለያ ይፍጠሩ' : mode === 'signin' ? 'ይግቡ' : 'የማስተካከያ ሊንክ ላክ'} <ArrowRight size={17}/></button>
          </form>
          {verificationPending && <button className="back-to-signin resend-code" onClick={() => void resendCode()} disabled={loading}>ኮዱ አልደረሰዎትም? እንደገና ላክ</button>}
          {mode === 'reset' && <button className="back-to-signin" onClick={() => switchMode('signin')} type="button">ወደ መግቢያ ተመለስ</button>}
          <p className="legal-note"><ShieldCheck size={14}/> መለያዎ በSupabase የደህንነት ስርዓት ይጠበቃል።</p>
        </section>
      </div>
      <footer className="auth-footer"><span>© 2026 ኪያ እቁብ</span><span>አንድነት ጥንካሬያችን ነው።</span><span>ብር · ኢትዮጵያ</span></footer>
    </main>
  )
}

export default App
