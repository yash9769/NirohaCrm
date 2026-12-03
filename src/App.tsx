import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './features/auth/AuthContext';
import { Login } from './features/auth/Login';
import { Layout } from './components/Layout';
import { Users } from './features/users/Users';
import { Leads } from './features/leads/Leads';
import { Customers } from './features/customers/Customers';
import { Quotations } from './features/quotations/Quotations';
import { Catalog } from './features/catalog/Catalog';
import { Dashboard } from './features/dashboard/Dashboard';
import { Settings } from './features/settings/Settings';

export function App() {
  const { loading, user, profile, logout } = useAuth();
  if (loading) return <p className="center">Loading…</p>;
  if (!user) return <Login />;
  if (!profile) {
    return (
      <main className="login"><div className="card">
        <h1>No access</h1>
        <p>This account is not active in the Niroha CRM. Ask an administrator to enable it.</p>
        <button onClick={logout}>Sign out</button>
      </div></main>
    );
  }
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="leads/*" element={<Leads />} />
        <Route path="customers/*" element={<Customers />} />
        <Route path="quotations/*" element={<Quotations />} />
        <Route path="catalog" element={<Catalog />} />
        {profile.role === 'admin' && <Route path="users" element={<Users />} />}
        {profile.role === 'admin' && <Route path="settings" element={<Settings />} />}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
