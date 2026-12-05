import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthContext';
import { Icon, SunMark, type IconName } from './Icon';
import { Avatar } from './ui';

const MAIN: [string, string, IconName][] = [
  ['/', 'Dashboard', 'dashboard'], ['/leads', 'Leads', 'leads'], ['/customers', 'Customers', 'customers'],
  ['/quotations', 'Quotations', 'quote'], ['/catalog', 'Catalog', 'box'],
];

function Brand() {
  return <div className="brand"><span className="brand-mark"><SunMark /></span><div className="brand-text"><b>Niroha</b><span>Solar CRM</span></div></div>;
}

export function Layout() {
  const { profile, logout } = useAuth();
  const admin = profile?.role === 'admin';
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname]);
  const link = ([to, label, icon]: [string, string, IconName]) => (
    <NavLink key={to} to={to} end={to === '/'}><Icon name={icon} />{label}</NavLink>
  );
  return (
    <div className={`app${open ? ' nav-open' : ''}`}>
      <a className="skip" href="#main">Skip to content</a>
      <header className="topbar no-print">
        <button className="icon-btn" onClick={() => setOpen(true)} aria-label="Open menu"><Icon name="menu" size={22} /></button>
        <Brand />
      </header>
      <div className="scrim" onClick={() => setOpen(false)} />
      <aside className="sidebar no-print"><div className="sidebar-inner">
        <Brand />
        <nav className="nav" aria-label="Main">
          {MAIN.map(link)}
          {admin && <><div className="nav-sep" role="separator" />
            {link(['/users', 'Users', 'shield'])}{link(['/settings', 'Settings', 'settings'])}</>}
        </nav>
        <div className="me">
          <Avatar name={profile?.displayName ?? ''} />
          <div className="who"><b>{profile?.displayName}</b><span>{profile?.role}</span></div>
          <button className="icon-btn" onClick={logout} title="Sign out" aria-label="Sign out"><Icon name="logout" size={18} /></button>
        </div>
      </div></aside>
      <main className="content" id="main" tabIndex={-1}><div className="page"><div className="page-anim" key={loc.pathname}><Outlet /></div></div></main>
    </div>
  );
}
