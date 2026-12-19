import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronDown,
  Clock,
  FileText,
  Headphones,
  Mail,
  MapPin,
  Package,
  Phone,
  Shield,
  Truck,
} from 'lucide-react';
import CustomerHeader from './CustomerHeader';

const FAQS = [
  {
    question: 'How do I track my delivery?',
    answer:
      'Open My Deliveries and tap Track on any order, or enter the delivery ID on the Track Delivery page. The status timeline updates whenever the order service records a new milestone.',
  },
  {
    question: 'Can I cancel a delivery after booking?',
    answer:
      'Yes — while the delivery has not been completed or cancelled. Open My Deliveries, choose Cancel on the order and provide a short reason. The existing order service validates whether cancellation is still allowed.',
  },
  {
    question: 'Why can’t I see the driver’s live location?',
    answer:
      'The current delivery API exposes the assigned driver ID but not a live position feed. The tracking page therefore shows the pickup and destination on the map and never fabricates a vehicle location.',
  },
  {
    question: 'How is my package weight used?',
    answer:
      'Weight and package type help dispatch match your delivery with a suitable driver and vehicle. Enter the closest estimate in kilograms when creating the delivery.',
  },
  {
    question: 'Who can see my deliveries?',
    answer:
      'Delivery list and detail endpoints are scoped to the authenticated customer on the backend. The customer portal only displays orders returned for your account.',
  },
  {
    question: 'What do the status labels mean?',
    answer:
      'Created means we received the order, Assigning means we are finding a driver, Assigned means a driver is on the way to pickup, Picked up and In transit mean the package is moving, and Delivered means it arrived.',
  },
];

const QUICK_LINKS = [
  {
    icon: Package,
    title: 'My deliveries',
    text: 'Search your history and manage active orders.',
    to: '/deliveries',
  },
  {
    icon: MapPin,
    title: 'Track an order',
    text: 'Follow a package with its tracking ID.',
    to: '/tracking',
  },
  {
    icon: Truck,
    title: 'Create a delivery',
    text: 'Book a courier in four guided steps.',
    to: '/deliveries/new',
  },
];

export default function CustomerHelp() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <>
      <CustomerHeader
        eyebrow="Help & support"
        title="How can we help?"
        subtitle="Answers to common questions about booking, tracking and managing your deliveries."
        actions={
          <Link className="cp-btn cp-btn-primary" to="/deliveries/new">
            <Package size={16} aria-hidden="true" />
            Create a delivery
          </Link>
        }
      />

      <div className="cp-help-grid">
        {QUICK_LINKS.map((item) => {
          const Icon = item.icon;
          return (
            <Link className="cp-help-link" key={item.to} to={item.to}>
              <span className="cp-help-link-icon">
                <Icon size={19} aria-hidden="true" />
              </span>
              <span className="cp-help-link-copy">
                <span className="cp-help-link-title">{item.title}</span>
                <span className="cp-help-link-text">{item.text}</span>
              </span>
            </Link>
          );
        })}
      </div>

      <div className="cp-help-layout">
        <section className="cp-card">
          <div className="cp-card-head">
            <div>
              <div className="cp-card-title">Frequently asked questions</div>
              <div className="cp-card-sub">Tap a question to expand the answer</div>
            </div>
            <span className="cp-help-badge">
              <FileText size={15} aria-hidden="true" />
              {FAQS.length} articles
            </span>
          </div>
          <div className="cp-card-body cp-card-body-flush">
            <div className="cp-faq">
              {FAQS.map((faq, index) => {
                const open = openIndex === index;
                return (
                  <div className={`cp-faq-item${open ? ' open' : ''}`} key={faq.question}>
                    <button
                      type="button"
                      className="cp-faq-question"
                      onClick={() => setOpenIndex(open ? null : index)}
                      aria-expanded={open}
                    >
                      <span>{faq.question}</span>
                      <ChevronDown size={17} aria-hidden="true" />
                    </button>
                    {open && <p className="cp-faq-answer">{faq.answer}</p>}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <aside className="cp-help-side">
          <section className="cp-card cp-support-card">
            <div className="cp-card-head">
              <div className="cp-card-title">Still need help?</div>
            </div>
            <div className="cp-card-body">
              <p className="cp-muted">
                Our support team can help with delivery issues, tracking questions and account
                access.
              </p>

              <a className="cp-support-row" href="mailto:support@deliveryhub.com">
                <span className="cp-support-icon">
                  <Mail size={16} aria-hidden="true" />
                </span>
                <span>
                  <span className="cp-support-label">Email support</span>
                  <span className="cp-support-value">support@deliveryhub.com</span>
                </span>
              </a>

              <a className="cp-support-row" href="tel:+18005550123">
                <span className="cp-support-icon">
                  <Phone size={16} aria-hidden="true" />
                </span>
                <span>
                  <span className="cp-support-label">Call us</span>
                  <span className="cp-support-value">+1 (800) 555-0123</span>
                </span>
              </a>

              <div className="cp-support-row">
                <span className="cp-support-icon">
                  <Clock size={16} aria-hidden="true" />
                </span>
                <span>
                  <span className="cp-support-label">Support hours</span>
                  <span className="cp-support-value">Mon–Sat · 08:00–20:00</span>
                </span>
              </div>

              <div className="cp-support-note">
                <Shield size={14} aria-hidden="true" />
                Never share your password or access token with support.
              </div>
            </div>
          </section>

          <section className="cp-card cp-help-tip">
            <div className="cp-help-tip-icon">
              <Headphones size={18} aria-hidden="true" />
            </div>
            <div>
              <div className="cp-help-tip-title">Have the delivery ID ready</div>
              <p className="cp-muted">
                It is the fastest way for support to look up your order and the latest status
                recorded by the delivery service.
              </p>
            </div>
          </section>
        </aside>
      </div>
    </>
  );
}
