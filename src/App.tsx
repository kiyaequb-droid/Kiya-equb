import { ArrowRight, ArrowUpRight, CheckCircle2, ChevronDown, CircleDollarSign, Clock3, HandCoins, Landmark, ShieldCheck, Users, Wallet } from 'lucide-react'

const logo = 'https://i.postimg.cc/dQGbM0DR/kiya-equb2.png'

function App() {
  return (
    <main className="site-shell">
      <header className="site-header">
        <a className="brand" href="#top" aria-label="Kiya Equb home">
          <img src={logo} alt="Kiya Equb official logo" />
          <span>Kiya <b>Equb</b></span>
        </a>
        <nav className="desktop-nav" aria-label="Main navigation">
          <a href="#how-it-works">How it works</a>
          <a href="#groups">Equb groups</a>
          <a href="#trust">Trust & clarity</a>
        </nav>
        <div className="header-actions">
          <a className="sign-in" href="#member-access">Sign in</a>
          <a className="button button-gold button-small" href="#member-access">Get started <ArrowRight size={15}/></a>
        </div>
      </header>

      <section className="hero section-wrap" id="top">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-line"/> A TRADITION THAT MOVES WITH YOU</div>
          <h1>Save together.<br/><em>Move forward.</em></h1>
          <p className="hero-description">Bring your Equb circle together in one clear place. Follow contributions, see the shared pool grow, and know when it is your turn to receive.</p>
          <div className="hero-actions">
            <a className="button button-gold" href="#member-access">Join your Equb <ArrowRight size={16}/></a>
            <a className="button button-outline" href="#how-it-works">Discover how it works <ArrowUpRight size={15}/></a>
          </div>
          <div className="hero-note"><ShieldCheck size={15}/> Clear records. Shared rules. Stronger trust.</div>
        </div>
        <div className="hero-art" aria-label="Illustration of an Equb savings group">
          <div className="orbit orbit-one"/><div className="orbit orbit-two"/>
          <div className="floating-label label-top"><span className="label-dot"/> CONTRIBUTIONS TRACKED</div>
          <div className="pool-card">
            <div className="pool-top"><span>ILLUSTRATIVE EQUb POOL</span><span className="pool-status"><i/> IN PROGRESS</span></div>
            <div className="pool-amount">ETB 25,000</div>
            <p>Shared contributions this round</p>
            <div className="pool-rule"><span/><span/><span/><span/><span/></div>
            <div className="pool-members"><div className="avatar-stack"><i>A</i><i>M</i><i>H</i><i>+</i></div><span>5 members contributing</span></div>
            <div className="pool-divider"/>
            <div className="pool-bottom"><span>Next payout</span><strong>Round 04 <ArrowRight size={13}/></strong></div>
          </div>
          <div className="floating-label label-bottom"><div className="mini-check"><CheckCircle2 size={14}/></div><span><b>Contribution recorded</b><small>Member account updated</small></span></div>
          <div className="hero-stamp">KIYA<br/><span>TOGETHER</span></div>
        </div>
      </section>

      <section className="trust-strip" id="trust">
        <div><ShieldCheck size={19}/><span><b>Transparent records</b><small>Every contribution has a history</small></span></div>
        <div><Users size={19}/><span><b>One shared circle</b><small>Members follow the same rules</small></span></div>
        <div><Wallet size={19}/><span><b>Clear payout requests</b><small>Owner-reviewed disbursements</small></span></div>
      </section>

      <section className="how-section section-wrap" id="how-it-works">
        <div className="section-heading">
          <div><div className="eyebrow"><span className="eyebrow-line"/> SIMPLE BY DESIGN</div><h2>Your Equb, <em>step by step.</em></h2></div>
          <p>Keep the familiar spirit of Equb, with a clearer way to follow the money and the turns.</p>
        </div>
        <div className="steps-grid">
          <article className="step-card"><span className="step-number">01</span><div className="step-icon"><Users size={21}/></div><h3>Join a circle</h3><p>Use your member account to join an Equb group and see its contribution amount, schedule and agreed rules.</p></article>
          <article className="step-card"><span className="step-number">02</span><div className="step-icon"><HandCoins size={21}/></div><h3>Contribute together</h3><p>Members send their contributions. Verified deposits are matched to the right member and recorded in the group ledger.</p></article>
          <article className="step-card"><span className="step-number">03</span><div className="step-icon"><CircleDollarSign size={21}/></div><h3>Build the shared pool</h3><p>Everyone's contributions form one pooled amount for that round, visible to the group according to its permissions.</p></article>
          <article className="step-card"><span className="step-number">04</span><div className="step-icon"><Landmark size={21}/></div><h3>Receive your turn</h3><p>When your turn arrives, submit a payout request. The owner reviews, transfers the money and records confirmation.</p></article>
        </div>
      </section>

      <section className="example-section section-wrap" id="groups">
        <div className="example-copy">
          <div className="eyebrow"><span className="eyebrow-line"/> THE POWER OF A GROUP</div>
          <h2>Small contributions.<br/><em>A meaningful pool.</em></h2>
          <p>Imagine 10 members each contributing ETB 500 to one round. Together, they create a pool of ETB 5,000. One member receives that round's pool, then the cycle continues until every member has had a turn.</p>
          <span className="example-disclaimer">Illustrative example only. Actual amounts, timing and turn order are set by each Equb's agreed rules.</span>
        </div>
        <div className="example-visual">
          <div className="example-top"><span>ONE ROUND · EXAMPLE</span><span>ETB</span></div>
          <div className="example-total">5,000 <small>Birr pooled</small></div>
          <div className="contribution-bars">{[1,2,3,4,5,6,7,8,9,10].map((n)=><i key={n}/>)}</div>
          <div className="example-equation"><div><b>10</b><span>members</span></div><span className="multiply">×</span><div><b>500</b><span>Birr each</span></div><span className="equals">=</span><div className="equation-result"><b>5,000</b><span>Birr pool</span></div></div>
          <div className="recipient-row"><div className="recipient-icon"><Wallet size={17}/></div><div><b>One member receives the round</b><small>Turn order follows the group's agreed rules.</small></div><ArrowRight size={16}/></div>
        </div>
      </section>

      <section className="member-access section-wrap" id="member-access">
        <div className="access-copy"><div className="eyebrow"><span className="eyebrow-line"/> YOUR ACCOUNT, YOUR RECORDS</div><h2>Everything starts<br/>with your <em>member ID.</em></h2><p>Each member will have a unique account identity to connect deposits, group contributions, payout requests and transaction history to the correct person.</p></div>
        <div className="access-panel">
          <div className="access-panel-top"><span>MEMBER ACCOUNT</span><span className="preview-tag">PLANNED FLOW</span></div>
          <div className="account-row"><div className="account-avatar">K</div><div><b>Your Kiya profile</b><small>Unique member ID</small></div><span className="id-chip">UID ·••••</span></div>
          <div className="access-options"><div><span className="access-option-icon"><ArrowUpRight size={17}/></span><span><b>Deposit contribution</b><small>Match a verified payment to your group</small></span><ChevronDown size={15}/></div><div><span className="access-option-icon"><Clock3 size={17}/></span><span><b>Request a payout</b><small>Owner reviews and records the transfer</small></span><ChevronDown size={15}/></div></div>
          <p className="panel-footnote"><ShieldCheck size={14}/> Payment and bank connections will be enabled only after the required provider and regulatory arrangements are confirmed.</p>
        </div>
      </section>

      <footer className="site-footer">
        <a className="brand footer-brand" href="#top"><img src={logo} alt="Kiya Equb official logo"/><span>Kiya <b>Equb</b></span></a>
        <span>Community is our strength.</span>
        <span>© 2026 Kiya Equb</span>
      </footer>
    </main>
  )
}

export default App
