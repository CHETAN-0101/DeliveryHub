import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Bell,
  Home,
  LifeBuoy,
  LogOut,
  MapPin,
  Menu,
  Package,
  Plus,
  User,
  X,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const NAV_ITEMS = [
  { label: 'Home', to: '/', icon: Home, end: true },
  { label: 'Create Delivery', to: '/deliveries/new', icon: Plus, end: true },
  { label: 'My Deliveries', to: '/deliveries', icon: Package, end: true },
  { label: 'Track Delivery', to: '/tracking', icon: MapPin, end: false },
  { label: 'Notifications', to: '/notifications', icon: Bell, end: false },
  { label: 'Help', to: '/help', icon: LifeBuoy, end: false },
  { label: 'Profile', to: '/settings', icon: User, end: false },
] as const;

export default function CustomerNavigation() {
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  const initial = user?.name?.charAt(0).toUpperCase() || 'C';

  return (
    <header className="cp-nav">
      <div className="cp-nav-inner">
        <NavLink className="cp-brand" to="/" aria-label="DeliveryHub customer home">
          <span className="cp-brand-mark">
            <Zap size={19} aria-hidden="true" />
          </span>
          <span className="cp-brand-text">
            <span className="cp-brand-name">DeliveryHub</span>
            <span className="cp-brand-tag">Customer portal</span>
          </span>
        </NavLink>

        <nav className="cp-nav-links" aria-label="Customer navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => `cp-nav-link${isActive ? ' active' : ''}`}
              >
                <Icon size={16} aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="cp-nav-right">
          <div className="cp-user">
            <span className="cp-avatar" aria-hidden="true">
              {initial}
            </span>
            <span className="cp-user-meta">
              <span className="cp-user-name">{user?.name ?? 'Customer'}</span>
              <span className="cp-user-role">{user?.role ?? 'customer'}</span>
            </span>
          </div>
          <button
            type="button"
            className="cp-logout"
            onClick={logout}
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut size={17} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="cp-menu-btn"
            onClick={() => setMenuOpen((open) => !open)}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <>
          <button
            type="button"
            className="cp-mobile-backdrop"
            aria-label="Close menu"
            onClick={() => setMenuOpen(false)}
          />
          <nav className="cp-mobile-nav" aria-label="Customer navigation mobile">
            <div className="cp-mobile-user">
              <span className="cp-avatar cp-avatar-lg" aria-hidden="true">
                {initial}
              </span>
              <span className="cp-user-meta">
                <span className="cp-user-name">{user?.name ?? 'Customer'}</span>
                <span className="cp-user-role">{user?.email ?? 'customer'}</span>
              </span>
            </div>
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setMenuOpen(false)}
                  className={({ isActive }) =>
                    `cp-mobile-link${isActive ? ' active' : ''}`
                  }
                >
                  <Icon size={17} aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
            <button type="button" className="cp-mobile-logout" onClick={logout}>
              <LogOut size={17} aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </nav>
        </>
      )}
    </header>
  );
}
