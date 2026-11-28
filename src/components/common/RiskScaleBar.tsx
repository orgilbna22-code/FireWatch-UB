import React from 'react';
import { RISK_LABEL_EN, RISK_LABEL_MN } from '../map/mapTheme';

const BANDS = [
  { level: 'low', from: 0, to: 35 },
  { level: 'moderate', from: 35, to: 55 },
  { level: 'high', from: 55, to: 75 },
  { level: 'very_high', from: 75, to: 100 },
] as const;

/**
 * Continuous 0–100 risk scale. Meaning never relies on colour alone: band
 * words + tick numbers sit under the gradient, and the marker is a shaped
 * notch with the value in text.
 */
export const RiskScaleBar: React.FC<{ value?: number; isMn: boolean; compact?: boolean; className?: string }> = ({
  value,
  isMn,
  compact = false,
  className = '',
}) => {
  const v = value == null ? null : Math.max(0, Math.min(100, value));
  return (
    <div
      className={`fw-scale ${compact ? 'is-compact' : ''} ${className}`}
      role={v == null ? undefined : 'img'}
      aria-label={v == null ? undefined : isMn ? `Эрсдэлийн шкал: ${Math.round(v)}/100` : `Risk scale: ${Math.round(v)}/100`}
    >
      <div className="fw-scale-track">
        {v != null && <span className="fw-scale-marker" style={{ left: `${v}%` }} aria-hidden="true" />}
      </div>
      <div className="fw-scale-labels" aria-hidden={v != null}>
        {BANDS.map((b) => (
          <span key={b.level} style={{ width: `${b.to - b.from}%` }}>
            <b className="fw-num">{b.from}</b>
            {!compact && <em>{isMn ? RISK_LABEL_MN[b.level] : RISK_LABEL_EN[b.level]}</em>}
          </span>
        ))}
      </div>
    </div>
  );
};
