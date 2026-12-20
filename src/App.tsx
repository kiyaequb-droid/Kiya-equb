import { useState } from 'react'
import {
  ArrowDownRight, ArrowUpRight, Bell, ChevronDown, CircleHelp, Clock3,
  Command, CreditCard, LayoutDashboard, LogOut, Menu, Plus, Search,
  Settings2, ShieldCheck, Users, Wallet, X, Sparkles, CalendarDays,
  MoreHorizontal, CheckCircle2, ArrowRight,
} from 'lucide-react'

type View = 'Overview' | 'My Equbs' | 'Contributions' | 'Payouts' | 'Members' | 'Settings'

const navItems: { label: View; icon: typeof LayoutDashboard }[] = [
  { label: 'Overview', icon: LayoutDashboard },
  { label: 'My Equbs', icon: Users },
  { label: 'Contributions', icon: CreditCard },
  { label: 'Payouts', icon: Wallet },
  { label: 'Members', icon: Users },
]

const groups = [
  { name: 'Family Circle', frequency: 'Weekly', members: 12, amount: '2,000', progress: 8, next: 'Fri, 26 Dec', status: 'Active' },
  { name: 'Friends & Growth', frequency: 'Monthly', members: 10, amount: '5,000', progress: 4, next: '1 Jan 2027', status: 'Active' },
  { name: 'Bule Hora Circle', frequency: 'Daily', members: 8, amount: '500', progress: 6, next: 'Tomorrow', status: 'Active' },
]

