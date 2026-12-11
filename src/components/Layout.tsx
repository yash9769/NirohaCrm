import { useEffect, useRef, useState, type FormEvent } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthContext';
import { Icon, SunMark, type IconName } from './Icon';
import { Avatar } from './ui';
import { AccountDialog } from '../features/auth/AccountDialog';

const MAIN: [string, string, IconName][] = [
  ['/', 'Dashboard', 'dashboard'], ['/leads', 'Leads', 'leads'], ['/customers', 'Customers', 'customers'],
  ['/quotations', 'Quotations', 'quote'], ['/catalog', 'Catalog', 'box'],
];

export function Layout() {
  const { profile, logout } = useAuth();
  const admin = profile?.role === 'admin';
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [account, setAccount] = useState(false);
  const searchBox = useRef<HTMLInputElement>(null);
  useEffect(() => { // keyboard shortcut: press / anywhere to jump to the search box
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || t?.closest('input, textarea, select, [contenteditable=true]')) return;
      e.preventDefault(); searchBox.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const loc = useLocation();
  const nav = useNavigate();
  useEffect(() => setOpen(false), [loc.pathname]);
  const link = ([to, label, icon]: [string, string, IconName]) => (
    <NavLink key={to} to={to} end={to === '/'} data-tip={label}><Icon name={icon} size={21} /><span className="nav-label">{label}</span></NavLink>
  );
  // forms (new / edit) get the full screen: no bottom bar over the Save button
  const focused = /\/(new|edit)$/.test(loc.pathname);
  function search(e: FormEvent) {
    e.preventDefault();
    nav(`/search?q=${encodeURIComponent(q.trim())}`);
  }
  return (
    <div className={`app${open ? ' nav-open' : ''}`}>
      <a className="skip" href="#main">Skip to content</a>
      <div className="scrim" onClick={() => setOpen(false)} />
      <aside className="sidebar no-print">
        <div className="sidebar-inner">
          <div className="brand"><span className="brand-mark"><SunMark size={24} /></span><div className="brand-text"><b>Niroha</b><span>Solar CRM</span></div></div>
          <div className="rail">
            <nav className="nav" aria-label="Main">
              {MAIN.map(link)}
              {admin && <><div className="nav-sep" role="separator" />
                {link(['/users', 'Users', 'shield'])}{link(['/settings', 'Settings', 'settings'])}</>}
            </nav>
            <div className="rail-spacer" />
            <div className="me">
              <button className="who who-btn" onClick={() => setAccount(true)} aria-label="Your account and password"><b>{profile?.displayName}</b><span>{profile?.role}</span></button>
              <button className="icon-btn" onClick={logout} title="Sign out" aria-label="Sign out"><Icon name="logout" size={20} /></button>
              <button className="avatar-btn" onClick={() => setAccount(true)} aria-label="Your account and password" title="Your account"><Avatar name={profile?.displayName ?? ''} /></button>
            </div>
          </div>
        </div>
      </aside>
      <div className="main-col">
        <header className="header no-print">
          <div className="brand"><span className="brand-mark"><SunMark size={24} /></span></div>
          <span className="header-date phone-hide"><Icon name="calendar" size={17} />{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</span>
          <form className="header-search" onSubmit={search} role="search">
            <div className="search-pill">
              <input ref={searchBox} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search everything…" aria-label="Search leads, customers and quotations (press / to jump here)" />
              <button aria-label="Search"><Icon name="search" size={18} /></button>
            </div>
          </form>
          <button className="btn btn-primary phone-hide header-new" onClick={() => nav('/leads/new')}><Icon name="plus" size={18} />New lead</button>
        </header>
        <main className="content" id="main" tabIndex={-1}><div className="page"><div className="page-anim" key={loc.pathname}><Outlet /></div></div></main>
      </div>
      {account && <AccountDialog onClose={() => setAccount(false)} />}
      <nav className={`bottomnav no-print${focused ? ' hidden' : ''}`} aria-label="Quick">
        {MAIN.slice(0, 4).map(([to, label, icon]) => (
          <NavLink key={to} to={to} end={to === '/'}><Icon name={icon} size={22} /><span className="nav-label">{label}</span></NavLink>))}
        <button aria-label="Open menu" onClick={() => setOpen(true)}><Icon name="menu" size={22} /></button>
      </nav>
    </div>
  );
}
