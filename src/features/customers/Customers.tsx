import { Route, Routes } from 'react-router-dom';
import { CustomerList } from './CustomerList';
import { CustomerForm } from './CustomerForm';
import { CustomerDetail } from './CustomerDetail';

export function Customers() {
  return (
    <Routes>
      <Route index element={<CustomerList />} />
      <Route path="new" element={<CustomerForm />} />
      <Route path=":id" element={<CustomerDetail />} />
      <Route path=":id/edit" element={<CustomerForm />} />
    </Routes>
  );
}
