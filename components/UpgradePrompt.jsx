'use client';

import Link from 'next/link';
import { FEATURES } from '@/lib/features';

const LockIcon = () => (
  <svg
    width="28" height="28" viewBox="0 0 24 24"
    fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"
    aria-hidden="true"
  >
    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </svg>
);

/**
 * Shown in the main content area when a user navigates to a gated feature.
 * @param {{ featureId: string }} props
 */
export default function UpgradePrompt({ featureId }) {
  const feature = FEATURES[featureId];
  const label       = feature?.label       ?? 'This feature';
  const description = feature?.description ?? 'Upgrade your plan to unlock this feature.';
  const price       = feature?.price;

  return (
    <div className="upgrade-prompt">
      <div className="upgrade-prompt-icon">
        <LockIcon />
      </div>
      <h2 className="upgrade-prompt-heading">
        {label} is not included in your plan
      </h2>
      <p className="upgrade-prompt-desc">{description}</p>
      {price != null && price > 0 && (
        <p className="upgrade-prompt-price">
          Add it for <strong>${price}/mo</strong> or unlock everything with Pro for <strong>$12/mo</strong>.
        </p>
      )}
      <Link href="/pricing" className="upgrade-prompt-link">
        View plans
      </Link>
    </div>
  );
}
