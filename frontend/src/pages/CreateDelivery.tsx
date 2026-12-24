import LocationField from '../components/LocationField';
import { emptyLocations, locationError, locationPayload } from '../lib/locations';
import { useState } from 'react';
import { ArrowLeft, Package } from 'lucide-react';
import Header from '../components/Header';
import { orderApi } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function CreateDeliveryPage() {
  const { isDemoMode } = useAuth();
  const { addToast } = useToast();
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    ...emptyLocations,
    packageType: 'DOCUMENTS',
    packageWeight: 0.5,
  });

  const PACKAGE_TYPES = ['DOCUMENTS', 'FRAGILE', 'FOOD', 'ELECTRONICS', 'CLOTHING', 'MEDICAL', 'OTHER'];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (locationError(form, 'pickup') || locationError(form, 'dropoff')) return;
    const request = { ...form, ...locationPayload(form) };
    setSubmitting(true);
    try {
      if (isDemoMode) {
        addToast('success', 'Delivery created (demo mode)!');
      } else {
        const res = await orderApi.createDelivery(request, `idem-${Date.now()}`);
        addToast('success', `Delivery created! ID: ${res.data.id.slice(0, 8)}...`);
      }
      window.location.href = '/deliveries';
    } catch {
      addToast('error', 'Could not save this delivery. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <Header
        title="Create Delivery"
        subtitle="Enter pickup and dropoff details to create a new delivery"
      />
      <div className="page-content" style={{ maxWidth: 720, margin: '0 auto' }}>
        {isDemoMode && (
          <div style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)', borderRadius: 8, padding: '8px 16px', fontSize: 12, color: 'var(--accent-amber)', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 14 }}>⚠</span> Running in <strong>Demo Mode</strong>.
          </div>
        )}

        <div className="card">
          <form onSubmit={handleSubmit}>
            <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 16 }}>
              {(['pickup', 'dropoff'] as const).map(stop => (
                <LocationField key={stop} stop={stop} fields={form}
                  onChange={change => setForm(prev => ({ ...prev, ...change }))} />
              ))}
              {/* Package Details */}
              <fieldset style={{ gridColumn: '1/-1', border: '1px solid var(--bg-border)', borderRadius: 8, padding: 16 }}>
                <legend style={{ fontWeight: 600, fontSize: 13, color: 'var(--text-primary)', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Package size={16} color="var(--brand-400)" /> Package Details
                </legend>
                <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  <div className="input-group">
                    <label className="input-label">Package Type <span style={{ color: 'var(--accent-rose)' }}>*</span></label>
                    <select id="input-package-type" className="input" value={form.packageType}
                      onChange={(e) => setForm({ ...form, packageType: e.target.value })}>
                      {PACKAGE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>
                  <div className="input-group">
                    <label className="input-label">Weight (kg) <span style={{ color: 'var(--accent-rose)' }}>*</span></label>
                    <input id="input-package-weight" type="number" step="0.01" min="0.01" max="1000" className="input"
                      value={form.packageWeight}
                      onChange={(e) => setForm({ ...form, packageWeight: parseFloat(e.target.value) })} required />
                  </div>
                </div>
              </fieldset>

              {/* Submit Buttons */}
              <div style={{ gridColumn: '1/-1', display: 'flex', gap: 12, justifyContent: 'flex-end', marginTop: 8 }}>
                <a href="/deliveries">
                  <button id="btn-cancel-create" type="button" className="btn btn-secondary">
                    <ArrowLeft size={14} /> Cancel
                  </button>
                </a>
                <button id="btn-submit-create" type="submit" className="btn btn-primary"
                  disabled={submitting || !!locationError(form, 'pickup') || !!locationError(form, 'dropoff')}>
                  {submitting ? <span className="spinner" style={{ width: 16, height: 16 }} /> : <Package size={14} />}
                  {submitting ? 'Creating...' : 'Create Delivery'}
                </button>
              </div>
            </div>
          </form>
        </div>

      </div>
    </div>
  );
}