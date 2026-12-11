import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './features/auth/AuthContext';
import { Login } from './features/auth/Login';
import { Layout } from './components/Layout';
import { Empty, Loading } from './components/ui';
import { Users } from './features/users/Users';
import { Leads } from './features/leads/Leads';
import { Customers } from './features/customers/Customers';
import { Quotations } from './features/quotations/Quotations';
import { Catalog } from './features/catalog/Catalog';
import { Dashboard } from './features/dashboard/Dashboard';
import { Settings } from './features/settings/Settings';
import { Search } from './features/search/Search';

export function App() {
  const { loading, user, profile, logout } = useAuth();
  if (loading) return <Loading />;
  if (!user) return <Login />;
  if (!profile) {
    return (
      <main className="login-form" style={{ minHeight: '100vh' }}><div className="card" style={{ width: 'min(420px,92vw)' }}>
        <Empty icon="shield" title="No access" text="This account is not active in Niroha CRM. Ask an administrator to enable it."
          action={<button className="btn" onClick={logout}>Sign out</button>} />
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
        <Route path="search" element={<Search />} />
        <Route path="catalog" element={<Catalog />} />
        {profile.role === 'admin' && <Route path="users" element={<Users />} />}
        {profile.role === 'admin' && <Route path="settings" element={<Settings />} />}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
