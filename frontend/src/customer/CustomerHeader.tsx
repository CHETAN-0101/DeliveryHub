import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

interface CustomerHeaderProps {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  backTo?: string;
  backLabel?: string;
}

/** Light, customer-facing page header. Replaces the shared dark Header. */
export default function CustomerHeader({
  eyebrow,
  title,
  subtitle,
  actions,
  backTo,
  backLabel = 'Back',
}: CustomerHeaderProps) {
  return (
    <header className="cp-page-head">
      <div className="cp-page-head-copy">
        {backTo && (
          <Link className="cp-back" to={backTo}>
            <ArrowLeft size={15} aria-hidden="true" />
            {backLabel}
          </Link>
        )}
        {eyebrow && <span className="cp-eyebrow">{eyebrow}</span>}
        <h1 className="cp-page-title">{title}</h1>
        {subtitle && <p className="cp-page-subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="cp-page-actions">{actions}</div>}
    </header>
  );
}
