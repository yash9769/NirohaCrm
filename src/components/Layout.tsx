import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthContext';

export function Layout() {
  const { profile, logout } = useAuth();
  const admin = profile?.role === 'admin';
  return (
    <div className="shell">
      <nav className="no-print">
        <strong>Niroha CRM</strong>
        <NavLink to="/">Dashboard</NavLink>
        <NavLink to="/leads">Leads</NavLink>
        <NavLink to="/customers">Customers</NavLink>
        <NavLink to="/quotations">Quotations</NavLink>
        <NavLink to="/catalog">Catalog</NavLink>
        {admin && <NavLink to="/users">Users</NavLink>}
        {admin && <NavLink to="/settings">Settings</NavLink>}
        <span className="spacer" />
        <span>{profile?.displayName} ({profile?.role})</span>
        <button onClick={logout}>Sign out</button>
      </nav>
      <main><Outlet /></main>
    </div>
  );
}
