'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import LandingNav from '@/components/LandingNav';
import LandingFooter from '@/components/LandingFooter';
import { IconBuilding, IconUsers, IconZap, IconTicket, IconCheckSquare, IconJournal } from '@/components/icons';

function useInView(ref, margin = '-60px') {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!ref.current) return;
    const obs = new IntersectionObserver(
      ([e]) => { if (e.isIntersecting) { setVisible(true); obs.disconnect(); } },
      { rootMargin: margin }
    );
    obs.observe(ref.current);
    return () => obs.disconnect();
  }, [ref, margin]);
  return visible;
}

function FadeUp({ children, delay = 0, className = '' }) {
  const ref = useRef(null);
  const vis = useInView(ref);
  return (
    <div
      ref={ref}
      className={className}
      style={{
        opacity: vis ? 1 : 0,
        transform: vis ? 'none' : 'translateY(28px)',
        transition: `opacity .65s cubic-bezier(.16,1,.3,1) ${delay}ms, transform .65s cubic-bezier(.16,1,.3,1) ${delay}ms`,
      }}
    >
      {children}
    </div>
  );
}

/* ── Extension popup — mirrors real Bordly extension UI ── */
function ExtPopup() {
  const [extTab, setExtTab] = useState('ticket');
  const [priority, setPriority] = useState('');
  const tabs = [
    { id: 'task',   label: 'My Task' },
    { id: 'ticket', label: 'Assign Ticket' },
    { id: 'journal',label: 'Journal' },
  ];

  const ScreenshotArea = () => (
    <div className="ep-field-group">
      <div className="ep-label">SCREENSHOT <span className="ep-optional">(optional)</span></div>
      <div className="ep-screenshot-area">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ color: '#555' }}>
          <rect x="3" y="3" width="18" height="18" rx="2"/>
          <circle cx="8.5" cy="8.5" r="1.5"/>
          <polyline points="21 15 16 10 5 21"/>
        </svg>
        <span>No screenshot captured yet</span>
      </div>
      <button className="ep-capture-btn">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="3"/><path d="M20 7h-3.5l-1.5-2H9L7.5 7H4a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1z"/></svg>
        Capture Screen
      </button>
    </div>
  );

  const PriorityRow = () => (
    <div className="ep-field-group">
      <div className="ep-label">PRIORITY</div>
      <div className="ep-priority-row">
        {[{ v: '', l: '—' }, { v: 'low', l: 'Low' }, { v: 'medium', l: 'Medium' }, { v: 'high', l: 'High' }].map(({ v, l }) => (
          <button
            key={v}
            className={`ep-priority-btn${priority === v ? ' active' : ''}`}
            onClick={() => setPriority(v)}
          >
            {l}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div className="ep-root">
      {/* Header */}
      <div className="ep-header">
        <div className="ep-logo">B</div>
        <span className="ep-brand">Bordly</span>
        <span className="ep-email">alex@company.com</span>
        <button className="ep-signout">Sign out</button>
      </div>

      {/* Tabs */}
      <div className="ep-tabs">
        {tabs.map((t) => (
          <button
            key={t.id}
            className={`ep-tab${extTab === t.id ? ' active' : ''}`}
            onClick={() => setExtTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Scrollable body */}
      <div className="ep-body">
        {extTab === 'task' && (
          <>
            <ScreenshotArea />
            <div className="ep-field-group">
              <div className="ep-label">TITLE <span className="ep-req">*</span></div>
              <input className="ep-input" placeholder="Brief title..." />
            </div>
            <div className="ep-field-group">
              <div className="ep-label">DESCRIPTION</div>
              <textarea className="ep-textarea" placeholder="Describe the task or issue..." rows={3} />
            </div>
            <div className="ep-field-group">
              <div className="ep-label">WORKSPACE <span className="ep-req">*</span></div>
              <select className="ep-select"><option>LeadsNite</option></select>
            </div>
            <PriorityRow />
            <button className="ep-submit">Create Task</button>
          </>
        )}

        {extTab === 'ticket' && (
          <>
            <ScreenshotArea />
            <div className="ep-field-group">
              <div className="ep-label">TITLE <span className="ep-req">*</span></div>
              <input className="ep-input" placeholder="Brief title..." defaultValue="Nav menu overlaps hero on mobile" />
            </div>
            <div className="ep-field-group">
              <div className="ep-label">DESCRIPTION</div>
              <textarea className="ep-textarea" placeholder="Describe the issue..." rows={2} />
            </div>
            <div className="ep-field-group">
              <div className="ep-label">WORKSPACE <span className="ep-req">*</span></div>
              <select className="ep-select"><option>LeadsNite</option></select>
            </div>
            <div className="ep-field-group">
              <div className="ep-label">TEAM <span className="ep-req">*</span></div>
              <select className="ep-select"><option>Select team...</option><option>Design</option><option>Engineering</option></select>
            </div>
            <div className="ep-field-group">
              <div className="ep-label">ASSIGNEE <span className="ep-req">*</span></div>
              <select className="ep-select"><option>Select assignee...</option><option>James</option><option>Priya</option></select>
            </div>
            <div className="ep-field-group">
              <div className="ep-label">STATUS</div>
              <select className="ep-select"><option>To Do</option><option>In Progress</option><option>Review</option><option>Done</option></select>
            </div>
            <PriorityRow />
            <button className="ep-submit">Create Ticket</button>
          </>
        )}

        {extTab === 'journal' && (
          <>
            <ScreenshotArea />
            <div className="ep-field-group">
              <div className="ep-label">TITLE <span className="ep-req">*</span></div>
              <input className="ep-input" placeholder="Brief title..." />
            </div>
            <div className="ep-field-group">
              <div className="ep-label">CONTENT</div>
              <textarea className="ep-textarea" placeholder="Write your journal entry..." rows={4} />
            </div>
            <div className="ep-field-group">
              <div className="ep-label">ATTACH IMAGE / PDF <span className="ep-optional">(optional)</span></div>
              <button className="ep-attach-btn">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>
                Attach file
              </button>
            </div>
            <div className="ep-field-group">
              <div className="ep-label">WORKSPACE <span className="ep-req">*</span></div>
              <select className="ep-select"><option>LeadsNite</option></select>
            </div>
            <button className="ep-submit">Save to Journal</button>
          </>
        )}
      </div>
    </div>
  );
}

export default function Home() {
  const [tab, setTab] = useState('board');
  const [heroTab, setHeroTab] = useState('board');

  const tabs = {
    board: {
      label: 'Kanban Board',
      desc: 'Drag tickets between columns. Everyone on the team sees the move in under a second. Assign members, set priorities, add screenshots directly from the browser extension.',
      mock: (
        <div className="ht-board">
          {[
            { col: 'To Do',       dot: '#60a5fa', cards: [
              { t: 'Redesign checkout flow', assignee: 'JR', p: 'HIGH' },
              { t: 'Write API docs for v2',  assignee: 'PM', p: 'MED' },
            ]},
            { col: 'In Progress', dot: '#f59e0b', cards: [
              { t: 'Auth refactor', assignee: 'JR', p: 'HIGH', img: true },
              { t: 'Mobile nav bug fix', assignee: 'SK', p: 'MED' },
            ]},
            { col: 'Review',      dot: '#a78bfa', cards: [
              { t: 'Payment gateway', assignee: 'PM', p: 'HIGH', img: true },
            ]},
            { col: 'Done',        dot: '#34d399', cards: [
              { t: 'Launch beta', assignee: 'JR', p: 'LOW' },
            ]},
          ].map(({ col, dot, cards }) => (
            <div key={col} className="ht-col">
              <div className="ht-col-hd">
                <span className="ht-col-dot" style={{ background: dot }} />
                {col}
                <span className="ht-col-count">{cards.length}</span>
              </div>
              {cards.map((c) => (
                <div key={c.t} className="ht-card">
                  {c.img && (
                    <div className="ht-card-img">
                      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
                      screenshot
                    </div>
                  )}
                  <span>{c.t}</span>
                  <div className="ht-card-foot">
                    <span className="ht-card-av">{c.assignee}</span>
                    <span className={`ht-card-p ht-p-${c.p.toLowerCase()}`}>{c.p}</span>
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      ),
    },
    tasks: {
      label: 'My Tasks',
      desc: "Your personal backlog, invisible to everyone else. Add tasks, attach screenshots or PDFs, set priorities. Capture from the extension without switching tabs.",
      mock: (
        <div className="ht-tasks-rich">
          {[
            { t: 'Review design mockups from Figma',  p: 'HIGH',   done: false, att: 'mockup_v3.png',     attType: 'img' },
            { t: 'Reply to Priya re: Q3 roadmap',     p: 'MEDIUM', done: false, att: 'roadmap_q3.pdf',    attType: 'pdf' },
            { t: 'Update onboarding docs',             p: 'LOW',    done: true,  att: null },
            { t: 'Schedule 1:1 with new hire',         p: 'MEDIUM', done: false, att: 'brief_title.png',  attType: 'img' },
          ].map(({ t, p, done, att, attType }) => (
            <div key={t} className={`ht-task-rich${done ? ' done' : ''}`}>
              <div className="ht-task-rich-top">
                <div className={`ht-task-check${done ? ' checked' : ''}`}>{done ? '✓' : ''}</div>
                <span className="ht-task-text">{t}</span>
                <span className={`ht-task-badge ht-badge-${p.toLowerCase()}`}>{p}</span>
              </div>
              {att && (
                <div className="ht-task-rich-att">
                  {attType === 'img' ? (
                    <div className="ht-att-img-chip">
                      <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
                      {att}
                    </div>
                  ) : (
                    <div className="ht-att-pdf-chip">
                      <span className="ht-pdf-badge">PDF</span>
                      {att}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      ),
    },
    journal: {
      label: 'Journal',
      desc: 'Private notes attached to your workspace. Write standups, decisions, retrospectives. Attach screenshots and PDFs — everything searchable, nothing lost in email threads.',
      mock: (
        <div className="ht-journal">
          <div className="ht-journal-list">
            {[
              { e: 'Today · Sprint 14 notes',       active: true },
              { e: 'Wed · Architecture decisions',  active: false },
              { e: 'Mon · 1:1 with Sarah',          active: false },
            ].map(({ e, active }) => (
              <div key={e} className={`ht-journal-entry${active ? ' active' : ''}`}>{e}</div>
            ))}
          </div>
          <div className="ht-journal-editor">
            <div className="ht-journal-title">Sprint 14 — planning notes</div>
            <div className="ht-journal-body">
              Agreed to cut the notification redesign from this sprint. James blocked until Thursday — reassigned to Priya.
            </div>
            <div className="ht-journal-atts">
              <div className="ht-journal-att-img">
                <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
                sprint14_board.png
              </div>
              <div className="ht-journal-att-pdf">
                <span className="ht-pdf-badge">PDF</span>
                q3_roadmap.pdf
              </div>
            </div>
          </div>
        </div>
      ),
    },
  };

  return (
    <div className="ln-root">
      <LandingNav />

      {/* ── HERO ── */}
      <section className="ln-hero">
        <div className="ln-hero-noise" aria-hidden />
        <div className="ln-hero-orb ln-hero-orb1" aria-hidden />
        <div className="ln-hero-orb ln-hero-orb2" aria-hidden />

        <div className="ln-hero-inner">
          <a href="/pricing" className="ln-hero-pill">
            <span className="ln-pill-pulse" />
            New — file tickets from any page in 8 seconds
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
          </a>

          <h1 className="ln-hero-h1">
            Stop running your team<br />
            <span className="ln-hero-em">on chaos and Slack threads.</span>
          </h1>

          <p className="ln-hero-p">
            Bordly is the team workspace that actually keeps everyone aligned.
            Tickets move in real-time, tasks don't fall through the cracks,
            and your decisions finally live somewhere useful.
          </p>

          <div className="ln-hero-ctas">
            <Link href="/pricing" className="ln-cta-primary">
              Start for free — no card needed
            </Link>
            <a href="#product" className="ln-cta-secondary">
              See how it works
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 5v14M5 12l7 7 7-7"/></svg>
            </a>
          </div>

          <div className="ln-hero-social">
            <div className="ln-hero-avatars">
              {['#3b82f6','#8b5cf6','#10b981','#f59e0b','#ef4444'].map((c) => (
                <div key={c} className="ln-hero-av" style={{ background: c }} />
              ))}
            </div>
            <span className="ln-hero-social-text">
              Joined by <strong>2,400+ teams</strong> in the last 6 months
            </span>
          </div>
        </div>

        {/* Browser mockup — hidden on mobile */}
        <div className="ln-hero-mockup">
          <div className="ln-mockup-chrome">
            <div className="ln-mockup-dots">
              <span style={{ background: '#ff5f56' }} />
              <span style={{ background: '#febc2e' }} />
              <span style={{ background: '#27c840' }} />
            </div>
            <div className="ln-mockup-url">bordly.app — Sprint 14</div>
          </div>
          <div className="ln-mockup-app">
            <div className="ln-mockup-sidebar">
              <div className="ln-ms-logo">B</div>
              <div className="ln-ms-ws">LeadsNite</div>
              {[['Board','board'],['My Tasks','tasks'],['Journal','journal']].map(([l, key]) => (
                <button key={key} className={`ln-ms-nav${heroTab===key?' active':''}`} onClick={() => setHeroTab(key)}>{l}</button>
              ))}
              <div style={{ flex:1 }} />
              <div className="ln-ms-member"><span className="ln-ms-av" style={{ background:'#3b82f6' }}>J</span> James</div>
            </div>
            {heroTab === 'board' && (
              <div className="ln-mockup-board">
                {[
                  { c:'To Do',       clr:'#60a5fa', items:['API docs v2','Error tracking'] },
                  { c:'In Progress', clr:'#f59e0b', items:['Auth refactor','Mobile nav'] },
                  { c:'Done',        clr:'#34d399', items:['CI/CD pipeline','Beta launch'] },
                ].map(({ c, clr, items }) => (
                  <div key={c} className="ln-mb-col">
                    <div className="ln-mb-hd" style={{ color: clr }}>{c}</div>
                    {items.map((item) => (
                      <div key={item} className="ln-mb-card">{item}</div>
                    ))}
                  </div>
                ))}
              </div>
            )}
            {heroTab === 'tasks' && (
              <div className="ln-mockup-tasks">
                {[
                  { t:'Review Figma mockups', p:'high', done: false },
                  { t:'Reply re: Q3 roadmap',  p:'med',  done: false },
                  { t:'Update onboarding docs', p:'low', done: true },
                  { t:'Schedule 1:1 new hire',  p:'med', done: false },
                ].map(({t, p, done}) => (
                  <div key={t} className={`ln-mt-item${done?' done':''}`}>
                    <div className={`ln-mt-check${done?' checked':''}`}>{done?'✓':''}</div>
                    <span className="ln-mt-text">{t}</span>
                    <span className={`ln-mt-badge ${p}`}>{p.toUpperCase()}</span>
                  </div>
                ))}
              </div>
            )}
            {heroTab === 'journal' && (
              <div className="ln-mockup-journal">
                <div className="ln-mj-sidebar">
                  {[['Today · Sprint notes',true],['Wed · QA session',false],['Tue · 1:1 Sarah',false]].map(([e,a]) => (
                    <div key={e} className={`ln-mj-entry${a?' active':''}`}>{e}</div>
                  ))}
                </div>
                <div className="ln-mj-body">
                  <div className="ln-mj-title">Sprint 14 — planning notes</div>
                  <div className="ln-mj-text">Cut notification redesign. James blocked — reassigned to Priya. Ship auth refactor Thursday.</div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ── TRUST BAR ── */}
      <div className="ln-trust">
        <span className="ln-trust-label">Used by teams at</span>
        {['Finflow','Stackr','Launchpad','NovaDev','Cortex','Relay Co'].map((n) => (
          <span key={n} className="ln-trust-name">{n}</span>
        ))}
      </div>

      {/* ── THE PROBLEM ── */}
      <section className="ln-problem">
        <div className="ln-problem-inner">
          <FadeUp>
            <div className="ln-section-label">The problem</div>
            <h2 className="ln-section-h2">Your team is doing great work.<br />Nobody can see it.</h2>
            <p className="ln-section-p" style={{ maxWidth: 580 }}>
              You're not disorganised — you're just spread across 5 tools that don't talk to each other.
              Jira for tickets, Slack for updates, Notion for docs, Asana for tasks.
              Something always falls through.
            </p>
          </FadeUp>

          <div className="ln-pain-grid">
            <FadeUp delay={0}>
              <div className="ln-pain-card">
                <div className="ln-pain-scenario">
                  <span className="ln-pain-from">James</span>
                  <span className="ln-pain-bubble">Hey, what's the status on the auth ticket?</span>
                  <div className="ln-pain-time">Asked 4 hours ago · 0 replies</div>
                </div>
                <h3 className="ln-pain-title">Work happens. Nobody knows.</h3>
                <p className="ln-pain-body">Updates live in Slack threads that scroll away. Ask once, follow up twice, third time you just look it up yourself.</p>
              </div>
            </FadeUp>
            <FadeUp delay={80}>
              <div className="ln-pain-card">
                <div className="ln-pain-scenario">
                  <div className="ln-pain-dup-row">
                    <span className="ln-pain-chip" style={{ background: '#fef3c7', color: '#92400e' }}>James — redesign checkout</span>
                    <span className="ln-pain-chip" style={{ background: '#fef3c7', color: '#92400e' }}>Priya — redesign checkout</span>
                  </div>
                  <div className="ln-pain-time" style={{ color: '#dc2626' }}>Duplicate · Created 2 hours apart</div>
                </div>
                <h3 className="ln-pain-title">Two people. One ticket. Zero communication.</h3>
                <p className="ln-pain-body">No clear ownership means two people start the same thing. Or nobody does, because each thought the other had it.</p>
              </div>
            </FadeUp>
            <FadeUp delay={160}>
              <div className="ln-pain-card">
                <div className="ln-pain-scenario">
                  <div className="ln-pain-search">
                    <span className="ln-pain-search-icon"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg></span>
                    <span className="ln-pain-search-text">why did we drop the sidebar redesign</span>
                  </div>
                  <div className="ln-pain-search-results">
                    <div className="ln-pain-result">Slack — 847 results, from 6 months ago</div>
                    <div className="ln-pain-result">Notion — "last edited by someone who left"</div>
                    <div className="ln-pain-result">Email — "I think Marcus mentioned it?"</div>
                  </div>
                </div>
                <h3 className="ln-pain-title">Decisions made. Context lost.</h3>
                <p className="ln-pain-body">The decision was made, written somewhere, then buried. Now you're relitigating it from scratch — again.</p>
              </div>
            </FadeUp>
          </div>
        </div>
      </section>

      {/* ── PRODUCT SECTION ── */}
      <section className="ln-product" id="product">
        <div className="ln-product-inner">
          <FadeUp>
            <div className="ln-section-label">The product</div>
            <h2 className="ln-section-h2">One workspace. Three tools that actually talk to each other.</h2>
            <p className="ln-section-p">
              Bordly isn't a Jira clone or a todo app. It's three layers of your team's work — board, personal tasks, and notes — unified so nothing gets lost between them.
            </p>
          </FadeUp>

          <div className="ln-tabs">
            {Object.entries(tabs).map(([key, { label }]) => (
              <button
                key={key}
                className={`ln-tab${tab === key ? ' active' : ''}`}
                onClick={() => setTab(key)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="ln-tab-content">
            <div className="ln-tab-desc">
              <FadeUp key={tab}>
                <p className="ln-tab-p">{tabs[tab].desc}</p>
              </FadeUp>
            </div>
            <div className="ln-tab-mock">
              {tabs[tab].mock}
            </div>
          </div>
        </div>
      </section>

      {/* ── HOW IT WORKS ── */}
      <section className="ln-how">
        <div className="ln-how-inner">
          <FadeUp>
            <div className="ln-section-label">How it works</div>
            <h2 className="ln-section-h2">Up and running before your next standup.</h2>
            <p className="ln-section-p" style={{ maxWidth: 520, marginBottom: 56 }}>
              No implementation project, no IT request, no 90-minute onboarding call. Sign up and your team has a real workspace in minutes.
            </p>
          </FadeUp>

          <div className="ln-steps">
            {[
              {
                n: '01', Icon: IconBuilding,
                title: 'Create your workspace in 60 seconds',
                body: 'Sign up with email or Google. Name your workspace, create your first team. No credit card, no setup wizard, no "talk to sales".',
                tag: 'Takes 60 seconds',
                detail: 'Works on any browser · No install required',
              },
              {
                n: '02', Icon: IconUsers,
                title: 'Bring your team in instantly',
                body: 'Share a join link or a 6-character code. Teammates join in one click, get assigned to teams, and can start adding tickets immediately.',
                tag: 'One link. Done.',
                detail: 'Up to 5 members free · No per-seat billing to start',
              },
              {
                n: '03', Icon: IconZap,
                title: 'Work. Everything updates live.',
                body: 'Move a ticket — your teammate sees it instantly. File a bug from the extension — it lands on the board in 8 seconds, screenshot included.',
                tag: 'Real-time sync',
                detail: 'Works across browsers · Browser extension included',
              },
            ].map(({ n, Icon, title, body, tag, detail }, i) => (
              <FadeUp key={n} delay={i * 100} className="ln-step">
                <div className="ln-step-icon"><Icon size={22} /></div>
                <div className="ln-step-num">{n}</div>
                <div className="ln-step-tag">{tag}</div>
                <h3 className="ln-step-title">{title}</h3>
                <p className="ln-step-body">{body}</p>
                <div className="ln-step-detail">{detail}</div>
              </FadeUp>
            ))}
          </div>
        </div>
      </section>

      {/* ── EXTENSION CALLOUT ── */}
      <section className="ln-ext-section">
        <div className="ln-ext-inner">
          <FadeUp className="ln-ext-text">
            <div className="ln-ext-label">Browser extension</div>
            <h2 className="ln-ext-h2">
              One button.<br />
              <span className="ln-ext-em">Ticket, task, or note — filed instantly.</span>
            </h2>
            <p className="ln-ext-p">
              The Bordly extension lives in your browser bar. Hit it from any page, and in under 10 seconds
              you've created a ticket with a screenshot, a personal task with a PDF attachment, or a journal
              entry with context — without leaving what you're doing.
            </p>

            <div className="ln-ext-features">
              {[
                {
                  Icon: IconTicket,
                  title: 'File tickets with screenshots',
                  body: 'See a bug? One click captures the screen. Add a title, pick the team and column — done. No switching tabs, no copy-pasting URLs.',
                },
                {
                  Icon: IconCheckSquare,
                  title: 'Add tasks with images or PDFs',
                  body: 'See something you need to follow up on? File it as a personal task with the screenshot or a PDF attached. It goes straight to My Tasks.',
                },
                {
                  Icon: IconJournal,
                  title: 'Log journal entries on the fly',
                  body: 'Capture a decision, a thought, a meeting note — right from the page you\'re on. Attach files directly from the extension popup.',
                },
              ].map(({ Icon, title, body }) => (
                <div key={title} className="ln-ext-feature-card">
                  <span className="ln-ext-feature-icon"><Icon size={20} /></span>
                  <div>
                    <div className="ln-ext-feature-title">{title}</div>
                    <div className="ln-ext-feature-body">{body}</div>
                  </div>
                </div>
              ))}
            </div>

            <Link href="/pricing" className="ln-cta-primary" style={{ marginTop: 32, display: 'inline-flex' }}>
              Get it free with any plan
            </Link>
          </FadeUp>

          <FadeUp delay={120} className="ln-ext-visual">
            <ExtPopup />
          </FadeUp>
        </div>
      </section>

      {/* ── SOCIAL PROOF ── */}
      <section className="ln-proof">
        <div className="ln-proof-inner">
          <FadeUp>
            <div className="ln-section-label">What teams say</div>
            <h2 className="ln-section-h2">2,400+ teams. Real results.</h2>
            <p className="ln-section-p" style={{ maxWidth: 520 }}>
              Not hand-picked from our best day. What everyday teams say after their first month.
            </p>
          </FadeUp>

          <div className="ln-proof-grid">
            {[
              { plan:'pro',     tenure:'8 months',  av:'#6366f1', init:'SK', name:'Sarah K.',   title:'Head of Product',  company:'Finflow',          stars:5, quote:'"We had a Monday sync just to answer what everyone was working on. We cancelled it after week one on Bordly — the board answers that question permanently."', details:[['Team size','12 people'],['Industry','FinTech SaaS'],['Switched from','Asana + Slack'],['Key win','1 fewer meeting / week']] },
              { plan:'team',    tenure:'11 months', av:'#0ea5e9', init:'PM', name:'Priya M.',   title:'CTO',              company:'Launchpad Labs',    stars:5, quote:'"Filed 12 bug tickets with screenshots in a 20-minute QA session without switching tabs once. That used to take me a full hour in Jira."',                    details:[['Team size','28 people'],['Industry','Dev Tools'],['Switched from','Jira + Notion'],['Key win','QA time cut by 60%']] },
              { plan:'pro',     tenure:'5 months',  av:'#10b981', init:'JR', name:'James R.',   title:'Engineering Lead',  company:'Stackr',            stars:5, quote:'"Six years on Jira. Two on Linear. Bordly is the first tool where I genuinely don\'t have to nag people to update their tickets. Adoption was instant."',        details:[['Team size','9 people'],['Industry','B2B SaaS'],['Switched from','Linear'],['Key win','Team adopted in 24 h']] },
              { plan:'starter', tenure:'3 months',  av:'#f59e0b', init:'MT', name:'Marcus T.',  title:'Founder',           company:'NovaDev',           stars:5, quote:'"As a solo founder with two contractors, Bordly is the first tool that actually fits the way I work. No setup, no training, no $400/month bill."',               details:[['Team size','3 people'],['Industry','No-code SaaS'],['Switched from','Trello'],['Key win','Zero onboarding time']] },
              { plan:'pro',     tenure:'7 months',  av:'#ec4899', init:'LC', name:'Lisa C.',    title:'Operations Lead',   company:'Cortex',            stars:5, quote:'"The journal feature alone is worth it. Every decision our team makes is now written down somewhere searchable. We stopped relitigating old choices."',          details:[['Team size','15 people'],['Industry','Operations'],['Switched from','Confluence'],['Key win','Decision history saved']] },
              { plan:'pro',     tenure:'4 months',  av:'#8b5cf6', init:'AK', name:'Ahmed K.',   title:'Product Manager',   company:'Relay Co',          stars:5, quote:'"I manage three cross-functional teams. Bordly is the first tool where everyone — design, eng, marketing — actually uses the same board."',                   details:[['Team size','22 people'],['Industry','MarTech'],['Switched from','Monday.com'],['Key win','3 teams, 1 board']] },
              { plan:'team',    tenure:'9 months',  av:'#06b6d4', init:'SB', name:'Sophie B.',  title:'Dev Lead',          company:'Buildnext',         stars:5, quote:'"Real-time sync sounds like a small thing until you\'ve watched a ticket move columns while you\'re looking at the board. Our standups are half as long now."',  details:[['Team size','18 people'],['Industry','Cloud SaaS'],['Switched from','GitHub Projects'],['Key win','Standups cut to 10 min']] },
              { plan:'starter', tenure:'2 months',  av:'#f97316', init:'RO', name:'Ryan O.',    title:'Co-founder',        company:'Buildfast',         stars:5, quote:'"Started on the free plan, didn\'t need to upgrade for months. By the time we did, the habit was already formed. Zero friction adoption across the whole team."', details:[['Team size','5 people'],['Industry','Startup / MVP'],['Switched from','Notion'],['Key win','Free plan covered months']] },
              { plan:'team',    tenure:'12 months', av:'#14b8a6', init:'DL', name:'Diana L.',   title:'Head of Engineering',company:'TechBase',          stars:5, quote:'"We run two products out of one Bordly workspace. Separate teams, isolated boards, one place. The multi-team isolation is exactly what we needed."',           details:[['Team size','34 people'],['Industry','Developer Tools'],['Switched from','Jira + Confluence'],['Key win','2 products, 1 workspace']] },
            ].map(({ plan, tenure, av, init, name, title, company, stars, quote, details }, i) => (
              <FadeUp key={name} delay={i * 50}>
                <div className="ln-rv-card">
                  <div className="ln-rv-head">
                    <span className={`ln-rv-badge ${plan}`}>{plan.charAt(0).toUpperCase() + plan.slice(1)} Plan</span>
                    <span className="ln-rv-tenure">{tenure} using Bordly</span>
                  </div>
                  <div className="ln-rv-person">
                    <div className="ln-rv-av" style={{ background: av }}>{init}</div>
                    <div>
                      <div className="ln-rv-name">{name}</div>
                      <div className="ln-rv-title">{title} · {company}</div>
                    </div>
                  </div>
                  <div className="ln-rv-stars">{'★★★★★'.slice(0, stars).split('').map((s,j) => <span key={j} className="ln-rv-star">{s}</span>)}</div>
                  <p className="ln-rv-quote">{quote}</p>
                  <div className="ln-rv-sep" />
                  <div className="ln-rv-details">
                    {details.map(([k,v]) => (
                      <div key={k} className="ln-rv-row">
                        <span className="ln-rv-key">{k}:</span>
                        <span className="ln-rv-val">{v}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </FadeUp>
            ))}
          </div>
        </div>
      </section>

      {/* ── FINAL CTA ── */}
      <section className="ln-final-cta">
        <div className="ln-final-cta-inner">
          <FadeUp>
            <div className="ln-fcta-label">Ready to stop the chaos?</div>
            <h2 className="ln-fcta-h2">
              Your team deserves a workspace<br />that actually works.
            </h2>
            <p className="ln-fcta-p">
              Free to start. Takes 2 minutes to set up. No sales call, no onboarding session, no 47-page manual. Just a board that works.
            </p>
            <div className="ln-fcta-actions">
              <Link href="/pricing" className="ln-cta-primary ln-cta-large">
                Start for free
              </Link>
              <Link href="/contact" className="ln-cta-secondary">
                Talk to us first →
              </Link>
            </div>
            <p className="ln-fcta-footnote">
              Free plan includes 1 workspace · 5 members · unlimited boards. No credit card required.
            </p>
          </FadeUp>
        </div>
      </section>

      <LandingFooter />
    </div>
  );
}
