import { Navigate, Route, Routes } from 'react-router-dom';
import CustomerLayout from './CustomerLayout';
import CustomerDashboard from './CustomerDashboard';
import CustomerDeliveries from './CustomerDeliveries';
import CustomerCreateDelivery from './CustomerCreateDelivery';
import CustomerTracking from './CustomerTracking';
import CustomerNotifications from './CustomerNotifications';
import CustomerHelp from './CustomerHelp';
import CustomerProfile from './CustomerProfile';

/**
 * Customer route tree. Existing URLs are preserved so login redirects,
 * bookmarks and in-app links keep working. `/help` is the only new URL.
 */
export default function CustomerPortal() {
  return (
    <Routes>
      <Route element={<CustomerLayout />}>
        <Route index element={<CustomerDashboard />} />
        <Route path="deliveries" element={<CustomerDeliveries />} />
        <Route path="deliveries/new" element={<CustomerCreateDelivery />} />
        <Route path="tracking" element={<CustomerTracking />} />
        <Route path="tracking/:id" element={<CustomerTracking />} />
        <Route path="notifications" element={<CustomerNotifications />} />
        <Route path="help" element={<CustomerHelp />} />
        <Route path="settings" element={<CustomerProfile />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
