import { FormEvent, useEffect, useState } from 'react'
import { ArrowRight, Package, MapPin, Route, ShieldCheck, Clock3, FileText, ShoppingBag, Utensils, ShoppingBasket, Menu, X, UserRound, LogOut, Truck, CheckCircle2, ChevronRight } from 'lucide-react'
import { supabase } from './supabaseClient'
import type { Session } from '@supabase/supabase-js'

type AuthMode = 'signin' | 'signup'

const categories = [
  { icon: Package, title: 'Packages', description: 'Boxes, parcels and personal items' },
  { icon: FileText, title: 'Documents', description: 'Important papers and files' },
  { icon: Utensils, title: 'Food', description: 'Meals from your favourite places' },
  { icon: ShoppingBasket, title: 'Groceries', description: 'Everyday shopping and essentials' },
  { icon: ShoppingBag, title: 'Shopping', description: 'Items collected from local shops' },
]

function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)
  const [authMode, setAuthMode] = useState<AuthMode>('signup')
  const [authOpen, setAuthOpen] = useState(false)
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authBusy, setAuthBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [pickup, setPickup] = useState('')
  const [destination, setDestination] = useState('')
  const [item, setItem] = useState('')
  const [category, setCategory] = useState('Package')

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setReady(true)
    }).catch(() => setReady(true))
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => subscription.unsubscribe()
  }, [])

  function openAuth(mode: AuthMode = 'signup') {
    setAuthMode(mode)
    setAuthOpen(true)
    setError('')
    setNotice('')
    setMenuOpen(false)
  }

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAuthBusy(true)
    setError('')
    setNotice('')
    try {
      const cleanEmail = email.trim().toLowerCase()
      if (authMode === 'signup') {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: { data: { full_name: fullName.trim() } },
        })
        if (signUpError) throw signUpError
        if (!data.session) setNotice('Check your email for the confirmation link, then sign in.')
        else setAuthOpen(false)
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({ email: cleanEmail, password })
        if (signInError) throw signInError
        setAuthOpen(false)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.')
    } finally {
      setAuthBusy(false)
    }
  }

  async function signOut() {
    await supabase.auth.signOut()
    setMenuOpen(false)
  }

  function startRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    openAuth('signup')
    setNotice('Create an account to continue. Delivery requests will be enabled when order processing is connected.')
  }

  if (!ready) return <main className="boot-screen"><span className="brand-symbol">Y</span><span>YOYA</span></main>

  return (
    <main className="site-shell">
      <header className="topbar">
        <a className="brand-lockup" href="#home" aria-label="YOYA home"><span className="brand-symbol">Y</span><span className="brand-word">YOYA<span>DELIVERY</span></span></a>
        <nav className={menuOpen ? 'main-nav nav-open' : 'main-nav'}>
          <a href="#services" onClick={() => setMenuOpen(false)}>Services</a>
          <a href="#how-it-works" onClick={() => setMenuOpen(false)}>How it works</a>
          <a href="#about" onClick={() => setMenuOpen(false)}>About YOYA</a>
        </nav>
        <div className="top-actions">
          {session ? <button className="nav-login" onClick={() => signOut()}><LogOut size={15}/> Sign out</button> : <button className="nav-login" onClick={() => openAuth('signin')}>Log in</button>}
          <a className="nav-cta" href="#request">Send a delivery <ArrowRight size={15}/></a>
        </div>
        <button className="mobile-menu" onClick={() => setMenuOpen(v => !v)} aria-label="Toggle menu">{menuOpen ? <X/> : <Menu/>}</button>
      </header>

      <section className="hero" id="home">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-dot"/> LOCAL DELIVERY, MADE SIMPLE</div>
          <h1>Send anything.<br/><em>We'll take it there.</em></h1>
          <p className="hero-lede">From important documents to everyday shopping, YOYA gets your items from one place to another — safely and reliably.</p>
          <div className="hero-actions"><a className="button-primary" href="#request">Arrange a delivery <ArrowRight size={17}/></a><a className="button-secondary" href="#how-it-works">See how it works <ChevronRight size={16}/></a></div>
          <div className="hero-trust"><span><ShieldCheck size={15}/> Handled with care</span><span><Route size={15}/> Clear delivery routes</span></div>
        </div>
        <div className="hero-visual" aria-label="YOYA delivery illustration">
          <div className="visual-orbit orbit-one"/><div className="visual-orbit orbit-two"/>
          <div className="visual-glow"/>
          <div className="route-line"><i/><i/><i/></div>
          <div className="floating-card pickup-card"><span className="pin pin-pickup"><MapPin size={17}/></span><div><small>PICKUP</small><strong>Your location</strong></div><CheckCircle2 size={17}/></div>
          <div className="delivery-illustration"><div className="illustration-sun"/><div className="parcel-box"><span/><i/></div><div className="scooter"><div className="scooter-body"/><div className="scooter-seat"/><div className="wheel wheel-a"/><div className="wheel wheel-b"/><div className="scooter-handle"/></div><div className="road"/></div>
          <div className="floating-card drop-card"><span className="pin pin-drop"><Package size={16}/></span><div><small>DELIVERY</small><strong>At your destination</strong></div></div>
          <div className="visual-caption"><span className="caption-check"><CheckCircle2 size={14}/></span><span><strong>One simple request.</strong><small>Pickup to doorstep.</small></span></div>
        </div>
      </section>

      <section className="request-strip" id="request">
        <div className="request-heading"><span className="section-kicker">GET STARTED</span><h2>Where should we take it?</h2><p>Enter the journey details to begin your delivery request.</p></div>
        <form className="quick-request" onSubmit={startRequest}>
          <label><span><MapPin size={15}/> Pickup location</span><input value={pickup} onChange={e => setPickup(e.target.value)} placeholder="Where should we collect it?" required/></label>
          <label><span><Route size={15}/> Destination</span><input value={destination} onChange={e => setDestination(e.target.value)} placeholder="Where should we deliver?" required/></label>
          <label><span><Package size={15}/> What are you sending?</span><input value={item} onChange={e => setItem(e.target.value)} placeholder="Describe your item" required/></label>
          <label><span><ShoppingBag size={15}/> Category</span><select value={category} onChange={e => setCategory(e.target.value)}><option>Package</option><option>Document</option><option>Food</option><option>Groceries</option><option>Shopping</option><option>Other</option></select></label>
          <button className="button-primary request-submit" type="submit">Continue <ArrowRight size={16}/></button>
        </form>
        <p className="request-footnote"><ShieldCheck size={14}/> Your delivery details are used to arrange your request.</p>
      </section>

      <section className="services-section content-width" id="services">
        <div className="section-heading"><div><span className="section-kicker">WHAT WE DELIVER</span><h2>One service. Many possibilities.</h2></div><p>Whatever you need moved across town, start with YOYA.</p></div>
        <div className="service-grid">{categories.map(({ icon: Icon, title, description }) => <article className="service-card" key={title}><span className="service-icon"><Icon size={21}/></span><h3>{title}</h3><p>{description}</p><ArrowRight className="service-arrow" size={16}/></article>)}</div>
      </section>

      <section className="steps-section" id="how-it-works"><div className="content-width"><div className="section-heading"><div><span className="section-kicker">HOW IT WORKS</span><h2>From pickup to delivered.</h2></div><p>A straightforward process, with YOYA coordinating every step.</p></div><div className="steps-grid"><article><span className="step-number">01</span><span className="step-icon"><MapPin size={22}/></span><h3>Tell us where</h3><p>Choose the pickup point and the destination, then describe what needs to be delivered.</p></article><article><span className="step-number">02</span><span className="step-icon"><Route size={22}/></span><h3>Review your delivery</h3><p>See the route and delivery fee before confirming your request.</p></article><article><span className="step-number">03</span><span className="step-icon"><Truck size={22}/></span><h3>YOYA takes it there</h3><p>Our team coordinates pickup, delivery and status updates until the item arrives.</p></article></div></div></section>

      <section className="closing-section content-width" id="about"><div><span className="section-kicker">YOYA DELIVERY</span><h2>Good things should get there.</h2><p>A local delivery service built around making everyday sending simpler.</p></div><a className="button-primary" href="#request">Start a delivery <ArrowRight size={16}/></a></section>
      <footer className="footer"><a className="brand-lockup" href="#home"><span className="brand-symbol">Y</span><span className="brand-word">YOYA<span>DELIVERY</span></span></a><span>Delivery made simple.</span><span>© {new Date().getFullYear()} YOYA Delivery</span></footer>

      {session && <div className="signed-in-pill"><UserRound size={15}/><span>Signed in as {session.user.user_metadata?.full_name || session.user.email}</span><button onClick={signOut}>Sign out</button></div>}
      {authOpen && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setAuthOpen(false) }}><section className="auth-modal"><button className="modal-close" onClick={() => setAuthOpen(false)} aria-label="Close"><X size={19}/></button><span className="brand-symbol modal-brand">Y</span><span className="section-kicker">WELCOME TO YOYA</span><h2>{authMode === 'signup' ? 'Create your account' : 'Welcome back'}</h2><p>{authMode === 'signup' ? 'Sign up to get started with YOYA Delivery.' : 'Log in to continue to your YOYA account.'}</p><form onSubmit={submitAuth}>{authMode === 'signup' && <label>Full name<input value={fullName} onChange={e => setFullName(e.target.value)} autoComplete="name" required/></label>}<label>Email address<input type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" required/></label><label>Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} minLength={8} autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'} required/></label>{error && <p className="auth-error">{error}</p>}{notice && <p className="auth-notice">{notice}</p>}<button className="button-primary modal-submit" disabled={authBusy}>{authBusy ? 'Please wait…' : authMode === 'signup' ? 'Create account' : 'Log in'} <ArrowRight size={16}/></button></form><p className="auth-switch">{authMode === 'signup' ? 'Already have an account?' : 'New to YOYA?'} <button onClick={() => {setAuthMode(authMode === 'signup' ? 'signin' : 'signup');setError('');setNotice('')}}>{authMode === 'signup' ? 'Log in' : 'Create account'}</button></p></section></div>}
    </main>
  )
}

export default App
