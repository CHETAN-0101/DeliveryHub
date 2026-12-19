import { Outlet } from 'react-router-dom';
import CustomerNavigation from './CustomerNavigation';
import './customer-portal.css';

/**
 * Shell for the customer-only experience.
 *
 * The surrounding dark application shell (Sidebar + main-content) is never
 * rendered for customers, so the light portal styles stay fully scoped under
 * `.customer-portal`.
 */
const CURRENT_YEAR = new Date().getFullYear();

export default function CustomerLayout() {
  return (
    <div className="customer-portal">
      <CustomerNavigation />
      <main className="cp-main">
        <div className="cp-container">
          <Outlet />
        </div>
      </main>
      <footer className="cp-footer">
        <div className="cp-footer-inner">
          <span>© {CURRENT_YEAR} DeliveryHub</span>
          <span className="cp-footer-links">
            <span>Customer portal</span>
            <span aria-hidden="true">·</span>
            <span>Secure delivery tracking</span>
          </span>
        </div>
      </footer>
    </div>
  );
}