function App() {
  const [view, setView] = useState<View>('Overview')
  const [showCreate, setShowCreate] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [groupName, setGroupName] = useState('')
  const [frequency, setFrequency] = useState('Weekly')
  const [notice, setNotice] = useState('')

  const changeView = (next: View) => {
    setView(next)
    setMenuOpen(false)
  }

  const createDemoGroup = () => {
    if (!groupName.trim()) return
    setNotice(`“${groupName.trim()}” was added to this local demo.`)
    setGroupName('')
    setShowCreate(false)
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${menuOpen ? 'sidebar-open' : ''}`}>
        <div className="brand-lockup">
          <div className="brand-mark">K<span>.</span></div>
          <div><div className="brand-name">KIYA <span>EQUB</span></div><div className="brand-caption">COMMUNITY FINANCE</div></div>
          <button className="icon-button mobile-close" onClick={() => setMenuOpen(false)} aria-label="Close menu"><X size={18}/></button>
        </div>
        <div className="workspace-switch">
          <div className="workspace-avatar">K</div>
          <div className="workspace-copy"><strong>Kiya Community</strong><span>Personal workspace</span></div>
          <ChevronDown size={15} className="muted"/>
        </div>
        <div className="nav-label">WORKSPACE</div>
        <nav className="main-nav">
          {navItems.map(({label, icon: Icon}) => (
            <button key={label} className={`nav-item ${view === label ? 'active' : ''}`} onClick={() => changeView(label)}>
              <Icon size={18}/><span>{label}</span>{label === 'My Equbs' && <span className="nav-count">3</span>}
            </button>
          ))}
        </nav>
        <div className="nav-label tools-label">PREFERENCES</div>
        <nav className="main-nav">
          <button className={`nav-item ${view === 'Settings' ? 'active' : ''}`} onClick={() => changeView('Settings')}><Settings2 size={18}/><span>Settings</span></button>
          <button className="nav-item" onClick={() => setNotice('Help centre is coming in a future release.')}><CircleHelp size={18}/><span>Help centre</span></button>
        </nav>
        <div className="sidebar-bottom">
          <div className="trust-card"><div className="trust-icon"><ShieldCheck size={17}/></div><strong>Your circle, your rules.</strong><p>Clear records help every member stay informed.</p><span>LEARN ABOUT TRUST <ArrowRight size={12}/></span></div>
          <button className="profile-row"><div className="profile-avatar">A</div><div className="profile-copy"><strong>Demo account</strong><span>Preview workspace</span></div><MoreHorizontal size={18} className="muted"/></button>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb"><button className="icon-button mobile-menu" onClick={() => setMenuOpen(true)} aria-label="Open menu"><Menu size={19}/></button><span>Workspace</span><span className="crumb-sep">/</span><strong>{view}</strong></div>
          <div className="topbar-actions"><div className="search-box"><Search size={16}/><span>Search anything</span><kbd>⌘ K</kbd></div><button className="icon-button notification-button" aria-label="Notifications" onClick={() => setNotice('You are all caught up.')}><Bell size={18}/><i/></button><div className="top-avatar">A</div></div>
        </header>

        <div className="page-content">
          <div className="welcome-row"><div><div className="eyebrow"><span className="eyebrow-dot"/> YOUR COMMUNITY, IN SYNC</div><h1>{view === 'Overview' ? 'Good morning.' : view}<span className="gold-period"> {view === 'Overview' ? 'A' : ''}</span></h1><p className="page-subtitle">{view === 'Overview' ? 'Here’s what’s happening across your savings circles.' : 'A simple view of your community savings activity.'}</p></div><button className="primary-button" onClick={() => setShowCreate(true)}><Plus size={17}/> Create an Equb</button></div>

          {notice && <div className="notice"><CheckCircle2 size={16}/>{notice}<button onClick={() => setNotice('')} aria-label="Dismiss"><X size={15}/></button></div>}

          {view === 'Overview' ? <>
            <section className="stats-grid">
              <article className="stat-card featured-stat"><div className="stat-top"><span>Total committed</span><span className="stat-icon gold-icon"><Wallet size={17}/></span></div><div className="stat-value">ETB 86,000</div><div className="stat-foot"><span className="trend-up"><ArrowUpRight size={14}/> 8.2%</span><span>across active circles</span></div><div className="stat-glow"/></article>
              <article className="stat-card"><div className="stat-top"><span>Active Equbs</span><span className="stat-icon"><Users size={17}/></span></div><div className="stat-value">03</div><div className="stat-foot"><span className="stat-neutral">12 members</span><span>in your circles</span></div></article>
              <article className="stat-card"><div className="stat-top"><span>Next contribution</span><span className="stat-icon"><CalendarDays size={17}/></span></div><div className="stat-value">ETB 2,000</div><div className="stat-foot"><span className="stat-neutral">In 6 days</span><span>Family Circle</span></div></article>
              <article className="stat-card"><div className="stat-top"><span>Next payout</span><span className="stat-icon"><Sparkles size={17}/></span></div><div className="stat-value">ETB 24,000</div><div className="stat-foot"><span className="stat-neutral">Round 8 of 12</span><span>Family Circle</span></div></article>
            </section>

            <section className="content-grid">
              <div className="panel circles-panel"><div className="panel-heading"><div><h2>Your Equb circles</h2><p>Keep track of the groups you’re part of.</p></div><button className="text-button" onClick={() => changeView('My Equbs')}>View all <ArrowRight size={14}/></button></div>
                <div className="table-wrap"><table><thead><tr><th>CIRCLE</th><th>CONTRIBUTION</th><th>MEMBERS</th><th>ROUND</th><th>NEXT DATE</th><th></th></tr></thead><tbody>{groups.map((group, i) => <tr key={group.name}><td><div className="circle-name"><div className={`circle-symbol symbol-${i}`}>{group.name.charAt(0)}</div><div><strong>{group.name}</strong><span>{group.frequency} circle</span></div></div></td><td><strong>ETB {group.amount}</strong><span className="cell-sub">per member</span></td><td>{group.members} <span className="cell-sub inline-sub">people</span></td><td><div className="round-cell"><strong>{group.progress}/{group.members}</strong><div className="mini-progress"><i style={{width:`${group.progress/group.members*100}%`}}/></div></div></td><td><span className="date-cell"><Clock3 size={13}/>{group.next}</span></td><td><button className="more-button" aria-label={`More options for ${group.name}`}><MoreHorizontal size={17}/></button></td></tr>)}</tbody></table></div>
                <div className="panel-footer"><span>Showing 3 active circles</span><button onClick={() => changeView('My Equbs')}>Explore circles <ArrowRight size={13}/></button></div>
              </div>
              <div className="panel activity-panel"><div className="panel-heading"><div><h2>Upcoming activity</h2><p>What’s next in your circles.</p></div><button className="more-button"><MoreHorizontal size={17}/></button></div>
                <div className="timeline"><div className="timeline-item"><div className="timeline-icon contribution"><ArrowDownRight size={16}/></div><div className="timeline-copy"><strong>Weekly contribution</strong><span>Family Circle · ETB 2,000</span><small>Friday, 26 December</small></div><span className="timeline-tag">UPCOMING</span></div><div className="timeline-item"><div className="timeline-icon payout"><ArrowUpRight size={16}/></div><div className="timeline-copy"><strong>Expected payout</strong><span>Family Circle · ETB 24,000</span><small>Friday, 26 December</small></div></div><div className="timeline-item"><div className="timeline-icon meeting"><Users size={16}/></div><div className="timeline-copy"><strong>Monthly group meeting</strong><span>Friends & Growth</span><small>Thursday, 1 January</small></div></div></div>
                <div className="activity-footer"><div className="activity-footer-icon"><ShieldCheck size={16}/></div><span>Stay transparent. Keep every contribution recorded.</span></div>
              </div>
            </section>
            <section className="bottom-banner"><div className="banner-mark"><Command size={21}/></div><div><strong>Good communities run on trust.</strong><p>Kiya helps make group rules, contributions and turns easier to follow.</p></div><button onClick={() => setNotice('A member guide will be available soon.')}>Explore the guide <ArrowRight size={14}/></button><div className="banner-decoration">K.</div></section>
          </> : <section className="panel empty-view"><div className="empty-icon"><Users size={24}/></div><h2>{view} workspace</h2><p>This section is part of the product foundation. Its live records and member permissions will be connected after the data model and Supabase security policies are reviewed.</p><button className="primary-button" onClick={() => setShowCreate(true)}><Plus size={16}/> Create a demo Equb</button></section>}

          <footer className="page-footer"><span>© 2026 Kiya Equb</span><span><i/> Prototype environment · Sample figures only</span><span>Built for stronger communities</span></footer>
        </div>
      </main>

      {showCreate && <div className="modal-backdrop" onMouseDown={(e) => {if (e.target === e.currentTarget) setShowCreate(false)}}><div className="modal"><div className="modal-head"><div><span className="eyebrow">START A SAVINGS CIRCLE</span><h2>Create an Equb</h2></div><button className="icon-button" onClick={() => setShowCreate(false)} aria-label="Close"><X size={18}/></button></div><p className="modal-copy">Set up a sample circle. No payments or real member records are created.</p><label>Circle name<input value={groupName} onChange={e => setGroupName(e.target.value)} placeholder="e.g. Family savings circle" autoFocus/></label><label>Contribution frequency<select value={frequency} onChange={e => setFrequency(e.target.value)}><option>Daily</option><option>Weekly</option><option>Monthly</option></select></label><div className="modal-note"><ShieldCheck size={16}/> Rotation rules and member invitations will be configured in a later step.</div><div className="modal-actions"><button className="secondary-button" onClick={() => setShowCreate(false)}>Cancel</button><button className="primary-button" disabled={!groupName.trim()} onClick={createDemoGroup}>Create demo circle <ArrowRight size={15}/></button></div></div></div>}
    </div>
  )
}

export default App
