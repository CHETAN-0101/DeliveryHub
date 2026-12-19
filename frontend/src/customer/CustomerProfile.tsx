import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  CheckCircle,
  Info,
  Key,
  LifeBuoy,
  LogOut,
  Mail,
  Shield,
  Smartphone,
  User,
} from 'lucide-react';
import CustomerHeader from './CustomerHeader';
import { useAuth } from '../context/AuthContext';

interface Preferences {
  emailUpdates: boolean;
  smsUpdates: boolean;
  deliveryReminders: boolean;
}

const PREFERENCE_KEY = 'cp_customer_preferences_v1';

const DEFAULT_PREFERENCES: Preferences = {
  emailUpdates: true,
  smsUpdates: false,
  deliveryReminders: true,
};

function loadPreferences(): Preferences {
  try {
    const raw = localStorage.getItem(PREFERENCE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<Preferences>;
    return { ...DEFAULT_PREFERENCES, ...parsed };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export default function CustomerProfile() {
  const { user, isDemoMode, logout } = useAuth();
  const [preferences, setPreferences] = useState<Preferences>(loadPreferences);

  const togglePreference = (key: keyof Preferences) => {
    setPreferences((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem(PREFERENCE_KEY, JSON.stringify(next));
      } catch {
        // Preferences remain in memory when storage is unavailable.
      }
      return next;
    });
  };

  const initial = user?.name?.charAt(0).toUpperCase() || 'C';

  return (
    <>
      <CustomerHeader
        eyebrow="Profile & settings"
        title="Your account"
        subtitle="Review your signed-in identity, contact details and notification preferences."
        actions={
          <button type="button" className="cp-btn cp-btn-secondary" onClick={logout}>
            <LogOut size={15} aria-hidden="true" />
            Sign out
          </button>
        }
      />

      {isDemoMode && (
        <div className="cp-banner cp-banner-warn" role="status">
          <Info size={16} aria-hidden="true" />
          <span>
            <strong>Demo mode.</strong> You are signed in with a local sample account. Account
            changes are not saved to Keycloak.
          </span>
        </div>
      )}

      <div className="cp-profile-grid">
        <section className="cp-card">
          <div className="cp-profile-hero">
            <span className="cp-profile-avatar" aria-hidden="true">
              {initial}
            </span>
            <div>
              <div className="cp-profile-name">{user?.name ?? 'Customer'}</div>
              <div className="cp-profile-mail">{user?.email ?? 'No email available'}</div>
              <span className="cp-profile-role">
                <Shield size={13} aria-hidden="true" />
                {user?.role ?? 'customer'} account
              </span>
            </div>
          </div>

          <div className="cp-card-body cp-card-body-flush">
            <div className="cp-detail-list">
              <div className="cp-detail-row">
                <span>
                  <User size={14} aria-hidden="true" />
                  Username
                </span>
                <strong>{user?.username ?? '—'}</strong>
              </div>
              <div className="cp-detail-row">
                <span>
                  <Mail size={14} aria-hidden="true" />
                  Email
                </span>
                <strong>{user?.email ?? '—'}</strong>
              </div>
              <div className="cp-detail-row">
                <span>
                  <Key size={14} aria-hidden="true" />
                  Customer ID
                </span>
                <strong className="cp-mono">{user?.id ?? '—'}</strong>
              </div>
              <div className="cp-detail-row">
                <span>
                  <Shield size={14} aria-hidden="true" />
                  Session
                </span>
                <strong>{isDemoMode ? 'Demo (offline)' : 'Keycloak authenticated'}</strong>
              </div>
            </div>
          </div>
        </section>

        <section className="cp-card">
          <div className="cp-card-head">
            <div>
              <div className="cp-card-title">Notification preferences</div>
              <div className="cp-card-sub">Choose how you would like delivery updates</div>
            </div>
            <span className="cp-help-badge">
              <Bell size={15} aria-hidden="true" />
              Local only
            </span>
          </div>
          <div className="cp-card-body">
            <PreferenceRow
              icon={<Mail size={16} aria-hidden="true" />}
              title="Email updates"
              description="Receive delivery confirmations and status changes by email."
              checked={preferences.emailUpdates}
              onChange={() => togglePreference('emailUpdates')}
            />
            <PreferenceRow
              icon={<Smartphone size={16} aria-hidden="true" />}
              title="SMS updates"
              description="Get a text when your driver is close to pickup or drop-off."
              checked={preferences.smsUpdates}
              onChange={() => togglePreference('smsUpdates')}
            />
            <PreferenceRow
              icon={<Bell size={16} aria-hidden="true" />}
              title="Delivery reminders"
              description="Remind me to rate or review a completed delivery."
              checked={preferences.deliveryReminders}
              onChange={() => togglePreference('deliveryReminders')}
            />

            <div className="cp-note">
              <Info size={15} aria-hidden="true" />
              <span>
                The existing backend has no profile or preference endpoint, so these switches are
                stored only in this browser. They do not change server-side notification delivery.
              </span>
            </div>
          </div>
        </section>
      </div>

      <div className="cp-profile-grid">
        <section className="cp-card">
          <div className="cp-card-head">
            <div>
              <div className="cp-card-title">Security</div>
              <div className="cp-card-sub">How your session is protected</div>
            </div>
          </div>
          <div className="cp-card-body">
            <div className="cp-security-row">
              <span className="cp-security-icon">
                <Shield size={17} aria-hidden="true" />
              </span>
              <div>
                <div className="cp-security-title">Keycloak single sign-on</div>
                <p className="cp-muted">
                  Your access token is attached to every API request by the existing Axios
                  interceptor. Signing out clears the local session.
                </p>
              </div>
            </div>
            <div className="cp-security-row">
              <span className="cp-security-icon">
                <CheckCircle size={17} aria-hidden="true" />
              </span>
              <div>
                <div className="cp-security-title">Customer-scoped delivery access</div>
                <p className="cp-muted">
                  The order service only returns deliveries belonging to your authenticated
                  customer ID.
                </p>
              </div>
            </div>
            <button type="button" className="cp-btn cp-btn-secondary cp-btn-block" onClick={logout}>
              <LogOut size={15} aria-hidden="true" />
              Sign out of DeliveryHub
            </button>
          </div>
        </section>

        <section className="cp-card">
          <div className="cp-card-head">
            <div>
              <div className="cp-card-title">Need to update something?</div>
              <div className="cp-card-sub">Account details are managed by your identity provider</div>
            </div>
          </div>
          <div className="cp-card-body">
            <p className="cp-muted">
              Name, email and password changes are handled by Keycloak. Contact support if your
              account details need to be corrected.
            </p>
            <div className="cp-row-actions">
              <Link className="cp-btn cp-btn-primary" to="/help">
                <LifeBuoy size={15} aria-hidden="true" />
                Contact support
              </Link>
              <Link className="cp-btn cp-btn-ghost" to="/deliveries">
                Back to deliveries
              </Link>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}

interface PreferenceRowProps {
  icon: ReactNode;
  title: string;
  description: string;
  checked: boolean;
  onChange: () => void;
}

function PreferenceRow({ icon, title, description, checked, onChange }: PreferenceRowProps) {
  return (
    <label className="cp-pref-row">
      <span className="cp-pref-icon">{icon}</span>
      <span className="cp-pref-copy">
        <span className="cp-pref-title">{title}</span>
        <span className="cp-pref-text">{description}</span>
      </span>
      <input type="checkbox" className="cp-pref-input" checked={checked} onChange={onChange} />
      <span className={`cp-switch${checked ? ' on' : ''}`} aria-hidden="true">
        <span />
      </span>
    </label>
  );
}
