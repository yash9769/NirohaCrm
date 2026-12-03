import { Route, Routes } from 'react-router-dom';
import { QuotationList } from './QuotationList';
import { QuotationBuilder } from './QuotationBuilder';
import { QuotationView } from './QuotationView';

export function Quotations() {
  return (
    <Routes>
      <Route index element={<QuotationList />} />
      <Route path="new" element={<QuotationBuilder />} />
      <Route path=":id" element={<QuotationView />} />
      <Route path=":id/edit" element={<QuotationBuilder />} />
    </Routes>
  );
}
