import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle,
  ClipboardCheck,
  Info,
  MapPin,
  Package,
  Send,
  Weight,
} from 'lucide-react';
import CustomerHeader from './CustomerHeader';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { orderApi } from '../services/api';
import type { Delivery, CreateDeliveryRequest } from '../types/api';
import { addDemoDelivery, DEMO_CUSTOMER_ID_VALUE } from './customerDemoData';

interface FormState {
  pickupAddress: string;
  pickupLatitude: string;
  pickupLongitude: string;
  dropoffAddress: string;
  dropoffLatitude: string;
  dropoffLongitude: string;
  packageType: string;
  packageWeight: string;
}

type FieldErrors = Partial<Record<keyof FormState, string>>;

const STEPS = [
  { title: 'Pickup details', caption: 'Where should we collect the package?' },
  { title: 'Drop-off details', caption: 'Where is it going?' },
  { title: 'Package details', caption: 'What are we moving?' },
  { title: 'Review & submit', caption: 'Confirm everything looks right.' },
];

const PACKAGE_TYPES = [
  { value: 'DOCUMENTS', label: 'Documents', hint: 'Envelopes, contracts, paperwork' },
  { value: 'FRAGILE', label: 'Fragile', hint: 'Handle with extra care' },
  { value: 'FOOD', label: 'Food', hint: 'Meals, groceries, perishables' },
  { value: 'ELECTRONICS', label: 'Electronics', hint: 'Devices and accessories' },
  { value: 'CLOTHING', label: 'Clothing', hint: 'Apparel and textiles' },
  { value: 'MEDICAL', label: 'Medical', hint: 'Pharmacy and health items' },
  { value: 'OTHER', label: 'Other', hint: 'Anything else' },
];

