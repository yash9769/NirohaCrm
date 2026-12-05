import { useEffect, useState, type FormEvent } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthContext';
import { Icon, SunMark, type IconName } from './Icon';
import { Avatar } from './ui';

const MAIN: [string, string, IconName][] = [
  ['/', 'Dashboard', 'dashboard'], ['/leads', 'Leads', 'leads'], ['/customers', 'Customers', 'customers'],
  ['/quotations', 'Quotations', 'quote'], ['/catalog', 'Catalog', 'box'],
];

export function Layout() {
  const { profile, logout } = useAuth();
  const admin = profile?.role === 'admin';
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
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
    nav(`/leads?q=${encodeURIComponent(q.trim())}`);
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
              <div className="who"><b>{profile?.displayName}</b><span>{profile?.role}</span></div>
              <button className="icon-btn" onClick={logout} title="Sign out" aria-label="Sign out"><Icon name="logout" size={20} /></button>
              <Avatar name={profile?.displayName ?? ''} />
            </div>
          </div>
        </div>
      </aside>
      <div className="main-col">
        <header className="header no-print">
          <div className="brand"><span className="brand-mark"><SunMark size={24} /></span></div>
          <form className="header-search" onSubmit={search} role="search">
            <div className="search-pill">
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search leads…" aria-label="Search leads by name, phone or company" />
              <button aria-label="Search"><Icon name="search" size={18} /></button>
            </div>
          </form>
          <button className="round-btn dark phone-hide" onClick={() => nav('/leads/new')} aria-label="New lead" title="New lead"><Icon name="plus" size={22} /></button>
        </header>
        <main className="content" id="main" tabIndex={-1}><div className="page"><div className="page-anim" key={loc.pathname}><Outlet /></div></div></main>
      </div>
      <nav className={`bottomnav no-print${focused ? ' hidden' : ''}`} aria-label="Quick">
        {MAIN.slice(0, 4).map(([to, label, icon]) => (
          <NavLink key={to} to={to} end={to === '/'}><Icon name={icon} size={22} /><span className="nav-label">{label}</span></NavLink>))}
        <button aria-label="Open menu" onClick={() => setOpen(true)}><Icon name="menu" size={22} /></button>
      </nav>
    </div>
  );
}
