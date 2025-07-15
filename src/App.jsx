import { Routes, Route } from 'react-router-dom'
import MainLayout from './layout/MainLayout';
import Dashboard from './features/dashboard/Dashboard'
import Suppliers from './features/vendors/pages/Suppliers'
import Orders from './features/purchaseRequests/pages/Orders'
import Reports from './features/reports/pages/Reports'
function App() {

  return (
    <Routes>
      <Route path='/' element={<MainLayout />}>
        <Route path='dashboard' element={<Dashboard />} />
        <Route path='suppliers' element={<Suppliers />} />
        <Route path='orders' element={<Orders />} />
        <Route path='reports' element={<Reports />} />
      </Route>
    </Routes>
  )
}

export default App