const INITIAL_FORM: FormState = {
  pickupAddress: '',
  pickupLatitude: '',
  pickupLongitude: '',
  dropoffAddress: '',
  dropoffLatitude: '',
  dropoffLongitude: '',
  packageType: 'DOCUMENTS',
  packageWeight: '0.5',
};

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `cp-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function isFiniteNumber(value: string): boolean {
  return value.trim() !== '' && Number.isFinite(Number(value));
}

export default function CustomerCreateDelivery() {
  const { isDemoMode, user } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [step, setStep] = useState(0);
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const update = (field: keyof FormState, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const validateStep = (index: number): FieldErrors => {
    const next: FieldErrors = {};

    if (index === 0) {
      if (form.pickupAddress.trim().length < 5) {
        next.pickupAddress = 'Enter the full pickup address (at least 5 characters).';
      }
      if (!isFiniteNumber(form.pickupLatitude) || Math.abs(Number(form.pickupLatitude)) > 90) {
        next.pickupLatitude = 'Latitude must be a number between -90 and 90.';
      }
      if (!isFiniteNumber(form.pickupLongitude) || Math.abs(Number(form.pickupLongitude)) > 180) {
        next.pickupLongitude = 'Longitude must be a number between -180 and 180.';
      }
    }

    if (index === 1) {
      if (form.dropoffAddress.trim().length < 5) {
        next.dropoffAddress = 'Enter the full drop-off address (at least 5 characters).';
      }
      if (!isFiniteNumber(form.dropoffLatitude) || Math.abs(Number(form.dropoffLatitude)) > 90) {
        next.dropoffLatitude = 'Latitude must be a number between -90 and 90.';
      }
      if (!isFiniteNumber(form.dropoffLongitude) || Math.abs(Number(form.dropoffLongitude)) > 180) {
        next.dropoffLongitude = 'Longitude must be a number between -180 and 180.';
      }
    }

    if (index === 2) {
      if (!form.packageType) {
        next.packageType = 'Choose a package type.';
      }
      const weight = Number(form.packageWeight);
      if (!isFiniteNumber(form.packageWeight) || weight <= 0) {
        next.packageWeight = 'Package weight must be greater than zero.';
      } else if (weight > 1000) {
        next.packageWeight = 'For packages over 1000 kg, please contact support.';
      }
    }

    return next;
  };

  const goNext = () => {
    const stepErrors = validateStep(step);
    if (Object.keys(stepErrors).length > 0) {
      setErrors(stepErrors);
      return;
    }
    setErrors({});
    setStep((current) => Math.min(STEPS.length - 1, current + 1));
  };

  const goBack = () => {
    setSubmitError(null);
    setStep((current) => Math.max(0, current - 1));
  };

  const buildRequest = (): CreateDeliveryRequest => ({
    pickupAddress: form.pickupAddress.trim(),
    pickupLatitude: Number(form.pickupLatitude),
    pickupLongitude: Number(form.pickupLongitude),
    dropoffAddress: form.dropoffAddress.trim(),
    dropoffLatitude: Number(form.dropoffLatitude),
    dropoffLongitude: Number(form.dropoffLongitude),
    packageType: form.packageType,
    packageWeight: Number(form.packageWeight),
  });

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();

    for (let index = 0; index < 3; index += 1) {
      const stepErrors = validateStep(index);
      if (Object.keys(stepErrors).length > 0) {
        setErrors(stepErrors);
        setStep(index);
        return;
      }
    }

    setSubmitting(true);
    setSubmitError(null);
    const request = buildRequest();

    if (isDemoMode) {
      const now = new Date().toISOString();
      const demoDelivery: Delivery = {
        id: makeId(),
        customerId: user?.id ?? DEMO_CUSTOMER_ID_VALUE,
        ...request,
        status: 'CREATED',
        driverId: null,
        createdAt: now,
        updatedAt: now,
      };
      addDemoDelivery(demoDelivery);
      addToast('success', 'Demo delivery created — this is sample data.');
      navigate(`/tracking/${demoDelivery.id}`);
      return;
    }

    try {
      const res = await orderApi.createDelivery(request, makeId());
      addToast('success', 'Delivery created. We are finding a driver for you.');
      navigate(res.data?.id ? `/tracking/${res.data.id}` : '/deliveries');
    } catch {
      setSubmitError(
        'We could not create your delivery. Please check the details and try again in a moment.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const packageMeta = useMemo(
    () => PACKAGE_TYPES.find((item) => item.value === form.packageType),
    [form.packageType]
  );

  return (
    <>
      <CustomerHeader
        eyebrow="Create delivery"
        title="Book a courier in four steps"
        subtitle="Tell us where to collect and deliver, then choose the right care for your package."
        backTo="/"
        backLabel="Back to home"
      />

      {isDemoMode && (
        <div className="cp-banner cp-banner-warn" role="status">
          <Info size={16} aria-hidden="true" />
          <span>
            <strong>Demo mode.</strong> Submitting this form creates a sample delivery stored in
            this browser session. Nothing is sent to the backend.
          </span>
        </div>
      )}

      {submitError && (
        <div className="cp-banner cp-banner-error" role="alert">
          <AlertCircle size={16} aria-hidden="true" />
          <span>{submitError}</span>
        </div>
      )}

      <div className="cp-wizard-layout">
        <section className="cp-card cp-wizard">
          <ol className="cp-steps" aria-label="Delivery booking steps">
            {STEPS.map((item, index) => {
              const state = index < step ? 'done' : index === step ? 'current' : 'todo';
              return (
                <li className={`cp-step cp-step-${state}`} key={item.title}>
                  <span className="cp-step-dot">
                    {state === 'done' ? <CheckCircle size={15} aria-hidden="true" /> : index + 1}
                  </span>
                  <span className="cp-step-copy">
                    <span className="cp-step-label">{item.title}</span>
                    <span className="cp-step-caption">{item.caption}</span>
                  </span>
                </li>
              );
            })}
          </ol>

          <form className="cp-wizard-form" onSubmit={handleSubmit} noValidate>
            {step === 0 && (
              <div className="cp-form-section">
                <div className="cp-form-section-head">
                  <span className="cp-form-icon">
                    <MapPin size={18} aria-hidden="true" />
                  </span>
                  <div>
                    <div className="cp-form-title">Pickup details</div>
                    <div className="cp-form-sub">
                      Where should the driver collect your package?
                    </div>
                  </div>
                </div>

                <label className="cp-field">
                  <span className="cp-label">Pickup address</span>
                  <input
                    className={`cp-input${errors.pickupAddress ? ' cp-input-error' : ''}`}
                    value={form.pickupAddress}
                    onChange={(event) => update('pickupAddress', event.target.value)}
                    placeholder="e.g. 123 Main St, New York, NY"
                    autoComplete="street-address"
                  />
                  {errors.pickupAddress && <span className="cp-error">{errors.pickupAddress}</span>}
                </label>

                <div className="cp-form-grid">
                  <label className="cp-field">
                    <span className="cp-label">Pickup latitude</span>
                    <input
                      className={`cp-input${errors.pickupLatitude ? ' cp-input-error' : ''}`}
                      value={form.pickupLatitude}
                      onChange={(event) => update('pickupLatitude', event.target.value)}
                      inputMode="decimal"
                      placeholder="40.7128"
                    />
                    {errors.pickupLatitude && (
                      <span className="cp-error">{errors.pickupLatitude}</span>
                    )}
                  </label>
                  <label className="cp-field">
                    <span className="cp-label">Pickup longitude</span>
                    <input
                      className={`cp-input${errors.pickupLongitude ? ' cp-input-error' : ''}`}
                      value={form.pickupLongitude}
                      onChange={(event) => update('pickupLongitude', event.target.value)}
                      inputMode="decimal"
                      placeholder="-74.0060"
                    />
                    {errors.pickupLongitude && (
                      <span className="cp-error">{errors.pickupLongitude}</span>
                    )}
                  </label>
                </div>
                <p className="cp-hint">
                  Coordinates are required by the delivery service so the driver can navigate
                  precisely to the pickup point.
                </p>
              </div>
            )}

            {step === 1 && (
              <div className="cp-form-section">
                <div className="cp-form-section-head">
                  <span className="cp-form-icon cp-form-icon-violet">
                    <MapPin size={18} aria-hidden="true" />
                  </span>
                  <div>
                    <div className="cp-form-title">Drop-off details</div>
                    <div className="cp-form-sub">Where should we deliver your package?</div>
                  </div>
                </div>

                <label className="cp-field">
                  <span className="cp-label">Drop-off address</span>
                  <input
                    className={`cp-input${errors.dropoffAddress ? ' cp-input-error' : ''}`}
                    value={form.dropoffAddress}
                    onChange={(event) => update('dropoffAddress', event.target.value)}
                    placeholder="e.g. 456 Broadway, New York, NY"
                    autoComplete="street-address"
                  />
                  {errors.dropoffAddress && (
                    <span className="cp-error">{errors.dropoffAddress}</span>
                  )}
                </label>

                <div className="cp-form-grid">
                  <label className="cp-field">
                    <span className="cp-label">Drop-off latitude</span>
                    <input
                      className={`cp-input${errors.dropoffLatitude ? ' cp-input-error' : ''}`}
                      value={form.dropoffLatitude}
                      onChange={(event) => update('dropoffLatitude', event.target.value)}
                      inputMode="decimal"
                      placeholder="40.7589"
                    />
                    {errors.dropoffLatitude && (
                      <span className="cp-error">{errors.dropoffLatitude}</span>
                    )}
                  </label>
                  <label className="cp-field">
                    <span className="cp-label">Drop-off longitude</span>
                    <input
                      className={`cp-input${errors.dropoffLongitude ? ' cp-input-error' : ''}`}
                      value={form.dropoffLongitude}
                      onChange={(event) => update('dropoffLongitude', event.target.value)}
                      inputMode="decimal"
                      placeholder="-73.9851"
                    />
                    {errors.dropoffLongitude && (
                      <span className="cp-error">{errors.dropoffLongitude}</span>
                    )}
                  </label>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="cp-form-section">
                <div className="cp-form-section-head">
                  <span className="cp-form-icon cp-form-icon-green">
                    <Package size={18} aria-hidden="true" />
                  </span>
                  <div>
                    <div className="cp-form-title">Package details</div>
                    <div className="cp-form-sub">
                      Help us match your package with the right driver.
                    </div>
                  </div>
                </div>

                <div className="cp-field">
                  <span className="cp-label">Package type</span>
                  <div className="cp-package-grid" role="radiogroup" aria-label="Package type">
                    {PACKAGE_TYPES.map((item) => (
                      <button
                        key={item.value}
                        type="button"
                        role="radio"
                        aria-checked={form.packageType === item.value}
                        className={`cp-package-option${
                          form.packageType === item.value ? ' active' : ''
                        }`}
                        onClick={() => update('packageType', item.value)}
                      >
                        <span className="cp-package-name">{item.label}</span>
                        <span className="cp-package-hint">{item.hint}</span>
                      </button>
                    ))}
                  </div>
                  {errors.packageType && <span className="cp-error">{errors.packageType}</span>}
                </div>

                <label className="cp-field">
                  <span className="cp-label">
                    <Weight size={14} aria-hidden="true" />
                    Package weight (kg)
                  </span>
                  <input
                    className={`cp-input${errors.packageWeight ? ' cp-input-error' : ''}`}
                    value={form.packageWeight}
                    onChange={(event) => update('packageWeight', event.target.value)}
                    inputMode="decimal"
                    placeholder="0.5"
                  />
                  {errors.packageWeight && <span className="cp-error">{errors.packageWeight}</span>}
                </label>
              </div>
            )}

            {step === 3 && (
              <div className="cp-form-section">
                <div className="cp-form-section-head">
                  <span className="cp-form-icon cp-form-icon-green">
                    <ClipboardCheck size={18} aria-hidden="true" />
                  </span>
                  <div>
                    <div className="cp-form-title">Review &amp; submit</div>
                    <div className="cp-form-sub">
                      One last look before we start finding a driver.
                    </div>
                  </div>
                </div>

                <div className="cp-review">
                  <ReviewBlock
                    title="Pickup"
                    address={form.pickupAddress}
                    latitude={form.pickupLatitude}
                    longitude={form.pickupLongitude}
                    onEdit={() => setStep(0)}
                  />
                  <ReviewBlock
                    title="Drop-off"
                    address={form.dropoffAddress}
                    latitude={form.dropoffLatitude}
                    longitude={form.dropoffLongitude}
                    onEdit={() => setStep(1)}
                  />
                  <div className="cp-review-block">
                    <div className="cp-review-head">
                      <span className="cp-review-title">Package</span>
                      <button
                        type="button"
                        className="cp-text-link"
                        onClick={() => setStep(2)}
                      >
                        Edit
                      </button>
                    </div>
                    <div className="cp-review-body">
                      <span>
                        {packageMeta?.label ?? form.packageType} · {form.packageWeight} kg
                      </span>
                      <span className="cp-muted">{packageMeta?.hint}</span>
                    </div>
                  </div>
                </div>

                <div className="cp-note">
                  <Info size={15} aria-hidden="true" />
                  <span>
                    Your delivery is created with the existing DeliveryHub order service. Driver
                    assignment is handled automatically by dispatch.
                  </span>
                </div>
              </div>
            )}

            <div className="cp-wizard-actions">
              {step > 0 ? (
                <button
                  type="button"
                  className="cp-btn cp-btn-secondary"
                  onClick={goBack}
                  disabled={submitting}
                >
                  <ArrowLeft size={15} aria-hidden="true" />
                  Back
                </button>
              ) : (
                <Link className="cp-btn cp-btn-ghost" to="/">
                  Cancel
                </Link>
              )}

              {step < STEPS.length - 1 ? (
                <button type="button" className="cp-btn cp-btn-primary" onClick={goNext}>
                  Continue
                  <ArrowRight size={15} aria-hidden="true" />
                </button>
              ) : (
                <button type="submit" className="cp-btn cp-btn-primary" disabled={submitting}>
                  {submitting ? (
                    'Creating delivery…'
                  ) : (
                    <>
                      <Send size={15} aria-hidden="true" />
                      Create delivery
                    </>
                  )}
                </button>
              )}
            </div>
          </form>
        </section>

        <aside className="cp-wizard-aside">
          <div className="cp-card cp-summary-card">
            <div className="cp-card-head">
              <div>
                <div className="cp-card-title">Delivery summary</div>
                <div className="cp-card-sub">Updates as you complete each step</div>
              </div>
            </div>
            <div className="cp-card-body">
              <div className="cp-summary-row">
                <span className="cp-summary-label">Pickup</span>
                <span className={form.pickupAddress ? '' : 'cp-summary-empty'}>
                  {form.pickupAddress || 'Not set yet'}
                </span>
              </div>
              <div className="cp-summary-row">
                <span className="cp-summary-label">Drop-off</span>
                <span className={form.dropoffAddress ? '' : 'cp-summary-empty'}>
                  {form.dropoffAddress || 'Not set yet'}
                </span>
              </div>
              <div className="cp-summary-row">
                <span className="cp-summary-label">Package</span>
                <span>{packageMeta?.label ?? form.packageType}</span>
              </div>
              <div className="cp-summary-row">
                <span className="cp-summary-label">Weight</span>
                <span>{form.packageWeight || '—'} kg</span>
              </div>
            </div>
          </div>

          <div className="cp-card cp-tip-card">
            <div className="cp-tip-title">
              <Send size={15} aria-hidden="true" />
              Good to know
            </div>
            <ul className="cp-tip-list">
              <li>You can track the delivery as soon as it is created.</li>
              <li>Cancellation is available until the delivery is completed.</li>
              <li>Coordinates help drivers reach both addresses accurately.</li>
            </ul>
          </div>
        </aside>
      </div>
    </>
  );
}

interface ReviewBlockProps {
  title: string;
  address: string;
  latitude: string;
  longitude: string;
  onEdit: () => void;
}

function ReviewBlock({ title, address, latitude, longitude, onEdit }: ReviewBlockProps) {
  return (
    <div className="cp-review-block">
      <div className="cp-review-head">
        <span className="cp-review-title">{title}</span>
        <button type="button" className="cp-text-link" onClick={onEdit}>
          Edit
        </button>
      </div>
      <div className="cp-review-body">
        <span>{address}</span>
        <span className="cp-muted">
          {latitude}, {longitude}
        </span>
      </div>
    </div>
  );
}
